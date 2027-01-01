import {volumeSource} from '../delivery/client.mjs'
import {restorable} from '../delivery/volumes.mjs'
// The fire is a time-varying, three-dimensional density field. Integrate
// emission and extinction only in the portion in front of opaque depth.
// This pass shares the fog and depth buffers, including a still camera's
// sub-aperture views. It never reads back into JavaScript.
import * as T from 'three'
import {FROXEL_SAMPLING_GLSL} from './air.mjs'

export {sites} from './hearths.mjs'
export async function thermal(){
 const url=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Agni.bin')
 const read=await volumeSource(url)
 const voxels=new Uint8Array(await read())
 if(voxels.length!==384*640*48*2)throw Error('Incorrect fire volume dimensions')
 const heat=new T.Data3DTexture(voxels,384,640,48)
 heat.format=T.RGFormat
 heat.unpackAlignment=1
 heat.minFilter=heat.magFilter=T.LinearFilter
 heat.needsUpdate=true
 restorable(heat,async()=>new Uint8Array(await read()))
 heat.name='Agni • 64 heat and soot fields'
 return heat
}

const vertex=/* glsl */`
 attribute vec4 aSource;
 flat out vec4 hearth;
 out vec3 vertexWorld;
 void main(){
  hearth=aSource;
  vertexWorld=aSource.xyz+vec3(position.x,position.y+.5,position.z)*aSource.w*vec3(2.112,3.52,2.112);
  gl_Position=projectionMatrix*viewMatrix*vec4(vertexWorld,1.);
 }
`
const fragment=/* glsl */`
 ${FROXEL_SAMPLING_GLSL}
 flat in vec4 hearth;
 in vec3 vertexWorld;
 uniform highp sampler3D tThermal;
 uniform sampler2D tDepth;
 uniform float seconds;
 uniform float uJitter;
 out vec4 plume;
 vec3 tile(float index){return vec3(mod(index,8.),floor(index/8.),0.)*vec3(.125,.125,1.);}
 void main(){
  vec3 ray=normalize(vertexWorld-cameraPosition);
  float projection=-(mat3(viewMatrix)*ray).z;
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
  float z=linearDepth(textureLod(tDepth,uv,0.).r)/max(.0001,projection);
  vec3 box=hearth.w*vec3(2.112,3.52,2.112);
  vec3 start=hearth.xyz-vec3(box.x*.5,0.,box.z*.5);
  vec3 inv=1./ray;
  vec3 b0=(start-cameraPosition)*inv,b1=(start+box-cameraPosition)*inv;
  vec3 lo=min(b0,b1),hi=max(b0,b1);
  float nearZ=max(0.,max(lo.x,max(lo.y,lo.z)));
  float farZ=min(z,min(hi.x,min(hi.y,hi.z)));
  if(farZ<=nearZ)discard;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJitter);
  float n=clamp(ceil((farZ-nearZ)/(.043*hearth.w)),3.,60.);
  float stride=(farZ-nearZ)/n,stepSize=stride/hearth.w;
  vec3 p0=(cameraPosition+ray*(nearZ+stride*jitter)-start)/box;
  vec3 ds=ray*stride/box;
  float seed=fract(dot(hearth.xz,vec2(23.4741,-12.9372)));
  float age=mod(seconds*mix(21.1,31.3,seed)+seed*457.,64.);
  vec3 ta=tile(floor(age)),tb=tile(mod(floor(age)+1.,64.));
  vec3 sun=normalize(vec3(.294,.149,-.944));
  vec3 soot=mix(vec3(.034,.023,.019),vec3(.097,.064,.038),pow(max(0.,dot(ray,sun)),5.));
  vec3 lit=vec3(0.);
  float through=1.;
  for(int i=0;i<60;i++){
   if(float(i)>=n||through<.017)break;
   vec3 p=p0+ds*float(i);
   if(p.y>.914)continue;
   float height=p.y;
   float edge=clamp(19.*min(min(p.x,1.-p.x),min(p.z,1.-p.z)),0.,1.);
   p.x+=.023*height*(2.+sin(seconds*6.44+p.z*35.+p.x*7.-height*20.));
   p.z+=.016*sin(p.y*43.-seconds*8.93)*sin(p.x*17.+seconds*.68);
   p=clamp(p,vec3(.01052,.0063,.01052),vec3(.98948,.9937,.98948))*vec3(.125,.125,1.);
   vec2 tc=mix(textureLod(tThermal,ta+p,0.).rg,textureLod(tThermal,tb+p,0.).rg,fract(age))*edge;
   float heat=tc.r;
   float smoke=clamp(tc.g*1.53-heat*.93,0.,1.);
   float opacity=1.-exp(-stepSize*(5.65*smoke+1.37*heat));
   vec3 color=vec3(9.2,2.23,.114)*heat*heat+vec3(5.2,5.51,1.66)*pow(heat,5.);
   color+=vec3(1.68,.047,.002)*smoothstep(.046,.37,heat)*(1.-heat);
   lit+=through*(soot*opacity+color*stepSize*2.43);
   through*=1.-opacity;
  }
  float w=froxelDepthToW((nearZ+farZ)*projection*.5,uFroxelNear,uFroxelFar,uFroxelDims.z);
  vec4 fog=froxelRead(uv,w);
  float alpha=1.-through;
  plume=vec4(lit*fog.a+alpha*fog.rgb,alpha);
 }
`

export function pyres(heat,locations,bindings,depth){
 const scene=new T.Scene()
 const uniforms={...bindings,tDepth:{value:depth},tThermal:{value:heat},seconds:{value:0},uJitter:{value:0}}
 const material=new T.ShaderMaterial({
  name:'Agni • local integration',glslVersion:T.GLSL3,
  side:T.BackSide,depthTest:false,depthWrite:false,
  premultipliedAlpha:true,transparent:true,uniforms,vertexShader:vertex,fragmentShader:fragment
 })
 const geo=new T.InstancedBufferGeometry().copy(new T.BoxGeometry())
 geo.setAttribute('aSource',new T.InstancedBufferAttribute(Float32Array.from(locations.flatMap(p=>p.toArray())),4))
 geo.instanceCount=locations.length
 const mesh=new T.Mesh(geo,material)
 mesh.frustumCulled=false
 scene.add(mesh)
 return {
  async prewarm(renderer,camera){
   await renderer.compileAsync(scene,camera)
   renderer.initTexture(heat)
  },
  draw(renderer,camera,time,frame){
   uniforms.seconds.value=time
   uniforms.uJitter.value=frame*.618034%1
   renderer.render(scene,camera)
  },
  dispose(){geo.dispose();material.dispose();heat.dispose()}
 }
}
