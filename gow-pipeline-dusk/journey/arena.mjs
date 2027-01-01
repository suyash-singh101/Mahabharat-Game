import {sites} from '../akasha/hearths.mjs'
import {clamp,confine} from './math.mjs'

const {abs,hypot,sqrt,max,min}=Math
// The longest shockwave has a reach of 4.31 m. Even at the last
// boundary the audience must read as a separate army, beyond the
// reach of both the weapon and the camera over the player's shoulder.
export const apron=5.24
export const ranks={wreck:17.04,vanguard:16.84,chargeLane:16.59,rain:16.34,disarm:16.19,wheel:16.07,
  drona:15.96,splinter:15.81,gada:15.68,kalikeya:15.54,duel:15.34,fall:15.19}
export const fightingRadius=id=>Math.round((ranks[id]-apron)*1000)/1000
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

// Find room for the finishing swing around a stationary fighter. Most
// bouts have a clear line. At a wall, try the nearest open angle. When
// separated by the wreck, walk around its silhouette before closing.
export function approachLane(p,h,radius,reach=2.65){
 const angle=Math.atan2(p.x-h.x,p.z-h.z)
 const guard=Math.min(.95,hypot(p.x-h.x,p.z-h.z)*.998)
 const range=(a,b)=>hypot(b.x-a.x,b.z-a.z)
 const point=(c,a,d)=>({x:c.x+Math.sin(a)*d,z:c.z+Math.cos(a)*d})
 const inside=q=>hypot(q.x,q.z)<=radius
 function open(a,b){
   if(!clearPath(a,b))return false
   const dx=b.x-a.x,dz=b.z-a.z
   const u=clamp(((h.x-a.x)*dx+(h.z-a.z)*dz)/max(.000001,dx*dx+dz*dz))
   return hypot(a.x+u*dx-h.x,a.z+u*dz-h.z)>=guard
 }
 const start=point(h,angle,reach)
 if(inside(start)&&clearPath(h,start)&&open(p,start))return [start]
 const goals=[]
 for(let i=0;i<40;i++){
   const q=point(h,angle+i*Math.PI/20,reach)
   if(inside(q)&&clearPath(h,q))goals.push(q)
 }
 // Circumscribe the expanded fires so chords between neighbours remain
 // clear. Settle the shortest routes first and prune beyond a clear lane.
 const marks=[{x:p.x,z:p.z,cost:0}]
 // At a tangent to the arena boundary the first step can be very short.
 for(let i=0;i<24;i++){
   const q=point(p,i*Math.PI/12,.44)
   if(inside(q)&&open(p,q)){q.cost=range(p,q);q.via=marks[0];marks.push(q)}
 }
 const step=Math.PI/10
 for(const b of barriers)for(let i=0;i<20;i++){
   const q=point(b,i*step,(b.radius+.012)/Math.cos(step*.5))
   if(inside(q)&&clearPath(q,q)){q.cost=Infinity;marks.push(q)}
 }
 let best=Infinity,origin,goal
 for(;;){
   let a
   for(const m of marks)if(!m.used&&m.cost<best&&(!a||m.cost<a.cost))a=m
   if(!a)break
   a.used=true
   for(const b of goals){
     const cost=a.cost+range(a,b)
     if(cost<best&&open(a,b)){origin=a;goal=b;best=cost}
   }
   for(const b of marks){
     if(b.used)continue
     const cost=a.cost+range(a,b)
     if(cost<min(b.cost,best)&&open(a,b)){b.cost=cost;b.via=a}
   }
 }
 if(!goal)return []
 const path=[goal]
 while(origin.via){path.unshift({x:origin.x,z:origin.z});origin=origin.via}
 return path
}
