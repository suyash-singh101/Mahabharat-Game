import {withLocalFiles} from './delivery/client.mjs'
import {SurfaceLoader} from './delivery/surfaces.mjs'
import {yieldTask} from './akasha/loading.mjs'
import {weather,stormField} from './akasha/squall.mjs'
import {distantAir} from './akasha/far-air.mjs'
import {cloudLight} from './akasha/shelf.mjs'
import * as THREE from 'three'
const fieldURL='/gow-pipeline-dusk/assets/Akasha/Monsoon.png'
import veilURL from './sky-veil.png?url'

// Linear HDR panorama, packed in logarithmic channels by akasha/pack.mjs.
// The advected veil is still the locally integrated ice cloud field.
const loader=new SurfaceLoader()
async function response(url,verticalWrap){
  const texture=await loader.loadAsync(url)
  texture.wrapS=THREE.RepeatWrapping
  texture.wrapT=verticalWrap
  texture.colorSpace=THREE.NoColorSpace
  texture.anisotropy=2
  return texture
}
let field,veil,decks,skyReady
// The local viewer installs its URL resolver before creating the scene.
export function cloudsReady(){
  if(skyReady)return skyReady
  skyReady=Promise.all([
    response(fieldURL,THREE.ClampToEdgeWrapping),
    withLocalFiles([veilURL],([url])=>response(url,THREE.RepeatWrapping)),
    weather()
  ]).then(([panorama,turbulence,weather])=>{
    veil=turbulence;field=panorama;decks=weather
    veil.name='Ice filaments • coverage and edge turbulence'
    field.name='Southwest storm • logarithmic radiance'
    return decks.solar
  })
  return skyReady
}

// The first reflection captures both the full HDR panorama and a
// dense 3D cloud volume. Upload separately before PMREM renders six faces.
export async function primeSky(renderer){
  await cloudsReady()
  for(const texture of [field,veil,decks.cloud,decks.noise]){
    await texture.image?.decode?.().catch(()=>{})
    renderer.initTexture(texture)
    await yieldTask()
  }
}

const SKY_W=1536,SKY_H=512,SKY_SLICES=32

export function makeSky({uTime,uSunDir,uShelf,uSkyGrid,uProbeVolume,uFront}) {
  const cached=Boolean(uShelf)
  const uniforms={uTime,uSunDir,...(uShelf?{uShelf,uSkyGrid,uProbeVolume,uFront}:{}),reflecting:{value:0},
    tSquall:{value:decks.cloud},tShear:{value:decks.noise},
    uWind:{value:1},uSilver:{value:new THREE.Vector4(.671,.596,.58,1.33)},uStorm:{value:new THREE.Vector4(1.,1.07,1.556,1.85)},
    uScattering:{value:new THREE.Vector4(.658,.309,.491,.31)},tCloud:{value:field},tVeil:{value:veil}}

  const atmosphereCore=/* glsl */`
      ${uShelf?'uniform highp sampler3D uProbeVolume;'+cloudLight:''}
      ${distantAir}
      ${stormField}
      vec3 atmosphereBody(vec3 d, out float discTrans){
        float h=max(0.,d.y);
        float a=length(d-uSunDir);
        vec2 direction=normalize(uSunDir.xz);
        float phi=atan(direction.x*d.z-direction.y*d.x,dot(direction,d.xz));
        float alt=asin(clamp(h,0.,1.));
        // Preserve the measured sun/sky alignment while bringing the shelf
        // of cloud into view. Damp advection inside the corona.
        float mobile=smoothstep(.04,.38,a)*smoothstep(.01,.26,h);
        vec2 sheet=d.xz*(.28/(h+.114))-uTime*vec2(-.00133,.00037);
        vec3 veil=texture(tVeil,sheet).rgb;
        float v=alt*.63661977;
        float altSun=asin(uSunDir.y)*.63661977;
        float latitude=v*(.09583/altSun)+.105*sin(3.14159265*max(0.,(v-altSun)/(1.-altSun)));
        latitude+=v*v*(1.-.09583/altSun);
        // Stay above objects on the source horizon without clamping the
        // sampling derivative to zero (that produces long vertical streaks).
        float foot=mix(.038,.139,smoothstep(.16,.62,abs(phi)));
        latitude+=foot*(1.-smoothstep(0.,max(altSun,foot*1.75),v))*.83;
        vec2 uv=vec2(.5+.15915494*phi,latitude);
        uv+=mobile*((veil.yz-.5)*vec2(.00075,.0022)-vec2(.071*sin(.00324*uTime),.0064*sin(.00713*uTime)));
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        dx.x-=round(dx.x);dy.x-=round(dy.x);
        vec3 clouds=exp2(textureGrad(tCloud,uv,dx,dy).rgb*10.-5.);
        // Suppress the photographic horizon. Only air and distant 3D ranks
        // meet the plain. Bias the canopy toward storm blue, the low sky amber.
        float opening=1.-smoothstep(.03,.74,a);
        float low=exp(-5.9*h);
        float scatter=.21/(.21+a*a);
        vec3 tint=mix(vec3(.20,.36,.49),vec3(.99,.46,.14),opening*exp(-1.1*h));
        vec3 storm=clouds*tint*(.32+.08*veil.x);
        storm*=mix(.39,1.21,smoothstep(.055,.54,storm.g));
        vec3 horizon=mix(vec3(.094,.154,.216),vec3(.93,.36,.089),scatter);
        vec3 sky=mix(horizon,storm,smoothstep(.012,.185-.10*opening,h));
        sky+=vec3(.046,.017,.009)*low+vec3(.007,.013,.021);
        sky+=vec3(1.,.365,.069)*(.035*scatter+.47/(1.+532.*a*a));
        vec3 lighting=vec3(1.);
        ${uShelf?`
         if(a<.55&&uShelf.x>0.){
          vec2 source=sunPlane(cameraPosition);
          vec2 gap=sunPlane(d-uSunDir);
          vec3 shadow=cloudColour(source+gap*966.,source+gap*249.);
          lighting=mix(shadow,cloudColour(source,source),1.-smoothstep(.0061,.023,a));
          sky*=mix(vec3(1.),.724+.276*lighting,(1.-smoothstep(.084,.27,a))*smoothstep(.012,.146,h));
         }`:''}
        sky+=vec3(1.,.765,.36)*(3.85*exp(-a*102.))*lighting;
        float above=smoothstep(.032,.178-.058*opening,d.y);
        sky=mix(farAir(d),sky,above);
        discTrans=above;
        return sky;
      }
      vec3 atmosphere(vec3 d){
        float discTrans;
        vec3 sky=atmosphereBody(d,discTrans);
        float a=length(d-uSunDir);
        float px=max(.0001,fwidth(a));
        float rim=1.-smoothstep(.0061-px,.0061+px,a);
        vec3 lighting=vec3(1.);
        ${uShelf?`
         if(a<.55&&uShelf.x>0.){
          vec2 source=sunPlane(cameraPosition);
          vec2 gap=sunPlane(d-uSunDir);
          vec3 shadow=cloudColour(source+gap*966.,source+gap*249.);
          lighting=mix(shadow,cloudColour(source,source),1.-smoothstep(.0061,.023,a));
         }`:''}
        sky+=vec3(1.,.765,.36)*(52.*rim)*lighting*discTrans;
        return cover(sky,d);
      }
  `

  let cacheA=null,cacheB=null,bakeMat=null,bakeQuad=null,bakeScene=null,bakeCam=null
  let tSkyCache=null,uUseCache=null,uSkyEye=null,uBakeTime=null
  if(cached){
    const rtOpts={type:THREE.HalfFloatType,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false}
    cacheA=new THREE.WebGLRenderTarget(SKY_W,SKY_H,rtOpts)
    cacheB=new THREE.WebGLRenderTarget(SKY_W,SKY_H,rtOpts)
    cacheA.texture.wrapS=cacheB.texture.wrapS=THREE.RepeatWrapping
    cacheA.texture.wrapT=cacheB.texture.wrapT=THREE.ClampToEdgeWrapping
    cacheA.texture.name='Kurukshetra sky • cache A'
    cacheB.texture.name='Kurukshetra sky • cache B'
    tSkyCache={value:cacheA.texture}
    uUseCache={value:0}
    uSkyEye={value:new THREE.Vector3()}
    uBakeTime={value:0}
    uniforms.tSkyCache=tSkyCache
    uniforms.uUseCache=uUseCache

    const bakeCore=atmosphereCore
      .replace('return mix(base,colour+base*through,uStorm.x*transition);',
        '{float w_=uStorm.x*transition;skyCloudTrans=mix(1.,through,w_);return mix(base,colour+base*through,w_);}')
      .replace(/\bcameraPosition\b/g,'uSkyEye')
      .replace(/\buTime\b/g,'uBakeTime')
    const bakeUniforms={...uniforms,uSkyEye,uBakeTime}
    bakeMat=new THREE.ShaderMaterial({
      name:'Kurukshetra • sky cache bake',
      glslVersion:THREE.GLSL3,
      depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending,
      uniforms:bakeUniforms,
      vertexShader:/* glsl */`
        void main(){gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:/* glsl */`
        uniform float uBakeTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyEye;
        uniform sampler2D tCloud;
        uniform sampler2D tVeil;
        out vec4 outCache;
        float skyCloudTrans=1.;
        ${bakeCore}
        void main(){
          float u=gl_FragCoord.x/${SKY_W}.;
          float v=clamp((gl_FragCoord.y-.5)/${SKY_H-1}.,0.,1.);
          float phi=(u-.5)*6.28318530718;
          vec2 east=normalize(uSunDir.xz);
          vec2 dirXZ=east*cos(phi)+vec2(-east.y,east.x)*sin(phi);
          float h=v*v;
          float xz=sqrt(max(0.,1.-h*h));
          vec3 d=vec3(dirXZ.x*xz,h,dirXZ.y*xz);
          float discTrans;
          vec3 base=atmosphereBody(d,discTrans);
          skyCloudTrans=1.;
          vec3 col=cover(base,d);
          outCache=vec4(min(col,vec3(65504.)),discTrans*skyCloudTrans);
        }
      `,
    })
    bakeScene=new THREE.Scene()
    bakeCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
    bakeQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),bakeMat)
    bakeQuad.frustumCulled=false
    bakeScene.add(bakeQuad)
  }

  const material=new THREE.ShaderMaterial({
    name:'Kurukshetra • the last light',
    glslVersion:THREE.GLSL3,
    side:THREE.BackSide,depthWrite:false,
    uniforms,
    vertexShader:/* glsl */`
      out vec3 vRay;
      void main(){
        vRay=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z=0.;
        #endif
      }
    `,
    fragmentShader:/* glsl */`
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D tCloud;
      uniform sampler2D tVeil;
      ${cached?'uniform sampler2D tSkyCache;\nuniform float uUseCache;':''}
      in vec3 vRay;
      uniform float reflecting;
      out vec4 outSky;
      ${atmosphereCore}
      void main(){
        vec3 d=normalize(vRay);
        vec3 sky;
        ${cached?`
        if(uUseCache>.5){
          if(d.y<=.009){
            sky=farAir(d);
          }else{
            vec2 east=normalize(uSunDir.xz);
            float phi=atan(east.x*d.z-east.y*d.x,dot(east,d.xz));
            float u=.5+.15915494309*phi;
            float v=(sqrt(clamp(d.y,0.,1.))*${SKY_H-1}.+.5)/${SKY_H}.;
            vec4 sampleSky=textureLod(tSkyCache,vec2(u,v),0.);
            sky=sampleSky.rgb;
            float a=length(d-uSunDir);
            if(a<.03){
              float px=max(.0001,fwidth(a));
              float rim=1.-smoothstep(.0061-px,.0061+px,a);
              if(rim>0.){
                vec3 lighting=vec3(1.);
                if(uShelf.x>0.){
                  vec2 source=sunPlane(cameraPosition);
                  vec2 gap=sunPlane(d-uSunDir);
                  vec3 shadow=cloudColour(source+gap*966.,source+gap*249.);
                  lighting=mix(shadow,cloudColour(source,source),1.-smoothstep(.0061,.023,a));
                }
                sky+=vec3(1.,.765,.36)*(52.*rim)*lighting*sampleSky.a;
              }
            }
          }
        }else{
          sky=atmosphere(d);
        }`:`sky=atmosphere(d);`}
        if(reflecting>.5)sky=min(sky,vec3(5.4,3.04,1.651));
        #ifdef TONE_MAPPING
          sky=toneMapping(sky);
        #endif
        outSky=linearToOutputTexel(vec4(sky,1.));
      }
    `,
  })
  const sky=new THREE.Mesh(new THREE.SphereGeometry(190,48,24),material)
  sky.name='Kurukshetra sky'
  sky.frustumCulled=false
  // Opaque geometry has already filled depth. Avoid redundant sky shading.
  sky.renderOrder=500

  let readRT=cacheA,writeRT=cacheB,baked=false,slice=0
  let lastSig='',lastTime=-Infinity,prevTime=-Infinity
  const lastEye=new THREE.Vector3(Infinity,Infinity,Infinity)
  const prevEye=new THREE.Vector3(Infinity,Infinity,Infinity)
  const sliceEye=new THREE.Vector3()
  let sliceTime=0

  function weatherSig(){
    const s=uniforms.uStorm.value,sc=uniforms.uScattering.value,sv=uniforms.uSilver.value
    const sh=uniforms.uShelf.value,sd=uniforms.uSunDir.value
    return `${s.x}|${s.y}|${s.z}|${s.w}|${sc.x}|${sc.y}|${sc.z}|${sc.w}|${sv.x}|${sv.y}|${sv.z}|${sv.w}|${sh.x}|${sh.y}|${sh.z}|${sh.w}|${uniforms.uWind.value}|${sd.x}|${sd.y}|${sd.z}`
  }

  function renderCache(renderer,target,y0,h){
    const saved=renderer.getRenderTarget()
    const face=renderer.getActiveCubeFace?.()??0
    const level=renderer.getActiveMipmapLevel?.()??0
    const prevAuto=renderer.autoClear
    const prevShadow=renderer.shadowMap.enabled
    try{
      renderer.autoClear=false
      renderer.shadowMap.enabled=false
      target.scissorTest=y0>0||h<SKY_H
      if(target.scissorTest)target.scissor.set(0,y0,SKY_W,h)
      renderer.setRenderTarget(target)
      renderer.render(bakeScene,bakeCam)
    }finally{
      target.scissorTest=false
      renderer.shadowMap.enabled=prevShadow
      renderer.autoClear=prevAuto
      renderer.setRenderTarget(saved,face,level)
    }
  }

  sky.userData.invalidateSky=()=>{
    baked=false;slice=0;lastSig='';lastTime=-Infinity;prevTime=-Infinity
    lastEye.set(Infinity,Infinity,Infinity);prevEye.set(Infinity,Infinity,Infinity)
    if(uUseCache)uUseCache.value=0
  }

  sky.userData.updateSky=(renderer,eye,forceFull=false,toggles=null)=>{
    if(!cached)return
    if(toggles?.skyCache===false){
      uUseCache.value=0
      return
    }
    const pos=eye?.position??eye
    const t=uniforms.uTime.value
    const sig=weatherSig()
    // Compare against the previous frame so slow frame rates never abort the
    // 32-slice incremental bake mid-cycle; still snap immediately on cuts/scrubs.
    const timeJump=Math.abs(t-prevTime)>.35
    const eyeJump=Boolean(pos&&pos.distanceToSquared(prevEye)>64)
    const jumped=!baked||forceFull||sig!==lastSig||timeJump||eyeJump
    prevTime=t
    if(pos)prevEye.copy(pos)
    if(jumped){
      if(pos)uSkyEye.value.copy(pos)
      uBakeTime.value=t
      renderCache(renderer,readRT,0,SKY_H)
      tSkyCache.value=readRT.texture
      uUseCache.value=1
      baked=true;slice=0;lastSig=sig;lastTime=t
      if(pos)lastEye.copy(pos)
      return
    }
    uUseCache.value=1
    if(slice===0){
      if(pos)sliceEye.copy(pos)
      sliceTime=t
    }
    uSkyEye.value.copy(sliceEye)
    uBakeTime.value=sliceTime
    const stripH=SKY_H/SKY_SLICES
    renderCache(renderer,writeRT,slice*stripH,stripH)
    if(++slice>=SKY_SLICES){
      const tmp=readRT;readRT=writeRT;writeRT=tmp
      tSkyCache.value=readRT.texture
      lastTime=sliceTime
      lastEye.copy(sliceEye)
      slice=0
    }
  }

  sky.userData.release=()=>{
    cacheA?.dispose();cacheB?.dispose();bakeMat?.dispose();bakeQuad?.geometry.dispose()
    field.dispose();veil.dispose();decks.cloud.dispose();decks.noise.dispose()
  }
  return sky
}
