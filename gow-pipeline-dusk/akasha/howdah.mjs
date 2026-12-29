// The saddle tree and archer's litter. Equal intervals along the walls keep
// the brass posts, mouldings and textile repeats out of the rounded corners.
import {metals as m,TAU} from '../champions-forge.mjs'
const {PI,sin,cos,abs,pow,floor}=Math
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const dz=-273
const cut=(u,h,rx=786,rz=1045,r=111)=>{
 const side=4*(u+.125),j=floor(side)%4,t=(side%1)*1.22
 const dx=rx-r,dy=rz-r
 const a=j%2?dy:dx,b=j%2?dx:dy
 const w=t<1?(2*t-1)*a:a+r*sin((t-1)*PI/.44)
 const l=t<1?b+r:b+r*cos((t-1)*PI/.44)
 return [[w,h,l+dz],[l,h,-w+dz],[-w,h,-l+dz],[-l,h,w+dz]][j]
}
function bead(g,h,w,d,c,r=1){
 g.tube(row(156,u=>cut(u,h,w,d)),c,r,7)
}
function shell(g,rings,n=144){
 g.grid(n,rings.length,(i,j,u)=>{
  const [h,w,d,c,l=1,r]=rings[j]
  return [cut(u,h,w,d,r),c,l]
 },true)
}
function medallion(g,u,h,full){
 // Repoussé flowers along the rail.
 const n=full?12:8,peak=full?14:8
 g.grid(n,6,(_,j,v)=>{
  const a=v*TAU,d=(.85+.15*cos(4*a))
  const r=[73,71,51,39,23,.13][j],z=[-9,3,8,5,peak,peak+6][j]
  const offset=z+815
  return [cut(u+sin(a)*r*d*.000119,h+cos(a)*r*d,offset,offset+259),[m.shadow,m.bronze,m.gold,m.bronze,m.light,m.bronze][j],.879+.316*cos(a*4)]
 },true,true)
}
export function litter(g,variant,tower,full){
 const red=variant?m.indigo:m.wine
 g.bind('Thorax')
 g.zone=0
 shell(g,[
  [3106,530,898,m.leather,.44,167],[3154,764,1165,m.leather,.68,165],
  [3222,824,1226,red,.677,175],[3256,836,1235,red,1,175],
  [3278,842,1241,m.cord,1,175],[3299,828,1236,red,.96,176],
  [3327,806,1184,red,.74,177],[3333,703,1088,m.leather,.511,184]
 ])
 g.zone=0
 bead(g,3278,838,1230,m.shadow,14)
 bead(g,3278,848,1243,m.gold,6)
 // The platform closes both the floor under the bowman and the view up
 // from beneath the canopy. Lumber remains visible between gilded bands.
 g.zone=8
 shell(g,[
  [3300,8,11,m.wood,.34,2],[3300,733,1051,m.wood,.418],
  [3313,791,1062,m.leather,.613],[3323,809,1074,m.wood,.85],
  [3344,814,1073,m.wood],[3367,807,1069,m.leather,.79],
  [3398,807,1062,m.wood,.94],[3408,743,1014,m.wood,.8],
  [3408,4,4,m.wood,.78,1]
 ])
 shell(g,[[3401,779,1038,m.wood,.74],[3483,778,1038,m.wood],[3513,778,1038,m.leather]])
 g.zone=0
 bead(g,3339,814,1071,m.bronze,11)
 bead(g,3376,809,1066,m.gold,7)
 bead(g,3451,788,1052,m.bronze,16)
 shell(g,[[3463,703,965,m.shadow,.47],[3404,702,972,m.leather,.496]])
 g.zone=2
 const n=full?184:112,k=g.points.length/3
 g.grid(n+1,19,(_,j,u,t)=>{
  const dent=6.8*sin(u*48*PI)+6*sin(t*PI)+3*cos(71*u*PI+t)
  return [cut(u,3471+493*t,785+dent,1044+dent),red,.83+.14*cos(u*48*PI)+.072*cos(t*TAU)]
 })
 for(let i=k;i<g.points.length/3;i++){
  g.frames[i*4]=(i-k)%(n+1)/n;g.frames[i*4+1]=floor((i-k)/(n+1))/18
 }
 g.zone=0
 shell(g,[[3967,781,1048,m.wood],[3974,738,994,m.leather],[3965,715,973,m.wood],[3409,715,973,m.wood,.5]])
 for(const h of [3478,3542,3893,3967]){
   bead(g,h,795,1056,m.shadow,24)
   bead(g,h+14,814,1075,m.gold,9)
   bead(g,h-12,812,1074,m.bronze,8)
 }
 for(let j=0;j<28;j++){
  const u=(j+.166)/28
  const at=(h,z=0)=>cut(u,h,804+z,1063+z)
  const post=[[3447,12,m.bronze],[3564,14,m.bronze],[3577,23,m.gold],[3601,14,m.bronze],
    [3656,12,m.bronze],[3774,12,m.bronze],[3843,15,m.bronze],[3859,21,m.gold],[3884,16,m.bronze],[3964,16,m.bronze]]
  g.tube(post.map(([h,r,c])=>[...at(h),r,r,c]),m.bronze,17,full?10:6)
  medallion(g,u,3714,full)
  g.bead(at(3714,28),17,19,17,j%2?m.gold:m.garnet,full?8:5)
  for(let y of [3414,3511,3934])g.bead(at(y),9,11,10,m.gold,6)
 }
 if(tower)canopy(g,red,full)
}

function canopy(g,red,full){
 for(let j=0;j<4;j++){
   const [x,,z]=cut(.101+j*.25,0,722,947)
   const post=[[3920,37,m.shadow],[3986,52,m.bronze],[4014,52,m.gold],[4035,44,m.wood],[4074,42,m.bronze],[4087,54,m.light],
    [4108,39,m.bronze],[4177,32,m.wood],[4609,27,m.wood],[4770,38,m.wood],[4785,46,m.gold],[4806,49,m.bronze],
    [4830,45,m.gold],[4882,38,m.wood],[4910,41,m.bronze],[4932,61,m.gold],[4949,68,m.bronze],[5055,34,m.bronze]]
   g.zone=20
   g.loft(post.map(([h,r,c])=>[h+Math.max(0,Math.min(1,(h-4177)/732))*325,r,r,c,1,x,z]),full?14:8)
   g.zone=0
   for(let i=0;i<4;i++){
    g.tube(row(31,t=>{
     const a=t*TAU*1.78+i*PI*.5,r=32-5*t
     return [x+r*sin(a),4177+t*624,z+r*cos(a)]
    }),m.bronze,2.6,4)
   }
 }
 const n=full?208:120
 function roof(u,t,d=0){
  const r=1-.982*t
  const scallop=cos(16*TAU*u)
  const h=5340+488*(1-r**.485)+r*(22*scallop+9*sin(32*TAU*u+7*t))
  return cut(u,h+d,1086*r,1275*r,189*r)
 }
 const drape=(u,t,d=0)=>{
  const a=20*TAU*u,k=.5+.5*cos(a),fall=1-t
  const scallop=21*(cos(2*a)+.63*sin(a*3-.65))*fall+10*cos(a)
  const [,h]=roof(u,0)
  const [,y]=roof(u,0,-143-113*pow(1-k,1.54))
  return cut(u,y*fall+t*(h+2),1086+d+scallop,1275+d+scallop,189)
 }
 g.zone=0
 g.grid(n,17,(_,j,u,t)=>[roof(u,t),j===11||j===1?m.cord:red,.85+.14*cos(16*TAU*u)],true)
 g.zone=3
 const k=g.points.length/3
 g.grid(n+1,14,(_,j,u,t)=>[drape(u,t),j===0||j===2||j===12?m.cord:red,.876+.14*sin(u*TAU*40)],false)
 for(let i=k;i<g.points.length/3;i++){
  g.frames[i*4]=(i-k)%(n+1)/n;g.frames[i*4+1]=floor((i-k)/(n+1))/13
 }
 g.zone=0
 for(let n=0;n<16;n++)g.tube(row(17,t=>roof(n/16,t,2)),m.bronze,6,5)
 for(let t of [0,.16,1])g.tube(row(196,u=>drape(u,t,4)),t===0?m.gold:m.cord,t===0?10:6)
 for(let i=0;i<20;i++){
   const u=(i+.5)/20
   const [x,h,z]=drape(u,0)
   g.tube([[x,h+8,z,4],[x,h-22,z,6],[x,h-37,z,16,16,m.gold],[x,h-54,z,10,10,m.bronze],
    [x,h-63,z,9,9,m.cord],[x-3,h-112,z,26,23,m.wine],[x-4,h-116,z,3,3,m.wine]],m.gold,4,full?8:5)
 }
 for(const t of [0,.114,.51])g.tube(row(141,u=>roof(u,t,8)),m.gold,6)
 const knob=[[5395,123,m.bronze],[5419,147,m.bronze],[5446,148,m.gold],[5467,119,m.shadow],
  [5493,57,m.gold],[5515,47,m.bronze],[5531,76,m.gold],[5573,92,m.bronze],[5601,84,m.gold],
  [5631,50,m.bronze],[5650,22,m.gold],[5659,31,m.bronze],[5683,22,m.gold],[5790,1,m.gold]]
 g.loft(knob.map(([h,r,c])=>[h+325,r,r,c,1,0,dz]),full?24:12)
}
