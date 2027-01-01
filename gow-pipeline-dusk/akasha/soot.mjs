// Local, sheared participating volumes for the rising wakes of the fires.
// The large-scale dust field supplies the in-scattered light between the
// camera and the column. Integrate fine turbulent detail against opaque Z.
import * as T from 'three'
import {plume as column} from './hearths.mjs'
import {FROXEL_SAMPLING_GLSL} from './air.mjs'

function cascade(){
 const side=48,texels=new Uint8Array(side**3*4)
 let n=89762
 for(let i=0;i<texels.length;i++)texels[i]=(n=Math.imul(1664525,n)+1013904223)>>>24
 const texture=new T.Data3DTexture(texels,side,side,side)
 texture.format=T.RGBAFormat;texture.minFilter=texture.magFilter=T.LinearFilter
 texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping
 texture.name='Turbulent wake • vector noise'
 texture.needsUpdate=true
 return texture
}
const warp=/* glsl */`
 flat out vec4 emitAt;
 flat out vec4 wind;
 out vec3 world;
 attribute vec4 hearth;
 attribute vec4 parameters;
 void main(){
  emitAt=hearth;
  wind=parameters;
  float h=position.y+.5;
  vec3 p=vec3(position.x*1.07,h,position.z*.921)*wind.z;
  p.xz+=p.y*wind.xy;
  world=p*hearth.w+hearth.xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }
`
const scatter=/* glsl */`
 ${FROXEL_SAMPLING_GLSL}
 uniform highp sampler3D noise3;
 uniform sampler2D tDepth;
 uniform float time;
 uniform float sequence;
 uniform float gain;
 in vec3 world;
 flat in vec4 emitAt;
 flat in vec4 wind;
 out vec4 color;
 vec4 field(vec3 p){return textureLod(noise3,p*(1./48.),0.)-.5;}
 float volumeShadow(vec3 p,float strength,float softness){
   float s=wind.w;
   float altitude=p.y/wind.z;
   float size=.497+p.y*(.189+.074*fract(7.53*s));
   vec3 q=vec3(p.x,p.y-1.904*time,p.z)*(.542/(.86+.039*p.y))+s*74.;
   q.y=(p.y-1.756*time)*.334+s*28.;
   vec4 large=field(q*.94);
   vec4 mid=field(q*2.18+large.yzx*.91);
   vec2 twist=vec2(.45*sin(altitude*6.54+.78*s+.36*time),
                   .38*cos(s*28.+p.y*.56-.37*time));
   vec2 lateral=p.xz/size+twist*altitude+(large.xy*1.62+mid.xw*.72);
   float edge=1.-length(lateral);
   float surface=edge+.59*large.z+.74*mid.y;
   float shape=smoothstep(-.24-softness,.73+softness,surface);
   float tip=1.-smoothstep(.213+.22*s,.891,altitude+.107*large.a);
   float root=smoothstep(.436,1.773,p.y);
   float clumps=.751+.54*large.a+.536*mid.z;
   return shape*root*tip*clumps*strength/size;
 }
 float volume(vec3 p,float strength,float softness){
   float s=wind.w;
   float altitude=p.y/wind.z;
   float size=.497+p.y*(.189+.074*fract(7.53*s));
   vec3 q=vec3(p.x,p.y-1.904*time,p.z)*(.542/(.86+.039*p.y))+s*74.;
   // Coherent lift in world space. The vertical turbulence scale is
   // independent of height so the top never speeds up as the camera waits.
   q.y=(p.y-1.756*time)*.334+s*28.;
   vec4 large=field(q*.94);
   vec4 mid=field(q*2.18+large.yzx*.91);
   vec4 fine=field(q*5.21+mid.wyz*.74);
   vec4 eddy=field(q*11.43+large.zwx*1.43+mid.wyz);
   vec2 twist=vec2(.45*sin(altitude*6.54+.78*s+.36*time),
                   .38*cos(s*28.+p.y*.56-.37*time));
   vec2 lateral=p.xz/size+twist*altitude+(large.xy*1.62+mid.xw*.72+fine.zw*.29);
   float edge=1.-length(lateral);
   float surface=edge+.59*large.z+.74*mid.y+.47*fine.y+.24*eddy.x;
   float shape=smoothstep(-.24-softness,.73+softness,surface);
   float tip=1.-smoothstep(.213+.22*s,.891,altitude+.107*large.a);
   float root=smoothstep(.436,1.773,p.y);
   float clumps=.751+.54*large.a+.536*mid.z+.36*fine.x;
   return shape*root*tip*clumps*strength/size;
 }
 void main(){
  vec3 dir=normalize(world-cameraPosition);
  float depthSlope=max(.0001,-(mat3(viewMatrix)*dir).z);
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
  float end=linearDepth(textureLod(tDepth,uv,0.).r)/depthSlope;
  vec3 pos=(cameraPosition-emitAt.xyz)/emitAt.w;
  vec3 ray=dir;
  pos.xz-=pos.y*wind.xy;
  ray.xz-=ray.y*wind.xy;
  vec3 lo=vec3(-.535,0.,-.4605)*wind.z;
  vec3 a=(lo-pos)/ray,b=(vec3(-lo.x,wind.z,-lo.z)-pos)/ray;
  vec3 mn=min(a,b),mx=max(a,b);
  float t=max(max(mn.x,mn.y),max(0.,mn.z));
  float to=min(end/emitAt.w,min(mx.x,min(mx.y,mx.z)));
  if(t>=to)discard;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sequence);
  vec3 sun=normalize(vec3(.294,.149,-.944));
  float angle=pow(max(0.,dot(dir,sun)),3.);
  sun.xz-=sun.y*wind.xy;
  float softness=smoothstep(15.,54.,length(pos))*.13;
  float through=1.,weight=0.;
  vec3 radiance=vec3(0.);
  float phase=fract(wind.w*21.);
  float thick=(.672+.65*phase)*gain;
  float stepSize=max(.155,(to-t)/34.);
  t+=stepSize*jitter;
  for(int i=0;i<34;i++){
    if(t>to||through<.015)break;
    vec3 q=pos+ray*t;
    float r=.51+q.y*.254;
    float d2=dot(q.xz,q.xz);
    if(d2<r*r*5.&&q.y>.381&&q.y<wind.z*.963){
     float d=volume(q,thick,softness);
     if(d>.001){
       float obstruction=volumeShadow(q+sun*(.81*r),thick,.16)*r;
       float visibility=exp(-obstruction*1.94);
       vec3 up=vec3(.027,.029,.038)*(.651+.48*visibility);
       vec3 rim=vec3(.067,.035,.014)+angle*vec3(.21,.132,.069);
       vec3 glow=vec3(1.33,.19,.014)*exp(-1.02*(q.y-.86));
       vec3 scatter=up+visibility*rim+glow;
       float absorb=1.-exp(-d*stepSize);
       weight+=through*absorb*t;
       radiance+=through*absorb*scatter;
       through*=1.-absorb;
     }
    }
    t+=stepSize;
  }
  float alpha=1.-through;
  if(alpha<.0004)discard;
  float w=froxelDepthToW(weight*emitAt.w*depthSlope/alpha,uFroxelNear,uFroxelFar,uFroxelDims.z);
  vec4 fog=froxelRead(uv,w);
  color=vec4(radiance*fog.a+fog.rgb*alpha,alpha);
 }
`
export function wakes(locations,bindings,depth){
 const scene=new T.Scene(),noise=cascade()
 const geom=new T.InstancedBufferGeometry().copy(new T.BoxGeometry())
 const emit=new T.InstancedBufferAttribute(new Float32Array(locations.length*4),4).setUsage(T.DynamicDrawUsage)
 const profiles=emit.clone()
 geom.setAttribute('hearth',emit)
 geom.setAttribute('parameters',profiles)
 geom.instanceCount=locations.length
 const uniforms={...bindings,tDepth:{value:depth},noise3:{value:noise},time:{value:0},gain:{value:1},sequence:{value:0}}
 const mat=new T.ShaderMaterial({name:'Windborne smoke',glslVersion:T.GLSL3,uniforms,depthWrite:false,
  side:T.BackSide,depthTest:false,transparent:true,premultipliedAlpha:true,vertexShader:warp,fragmentShader:scatter})
 const plume=new T.Mesh(geom,mat)
 plume.frustumCulled=false
 scene.add(plume)
 const rows=locations.map((p,i)=>{
  const {dx,dz,top,seed}=column(i)
  return {p,profile:new T.Vector4(dx,dz,top,seed),dist:0}
 })
 return {
  async prewarm(renderer,camera){
   await renderer.compileAsync(scene,camera)
   renderer.initTexture(noise)
  },
  draw(renderer,camera,t,frame,k=1){
   if(k<=0)return
   uniforms.time.value=t;uniforms.sequence.value=(frame%16)*.618034;uniforms.gain.value=k
   for(const row of rows)row.dist=camera.position.distanceToSquared(row.p)
   rows.sort((a,b)=>b.dist-a.dist)
   rows.forEach(({p,profile},i)=>{p.toArray(emit.array,4*i);profile.toArray(profiles.array,4*i)})
   emit.needsUpdate=profiles.needsUpdate=true
   renderer.render(scene,camera)
  },
  dispose(){noise.dispose();mat.dispose();geom.dispose()}
 }
}
