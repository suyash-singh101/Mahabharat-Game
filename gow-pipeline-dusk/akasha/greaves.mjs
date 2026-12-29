// Greaves sit over a wrapped calf. A separate cup turns through half the
// knee flexion, so it can slide over the upper lip without collapsing.
import * as T from 'three'
import {TAU} from '../champions-forge.mjs'
const {abs,sin,cos,PI,pow}=Math
const {smoothstep,lerp}=T.MathUtils
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const loop=(g,p,w,c,n=6)=>g.tube(path(49,t=>[...p(t*TAU),w]),c,w,n)
export function kneeCaps(bone){
 const bones=[],update=[]
 for(const side of ['Right','Left']){
   const joint=bone('JO'+side+'LowerLeg1'),cap=new T.Bone()
   cap.name=side+' knee cup'
   joint.add(cap)
   cap.updateMatrixWorld(true)
   const neutral=joint.quaternion.clone(),offset=new T.Quaternion()
   update.push(()=>{
     offset.copy(joint.quaternion).invert().multiply(neutral)
     cap.quaternion.identity().slerp(offset,.459)
   })
   bones.push(cap)
 }
 return {bones,tick(){for(const f of update)f()}}
}
function cover(g,s,h,cup,fit){
 g.bind(cup,fit.world)
 // Shape the lip as a pointed shield, deeper at the patellar tendon.
 const xy=(a,t,w=0)=>{
   const ca=cos(a),sa=sin(a)
   const y=ca*(91+8*ca+17*pow(abs(ca),12))
   const x=sa*(86+7*ca)
   const z=96-55*t*t+2.9*sin(8*a)*t*t
   return [t*x,y*t-5,z+w]
 }
 const rows=[[.001,0,h.iron],[.19,0,h.iron],[.3,0,h.iron],[.43,0,h.metal],[.58,0,h.metal],
  [.73,0,h.iron],[.807,0,h.iron],[.854,1,h.rim],[.87,2,h.edge],[.915,2,h.iron],
  [.934,3,h.metal],[.959,5,h.rim],[.98,6,h.edge],[1,4,h.rim],[1,-1,h.hide],[.95,-4,h.velvet]]
 g.grid(64,rows.length,(i,j,u)=>{
   const [t,w,c]=rows[j]
   return [xy(u*TAU,t,w),c,.84+.132*cos(u*TAU*8)*sin(t*PI)]
 },true)
 for(let j=0;j<8;j++){
   const a=TAU*j/8
   g.tube(path(15,t=>[...xy(a,.221+.584*t,1.23),1.27+1.86*sin(t*PI)]),h.rim,2,7)
   for(const sign of [-1,1]){
     g.tube(path(11,t=>[...xy(a+.3927+sign*.192*sin(t*PI),.18+.507*t,1.4),1.64]),h.edge,1.61,6)
   }
   g.bead(xy(a+.3927,.727,1.49),4.22,4.22,4.22,h.edge,7)
 }
 g.tube([[0,-5,90,24],[0,-5,94,29],[0,-5,98,28,28,h.edge],[0,-5,99,23,23,h.iron],
  [0,-5,103,21,21,h.rim],[0,-5,109,17,17,h.edge],[0,-5,113,.7]],h.rim,4,22)
}
export function greaves(g,s,h,fit,cup){
 g.bind(fit.joint,fit.world)
 // Sections measured at the chalk marks on the fitted leg, in mm.
 const section=[[5,98,100,-39],[55,89,103,-46],[106,91,95,-43],[161,86,89,-36],
   [206,80,82,-28],[243,77,81,-26],[294,67,75,-13],[322,62,73,-6]]
 const wrap=(a,y,w=0)=>{
  let i=1
  while(section[i][0]<y&&i<section.length-1)i++
  const t=smoothstep(y,section[i-1][0],section[i][0])
  const k=j=>lerp(section[i-1][j],section[i][j],t)
  return [(k(1)+w)*sin(a)-s*3,-y,(k(2)+w)*cos(a)+k(3)]
 }
 for(const [d,w] of [[54,27],[163,23],[254,20]]){
   const ring=(a,y,r=0)=>wrap(a,d+y+3.64*cos(3*a+.026*d),r)
   const levels=[[-.54,-9,h.hide],[-.5,3,h.hide],[-.43,6,h.rim],[-.365,6,h.edge],[-.31,5,h.rim],
     [-.23,3,h.patent],[.23,3,h.patent],[.31,5,h.rim],[.37,6,h.edge],[.43,6,h.rim],[.5,3,h.hide],[.54,-7,h.hide]]
   g.grid(57,levels.length,(i,j,u)=>{
    const [t,r,c]=levels[j]
    return [ring(TAU*u,t*w,r),c]
   },true,true)
   for(let j=5;j<19;j++)g.bead(ring(j*TAU/24,0,4),3,3,3,j%2?h.rim:h.edge,7)
   const side=s*1.865
   g.tube(path(40,t=>{
     const a=TAU*t
     return [...ring(side+.167*sin(a)/(.72+.28*abs(sin(a))),w*.551*cos(a),8.7),2.7]
   }),h.edge,2.7,7)
   g.tube([ring(side-.14,0,9),ring(side+.19,0,11)],h.rim,2,7)
 }
 // Fold back a padded liner below or above the wraps wherever the hard
 // metal ends. The stitched welt sits above the folded edge in profile.
 const core=(u,t,w)=>{
   const a=(2*u-1)*(1.31-.24*t)
   const edge=sin(PI*u)
   const d=lerp(83-54*pow(edge,3),246+42*pow(edge,2),t)
   return wrap(a,d,10+w+3*edge+1.3*cos(a*12)*sin(PI*t))
 }
 for(const b of [0,1]){
   const side=b?1:-1
   g.grid(42,5,(i,j,u,t)=>[core(lerp(-.033,1.033,u),b+side*(t*.067-.023),j===4?-8:0),
     j===4?h.hide:j===3?h.rim:h.lining],false,!b)
   g.grid(7,33,(i,j,u,t)=>[core(b+side*(u*.042-.006),t,i===6?-6:0),
     i===6?h.hide:h.lining],false,!b)
 }
 const start=g.points.length/3,cols=38,rows=31
 g.grid(cols,rows,(i,j,u,t)=>{
   const edge=Math.min(t,1-t,u,1-u)
   const rib=pow(Math.max(0,cos((u-.5)*PI)),15)
   return [core(u,t,5+rib*(6+6*sin(PI*t))-2*(1-smoothstep(edge,0,.052))),
    i===0||i===cols-1||j===0||j===rows-1?h.rim:h.metal,.84+.19*sin(u*PI)]
 },false,true)
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=(start+j*cols+i)*4
  g.frames[k]=i/(cols-1);g.frames[k+1]=j/(rows-1);g.frames[k+2]=0;g.frames[k+3]=23
 }
 for(const b of [0,1])for(const [m,r,c] of [[0,3.4,h.rim],[.013,2,h.edge],[.066,1.16,h.rim]]){
   const t=abs(b-m)
   g.tube(path(32,u=>[...core(t,u,5),r]),c,r,6)
   g.tube(path(32,u=>[...core(u,t,5),r]),c,r,6)
 }
 for(let i=0;i<11;i++)for(const b of [0,1]){
    const t=.049+i*.09
    g.bead(core(abs(b-.039),t,5.94),2.8,2.8,2.8,h.edge,6)
 }
 for(const x of [-1,1]){
   const strip=t=>core(.5+x*(.049+.163*sin(PI*t)),t,5.36+3.96*pow(abs(2*t-1),4))
   g.tube(path(37,t=>[...strip(t),2.4]),h.rim,2.4,8)
 }
 g.tube(path(32,t=>[...core(.5,t,11.65+6*sin(t*PI)),2]),h.edge,2,8)
 cover(g,s,h,cup,fit)
}
