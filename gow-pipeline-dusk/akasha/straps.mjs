// Two leather thongs pulled taut over a velvet gaddi. Each returns
// through a ring on the back of the shield, just inside the broken radius.
import * as T from 'three'
import {TAU,metals as m} from '../champions-forge.mjs'
const {sin,cos,abs,pow,PI}=Math
const color=(hex,cloth=0)=>({color:new T.Color(hex),mask:[0,0,Math.round(cloth*255),0]})
const welt=color(0x28151b),bolster=color(0x631421,1),pad=color(0x8e2318,1)
const hide=color(0x26140f),red=color(0x542611)
const line=(n,f)=>Array.from({length:n+1},(_,j)=>f(j/n))
const angle=.588
const S=sin(angle),C=cos(angle)
export const mountAngles=heavy=>heavy?[.11,-.106,-.06]:[-.102,.244,.17]
export const bar=heavy=>new T.Vector3(-S,C,0).applyEuler(new T.Euler(...mountAngles(heavy),'YXZ'))
const pose=(a,b,z)=>[a*C-b*S,a*S+b*C,z]
const circular=(r,a,z)=>[r*cos(a),r*sin(a),z]
export function gaddi(g,heavy){
 const w=heavy?75.97:76.0
 const fabric=heavy?bolster:pad
 const shape=(u,t)=>{
   const a=TAU*u,r=t*115*.94*(1+.055*cos(4*a))
   const [x,y]=circular(r,a,0)
   const d=sin((x+y)*.119+1.3)*sin((x-y)*.119)
   const z=.93-7*(1-t*t)+3.55*pow(abs(d),.44)+2.1*cos(a*8)*t*t
   return [[x,y,z],fabric,.87-.19*d+.104*sin(2.65*x+.79*y)]
 }
 g.grid(129,44,(i,j,u,v)=>shape(u,.001+v*.999),true,true)
 for(const [r,z,size,thread] of [[109,2,5.7,welt],[103,1.27,2,m.cord],[96,-.75,1.55,m.cord]]){
  g.tube(line(125,u=>[...circular(r*(1+.052*cos(4*TAU*u)),u*TAU,z),size]),thread,size,6)
 }
 for(let i=0;i<76;i++){
   const a=TAU*i/76
   g.tube(line(4,t=>[...circular((105.2+6.65*t)*(1+.052*cos(4*a)),a+.026*t,-2.63-1.55*sin(t*PI)),.7]),m.cord,.7,5)
 }
 for(const x of [-1,1])for(const y of [-1,1]){
  // Backing washer, crown, ferrule and a free brass ring. The leather
  // doubles back in a stitched tab where it bears on the brass.
  const pos=(i,j,k)=>pose(x*(34+i),y*(77+j),k)
  g.tube([[...pos(0,0,11),16],[...pos(0,0,-3),17],[...pos(0,0,-5),16,16,m.gold],
    [...pos(0,0,-7),11,11,m.iron],[...pos(0,0,-12),9,9,m.bronze],
    [...pos(0,0,-15),5,5,m.shadow],[...pos(0,0,-15.4),.05,.05,m.shadow]],m.bronze,10,21)
  g.tube(line(29,t=>[...pos(0,12*cos(t*TAU),-18+12*sin(t*TAU)),2.95]),m.gold,2.95,8)
  for(let k=0;k<5;k++){
   const a=k*TAU/5
   g.bead(pos(12.75*cos(a),12.75*sin(a),-5.5),1.8,1.8,1.5,m.light,7)
  }
  const knot=(t,d=0)=>{
    const a=t*PI*.5
    return pos(-24.8*(1-cos(a))+d,-29*sin(a)+14*sin(PI*t),-23-(w-23)*sin(a))
  }
  g.tube([[...pos(0,-1,-16),.1],[...pos(0,0,-17),6.5],...line(18,t=>
   [...knot(t),8.5+t*3,6.8+3.9*t,t<.36?hide:red])],hide,9,15)
  g.bead(pos(0,0,-26),8.85,8.85,8.9,hide,14)
  g.tube(line(10,t=>[...knot(.18+.10*t),9.35,9.37,t>.21&&t<.73?m.bronze:m.gold]),m.bronze,9,16)
  for(const d of [-4.4,4.4])for(let j=0;j<6;j++){
    const a=j/6
    g.tube(line(3,t=>{
     const [i,k,z]=knot(a+t*.101,d)
     return [i,k,z-5-4*t*(1-a),.82]
    }),m.cord,.82,4)
  }
  const p=knot(.234)
  g.bead([p[0],p[1],p[2]-7],3,3,2,m.gold,8)
 }
 for(const x of [-1,1]){
   g.tube([pose(x*9.2,-55,-w),pose(x*9.2,55,-w)],hide,10.6,18)
   g.tube([[52,19],[55,20.16],[57,20.8],[60,20.55],[62,18.3],[64,14],[65.5,11],[66,.25]]
    .map(([h,r])=>[...pose(0,x*h,-w),r,r,h>=62?m.bronze:h>=55?m.gold:hide]),hide,10,28)
 }
 // Cord binds the pair where the fingers wrap. The central grip follows
 // the same cross-section as the wrapped spear in the opposite palm.
 g.tube([[-64,14],[-59,19.8],[-54,19.7],[54,19.7],[59,19.8],[64,14]].map(
   ([h,r])=>[...pose(0,h,-w),r]),hide,10,28)
 g.tube(line(369,t=>{
   const a=t*TAU*22
   return [...pose(18.32*cos(a),-54+t*108,-w+18.32*sin(a)),2.26]
 }),red,2.26,8)
}

