import {gameBytes} from '../delivery/client.mjs'
// A cloud of resuspended soil has thickness. Integrate each world-space
// wake up to the actual opaque surface, including in a tilted photo lens.
import * as T from 'three'
import {FROXEL_SAMPLING_GLSL} from './air.mjs'
import {cloudLight} from './shelf.mjs'

export const lifetime=63/36,slots=24
export async function siltCache(){
 const url=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Rajas.bin')
 const data=new Uint8Array(await gameBytes(url,true))
 if(data.length!==256*320*56)throw Error('Incomplete airborne soil cache')
 const t=new T.Data3DTexture(data,256,320,56)
 t.format=T.RedFormat
 t.minFilter=t.magFilter=T.LinearFilter
 t.needsUpdate=true
 t.name='Rajas • silt in suspension'
 return t
}

const frame=/* glsl */`
 const vec3 extent=vec3(32.,40.,56.)*.022;
 const vec3 start=-vec3(16.,1.,18.)*.022;
 vec2 drift(float age){return vec2(-1.51,.207)*age;}
 mat2 facing(vec2 axis){return mat2(-axis.y,-axis.x,axis.x,-axis.y);}
`
const vertex=/* glsl */`
 ${frame}
 uniform mat4 uLens;
 attribute vec4 location,wind,scatter;
 out vec3 world;
 flat out vec4 centre,heading,mass;
 void main(){
  centre=location;heading=wind;mass=scatter;
  vec3 p=((position+.5)*extent+start)*location.w;
  p.xz=facing(wind.xy)*p.xz+p.y*drift(wind.z);
  world=location.xyz+p;
  gl_Position=uLens*viewMatrix*vec4(world,1.);
 }
`
const fragment=/* glsl */`
 ${frame}
 ${FROXEL_SAMPLING_GLSL}
 uniform highp sampler3D uProbeVolume,tSoil,tDust;
 uniform sampler2D tWet,tDepth,tSunDepth;
 uniform vec3 uSunRadiance,uSunDir;
 uniform mat4 uSunMatrix;
 uniform float uTime,uShadowStrength,sequence,grain,exposure;
 ${cloudLight}
 in vec3 world;
 flat in vec4 centre,heading,mass;
 out vec4 color;
 vec3 local(vec3 p){
  p.xz-=drift(heading.z)*p.y;
  p.xz=transpose(facing(heading.xy))*p.xz;
  return p;
 }
 vec3 tile(float i){return vec3(mod(i,8.),floor(i*.125),0.);}
 float cloud(vec3 q,vec3 a,vec3 b,float phase){
  vec3 uv=(q-start)/extent;
  if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return .0;
  if(mass.w<.5)uv.x=1.-uv.x;
  uv.xy*=.125;
  float dust=mix(textureLod(tSoil,a+uv,0.).r,textureLod(tSoil,b+uv,0.).r,phase);
  return dust*dust;
 }
 float lightAt(vec3 w){
  vec3 uv=(uSunMatrix*vec4(w,1.)).xyz;
  if(uShadowStrength<=0.||any(lessThan(uv,vec3(.002)))||any(greaterThan(uv,vec3(.998))))return 1.;
  float d=textureLod(tSunDepth,uv.xy,.0).r-uv.z;
  #ifdef USE_REVERSED_DEPTH_BUFFER
   d=-d;
  #endif
  return mix(1.,smoothstep(-.00053,.00031,d),uShadowStrength);
 }
 void main(){
  vec3 dir=normalize(world-cameraPosition);
  vec3 o=local(cameraPosition-centre.xyz)/centre.w,ray=local(dir);
  float forward=max(.0001,-(mat3(viewMatrix)*dir).z);
  vec2 screen=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
  float stop=linearDepth(textureLod(tDepth,screen,0.).r)/(forward*centre.w);
  vec3 low=(start-o)/ray,high=(start+extent-o)/ray;
  vec3 mn=min(low,high),mx=max(low,high);
  float a=max(.0,max(mn.x,max(mn.y,mn.z)));
  float b=min(stop,min(mx.x,min(mx.y,mx.z)));
  if(a>=b)discard;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sequence);
  float width=max(.016,(b-a)/39.);
  float phase=heading.z*36.;
  vec3 first=tile(floor(phase))*.125,second=tile(min(63.,floor(phase)+1.))*.125;
  phase=fract(phase);
  float lightPath=dot(dir,uSunDir);
  float lobe=.064+.39*pow(max(.0,lightPath),6.)+.346*pow(max(.0,lightPath),37.);
  vec3 clear=uSunRadiance*fieldLight(centre.xyz)*lobe*vec3(1.,.769,.523);
  vec3 sun=local(uSunDir);
  vec3 source=vec3(.092,.066,.051);
  vec3 radiance=vec3(0.);
  float trans=1.,mean=0.;
  float distance=a+j*width;
  for(int i=0;i<39;i++,distance+=width){
   if(distance>=b||trans<.024)break;
   vec3 q=o+distance*ray;
   float density=cloud(q,first,second,phase);
   if(density<.001)continue;
   vec3 w=cameraPosition+dir*distance*centre.w;
   // Each shutter sample follows the same material. Coarse grains settle
   // first, with the finest structure drifting under the sheared eddy.
   vec3 air=(q-vec3(.19,.34,-.11)*heading.z);
   float detail=textureLod(tDust,air*.89+mass.w,.0).r;
   float fine=textureLod(tDust,air*2.681+detail*.036,.0).r;
   float structure=clamp(1.+grain*(1.74*detail+.945*fine-1.34),.06,2.4);
   float dry=mass.y;
   if(dry<.999){
    float angle=atan(q.z*mass.z,-q.x+.00001)*.159154943;
    float localDry=textureLod(tWet,vec2(angle+.5/128.,heading.w),.0).r;
    dry=mix(localDry,dry,smoothstep(.07,.92,heading.z));
   }
   float d=density*mass.x*dry*structure;
   float lit=lightAt(w);
   float scatter=cloud(q+.057*sun,first,second,phase);
   float plume=exp(-.053*mass.x*dry*(scatter*2.1+density*.62));
   vec3 sunlit=lit*plume*clear;
   vec3 bounce=source*(.62+.53*plume+.12*max(.0,lightPath));
   float absorb=trans*(1.-exp(-width*d));
   mean+=absorb*distance;
   radiance+=absorb*(bounce+sunlit);
   trans-=absorb;
  }
  float alpha=1.-trans;
  if(alpha<.0004)discard;
  float z=froxelDepthToW(mean*centre.w*forward/alpha,uFroxelNear,uFroxelFar,uFroxelDims.z);
  vec4 fog=froxelRead(screen,z);
  color=vec4(fog.a*radiance*exposure+fog.rgb*alpha,alpha);
 }`


export function siltPass(spray,bindings,air,depth){
 if(!spray?.silt||!air)return
 const scene=new T.Scene()
 const geom=new T.InstancedBufferGeometry().copy(new T.BoxGeometry())
 const attr=label=>{
  const data=new T.InstancedBufferAttribute(new Float32Array(slots*4),4).setUsage(T.DynamicDrawUsage)
  geom.setAttribute(label,data)
  return data
 }
 const location=attr('location'),wind=attr('wind'),scatter=attr('scatter')
 const mask=new Uint8Array(128*slots)
 const wet=new T.DataTexture(mask,128,slots,T.RedFormat)
 wet.minFilter=wet.magFilter=T.LinearFilter;wet.wrapS=T.RepeatWrapping
 const uniforms={...air,...bindings,tDepth:{value:depth},tWet:{value:wet},tSoil:{value:spray.silt},
   uLens:{value:null},sequence:{value:0},grain:{value:1},exposure:{value:1}}
 const mat=new T.ShaderMaterial({name:'Rajas • suspended earth',glslVersion:T.GLSL3,uniforms,depthWrite:false,
   side:T.BackSide,depthTest:false,transparent:true,premultipliedAlpha:true,vertexShader:vertex,fragmentShader:fragment})
 const mesh=new T.Mesh(geom,mat)
 mesh.frustumCulled=false
 scene.add(mesh)
 const active=[],held=Array(slots)
 return {
  draw(renderer,camera,lens,index,toggles={}){
   const gain=toggles.silt??.967
   if(gain<=0||!spray.clouds.length)return
   active.length=0
   const eye=camera.position
   let reload=false
   for(const e of spray.clouds){
    const t=spray.time-e.start
    e.distance=(e.x-eye.x)**2+(e.z-eye.z)**2+(e.height-eye.y)**2
    if(e.pool<.991&&t>0&&t<lifetime&&e.distance<36*36)active.push(e)
   }
   if(!active.length)return
   active.sort((a,b)=>b.distance-a.distance)
   geom.instanceCount=active.length
   for(let i=0;i<active.length;i++){
    const e=active[i],age=spray.time-e.start
    const seed=(e.serial*.61803398875)%1
    const drive=Math.sqrt(Math.min(2.1,e.power))
    const size=e.kind==='fall'?1.86:e.kind==='shield'?1.23:1.
    const span=size*(.39+.44*drive)*(.893+.204*seed)
    location.setXYZW(i,e.x-age*age*.161,e.height-.019,e.z+age*age*.036,span)
    wind.setXYZW(i,Math.sin(e.yaw),Math.cos(e.yaw),age,(i+.5)/slots)
    const fade=(1-T.MathUtils.smoothstep(age,.63,lifetime))*Math.exp(-age*.591)
    scatter.setXYZW(i,gain*fade*(1.1+3.85*drive)*size,1-e.pool,e.radius/e.width,seed)
    if(held[i]!==e){
     for(let k=0;k<128;k++)mask[128*i+k]=Math.round(255*(1-e.rays[k].wet))
     reload=true;held[i]=e
    }
   }
   if(reload)wet.needsUpdate=true
   uniforms.uLens.value=lens
   uniforms.sequence.value=(index%16)*.618034
   uniforms.grain.value=toggles.siltGrain??1.16
   uniforms.exposure.value=toggles.siltLight??.95
   location.needsUpdate=wind.needsUpdate=scatter.needsUpdate=true
   renderer.render(scene,camera)
  },
  prewarm(renderer,camera){
   // compile() leaves both the 3D density field and the instance buffers
   // unbound until the first impact. Bind them on the loader's HDR target
   // without evaluating any fragments or adding a cloud to the simulation.
   const count=geom.instanceCount,lens=uniforms.uLens.value
   try{
    geom.instanceCount=0
    uniforms.uLens.value=camera.projectionMatrix
    wet.needsUpdate=true
    renderer.render(scene,camera)
   }finally{
    geom.instanceCount=count
    uniforms.uLens.value=lens
   }
  },
  dispose(){mat.dispose();geom.dispose();wet.dispose()}
 }
}
