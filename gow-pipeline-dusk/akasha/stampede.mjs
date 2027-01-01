// Advected puffs in world space. Carrying the emission time on each
// footprint makes the volume reproducible through slow motion and seeks.
// The renderer integrates this extinction in the same cells as the sun,
// ground fog, flame and volumetric shadow.
import * as T from 'three'
const {max,min,sin,cos,floor,exp,ceil}=Math
const {smoothstep}=T.MathUtils
const size=160,layers=12,step=.25,depth=.246,bottom=-.472
const ax=new Float32Array(size),az=new Float32Array(size),ah=new Float32Array(layers)
function kernel(a,c,d,count){
 const lo=max(0,ceil(c-2.45*d)),hi=min(count-1,floor(c+2.45*d))
 const w=-.5/(d*d)
 for(let i=lo;i<=hi;i++)a[i]=exp(w*(i-c)*(i-c))
 return [lo,hi]
}
function splat(field,x,y,z,r,h,mass){
 const [x0,x1]=kernel(ax,x/step+size*.5-.5,r/step,size)
 const [z0,z1]=kernel(az,z/step+size*.5-.5,r/step,size)
 const [h0,h1]=kernel(ah,(y-bottom)/depth-.5,h/depth,layers)
 // Integrate a finite, sub-voxel emitter, using a minimum footprint to
 // retain the source energy when it falls between two froxel centres.
 const density=mass/(r*r*h)
 for(let k=h0;k<=h1;k++)for(let j=z0;j<=z1;j++){
  const w=density*ah[k]*az[j]
  const index=(k*size+j)*size
  for(let i=x0;i<=x1;i++)field[index+i]+=ax[i]*w
 }
}
export function stampede(files,terrain,resources,uniforms){
 const span=size*size*layers
 const voxels=new Uint8Array(span),density=new Float32Array(span)
 const field=new T.Data3DTexture(voxels,size,size,layers)
 field.minFilter=field.magFilter=T.LinearFilter
 field.format=T.RedFormat
 field.type=T.UnsignedByteType
 field.name='Kuru advance • suspended dust'
 resources.textures.add(field)
 uniforms.tAdvance.value=field
 const steps=[]
 for(const p of files){
  const {arc,end}=p.take
  // Floor strikes in navMoveF, relative to its returning left boot.
  const contact=end>31?[4,14,24,36,42]:end<21?[4,14]:[4,14,21]
  for(let i=0;i<contact.length;i++){
   const n=contact[i],dist=arc[n]*p.size+.013
   const side=(i%2?-.145:.154)*p.size
   const x=p.x+dist*p.dx+side*p.dz,z=p.z+dist*p.dz-side*p.dx
   const y=terrain.height(x,z),surface=terrain.release(x,z)
   const seed=(p.seed+i*.13843+p.hue*.71567)%1
   const force=surface.loose*(.617+.86*seed)*(i===contact.length-1?1.57:i===0?.51:1.)
   const time=p.delay+(n+.96)/p.rate
   steps.push({x,y,z,force,seed,time,call:p.call,u:p.dx,v:p.dz})
  }
 }
 let lastTime,live=false
 function build(time,drops){
  if(!drops||time<drops[0]||time===lastTime)return
  density.fill(0)
  live=false
  lastTime=time
  for(const p of steps){
   const age=time-drops[p.call]-p.time
   if(age<=0||age>3.81)continue
   const speed=1-exp(-age*3.81),wind=(age-.36*(1-exp(-age/.36)))
   const gust=.814+.348*sin(p.z*1.57)+.312*cos(p.x*.904)
   const x=p.x-speed*.34*p.u-gust*wind
   const z=p.z-speed*.34*p.v+(.088+.232*p.seed)*wind
   const y=p.y+.071+(.326+.416*p.seed)*speed+.091*age
   const r=.235+.289*speed+.226*age
   const h=.146+.182*speed+.156*age
   const rise=smoothstep(age,0,.18)
   const weight=p.force*rise*(1-smoothstep(age,2.63,3.79))*exp(-age*.361)
   // A tight sand fan and a slower, buoyant, wind-borne fraction.
   if(age<.91)splat(density,p.x-.169*speed*p.u,p.y+.059+.153*speed,p.z-.169*speed*p.v,.194+.313*age,.162+.221*age,weight*.95*(1-smoothstep(age,.22,.91)))
   splat(density,x,y,z,r,h,weight*4.03)
   live=true
  }
  if(live){
   for(let j=0;j<span;j++)voxels[j]=min(255,density[j]+.5)
   field.needsUpdate=true
  }
 }
 return function wake(time,drops,gain){
  if(!drops||time<drops[0]){
   live=false;lastTime=undefined
  }else build(time,drops)
  uniforms.advanceLit.value=live?gain:0
 }
}

export const assaultAir=/* glsl */`
  uniform highp sampler3D tAdvance;
  uniform float advanceLit;
  float shoeDust(vec3 world,float bank,float curl){
    if(advanceLit<=0.||world.y>2.48)return 0.;
    vec3 e=vec3(world.xz,${-bottom}+world.y);
    e+=vec3(.278*bank,.192*curl,.204*(curl-bank));
    vec3 uv=e/vec3(${size*step}.,${size*step}.,${depth*layers})+vec3(.5,.5,0.);
    if(any(lessThan(uv,vec3(.003)))||any(greaterThan(uv,vec3(.997))))return 0.;
    float d=textureLod(tAdvance,uv,0.).r;
    return d*advanceLit*clamp(1.+2.571*bank+.613*curl,.23,2.063);
  }
`
