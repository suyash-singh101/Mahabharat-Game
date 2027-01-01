// The pose atlas and the shaft use a common release frame and clock.
// Integration of linear drag relative to the wind is analytic. Each flight
// starts at the animated arrow tip. Include feathering and a metal point
// in the profile, compensating for the pixel footprint of a thin cylinder.
import * as T from 'three'
import {flightSectors} from './flight-sectors.mjs'
import {FROXEL_SAMPLING_GLSL} from './air.mjs'
const vertex=/* glsl */`
 attribute vec4 aRelease,aShot;
 uniform float uTime,uPixel,uRead;
 varying vec4 vCoat;
 void main(){
  float age=fract((uTime-aRelease.w)/aShot.w)*aShot.w;
  vec3 initial=aShot.xyz;
  if(age>initial.y/5.56||aRelease.y< -20.){
    gl_Position=vec4(3.,3.,2.,1.);
    vCoat=vec4(0.);
    return;
  }
  const float drag=.112;
  const vec3 wind=vec3(-2.87,0.,.36);
  float integral=(1.-exp(-drag*age))/drag;
  vec3 center=aRelease.xyz+initial*integral+wind*(age-integral);
  center.y-=9.80665*(age-integral)/drag;
  vec3 velocity=mix(initial,wind,integral*drag);
  velocity.y-=9.80665*integral;
  vec3 axis=normalize(velocity);
  vec3 side=normalize(cross(axis,vec3(0.,1.,0.)));
  vec3 up=cross(side,axis);
  vec3 radial=side*normal.x+up*normal.z;
  float radius=length(position.xz);
  float depth=-(viewMatrix*vec4(center,1.)).z;
  float diameter=max(2.*radius,1.17*max(depth,.1)*uPixel);
  float coverage=min(1.,uRead*2.*radius/diameter);
  vec3 at=center+axis*position.y+radial*diameter*.5;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
  vec3 V=normalize(cameraPosition-at);
  vec3 L=normalize(vec3(.294,.149,-.944));
  float lit=max(0.,dot(radial,L));
  float shaft=step(-.071,position.y);
  float vane=step(position.y,-.667);
  vec3 albedo=mix(vec3(.082,.035,.009),vec3(.179,.184,.19),shaft);
  albedo=mix(albedo,vec3(.216,.079,.021),vane);
  vec3 light=vec3(.136,.155,.222)+vec3(1.638,.897,.334)*lit;
  float glint=pow(max(0.,dot(radial,normalize(V+L))),17.)*shaft;
  vCoat=vec4(albedo*light+vec3(1.7,1.,.4)*glint,coverage*smoothstep(.013,.061,age));
 }
`
const fragment=/* glsl */`
 varying vec4 vCoat;
 uniform sampler2D tDepth;
 ${FROXEL_SAMPLING_GLSL}
 void main(){
   vec2 uv=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
   if(textureLod(tDepth,uv,0.).x<gl_FragCoord.z)discard;
   float z=linearDepth(gl_FragCoord.z);
   float w=froxelDepthToW(z,uFroxelNear,uFroxelFar,uFroxelDims.z);
   vec4 mist=froxelRead(uv,w);
   gl_FragColor=vec4(mist.rgb+mist.a*vCoat.rgb,vCoat.a);
 }
`
function profile(){
 const p=[],n=[],ix=[]
 const shape=[[0,.001],[-.042,.021],[-.072,.006],[-.662,.006],[-.746,.017],[-.777,.01],[-.787,.005]]
 const sides=4
 for(const [row,[y,r]] of shape.entries()){
   const k=p.length/3
   for(let j=0;j<sides;j++){
     const x=Math.sin(2*Math.PI*j/sides),z=Math.cos(2*Math.PI*j/sides)
     p.push(x*r,y,z*r);n.push(x,0,z)
     const a=k+j,b=k+(j+1)%sides
     if(row)ix.push(a,b,a-sides,a-sides,b,b-sides)
   }
 }
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
 g.setIndex(ix)
 return g
}
export function salvo(source,e,time){
 const count=source.count
 const g=profile()
 const add=k=>{
  const a=new T.InstancedBufferAttribute(new Float32Array(4*count),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute(k,a)
 }
 add('aRelease');add('aShot')
 const {start,velocity,rebuild,select}=flightSectors(g)
 g.instanceCount=count
 const uPixel={value:.001}
 const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
   uniforms:{uTime:time,uPixel,uRead:{value:1}},depthTest:false,depthWrite:false,transparent:true,
   blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
   blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
 const mesh=new T.Mesh(g,mat)
 mesh.name='Salvo • '+e.id
 mesh.frustumCulled=false
 mesh.renderOrder=10
 const pos=new T.Vector3(),dir=new T.Vector3(),m=new T.Matrix4()
 const now=new Float32Array(count*3).fill(Infinity)
 const phases=source.geometry.attributes.aCompany.array
 const placements=source.instanceMatrix,poses=placements.array
 let revision=-1
 // Road opening displaces whole files. Only rewrite a launch that moved.
 function place(){
   if(revision===placements.version)return
   revision=placements.version
   let changed=false
   for(let i=0,k=0,h=0;i<count;i++,k+=16,h+=3){
    const x=poses[k+12],y=poses[k+13],z=poses[k+14]
    if(x===now[h]&&y===now[h+1]&&z===now[h+2])continue
    changed=true;now[h]=x;now[h+1]=y;now[h+2]=z
    m.fromArray(poses,k)
    pos.fromArray(e.launch.tip).applyMatrix4(m)
    dir.fromArray(e.launch.direction).transformDirection(m)
    const speed=51.83+5.781*Math.sin(z*12.781+x*3.72)
    const rate=phases[4*i],offset=phases[4*i+1]
    start.setXYZW(i,pos.x,pos.y,pos.z,(e.launch.release-offset)/rate)
    velocity.setXYZW(i,dir.x*speed,dir.y*speed,dir.z*speed,e.frameCount/rate)
   }
   if(changed){rebuild();select(null)}
 }
 place()
 return {mesh,place,count,select}
}

// Use the depth of the shaft in the suspended dust. The opaque background
// can be kilometres behind it, particularly on a bright sky.
export function flights(flocks,fog,depth){
 if(!flocks?.length)return null
 const scene=new T.Scene(),before=new T.Matrix4()
 const vp=new T.Matrix4(),frustum=new T.Frustum(),rect=new T.Vector4()
 for(const {mesh} of flocks){
   Object.assign(mesh.material.uniforms,fog,{tDepth:{value:depth}})
   scene.add(mesh)
 }
 return {
  prewarm(renderer,camera){return renderer.compileAsync(scene,camera)},
  draw(renderer,camera,raster,q){
   const strength=q?.arrows??2.61
   if(strength<=0)return
   renderer.getCurrentViewport(rect)
   const pixel=2/(rect.w*Math.abs(raster.elements[5]))
   const m=camera.matrixWorld.elements,eye=Math.hypot(m[12],m[13],m[14])
   frustum.setFromProjectionMatrix(vp.multiplyMatrices(raster,camera.matrixWorldInverse))
   for(const {mesh,select} of flocks){
     mesh.material.uniforms.uRead.value=strength
     mesh.material.uniforms.uPixel.value=pixel
     select(q?.culling===false?null:frustum,eye,pixel,mesh.material.uniforms.uTime.value)
   }
   before.copy(camera.projectionMatrix)
   try{
     camera.projectionMatrix.copy(raster)
     renderer.render(scene,camera)
   }finally{camera.projectionMatrix.copy(before)}
  },
  dispose(){
    for(const {mesh} of flocks){mesh.geometry.dispose();mesh.material.dispose()}
  }
 }
}
