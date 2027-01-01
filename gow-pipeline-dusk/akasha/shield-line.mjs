// The reserves are behind the grove. Each messenger carries the fall of
// one guard down a file, so there is no fixed script timed to a demo.
import {sites} from './hearths.mjs'
import {flank} from './deployment.mjs'
import {perimeter} from './woods.mjs'
const {sin,cos,abs,hypot,min,max,floor,round}=Math
const keep=(x,lo,hi)=>min(hi,max(lo,x))
export function progress(p,t){
 const {arc,end}=p.take
 const f=keep((t-p.delay)*p.rate,0,end)
 const k=min(end-1,floor(f))
 return (arc[k]+(arc[k+1]-arc[k])*(f-k))*p.size
}
function block(p,post){
 const dx=post.x-p.x,dz=post.z-p.z
 const u=keep(p.dx*dx+p.dz*dz,0,p.length)
 return hypot(dx-u*p.dx,dz-u*p.dz)<post.radius
}
function paired(p,q){
 const x=p.x-q.x,z=p.z-q.z
 const a=p.dx*x+p.dz*z,b=q.dx*x+q.dz*z
 if(x*x+z*z>(p.length+q.length+1.7)**2)return false
 const gap=.963*(p.size+q.size)*.5
 // Test the complete advance if the orders can arrive in either order.
 if(p.call!==q.call){
  const dot=p.dx*q.dx+p.dz*q.dz
  if(abs(dot)<.99999){
   const s=(b*dot-a)/(1-dot*dot),t=dot*s+b
   if(s>=0&&s<=p.length&&t>=0&&t<=q.length)return true
  }
  return block(p,{x:q.x,z:q.z,radius:gap})||block(q,{x:p.x,z:p.z,radius:gap})||
   block(p,{x:q.x+q.length*q.dx,z:q.z+q.length*q.dz,radius:gap})||
   block(q,{x:p.x+p.length*p.dx,z:p.z+p.length*p.dz,radius:gap})
 }
 const low=min(p.delay,q.delay),high=max(p.delay+p.take.end/p.rate,q.delay+q.take.end/q.rate)
 for(let i=0;i<=43;i++){
  const t=low+(high-low)*i/43
  const s=progress(p,t),r=progress(q,t)
  const dx=x+p.dx*s-q.dx*r,dz=z+p.dz*s-q.dz*r
  if(dx*dx+dz*dz<gap*gap)return true
 }
 return false
}
export function closeLine(archive){
 const posts=[],flags=[],files=[]
 const fixed=(x,z,radius)=>posts.push({x,z,radius})
 for(const [x,z,r] of perimeter)fixed(x,z,1.245*r+.582)
 for(const [x,z,r] of sites)fixed(x,z,r*1.36+.812)
 for(const side of [-1,1]){
  const {wall,standards,elephants}=flank(0,side)
  for(const p of wall)fixed(p.x,p.z,1.125)
  for(const p of standards)fixed(p.x,p.z,.744)
  for(const b of elephants)for(let u=-2.1;u<3.55;u+=.61)fixed(b.x+u*sin(b.yaw),b.z+u*cos(b.yaw),1.935)
 }
 let state=45837
 const rng=()=>(state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296
 const scatter=(n=1)=>n*(2*rng()-1)
 // From the left wing, through the trees behind the prince and back
 // to the other wing. Standards never enter the crossing chariot track.
 const place=(r,a)=>({x:-r*sin(a),z:-r*cos(a)})
 for(const [i,a] of [1.21,1.391,1.858,2.171,2.558,2.769,3.319,3.48,3.94,4.43,4.621,4.919].entries()){
  for(let n=0;n<17;n++){
   const {x,z}=place(15.14+scatter(.824),a+scatter(.064))
   if(posts.some(p=>hypot(p.x-x,p.z-z)<p.radius+.104))continue
   const f={x,z,size:1.084+scatter(.22),yaw:scatter(.56)-.21,type:[1,2,5,0,4,3][i%6],color:[0xbe4913,0x8e1815,0x182548,0xa31009,0x59170b][i%5]}
   flags.push(f)
   fixed(x,z,.774)
   break
  }
 }
 // Loose blocks at independent depths. The tree and fire openings are
 // preserved, including the path of each moving man through the gap.
 for(let row=0;row<2;row++){
  const radius=row?17.93:16.73
  const count=round((5.21-1.04)*radius/1.04)
  for(let i=0;i<count;i++){
   const angle=1.04+(i+.5)*(5.21-1.04)/count
   const call=angle<2.231?0:angle<3.57?1:2
   const delay=[.397,.48,.229][call]+abs(angle-[1.26,2.422,3.88][call])*[1.67,1.49,1.22][call]+[0,.466,.92][row]+scatter(.179)
   const id=(floor(rng()*3)+row+i)%3
   // Two plants from the short advance. End on the second footfall
   // before the fighting floor, retaining the take's stride and tempo.
   const gait=archive[id].takes[1]
   const take={...gait,end:14,arc:gait.arc.slice(0,15)}
   for(let j=0;j<19;j++){
    const a=angle+scatter(j>4?.047:.019)
    const {x,z}=place(radius+scatter(.19)+.08*sin(i*1.19),a)
    const yaw=a+scatter(.132)+.096*sin(i*.78+row)
    const size=1.024+scatter(.077)
    const p={x,z,yaw,size,id,take,row,call,delay,rate:30+scatter(2.6),
     length:take.arc.at(-1)*size,dx:sin(yaw),dz:cos(yaw),seed:rng(),hue:rng(),phase:rng()}
    if(hypot(x,z)>17.99||hypot(x+p.dx*p.length,z+p.dz*p.length)<15.324)continue
    if(posts.some(post=>block(p,post))||files.some(q=>paired(p,q)))continue
    files.push(p);break
   }
  }
 }
 return {posts,flags,files}
}
