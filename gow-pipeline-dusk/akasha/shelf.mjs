// Sun-space density on two advecting layers. The front is about 500 m
// across. Distances on this plane are perpendicular to the solar rays,
// not distances on the ground. The low sun stretches light along the road.
import * as T from 'three'
import {buildSteps,finishSteps} from './loading.mjs'
const {cos,sin,hypot,sqrt,PI,floor,exp,max,min}=Math
const {lerp,smoothstep,clamp}=T.MathUtils
const tx=64,ty=32,tiles=8,border=1,w=tx*tiles,h=ty*tiles
const W=2*(tx+2*border),H=ty+2*border

function* density(){
 const size=256,n=new Float32Array(size*size)
 let seed=31719
 for(let i=0;i<n.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  n[i]=seed/4294967296-.5
 }
 function field(x,y,u,v,t){
  x=x*u+t*12.7;y=y*v+t*19.3
  const i=floor(x),j=floor(y)
  const l=(i&(u-1))+t,r=((i+1)&(u-1))+t
  const a=((j&(v-1))+t)*size,b=(((j+1)&(v-1))+t)*size
  const dx=smoothstep(x-i,0,1),dy=smoothstep(y-j,0,1)
  return lerp(lerp(n[a+l],n[a+r],dx),lerp(n[b+l],n[b+r],dx),dy)
 }
 const a=new Float32Array(w*h),b=new Float32Array(w*h)
 for(let j=0;j<h;j++){
  if(j%8===0)yield
  for(let i=0;i<w;i++){
   const u=(i+.5)/w,v=(j+.5)/h
   const offset=field(u,v,8,4,88)+.55*field(u,v,32,8,36)
   const x=u+offset*.055,y=v+field(u,v,8,4,4)*.067
   const mass=field(x,y,4,4,45)+.96*field(x,y,8,4,53)+.643*field(x,y,16,8,73)
      +.432*field(x,y,32,16,14)+.27*field(x,y,64,32,6)+.15*field(x,y,128,64,67)
   const thread=field(x+.031*sin(v*2*PI),y,16,8,82)+.72*field(x,y,32,16,41)+.53*field(x,y,64,32,35)+.29*field(x,y,128,64,113)
   a[i+j*w]=smoothstep(mass,-.125,.211)
   b[i+j*w]=smoothstep(thread,-.195,.26)
  }
 }
 // Average transmission over the finite solid angle of the sun after
 // Beer attenuation. Averages of density make the edges much too dark.
 // Each texel participates in 61 rays. Compute the exact same Beer
 // factors once per texel, in double precision, before gathering them.
 const front=Float64Array.from(a,v=>exp(-2.31*v))
 const rear=Float64Array.from(b,v=>exp(-1.77*v))
 const mask=new Float32Array(w*h*4)
 const rays=Array.from({length:61},(_,k)=>{
  const a=k*2.39996323,r=12.71*sqrt((k+.5)/61)
  return [Math.round(r*sin(a)),Math.round(r*cos(a))]
 })
 const dx=Int16Array.from(rays,r=>r[0]),dy=Int16Array.from(rays,r=>r[1])
 for(let j=0;j<h;j++){
  if(j%8===0)yield
  for(let i=0;i<w;i++){
   let t=0,s=0
   for(let ray=0;ray<rays.length;ray++){
     const p=((j+dy[ray])&(h-1))*w+((i+dx[ray])&(w-1))
     t+=front[p]
     s+=rear[p]
   }
   const k=j*w+i
   mask[k*4]=t/rays.length
   mask[k*4+1]=s/rays.length
   mask[k*4+2]=a[k]
   mask[k*4+3]=b[k]
  }
 }
 return mask
}

// Integrate the same 61 sun rays while the environment maps download.
export const prepareShelf=()=>buildSteps(density())
export function shelf(){
 const pixels=finishSteps(density())
 return {pixels,w,h}
}

// Same texture unit as the SH probes. Keep the original probe grid intact.
// Each weather tile has a one-texel gutter for ordinary bilinear filtering.
export function packWeather(atlas,solar,pixels=shelf().pixels){
 const {data,width,height,depth}=atlas.image
 if(width>W||height>H)throw Error('Probe grid too large for weather atlas')
 const planes=depth+tiles*tiles+66
 const tex=new Uint16Array(planes*W*H*4)
 for(let i=0;i<height*depth;i++){
   tex.set(data.subarray(4*i*width,4*(i+1)*width),4*W*((i%height)+H*floor(i/height)))
 }
 const pack=T.DataUtils.toHalfFloat
 for(let k=0;k<tiles*tiles;k++){
  const sx=k%tiles,sy=floor(k/tiles)
  for(let i=0;i<tx+2*border;i++)for(let j=0;j<H;j++){
    const src=((i-1+tx*sx)&(w-1))+w*((j-1+ty*sy)&(h-1))
    const dst=((depth+k)*H+j)*W+i
    for(let c=0;c<4;c++)tex[dst*4+c]=pack(pixels[src*4+c])
  }
 }
 // The first twelve right-hand tiles above the last dynamic mip
 // contain the low storm. One-texel halos permit bilinear sampling
 // across tile boundaries without an extra texture unit.
 if(solar)for(let k=0;k<12;k++){
   const x=(k%4)*tx,y=floor(k/4)*ty
   for(let j=0;j<H;j++)for(let i=0;i<tx+2;i++){
    const a=2*(clamp(x+i-1,0,255)+256*clamp(y+j-1,0,95))
    const b=4*((depth+k)*H*W+j*W+i+tx+2)
    tex[b]=pack(solar[a]);tex[b+1]=pack(solar[a+1])
   }
 }
 atlas.image={data:tex,width:W,height:H,depth:planes}
 atlas.name='Irradiance, cloud shadow and local light transport'
 atlas.needsUpdate=true
 return new T.Vector4(width,height,depth/6-2,depth)
}

// uShelf.w scales distance on both projected decks. The broad layer changes
// the sun colour and strength, and a lower, faster layer breaks up the shafts.
export const cloudLight=/* glsl */`
 uniform vec4 uShelf;
 uniform vec4 uSkyGrid,uFront;
 vec4 shelfData(vec2 x) {
  vec2 p=fract(x*vec2(1./512.,1./256.))*8.;
  vec2 tile=floor(p);
  vec2 f=fract(p)*vec2(64.,32.)+1.;
  float plane=uSkyGrid.w+tile.x+8.*tile.y+.5;
  return textureLod(uProbeVolume,vec3(f,plane)/vec3(textureSize(uProbeVolume,0)),0.);
 }
 vec2 sunPlane(vec3 p){
  const vec3 across=normalize(vec3(.944,0.,.294));
  return vec2(dot(p,across),dot(p,cross(across,uSunDir)))*uShelf.w;
 }
 vec3 cloudColour(vec2 sky,vec2 mist){
  if(uShelf.x<=0.)return vec3(1.);
  vec2 wind=vec2(4.,-.138)*uTime;
  vec4 high=shelfData(sky+wind+uShelf.yz);
  vec4 low=shelfData(mist*2.17+wind*1.43+uShelf.yz);
  float hole=high.x*(.694+.306*low.y);
  // Differential transmission of blue light in the long, dusty path,
  // plus a soft rim as sunlight breaks out at the forward edge.
  float glow=.19*high.z*(high.x+.26);
  vec3 energy=vec3(1.,.927,.84)*hole+glow*vec3(1.,.731,.43);
  energy+=vec3(.04,.056,.073);
  return mix(vec3(1.),energy*vec3(1.189,1.201,1.238),uShelf.x);
 }
 vec3 fieldLight(vec3 p){
   vec2 z=sunPlane(p);
   vec2 axis=z/max(.0001,uShelf.w);
   vec2 uv=(axis*vec2(1.,1.01128)+uFront.xy)/8.+vec2(128.,16.);
   vec2 pixel=clamp(uv,vec2(.5),vec2(255.5,95.5));
   vec2 tile=floor(pixel/vec2(64.,32.));
   vec2 f=pixel-tile*vec2(64.,32.)+vec2(67.,1.);
   vec3 cell=vec3(f,uSkyGrid.w+tile.x+4.*tile.y+.5);
   vec2 mass=textureLod(uProbeVolume,cell/vec3(textureSize(uProbeVolume,0)),0.).rg;
   float edge=smoothstep(.0,1.,min(uv.y*.25,(128.-abs(uv.x-128.))*.1));
   float tau=dot(mass,uFront.zw)*edge*uShelf.x;
   float trans=exp(-tau);
   // Warm single scattering plus the remaining light from the diffuse sky.
   vec3 returnLight=vec3(.075,.086,.108)*exp(-.13*tau);
   return cloudColour(z,z)*mix(returnLight,vec3(1.),trans);
 }
`

export function setShelf(uniforms,toggles){
 const o=toggles??{}
 uniforms.uShelf.value.set(o.cloud??1,o.weatherX??244,o.weatherY??174,o.cloudScale??1.251)
}

// Finite pale opening in the storm. Move the sample towards the mirror
// ray only within its angular radius. Widening the highlight must preserve
// the energy of a rough lobe (Karis, SIGGRAPH 2013, area lights).
export const breakLight=/* glsl */`
  if(uBreak.x>.0001){
   vec3 bright=vec3(.537,.804,1.24)*uBreak.x;
   float radius=uBreak.w;
   float zenith=dot(N,pupil);
   float cap=clamp(zenith,-radius,radius);
   float diffuseCap=max(zenith,.0)+.25*pow2(radius-abs(cap))/radius;
   vec3 toward=pupil-reflected*max(.0,dot(reflected,pupil));
   float circle=min(1.,radius*inversesqrt(dot(toward,toward)+.0000001));
   vec3 chosen=normalize(pupil-circle*toward);
   float nl=max(dot(N,chosen),0.);
   float broad=pow2(rough2/(rough2+.5*radius));
   vec3 spec=BRDF_GGX(mat3(viewMatrix)*chosen,geometryViewDir,geometryNormal,material);
   float horizonMask=clamp(.6+dot(nonPerturbedNormal,mat3(viewMatrix)*pupil)*2.,0.,1.);
   // Shallow ranks are under open sky. Fall off under the canopy, and
   // let reflected light reach the lower plates without lighting mud twice.
   float openSky=1.-.84*smoothstep(6.45,21.,length(P.xz));
   openSky*=skyGap*(.074+.926*smoothstep(.026,1.143,P.y));
   vec3 skyKey=bright*(openSky*horizonMask);
   reflectedLight.indirectSpecular+=skyKey*spec*nl*broad*uBreak.y;
   irradiance+=skyKey*diffuseCap;
   float cloudEdge=pow(1.-clamp(dot(N,V),.0,1.),3.);
   vec3 edge=skyKey*cloudEdge*smoothstep(-.2,.42,zenith);
   reflectedLight.indirectSpecular+=edge*.112*uBreak.z;
  }
`
