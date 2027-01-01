import {gameModel} from './delivery/client.mjs'
import {trunkSource,groveReturn} from './akasha/cortex.mjs'
import {windbreak} from './akasha/grove.mjs'
import {sites as pyres} from './akasha/agni.mjs'
import {loadGpuTexture} from './akasha/ktx2.mjs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
// A windbreak around the edge of the alluvial plain. Axes are in metres.
import * as T from 'three'
const {PI,sin,cos,exp,pow,sqrt,min,max,abs}=Math
const tau=2*PI,v=(...p)=>new T.Vector3(...p)
const {lerp,smoothstep}=T.MathUtils
function seed(n){return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)}
// Particle centres are stored in world space. Camera-facing expansion is performed
// after the drift and buoyancy calculation, independent of the orbit angle.
function smoke(group,soil,sun,clock,maps){
 const rand=seed(9704)
 const sprites=[],haze=[]
 for(const [x,z,h] of pyres)for(let i=0;i<19;i++)
    sprites.push([x,soil(x,z)+.165,z,h,i/19,rand()*34,.72+.46*rand(),i%4])
 for(let i=0;i<33;i++){
   const a=tau*rand(),r=12+24*rand(),x=cos(a)*r,z=sin(a)*r
   haze.push([x,soil(x,z)+.51,z,.59+.86*rand(),rand(),rand()*34,.5+.58*rand(),i%4])
 }
 function batch(rows,smoke){
  const geom=new T.InstancedBufferGeometry()
  geom.setIndex([0,1,2,2,1,3])
  geom.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  for(let i=0;i<2;i++)geom.setAttribute(i?'variate':'emitter',new T.InstancedBufferAttribute(Float32Array.from(rows.flatMap(r=>r.slice(4*i,4*i+4))),4))
  geom.instanceCount=rows.length
  const mat=new T.ShaderMaterial({
   uniforms:{time:clock,sunDir:{value:sun},soot:{value:maps.soot},spark:{value:maps.cinder},haze:{value:maps.dust}},
   defines:smoke?{PLUME:1}:{},transparent:true,depthWrite:false,forceSinglePass:true,
   vertexShader:`
    attribute vec4 emitter;attribute vec4 variate;
    uniform float time;uniform vec3 sunDir;
    varying vec3 vData;varying vec2 vUV;varying vec2 warp;
    void main(){
     float key=variate.y;float h=emitter.w;
     vec3 p=emitter.xyz;
     vec2 uv=position.xy;
     float t=fract(variate.x+time*(.067+.021*h));
     vec3 ray=normalize(p-cameraPosition);
     float rim=pow(max(0.,dot(ray,sunDir)),3.);
     warp=vec2(key*.04,t-.5);
     #ifdef PLUME
       float age=t*t;float f=time*.47+key;
       float angle=t*3.8*sin(key)+key;
       float s=sin(angle),c=cos(angle);
       vUV=mat2(c,-s,s,c)*uv*.5+.5;
       p.y+=h*(.16+t*10.3+sin(f)*t*.45);
       p.x-=h*(1.26*t+age*13.5+.92*t*sin(p.y*1.50-time*.35)+(.05+.53*t)*sin(f));
       p.z+=h*(.08+1.85*t)*cos(f+t*4.);
       float size=h*(.66+4.92*t+.28*sin(f))*variate.z;
       float opacity=.294*smoothstep(.0,.109,t)*(1.-smoothstep(.188,.58,t));
       vData=vec3(opacity,rim,t);
       vec4 mv=viewMatrix*vec4(p,1.);
       mv.xy+=position.xy*size;
     #else
       float f=fract(variate.x+time*.113);
       float opacity=smoothstep(0.,.34,f)*(1.-smoothstep(.47,1.,f))*.235;
       p.x-=6.4*(f-.5);p.y+=.27*sin(f*6.28);
       vec4 mv=viewMatrix*vec4(p,1.);
       mv.xy+=position.xy*vec2(6.6,1.62)*h*variate.z;
       vUV=vec2((uv.x*.49+.50+variate.w)*.25,(uv.y*.49+.5+floor(mod(key,8.)))*.125);
       vData=vec3(opacity,rim,f);
     #endif
     gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:`
    uniform sampler2D soot;uniform sampler2D spark;uniform sampler2D haze;
    varying vec2 vUV;varying vec3 vData;varying vec2 warp;
    void main(){
     #ifdef PLUME
      vec2 uv=vUV+vec2(.029*sin(vUV.y*27.+warp.x*87.+warp.y*21.),.043*sin(vUV.x*16.+3.3*warp.x+warp.y*23.));
      vec4 s=texture2D(soot,uv);
      vec4 ember=texture2D(spark,uv);
      float a=vData.z;
      float edge=1.-smoothstep(.18,.508,length(vUV-.5));
      float mask=mix(.97*ember.a,s.a*2.12,smoothstep(.09,.38,a))*edge;
      float relight=.24+.38*s.r+.19*(1.-mask);
      vec3 plume=mix(vec3(.036,.027,.023),vec3(.49,.39,.31),.39*relight+.16*a);
      plume+=vec3(.275,.16,.068)*vData.y*relight;
      plume+=pow(max(vec3(0.),ember.rgb),vec3(2.60))*vec3(3.44,1.9,.48)*(1.-smoothstep(0.,.16,a));
      gl_FragColor=vec4(plume,clamp(mask*vData.x,0.,.81));
     #else
      float d=texture2D(haze,vUV).r;
      vec3 scatter=vec3(.44,.345,.25)+vec3(1.03,.68,.31)*vData.y;
      gl_FragColor=vec4(scatter,d*vData.x);
     #endif
    }`
  })
  const mesh=new T.Mesh(geom,mat)
  mesh.name=smoke?'Windblown smoke':'Dust off the flanks';mesh.frustumCulled=false
  mesh.renderOrder=smoke?21:22;group.add(mesh)
 }
 batch(sprites,true);batch(haze,false)
 return pyres
}
// Burned timber from two local material sets. Keep all piles in five shared draws.
async function wrecks(group,soil,clock,sites,plant){
 const rand=seed(9934),load=new GLTFLoader()
 const [coals,rail]=await Promise.all(['Coals','Rail'].map(n=>gameModel(load,'/gow-pipeline-dusk/assets/Dusk/'+n+'.glb')))
 const parts=[],boards=[]
 coals.scene.traverse(o=>{if(o.isMesh)parts.push(o)})
 rail.scene.traverse(o=>{if(o.isMesh)boards.push(o)})
 const layouts=[],timbers=[]
 for(const [x,z,h] of sites){
   const s=.51+.66*h
   layouts.push([x,z,s,rand()*tau,0,.82,s*.02-.04])
   plant(x,z,s*2,.95)
   for(let i=0;i<2;i++){
     const a=rand()*tau
     timbers.push([x+.49*s*cos(a),z+.5*s*sin(a),(.32+.35*rand())*s,a-.84,.18*rand()-.09,.37,.093*s])
   }
 }
 for(const [x,z,yaw,k] of [[6.92,-2.4,.82,.72],[5.58,-3.07,-.56,.34],[7.31,-2.99,.18,.47],[-5.48,-2.87,-.48,.57],[-6.13,-3.47,1.09,.38],[-6.2,-3.05,.91,.28],[3.36,-6.21,1.87,.38],[3.53,-6.35,2.16,.23],[-.42,4.19,.03,.3],[1.57,5.19,.48,.66],[5.33,3.64,1.27,.52],[-5.51,6.81,1.44,.53]]){
   timbers.push([x,z,k,yaw,.03*rand(),.77+rand()*.5,.033*k])
   for(let j=-1;j<=1;j+=.23)plant(x+Math.sin(yaw)*k*j,z+Math.cos(yaw)*k*j,.27*k,.56)
 }
 for(const src of [...parts,...boards]){
   const plank=boards.includes(src),placements=plank?timbers:layouts
   const m=src.material.clone()
   m.side=T.FrontSide;m.roughness=.84;m.metalness=.056;m.map.anisotropy=4
   if(!plank){
     m.customProgramCacheKey=()=> 'char-pile'
     m.onBeforeCompile=s=>{
       s.uniforms.coalTime=clock
       s.vertexShader='varying vec3 coalCoord;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n coalCoord=position;')
       s.fragmentShader='varying vec3 coalCoord;uniform float coalTime;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float heat = 1.-smoothstep(.22,.86,length(coalCoord.xz));
        float lick=.77+.22*sin(3.*coalTime+coalCoord.z*14.)+.11*sin(coalTime*12.+coalCoord.x*21.);
        float charValue=dot(diffuseColor.rgb,vec3(.21,.67,.12));
        float fork=sin(coalCoord.z*19.-coalCoord.x*30.+cos(5.*coalCoord.y+14.*coalCoord.z));
        float ember=smoothstep(.43,.99,fork+.15*lick)*smoothstep(.04,.131,coalCoord.y);
        totalEmissiveRadiance+=vec3(2.39,.32,.034)*heat*lick*ember;
        diffuseColor.rgb*=.64;
       `)
     }
   }
   const inst=new T.InstancedMesh(src.geometry,m,placements.length)
   const obj=new T.Object3D()
   placements.forEach(([x,z,s,yaw,tilt,shade,dy],i)=>{
     obj.position.set(x,soil(x,z)+dy,z);obj.rotation.set(tilt,yaw,plank?.054:0,'YXZ')
     obj.scale.set(s*(plank?.78:1),s,s);obj.updateMatrix()
     inst.setMatrixAt(i,obj.matrix)
     inst.setColorAt(i,new T.Color(1.,.89,.76).multiplyScalar(shade))
   })
   inst.name=plank?'Smashed rails':'Spent fire';inst.castShadow=plank;inst.receiveShadow=true;group.add(inst)
 }
 // Embers have individual lifetimes. Dim them as they leave the warm eddy.
 const index=[],points=[],params=[]
 for(const [x,z,h] of sites)for(let i=0;i<45;i++){
   const k=points.length/3,a=rand()*tau,d=.5*rand(),r=rand(),y=soil(x,z)
   for(let j=0;j<4;j++){
     points.push(x+cos(a)*d,y+.17,z+sin(a)*d)
     params.push(j%2-.5,(j>>1)-.5,r,h)
   }
   index.push(k,k+1,k+2,k+1,k+3,k+2)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(index)
 g.setAttribute('aSeed',new T.Float32BufferAttribute(params,4))
 const burnt=new T.Mesh(g,new T.ShaderMaterial({
  uniforms:{time:clock},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
  vertexShader:`
  attribute vec4 aSeed;uniform float time;varying float energy;varying vec2 vGlow;
  void main(){
   float t=fract(time*(.43+aSeed.z*.44)+91.*aSeed.z);
   float h=aSeed.w;vec3 p=position;
   p+=vec3(-(.33+1.27*t)*t+.24*cos(time*3.+15.*aSeed.z),t*(1.35+1.85*h),sin(3.41*time+66.*aSeed.z)*t*.36);
   energy=pow(1.-t,2.)*(.72+.25*sin(time*25.+183.*aSeed.z));
   vec4 mv=viewMatrix*vec4(p,1.);
   vGlow=2.*aSeed.xy;
   vec2 v=(mat3(viewMatrix)*vec3(-(.33+2.54*t)-.72*sin(time*3.+15.*aSeed.z),1.35+1.85*h,cos(3.41*time+66.*aSeed.z)*t*1.23)).xy;
   v=normalize(v+vec2(0.,.0001));
   mv.xy+=mat2(vec2(v.y,-v.x),v)*aSeed.xy*vec2(.0083,.024)*(.46+h+energy);
   gl_Position=projectionMatrix*mv;
  }`,
  fragmentShader:`varying float energy;varying vec2 vGlow;
  void main(){
   float s=dot(vGlow,vGlow);
   float w=exp(-3.27*s)*(1.-smoothstep(.68,1.,s));
   gl_FragColor=vec4(9.93,1.66+1.87*energy,.174,energy*w);
  }`
 }))
 burnt.name='Sparks over wrecks';burnt.frustumCulled=false;burnt.renderOrder=24;group.add(burnt)
}

export async function surround(root,soil,sunLight,plant=()=>{},bridge){
 const group=new T.Group();group.name='Kurukshetra • plain';root.add(group)
 const sun=sunLight.position.clone().sub(sunLight.target.position).normalize()
 const clock={value:0}
 const textures=Object.fromEntries(await Promise.all(['soot','dust','boughs','cinder'].map(async k=>{
  const t=await loadGpuTexture('/gow-pipeline-dusk/assets/Dusk/'+k+'.png',tex=>{
   if(k==='boughs'){tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2}
  })
  return [k,t]
 })))
 const [striae,patra,scan,trunks]=await Promise.all([
   ...['Striae','Patra','Cortex'].map(k=>loadGpuTexture('/gow-pipeline-dusk/assets/Akasha/'+k+'.png')),trunkSource()
 ])
 if(!patra.isCompressedTexture)patra.flipY=false
 patra.anisotropy=8
 striae.wrapS=striae.wrapT=T.RepeatWrapping;striae.anisotropy=4
 await windbreak(group,soil,sun,clock,textures.boughs,striae,plant,sunLight,patra,trunks,scan)
 if(bridge)group.traverse(o=>{
   if(o.material?.isMeshStandardMaterial)bridge.injectGI(groveReturn(o.material),{rimSpec:.021,bounceBoost:.962})
 })
 const sites=smoke(group,soil,sun,clock,textures)
 await wrecks(group,soil,clock,sites,plant)
 return t=>{clock.value=t}
}
