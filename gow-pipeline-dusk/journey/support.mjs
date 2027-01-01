import {vec} from '../native-rig/anatomy.mjs'
import {wheelRest,maceRest} from './gear.mjs'
import {wheelSite,maceSite} from './blocking.mjs'
import {smooth,clamp} from './math.mjs'

const {abs,max,sqrt}=Math
const plane=vec(0,0,1).applyQuaternion(wheelRest)
const pole=vec(0,1,0).applyQuaternion(maceRest)
const size=1/(pole.x*pole.x+pole.z*pole.z)

// A wheel on its side is low enough to cross. The weight shifts before
// the feet reach the spokes. The same support changes the strike height
// during simulation and seats the boot soles on the rim during drawing.
export function footingOnGear(world){
 const {soil,feet}=world
 let object=null,base=0
 function update(s){
   const next=['vanguard','chargeLane','rain'].includes(s.id)||s.id==='disarm'&&s.age<7?wheelSite:
      s.id==='wheel'||s.id==='splinter'&&s.age<5.97?maceSite:null
   if(next===object)return
   object=next
   if(next)base=soil(next.x,next.z)+(next===wheelSite?.169:.101)
 }
 function top(x,z,ground,body){
   if(!object)return ground
   const dx=x-object.x,dz=z-object.z
   if(abs(dx)>1.39||abs(dz)>1.39)return ground
   if(object===wheelSite){
     const d=sqrt(dx*dx+dz*dz)
     const y=base-(dx*plane.x+dz*plane.z)/plane.y
     if(body)return ground+max(0,y-ground)*.806*(1-smooth(d,.102,.634))
     const hub=1-smooth(d,.104,.218),rim=smooth(d,.501,.663)
     const height=y+.024+.116*hub+.036*rim
     return ground+max(0,height-ground)*(1-smooth(d,.736,.818))
   }
   const u=clamp((dx*pole.x+dz*pole.z)*size,-.239,1.042)
   const a=dx-pole.x*u,b=dz-pole.z*u
   const d=sqrt(a*a+b*b),head=1-smooth(abs(u-.857),.014,.184)
   if(body)return ground+.019*head*(1-smooth(d,.013,.382))
   const r=.021+.161*head
   return ground+max(0,base+u*pole.y+r-ground)*(1-smooth(d,r*.413,r+.079))
 }
 function sole(x,z){return top(x,z,feet(x,z),false)}
 function actor(x,z){return top(x,z,soil(x,z),true)}
 // A lifted wheel or mace changes the support just as a footprint does.
 sole.revision=()=>3*(feet.revision?.()??0)+(object===wheelSite?1:object===maceSite?2:0)
 // Never use bare ground as a bound through the dropped wheel or mace.
 if(feet.ceiling)sole.ceiling=(x,z)=>object&&abs(x-object.x)<=1.39&&abs(z-object.z)<=1.39?
   Infinity:feet.ceiling(x,z)
 // A high edge is a step, not a steep slope. Ask the knee to take
 // the load instead of rolling the boot sideways onto its stitching.
 function pads(root){
   const read=(x,z)=>sole(x,z)
   const close=()=>{
     if(!object)return false
     const dx=root.position.x-object.x,dz=root.position.z-object.z
     return dx*dx+dz*dz<3.94
   }
   return Object.defineProperties(read,{
     stepLimit:{get:()=>close()?.46:.186},
     tiltLimit:{get:()=>close()?.14:.74}
   })
 }
 return {update,sole,actor,pads}
}
