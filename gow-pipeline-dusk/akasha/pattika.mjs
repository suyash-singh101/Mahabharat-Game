// Waistband, seal of the house of Kuru, and two independently suspended
// flanks of lamellar armour. Plate shape, engraving and pleating use the
// same coordinates, including the captain's longer guards.
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,abs,PI,pow,min,max,sqrt}=Math
const {lerp,smoothstep}=T.MathUtils
const line=(n,f)=>Array.from({length:n+1},(_,j)=>f(j/n,j))
const round=(v,n)=>Math.sign(v)*pow(abs(v),n)
const pin=(g,c,r,h,k)=>g.bead(c,r,r,k,h,9)
// A cast elephant frontlet. Recessed eyes, curled trunk, folded ears,
// paired tusks and a cabochon under a trefoil fillet.
export function gajaSeal(g,h,point){
 const {rim,edge,black}=h
 const bead=(x,y,z,w,d,r,c,n=10)=>g.bead(point(x,y,z),w,d,r,c,n)
 const cord=(list,c,n=9)=>g.tube(list.map(([x,y,z,w,k=w,m=c])=>[...point(x,y,z),w,k,m]),c,2,n)
 for(const s of [-1,1]){
   g.grid(13,11,(i,j,u,t)=>{
     const a=t*PI*1.26-.37
     const x=14+u*(17+8*sin(a)+1.2*cos(10*a))
     const y=24-t*45+3.1*cos(a+.25)*u
     const z=5+6*sin(u*PI)+2*cos(8*a)*u+4*pow(u,7)
     return [point(s*x,y,z),i>10||j===0||j===10?edge:rim,.84+.14*cos(8*a)]
   },false,s<0)
   cord([[s*24,13,12,3.9],[s*27,9,12,3.6],[s*22,-4,14,3.1],[s*14,-16,13,2.1]],edge)
   bead(s*11,9,12,12,17,11,rim,14)
   bead(s*13,-3,12,8,12,10,rim,12)
   cord([[s*3,5,21,2.6],[s*9,6,23,2.1],[s*17,9,22,3.5],[s*22,14,17,1.4]],edge)
   bead(s*13,1,22,4,2.3,1.4,black)
   bead(s*13,1,23,1.4,1.4,1.6,m.light,7)
   cord([[s*10,-7,19,3.8],[s*13,-14,22,3.8],[s*20,-20,24,3.1],
     [s*24,-23,25,2],[s*29,-23,26,.25]],h.high?m.ivory:edge,10)
   cord([[s*23,25,12,2],[s*18,20,16,2.4],[s*7,13,22,2.4],[0,9,21,1.1]],edge)
   bead(s*14,23,14,5,6,5,edge)
 }
 bead(0,13,14,11,14,8,edge)
 bead(0,15,20,6,8,5,m.garnet,12)
 cord([[0,11,13,10],[0,3,18,10],[0,-4,20,8],[0,-11,21,6],
  [-1,-24,22,5],[-5,-31,23,4.4],[-11,-33,24,4],[-18,-32,25,3.4],[-21,-26,25,3.2],[-21,-25,25,4]],rim,14)
 for(let i=0;i<7;i++){
   const y=-3.9-3.2*i,w=7.47-2.64*sqrt(i/6)
   g.tube(line(12,t=>[...point(w*cos(t*PI),y+.61*sin(PI*t),20.61-i*.06+w*sin(t*PI)),.85]),edge,.85,6)
 }
}
function clasp(g,h){
 const base=939
 const mount=(x,y,z)=>[x,y+base,193+z]
 const face=(a,k,d)=>mount(72*k*round(cos(a),.739),53*k*round(sin(a),.739),d)
 const trim=[[-15,.76,h.hide],[-10,.923,h.patent],[0,1,h.rim],[4,.995,h.edge],[7,.974,h.edge],
  [6,.931,h.rim],[4,.883,h.iron],[6,.801,h.rim],[8,.796,h.edge],[7,.76,h.rim],[6,.725,h.black],
  [4,.676,h.metal],[3,.025,h.iron]]
 g.grid(64,trim.length,(i,j,u)=>{
   const [d,k,c]=trim[j]
   return [face(u*TAU,k,d),c]
 },true)
 for(let i=0;i<24;i++){
  pin(g,face(TAU*i/24,.866,5.44),2.7,i%3?h.rim:h.edge,2.7)
 }
 gajaSeal(g,h,(x,y,z)=>mount(1.115*x,1.03*y,1.7+z*.858))
}
export function girdle(g,h){
 g.bind('joPelvis1')
 function ring(a,y,w,d=0){
   const a2=a*2+.72
   return [(216+w-.092*y)*sin(a),939+y+sin(a)*7.2+3.6*cos(a2),
      (177+w-.052*y+d)*cos(a)-3.6]
 }
 // Seven folds turned towards the right hip, held by the leather belt.
 g.grid(96,37,(i,j,u,v)=>{
   const a=TAU*u,d=v*137-61,pleat=d*.23+sin(a*3)
   const y=d+12*sin(a*1.0+.37)+6.3*cos(4*a+v*2.48)
   const w=-4+3.2*sin(pleat)+2.3*sin(pleat*2)+4.1*cos(3*a+v)
   return [ring(a,y,w-30*pow(v,5)),j<2||j>34?h.velvet:h.silk,.822+.14*sin(pleat+.27)]
 },true)
 for(let k=0;k<3;k++)g.tube(line(100,t=>{
    const a=TAU*t,y=34+k*7
    return [...ring(a,y+9*sin(a+.37)+5.8*cos(4*a+1.63),-3.8-1.7*k),1.13]
 }),h.edge,1.2,6)
 const trims=[[-42,-6,h.hide],[-39,8,h.hide],[-36,11,h.rim],[-34,11,h.edge],
  [-31,10.7,h.rim],[-28,9,h.hide],[-25,10,h.patent],[0,10.6,h.patent],
  [25,10,h.patent],[28,9,h.hide],[31,10.7,h.rim],[34,11,h.edge],
  [36,11,h.rim],[39,8,h.hide],[42,-8,h.hide]]
 g.grid(96,trims.length,(i,j,u)=>{
   const [y,w,c]=trims[j]
   return [ring(TAU*u,y,w),c]
 },true)
 for(const s of [-1,1])for(let k=0;k<132;k++){
   g.tube(line(3,t=>[...ring((k+t*.667)*TAU/132,s*(24-t*2.12),10.1+sin(t*PI)),.782]),h.lace,.78,4)
 }
 for(let k=3;k<38;k++){
   const a=k*TAU/40,w=k%4===0?6:4.7
   if(k%4===0){
    g.grid(9,12,(i,j,u,t)=>[ring(a+(u-.5)*.083,t*74-37,12.47+2.43*cos(TAU*(u-.5))),
      i===0||i===8||j===0||j===11?h.edge:h.rim,.87+.21*sin(u*PI)])
   }
   g.bead(ring(a,0,13),w*1.42,w*1.44,w*1.4,h.rim,8)
   g.bead(ring(a,0,k%4?16:17),w*.908,w,w*.91,h.edge,8)
 }
 clasp(g,h)
}
function flankAt(s,leg,a,d,r){
 const b=smoothstep(d,-45,161)
 const front=.13*sin(a*2.1)
 const angle=a*.778+.345+front
 const w=122-.138*max(0,d-191)+r
 const t=leg.world(s*(6+w*sin(a)),-d,(w+16)*cos(a)-12)
 const p=[s*(211+r)*sin(angle),884-d,(163+r)*cos(angle)]
 return p.map((x,i)=>lerp(x,t[i],b))
}
export function flank(g,s,h,leg){
 const {high,heavy}=h
 const clampBelt=y=>smoothstep(y,679,903)
 g.bind(leg.joint,undefined,'joPelvis1',(x,y)=>clampBelt(y))
 const loc=(a,d,r=0)=>flankAt(s,leg,a,d,r)
 const level=high?330:heavy?311:291
 function length(a){return level+24*sin(a)-16*pow(abs(cos(a)),.5)}
 // Exterior of the padded skirt, finished with a red silk edge and trim.
 g.grid(63,33,(i,j,u,t)=>{
   const a=u*3.4-.125,d=lerp(-54,length(a),t)
   const loom=sin(22*a-.063*d)*sin(22*a+.059*d)
   const r=.6+4.84*pow(abs(loom),.61)-8*(1-smoothstep(d,-30,41))
   return [loc(a,d,r),j===32?h.rim:j>29?h.silk:h.velvet,.78+loom*.116]
 },false,s>0)
 for(let k=0;k<3;k++){
   const edge=k!==1
   g.tube(line(64,t=>{
     const a=t*3.4-.125
     return [...loc(a,length(a)-k*5,3.4),edge?2.8:1.4]
   }),edge?h.rim:h.lace,3,6)
 }
 // Three courses of turned plates, each overlapping the row beneath.
 const n=heavy?8:9,span=3.195/n
 for(let j=0;j<n;j++){
   const angle=(j+.5)*span-.027
   const r0=length(angle)-23,delta=(r0+24)/3
   for(let k=0;k<3;k++){
     const base=r0-delta*k,r=10.5+k*5
     const sample=(u,t,w=0)=>{
       const a=angle+span*(u-.5)*.988
       const lip=pow(abs(u-.5)*2.,3.14)
       const d=base+9.2*cos(angle*2)-t*(delta+21)-26*lip*(1-t)
       const edge=smoothstep(d,-38,22)
       return loc(a,d,r+3.7*sin(u*PI)+w-2*t-14*(1.-edge))
     }
     const profile=[[0,-5,h.hide],[0,0,h.rim],[.027,2,h.edge],[.069,2,h.rim],[.098,.83,h.metal],
       [.123,1.72,h.edge],[.152,1.6,h.metal],[.261,1,h.iron],[.526,.35,h.iron],[.861,.14,h.metal],[1,-1,h.black]]
     const first=g.points.length/3
     g.grid(10,profile.length,(i,row,u)=>{
       const [t,w,c]=profile[row]
       return [sample(u,t,w),i===0||i===9?h.rim:c,.83+.24*sin(PI*u)-.37*t*t]
     },false,s<0)
     for(let y=0;y<profile.length;y++)for(let x=0;x<10;x++){
       const i=(first+y*10+x)*4
       g.frames[i]=x/9;g.frames[i+1]=profile[y][0];g.frames[i+2]=k;g.frames[i+3]=24
     }
     for(const u of [.2,.8]){
      pin(g,sample(u,.231,2.9),3.44,h.edge,3.68)
      if(high)pin(g,sample(u,.33,2.5),2.43,h.rim,2.43)
     }
   }
 }
}
