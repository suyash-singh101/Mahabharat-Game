import * as T from 'three'
import {wheelSpray} from './scud.mjs'
import {waterline,sprayBlend} from './waterline.mjs'
import {capacity} from './runoff.mjs'

// Draw between the opaque fog resolve and temporal reconstruction. Sample
// the original, unperturbed eye buffer for refraction, with world-probe
// fallback for large-angle rays. Both the colour and the visibility test
// use the current jittered frustum, even for an off-axis lens sample.
const vertex=/* glsl */`
  uniform mat4 uLens;
  out vec3 nWorld;
  out vec3 atWorld;
  out vec3 detail;
  attribute vec3 particle;
  void main(){
     detail=particle;
     mat3 M=mat3(instanceMatrix);
     nWorld=normalize(M*(normal/vec3(dot(M[0],M[0]),dot(M[1],M[1]),dot(M[2],M[2]))));
     vec3 q=position;
     if(particle.y<0.)q*=.94+.19*sin(q.zxy*4.3+q.yzx*1.27+particle.z*27.);
     atWorld=(instanceMatrix*vec4(q,1.)).xyz;
   gl_Position=uLens*viewMatrix*vec4(atWorld,1.);
  }`
const wet=/* glsl */`
  uniform sampler2D tRaw;
  uniform sampler2D tDepth;
  uniform sampler2D tDay;
  uniform samplerCube tField;
  uniform mat4 uLight;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uGain;
  in vec3 nWorld;
  in vec3 atWorld;
  in vec3 detail;
  out vec4 result;
  float shadow(vec3 p){
    vec3 q=(uLight*vec4(p,1.)).xyz;
    float k=step(q.z-.00013,textureLod(tDay,q.xy,0.).x);
    return .067+.933*k;
  }
  vec3 environment(vec3 d,float lod){
    return min(textureLod(tField,d,lod).rgb,vec3(9.));
  }
  void main(){
    vec2 st=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
    if(textureLod(tDepth,st,0.).x<gl_FragCoord.z)discard;
    vec3 V=normalize(cameraPosition-atWorld),N=normalize(nWorld);
    float alpha=detail.x;
       if(detail.y<0.){
        vec3 earth=vec3(.073,.037,.024)*detail.z;
        float lambert=max(0.,dot(uSunDir,N))*shadow(atWorld);
        vec3 glint=uSunColor*pow(max(0.,dot(reflect(-V,N),uSunDir)),37.)*.172;
        vec3 clay=earth*(vec3(.38,.414,.48)+uSunColor*2.9*lambert)+glint*lambert;
        result=vec4(clay,alpha);
        return;
      }
    const float foam=.146;
    float cosI=clamp(dot(N,V),0.,1.);
    vec3 R=reflect(-V,N);
    vec3 D=refract(-V,N,.75019);
    // For an air-water-air path through a drop, the second interface
    // is reached at the far end of the refracted chord.
    vec3 exitNormal=normalize(N-2.*dot(N,D)*D);
    vec3 leave=refract(D,-exitNormal,1.333);
    D=leave;
    float F=.02036+.97964*pow(1.-cosI,5.);
    vec3 bent=(viewMatrix*vec4(D,0.)).xyz;
    vec3 ray=(viewMatrix*vec4(-V,0.)).xyz;
    vec2 q=st+(bent.xy-ray.xy)*.181/max(.3,length(cameraPosition-atWorld));
    float trust=smoothstep(gl_FragCoord.z-.00003,gl_FragCoord.z+.00012,textureLod(tDepth,q,0.).x);
    vec3 behind=textureLod(tRaw,mix(st,q,trust),0.).rgb;
    vec3 refracted=environment(D,1.6);
    float vis=shadow(atWorld);
    vec3 through=mix(behind,refracted,.65);
    vec3 mud=vec3(.092,.061,.041)*(.53+.76*vis);
    through=mix(through*vec3(.92,.861,.74),mud,.17);
    vec3 reflection=environment(R,1.17);
    vec3 scatter=environment(vec3(0.,1.,0.),5.8);
    float backlight=1.-smoothstep(.0,.075,1.+dot(V,uSunDir));
    vec3 froth=scatter*.41+uSunColor*vis*(.29+.47*backlight);
    vec3 colour=mix(mix(through,reflection,F),froth,foam);
    // Near-specular glints with broadened sun and a back-lit edge.
    float glint=max(0.,dot(R,uSunDir));
    vec3 daylight=uSunColor*(pow(glint,268.)*7.8+pow(glint,41.)*.29);
    colour+=vis*(daylight+uSunColor*backlight*.39);
    float source=pow(max(0.,dot(D,uSunDir)),33.);
    colour+=max(scatter,vec3(.13,.161,.203))*(.31*F+.281);
    colour+=uSunColor*((.16+.54*vis)*source+.59*pow(glint,17.));
    colour+=uSunColor*(.048+.105*vis);
    result=vec4(max(vec3(.00001),colour*uGain),clamp(alpha,0.,1.));
  }`

function droplets(uniforms,n=capacity*320,detail=2){
 const g=new T.IcosahedronGeometry(1,detail)
 const surface=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('particle',surface)
 const material=new T.ShaderMaterial({name:'Droplets and soil • transmitted sun',glslVersion:T.GLSL3,
   uniforms,vertexShader:vertex,fragmentShader:wet,transparent:true,depthWrite:false,depthTest:false,...sprayBlend})
 const mesh=new T.InstancedMesh(g,material,n)
 mesh.name='Rain • drops'
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.frustumCulled=false
 const dir=new T.Vector3(),p=new T.Vector3(),scale=new T.Vector3(),up=new T.Vector3(0,1,0)
 const rotation=new T.Quaternion(),world=new T.Matrix4()
 const {min,max,sqrt,exp,sin,cos}=Math
 return {mesh,pose(stream,power){
   let j=0
   for(const b of stream.bursts)for(const d of b.beads){
     if(j>=n)break
     const age=stream.time-b.start-d.delay
     if(age<0||age>.79)continue
     // Smaller drops lose more horizontal speed to drag. Interpolate
     // the mud height from launch to landing before retiring the drop.
     const c=d.water?.89+.0028/d.r:.49
     const h=(1-exp(-age*c))/c
     const v=d.dy*power,dy=v-9.81*age
     const x=d.x+d.dx*h,z=d.z+d.dz*h,y=d.y+age*(v-4.905*age)
     const f=min(1,age/max(.01,.204*v))
     const above=y-(d.y*(1-f)+d.dest*f)
     if(above<-.002)continue
     const k=T.MathUtils.smoothstep(above,-.002,.013)
     if(k<=0)continue
     const r=d.r*sqrt(power)*(.7+.3*k)
     if(d.water){
       dir.set(d.dx*exp(-age*c),dy,d.dz*exp(-age*c))
       const elongation=1+min(3.2,dir.length()*.00188/r)
       rotation.setFromUnitVectors(up,dir.normalize())
       scale.set(r,r*elongation,r)
     }else{
       dir.set(.33,cos(d.turn),sin(d.turn)).normalize()
       rotation.setFromAxisAngle(dir,d.turn+d.rate*age)
       scale.set(r*.81,r*1.62,r*.64)
     }
     p.set(x,y,z)
     mesh.setMatrixAt(j,world.compose(p,rotation,scale))
     surface.setXYZ(j,k*d.hint,d.water?1:-1,d.hint)
     j++
   }
   mesh.count=j
   mesh.visible=!!j
   if(!j)return
   for(const attr of [surface,mesh.instanceMatrix]){
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,j*attr.itemSize)
     attr.needsUpdate=true
   }
 }}
}

export function rainSpray(scene,light,rt,wake,soil){
 const stream=scene.userData.spray
 if(!stream)return
 const {sunLight,sharedUniforms}=light
 const uniforms={
   tRaw:{value:rt.texture},tDepth:{value:rt.depthTexture},
   tField:{value:null},tDay:{value:null},uLens:{value:new T.Matrix4()},
   uLight:{value:sunLight.shadow.matrix},uSunDir:sharedUniforms.uSunDir,
   uSunColor:sharedUniforms.uSunColor,uGain:{value:1}
 }
 const overlay=new T.Scene()
 const fluid=waterline(stream,stream.clips,uniforms)
 const particles=droplets(uniforms)
 overlay.add(particles.mesh)
 const lifted=wake&&soil&&wheelSpray(wake,soil)
 let spray,revision=-1,amount=0
 let previous=null,serial=-1,scale=0
 return {
   draw(renderer,camera,raster,toggles){
     const power=toggles?.spray??1.8
     const moving=lifted&&wake.teams.some(h=>h.pulses.length)
     const speed=toggles?.shed??1.33
     if(!(stream.bursts.length&&power)&&!(moving&&speed))return
     if(moving&&speed){
       if(!spray){
         spray=droplets(uniforms,6480,1)
         overlay.add(spray.mesh)
       }
       if(revision!==wake.revision||amount!==speed){
          spray.pose(lifted(camera),speed)
          amount=speed
          revision=wake.revision
       }
       spray.mesh.visible=spray.mesh.count>0
     }else if(spray)spray.mesh.visible=false
     if(previous!==stream.time||serial!==stream.serial||scale!==power){
       particles.pose(stream,power)
       previous=stream.time;serial=stream.serial;scale=power
     }
     uniforms.tField.value=scene.environment
     uniforms.tDay.value=sunLight.shadow.map?.depthTexture
     uniforms.uGain.value=toggles?.sprayLight??1.6
     uniforms.uLens.value.copy(raster)
     if(stream.bursts.length&&power)fluid.draw(renderer,camera,power,toggles)
     if(particles.mesh.visible||spray?.mesh.visible)renderer.render(overlay,camera)
   },
   async prewarm(renderer,camera){
     uniforms.tField.value=scene.environment
     uniforms.tDay.value=sunLight.shadow.map?.depthTexture??null
     uniforms.uLens.value.copy(camera.projectionMatrix)
     const prevVis=particles.mesh.visible,prevCount=particles.mesh.count
     try{
       particles.mesh.visible=true
       // Upload the splash instance streams at the same time as the
       // waterline tracks, before the first moving spear disturbs them.
       particles.mesh.count=0
       renderer.render(overlay,camera)
     }finally{
       particles.mesh.visible=prevVis
       particles.mesh.count=prevCount
     }
     await fluid.prewarm?.(renderer,camera)
   },
   dispose(){
     fluid.dispose()
     for(const {mesh} of spray?[particles,spray]:[particles]){
       mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()
     }
   }
 }
}
