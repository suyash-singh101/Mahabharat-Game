import {sites} from '../akasha/hearths.mjs'
import {clamp,confine} from './math.mjs'

const {abs,hypot,sqrt,max,min}=Math
// These are the centres of the front rank. Leave space for a shield and
// one planted stride, including while the file closes between encounters.
export const ranks={wreck:9.337,vanguard:9.2,chargeLane:8.931,rain:8.59,disarm:8.276,wheel:8.065,
  drona:7.784,splinter:7.613,gada:7.438,kalikeya:7.251,duel:7.028,fall:6.83}
export const fightingRadius=id=>Math.round((ranks[id]-1.2)*1000)/1000
export const openFieldRadius=fightingRadius('vanguard')

export function keepOnField(p,radius=openFieldRadius,destination=null){
  confine(p,radius)
  clearFires(p,radius,destination)
}

// The boot can approach the embers but the fighter's centre cannot
// cross the burning wood. Keep the route around each pit open to both
// sides, including where it intersects the moving edge of the battle.
const fires=sites.filter(([x,z])=>hypot(x,z)<13).map(([x,z,r])=>[x,z,r*1.212+.483])
// The fallen wheel and rails bridge the two eastern fires.
fires.push([7.19,-1.57,1.03])
const barriers=fires.map(([x,z,radius])=>{
 const distance=hypot(x,z)
 return {x,z,radius,distance,nx:x/distance,nz:z/distance}
})
export function clearPath(from,to){
 const x=to.x-from.x,z=to.z-from.z,len=max(.000001,x*x+z*z)
 for(const b of barriers){
   const u=clamp(((b.x-from.x)*x+(b.z-from.z)*z)/len)
   const dx=from.x+u*x-b.x,dz=from.z+u*z-b.z
   if(dx*dx+dz*dz<b.radius*b.radius-1e-6)return false
 }
 return true
}
export function clearFires(p,bound=Infinity,destination=null){
 // Around the wreck a slide along one surface can run into another.
 // Recheck just those contacts, without applying extra steering.
 if(!slideClear(p,bound,destination)||p.x<4)return
 for(let i=0;i<12&&!clearPath(p,p);i++)slideClear(p,bound,null)
}
function slideClear(p,bound,destination){
 let moved=false
 for(const f of barriers){
   const {x,z,radius:r,nx,nz}=f
   const dx=p.x-x,dz=p.z-z
   if(abs(dx)>=r||abs(dz)>=r)continue
   const d=sqrt(dx*dx+dz*dz)
   if(d>=r)continue
   moved=true
   let a=d>.0001?dx/d:-nx,b=d>.0001?dz/d:-nz
   if(destination){
     // Preserve a glancing run. If an entering guard is running into
     // the centre of the fire, spend the blocked part of the stride
     // moving around it on the side nearer his opponent.
     const side=(destination.z-z)*a-(destination.x-x)*b
     const tangent=clamp((r-d)*.957/r,0,.091)*(side>=0?1:-1)
     const c=1/sqrt(1+tangent*tangent)
     const u=(a-b*tangent)*c
     b=(b+a*tangent)*c;a=u
   }
   p.x=x+r*a;p.z=z+r*b
   if(p.x*p.x+p.z*p.z<=bound*bound)continue
   // Solve both contacts together. Clamping to just one circle leaves
   // the character inside the other and makes a held input vibrate.
   const along=min(bound,(bound*bound+f.distance*f.distance-r*r)/(2*f.distance))
   const cross=sqrt(max(0,bound*bound-along*along))*(nz*a-nx*b<0?-1:1)
   p.x=along*nx+cross*nz;p.z=along*nz-cross*nx
 }
 return moved
}
