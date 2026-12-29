// References in rendering.md. A short inner plate clasps a long bowed
// outer vambrace over a rolled silk quilt. Dimensions are in millimetres.
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,pow,abs,PI}=Math
const {smoothstep,lerp}=T.MathUtils
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const loop=(g,n,fn,r,mat,k=7)=>g.tube(path(n,u=>[...fn(TAU*u),r]),mat,r,k)
const sm=(a,b,x)=>smoothstep(x,a,b)
function sleeve(g,s,h,b){
 g.bind(b.joint,b.world)
 // The liner reaches the original shoulder seam. Quilted ridges run
 // diagonally under the rim, then a pair of cords compress the padding.
 function point(a,d,w=0){
  const band=sm(54,126,d)
  const radius=98-17*band+w
  return [-s*(2+6*band)+s*(radius-5)*cos(a),-d,-12+radius*sin(a)]
 }
 g.grid(91,24,(i,j,u,t)=>{
   const a=u*TAU,d=-37+188*t
   const rib=sin(a*12+d*.047)*sin(a*12-d*.047)
   const w=-26*pow(1-t,4)+2.14*pow(abs(rib),.49)-12*sm(142,155,d)
   return [point(a,d,w),t<.87?h.lining:h.velvet,.87+.21*abs(rib)]
 },true,s<0)
 for(const [d,r,w,c] of [[126,3,1.4,h.rim],[131,4,2,h.rim],[136,4.4,1.4,h.edge],[142,4.7,0,h.rim],[146,2.8,-1.4,h.edge]]){
   loop(g,61,a=>point(a,d+3*sin(2*a),w),r,c)
 }
 for(let i=0;i<30;i++){
   const a=i*TAU/30
   g.bead(point(a,133+3*sin(2*a),5),2.62,2.62,2.62,i%2?h.iron:h.edge,6)
 }
}
function armlet(g,s,h,b){
 g.bind(b.joint,b.world)
 const d0=h.high?188:193
 const at=(a,t,w=0)=>{
   const bulge=pow(.5+.5*cos(a),10)
   const r=72.9-t*1.85+w
   return [-s*8.4+s*(r-4)*cos(a),-d0+t*(17+bulge*7)+4*sin(a-.2),-3.1+sin(a)*(r+5)]
 }
 const rings=[[-1.05,-4,h.hide],[-1.08,-1,h.patent],[-.997,1,h.rim],[-.91,3,h.edge],[-.802,3,h.edge],
  [-.76,1.43,h.black],[-.61,2,h.rim],[-.54,3.38,h.edge],[-.33,1,h.iron],[0,1.4,h.metal],
  [.33,1,h.iron],[.54,3.38,h.edge],[.61,2,h.rim],[.76,1.43,h.black],[.84,2.9,h.rim],
  [.91,3.35,h.edge],[.997,1,h.edge],[1.08,0,h.patent],[1,-7,h.hide],[-1,-7,h.hide]]
 g.grid(88,rings.length,(i,j,u)=>{
   const [d,w,m]=rings[j]
   return [at(TAU*u,d,w),m]
 },true,s>0)
 for(let i=0;i<22;i++){
   const a=TAU*i/22
   g.bead(at(a,0,2.3),5,5,4.8,h.rim,7)
   g.bead(at(a,0,4.2),3.8,3.93,3.8,h.edge,8)
   for(const k of [-1,1])g.tube(path(6,t=>[...at(a+.27*t,k*.33*sin(t*PI),2.05),1.18]),h.rim,1.15,5)
 }
 for(let i=0;i<10;i++){
  const a=TAU*i/10
  g.bead(at(.187*cos(a),.58*sin(a),5),5.94,6.8,6.3,h.high?m.gold:h.edge,8)
 }
 g.bead(at(0,0,5),13,13,12,h.rim,13)
 g.bead(at(0,0,12),8,10.6,10.5,h.high?m.garnet:h.iron,13)
}
function plates(g,s,h,fore){
 g.bind(fore.joint,fore.world)
 const at=(a,d,w=0)=>{
  const t=sm(47,248,d),e=1-sm(-1,84,d)
  const x=66.2-29.5*t+w+1.6*e
  const z=73-30*t+w+3.8*e
  return [s*(x*cos(a)-2.3),-d,z*sin(a)+2.72*e]
 }
 function cushion(a,d){
   return at(a,d,3.8+2.13*pow(abs(sin(8*a-.141*d)),.52)-10*sm(238,247,d)-9*(1-sm(19,27,d)))
 }
 g.grid(79,46,(i,j,u,t)=>{
   const d=19+228*t
   return [cushion(TAU*u,d),j<3||j>=43?h.silk:h.lining,.8+.21*pow(abs(sin(8*TAU*u-.141*d)),.46)]
 },true,s<0)
 for(const [d,r,w,c] of [[26,4.9,3.6,h.lining],[31,3.2,5.4,h.patent],[37,1.72,6.2,h.rim],
   [232,3.1,5.64,h.rim],[236,2.27,6.32,h.edge],[240,3.72,5.1,h.velvet],[243,3,2.7,h.patent]]){
  loop(g,57,a=>at(a,d,w),r,c)
 }
 for(const y of [30,240]){
  for(let i=0;i<44;i++){
    g.tube(path(4,t=>[...at((i+.2+.63*t)*TAU/44,y+t*1.6,8.17+.94*sin(t*PI)),.785]),h.lace,.79,5)
  }
 }
 const widths=[1.713,1.359]
 for(const inner of [0,1]){
   const arc=widths[inner],offset=inner*PI
   function field(u,t,bump=0){
     const a=arc*(u*2-1),d0=inner?82-12*cos(a):36-30*pow(cos(a*.87),6)+2.7*cos(10*a)
     const d1=inner?211:228+2.5*cos(a*8)
     const d=lerp(d0,d1,t)
     const h=(inner?8:9.14)+bump+2.8*sin(PI*t)*pow(sin(PI*u),2)+
      (inner?0:3.36*sin(PI*t)*pow(.5+.5*cos(15*a),2))
     return at(offset+a,d,h)
   }
   const start=g.points.length/3
   const cols=inner?32:56,rows=29
   g.grid(cols,rows,(i,j,u,t)=>{
    const edge=Math.min(t,1-t,u,1-u)
    const fade=sm(0,.029,edge)
    return [field(u,t,fade*2.16),fade<.5?h.rim:h.metal,.71+.29*fade]
   },false,s<0)
   // Project a design down the centreline. A surface coordinate remains
   // continuous as the sheet tapers and rolls into the crease at the elbow.
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
     g.frames.splice((start+j*cols+i)*4,4,i/(cols-1),j/(rows-1),inner,23)
   }
   for(const b of [0,1]){
     for(const [margin,r,c] of [[.001,3.4,h.rim],[.009,2.12,h.edge],[.052,1.28,h.rim]]){
      g.tube(path(37,t=>[...field(t,abs(b-margin),1.5),r]),c,r,7)
      g.tube(path(25,t=>[...field(abs(b-margin),t,1.5),r]),c,r,7)
     }
     for(let n=0;n<9;n++){
       const u=.06+.11*n
       g.bead(field(u,abs(b-.034),2.8),2.15,2.15,2.15,h.edge,6)
     }
   }
 }
 // Two locking tabs on the inner wrist, and an articulated outer hinge.
 for(const d of [109,183]){
   for(const a of [1.698,4.552]){
    const point=(x,t,w)=>at(a+x,d+t,w)
    g.grid(18,6,(i,j,t,u)=>{
     const [y,c,r]=[[-10,h.hide,10],[-9,h.rim,14],[-5,h.patent,15],[6,h.patent,15],[8,h.edge,14],[9,h.hide,10]][j]
     return [point((t-.5)*.86,y,r),c]
    })
    for(const k of [-1,1]){
      g.bead(point(.31*k,0,15),4,4,4,h.edge,8)
    }
    if(a<3){
      for(let i=-1;i<=1;i++)g.tube([-4,4].map(y=>[...point(0,8.3*i+y,16),5]),i?h.rim:h.edge,4,10)
    }else{
      g.tube(path(20,t=>[...point(.142*cos(TAU*t),10*sin(TAU*t),17),2.1]),h.edge,2.1,6)
      g.tube([point(-.133,0,17),point(.114,0,19)],h.edge,1.82,6)
    }
   }
 }
}
export function armour(g,s,h,sleeveFrame,fore){
 sleeve(g,s,h,sleeveFrame)
 armlet(g,s,h,sleeveFrame)
 plates(g,s,h,fore)
}
