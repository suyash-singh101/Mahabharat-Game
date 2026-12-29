// The capture has the palms painted onto the folded fabric at the hip.
// Recut the tunic, the cupped seat and each leg as separate cloth pieces.
// This lets the same driver stand on the car and sit astride the elephant.
import {contour} from './selvage.mjs'
import {metals as m,TAU} from '../champions-forge.mjs'
import * as T from 'three'
const {sin,cos,abs,PI,sign,exp,floor,min,max}=Math
const {smoothstep,lerp,clamp}=T.MathUtils
const pigment=hex=>({color:new T.Color(hex),mask:[0,0,255,0]})
const muslin=pigment(0xd2ae80),linen=pigment(0xc4a478),fall=pigment(0x937653)
const earth=pigment(0x712b15),thread=pigment(0xcc8641),henna=pigment(0xae4a1c),selvage=pigment(0xf7ca76)
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))

// Cubic section through measured half widths and depths, with a changing
// central axis. Coordinates are in millimetres in the upright bind pose.
function pattern(knots){
 const last=knots.length-1
 return y=>{
  let j=1
  while(j<last&&knots[j][0]<y)j++
  const a=knots[j-1],b=knots[j],p=knots[max(0,j-2)],c=knots[min(last,j+1)]
  const d=b[0]-a[0],t=clamp((y-a[0])/d,0,1)
  const q=k=>lerp(a[k],b[k],t*t*(3-2*t))+d*t*(1-t)*(
    (b[k]-p[k])/(b[0]-p[0])*(1-t)-(c[k]-a[k])/(c[0]-a[0])*t)
  return knots[0].length===3?[q(1),q(2)]:[q(1),q(2),q(3),q(4)]
 }
}
const hipLine=pattern([
  [771,11,8,0,7],[790,124,77,0,5],[821,163,109,0,2],[871,185,127,0,1],
  [926,179,122,0,-3],[995,157,112,0,2],[1020,134,86,0,2]
])
const thighs=pattern([
  [378,39,38,145,-2],[397,81,77,144,-1],[429,83,83,143,-1],[463,95,96,140,1],
  [517,97,105,136,3],[594,111,117,129,4],[697,111,118,119,3],
  [788,109,122,112,2],[856,101,115,107,3],[912,98,109,104,3],
  [966,73,82,97,1],[985,4,3,96,0]
])
const torso=pattern([
  [913,148,114,0,2],[955,167,129,0,1],[1001,172,123,0,3],[1077,161,123,0,-3],
  [1152,164,123,0,-4],[1202,182,133,0,-4],[1288,195,138,0,-1],
  [1353,196,103,0,-3],[1398,175,86,0,-1],[1427,98,79,0,2],[1434,55,48,0,2]
])
function top(a,y,d=0){
 const [w,l,x,z]=torso(y),A=sin(a),B=cos(a)
 const s=(y-973)/473
 // Cloth gathers over the right hip, which is tied slightly higher. Two
 // crossing families are strongest at different heights, like bias folds.
 const b=y+59*A+21*sin(s*4+3*a)+13*cos(4*s+a)
 const r=sin(.093*b)+.34*sin(.216*b+.85*sin(.04*y+a))+1.56*sin(.049*b)
 const h=smoothstep(s,-.07,.235)*(1-smoothstep(s,.351,1.032))
 const q=.77*sin(16*a-y*.017)+sin(8*a+cos(.0091*y+6*a))+.44*cos(31*a-y*.007)
 const f=d+4.1*r*(.37+h*.94)+q*(2.4+1.3*sin(a*5+.013*y))
 return [x+(w+f)*A,y,z+(l+f)*B]
}
function coat(g){
 g.bind('Hips',undefined,'Spine',(_,y)=>smoothstep(y,993,1126))
 g.grid(63,27,(_,j,u,t)=>{
   const a=TAU*u,h=771+t*246
   const [w,d,,z]=hipLine(h)
   const f=(4*sin(a*18+4*t)+5*cos(7*a-3*t))*sin(t*PI)
   return [[(w+f)*sin(a),h,z+(d+f)*cos(a)],linen,.7+.3*t]
 },true)
 g.bind('Spine',undefined,'Chest',(_,y)=>smoothstep(y,1087,1231))
 g.zone=31
 g.grid(92,82,(_,j,u,t)=>{
  const a=TAU*u,y=913+521*t
  const h=1-smoothstep(y,1371,1440)
  return [top(a,y),muslin,.885-.245*(1-h)+.087*cos(a*3+y*.027)]
 },true)
 g.zone=34
 // Bound neckline, folded over the shoulder seam. The narrow placket
 // passes below the left arm and ends behind the knotted waist cloth.
 g.bind('Chest')
 function collar(a,t){
  const x=sin(a),z=cos(a)
  const fold=4*sin(PI*t*2+sin(a*3))+11*sin(PI*t)
  const y=1376+t*80-25*z+8*sin(3*a+t)
  return [x*(123-41*t+fold),y,z*(113-30*t+fold)]
 }
 g.grid(66,16,(_,j,u,t)=>[collar(u*TAU,t),j===1?thread:j===4?m.wine:linen],true)
 for(const t of [0,.93])g.tube(row(72,u=>collar(TAU*u,t)),t?earth:thread,3.7)
 g.zone=0
 g.bind('Spine',undefined,'Chest',(_,y)=>smoothstep(y,1087,1231))
 const seam=(t,v)=>top(-.597+.972*t+v*.136+sin(5*t)*.043,1378-392*t+v*7,2.6+4*sin(PI*v))
 g.grid(9,48,(i,j,u,t)=>[seam(t,u),i===2?thread:i===8?fall:muslin],false,true)
 for(const v of [0,.94])g.tube(row(69,t=>seam(t,v)),v?selvage:earth,1.55,5)
 for(let j=0;j<5;j++){
   const p=seam(.147+j*.13,.61)
   g.bead(p,5.1,5.3,6.6,m.bronze,7)
 }
}

function sash(g){
 g.bind('Hips',undefined,'Spine',(_,y)=>smoothstep(y,972,1081))
 function drape(a,t,d=0){
  const x=sin(a),z=cos(a)
  const y=905+132*t+19*x-15*z+4*cos(a*5)*sin(PI*t)
  const seam=cos(t*21+sin(3*a)+4*x)
  const ridge=sin(PI*t)*(6.2*seam+4.9*sin(a*2-t*35)+2.6*cos(t*83+7*x))
  return [x*(194-12*t+ridge+d),y,z*(158-15*t+ridge+d)]
 }
 g.grid(95,34,(_,j,u,t)=>[drape(TAU*u,t),[3,29].includes(j)?thread:j===5?earth:henna],true)
 for(let i=0;i<4;i++){
   const cord=t=>{
    const a=t*TAU,b=t*PI*47+i*PI/2
    return drape(a,.38+.177*sin(a*2+.612)+.026*cos(b),10+3*sin(b))
   }
   g.tube(row(206,cord),i===1?earth:i===2?selvage:thread,3.52,5)
 }
 // Short tails are tied back over the fold, clear of the rider's knees.
 const knot=drape(-.44,.242,14)
 for(let l of [0,1]){
  const ribbon=(t,u)=>{
    const a=-.39-.13*l+t*(.59-l*.98)+u*.37
    const p=drape(a,.206-.461*t,8+17*sin(PI*t)+9*sin(u*TAU+t*4.1)+l*8)
    p[1]+=18*sin(u*PI+2*t)+5*sin(t*8)
    return p
  }
  g.grid(25,31,(i,j,u,t)=>[ribbon(t,u),j===26||i===1||i===23?thread:l?earth:henna],false,true)
  for(let i=0;i<8;i++)g.tube(row(6,t=>{
   const [x,y,z]=ribbon(1,i/8)
   return [x+sin(t*3.61+i)*3,y-t*(13+7*sin(i*3)),z+5*t]
  }),selvage,1.2,4)
 }
 g.bead(knot,38,34,27,earth,16)
 for(let i=0;i<8;i++)g.tube(row(27,t=>{
   const a=t*TAU,k=i/7-.5
   return [knot[0]+32*cos(a)+k*18,knot[1]+52*k+12*sin(a),knot[2]+32*sin(a)-17*k]
 }),i===1?thread:henna,4.7,6)
}
function leg(g,s){
 const side=s<0?'R':'L'
 // Avoid folding the top of a thigh backwards into the abdomen as it
 // swings outward. Let the overlapping cupped seat cover the inner seam.
 g.bind('Thigh'+side,undefined,'Shin'+side,(_,y)=>1-smoothstep(y,412,549))
 function at(a,y,d=0){
  const [w,r,x,z]=thighs(y)
  const low=1-smoothstep(y,437,609)
  const b=13*sin(3*a+y*.023)+33*cos(a-3.4)+y
  const bag=cos(13*a+.021*y)+.61*sin(7*a-.0092*y)+.772*sin(19*a+.024*y)
  const bunch=sin(b*.097)+.884*sin(.18*b+cos(a*5))+1.71*cos(.074*b-.24)
  const f=(bag*(1-low)*4.32+2.73*low*bunch)*smoothstep(y,417,497)*(1-smoothstep(y,817,968))+d
  return [s*x+(w+f)*sin(a),y,z+cos(a)*(r+f)]
 }
 g.grid(51,58,(_,j,u,t)=>[at(TAU*u,378+t*607),linen,.904+.12*cos(t*28+sin(u*TAU))],true)
 g.bind('Shin'+side)
 g.grid(47,17,(_,j,u,t)=>{
    const a=TAU*u,y=390+t*58+6*sin(a*3)+6*cos(2*a)
    const h=9+6*sin(PI*t*3)+4*cos(3.58*t+3*a)
    return [at(a,y,h),j===3?earth:j===5?m.cord:fall]
 },true)
}
function sleeve(g,s){
 // Cut each sleeve on the bias from the neck to the elbow. Each section
 // carries two axes: the long diameter turns nearly ninety degrees as
 // the fabric leaves the shoulder. The underarm has much less slack.
 const id=s<0?'R':'L'
 const axis=pattern([
   [0,77,1294,2,126],[95,116,1298,7,123],[222,159,1294,33,116],
   [321,186,1288,55,95],[439,210,1263,76,59],[567,224,1231,87,24],
   [700,242,1183,87,5],[821,257,1136,75,0],[940,277,1079,61,0],[1000,284,1038,5,0]
 ])
 const oval=pattern([
   [0,87,-2],[95,112,-3],[222,113,-5],[321,104,-5],[439,102,-5],
   [567,98,1],[700,93,1],[821,76,-3],[940,59,-3],[1000,5,-3]
 ])
 const shoulder=(a,t,d=0)=>{
   const [x,y,w,h]=axis(t*1000),[r,z]=oval(t*1000)
   const A=sin(a),B=cos(a),q=1/Math.hypot(w,h)
   const b=sin(58*t+cos(a*2)+2*a)+.56*cos(112*t+sin(a*4))+1.71*sin(42*t+cos(a))
   const bunch=smoothstep(t,.18,.554)*(1-smoothstep(t,.744,.961))
   const seam=t-.14-.072*B*s-.031*sin(a*3)
   const f=d+2.24*b*bunch+2.78*sin(a*9+6*t)+1.9*cos(14*a+3.2*t)
     +3.7*exp(-seam*seam*1160)-1.7*exp(-((seam-.048)**2)*2089)
   return [s*x+(w+w*q*f)*A,y+s*(h+h*q*f)*A,z+(r+f)*B]
 }
 g.zone=32
 let raise=0
 g.bind('Chest',undefined,'UpperArm'+id,()=>raise)
 // Cloth moves with the shoulder first on the inside, past the axilla.
 // The upper back has a longer transition, anchoring it at the collar.
 g.grid(59,77,(_,j,u,t)=>{
   const a=TAU*u
   raise=smoothstep(t+.06*cos(a)-.092*s*sin(a),.112,.65)
   return [shoulder(a,t),muslin,.869+.086*sin(t*18+u*TAU)]
 },true,true)
 g.zone=0
 g.bind('UpperArm'+id)
 for(let j=0;j<2;j++){
   const roll=(a,t)=>shoulder(a,.682+j*.112+t*.135+.02*sin(3*a)+.027*cos(a),6+6*sin(t*PI)+4*cos(t*8+2.71*sin(4*a)))
   g.grid(51,17,(_,k,u,t)=>[roll(u*TAU,t),k===3?earth:k===5?thread:linen],true,true)
   for(const v of [.034,.91])g.tube(row(62,t=>roll(t*TAU,v)),v<.5?thread:earth,1.88,6)
 }
}
// The one continuous strip turns over the left shoulder and tucks beneath
// the waist sash twice. Lay out the cloth in its own coordinates before
// skinning, so the woven border follows the long folds around the turn.
const nila=pigment(0x354353),russet=pigment(0x893618),silk=pigment(0xcc9749)
function uttariya(g){
 const course=(t,u,d=0)=>{
   const k=2*u-1,h=min(t,1-t),front=t>.5
   const shade=sin(TAU*u*2.6+2.81*t)+.31*cos(TAU*u*4.881-4.12*t)
   const f=d+10.6+4.36*shade+1.26*sin(TAU*u*6.46+5.61*t)+1.34*cos(23*t+6*u)
     +2.4*exp(-Math.pow((abs(k)-.87)*14,2))
   const v=clamp((t-.261)/.478,0,1)
   // The table is sampled on the developed surface of the shoulder,
   // starting slightly below each armpit and passing over the collar.
   const R=v*(contour.length-1),C=u*(contour[0].length-1)
   const row=min(contour.length-2,floor(R)),col=min(contour[0].length-2,floor(C))
   const sample=r=>lerp(contour[r][col],contour[r][col+1],C-col)
   const r=lerp(sample(row),sample(row+1),R-row)+f
   const l=2*v-1,a=v*(PI+.64)-.32
   const x=-125-44*k+68*l*l+18*l*l*l,y=1242+sin(a)*r,z=-cos(a)*r
   if(h>=.261)return [x,y,z]
   const w=h/.261,q=smoothstep(w,.653,1)
   const width=torso(lerp(974-k*36,y,w))[0]
   const drift=lerp(137-39*k,x,w)-(front?12:51)*w*(1-w)
   const b=Math.asin(clamp(drift/(width+7),-.961,.961))
   const o=top(front?b:PI-b,lerp(974-k*36,y,w),lerp(-29,f,smoothstep(w,.068,.31)))
   return [lerp(o[0],x+(front?-161:-148)*(w-1),q),o[1],lerp(o[2],z,q)]
 }
 g.bind('Spine',undefined,'Chest',(_,y)=>smoothstep(y,1087,1231))
 const n=39,rows=177,first=g.frames.length
 g.grid(n,rows,(i,j,u,t)=>{
   const k=min(i,n-1-i)
   const c=k===2||k===6?silk:k===0?earth:k<6?russet:nila
   return [course(t,u),c,.93+.07*cos(4*t+31*u)]
 })
 // Values are metres across and along the unrolled textile.
 for(let j=0,a=first;j<rows;j++)for(let i=0;i<n;i++,a+=4){
   g.frames[a]=.125*i/(n-1)
   g.frames[a+1]=1.247*j/(rows-1)
   g.frames[a+3]=33
 }
 for(const u of [.002,.162,.838,.998]){
   g.tube(row(176,t=>course(t,u,1.29)),abs(u-.5)>.48?earth:silk,abs(u-.5)>.48?2.19:1.41,5)
 }
}
export function muslinRobe(g){
 coat(g)
 uttariya(g)
 sash(g)
 for(const s of [-1,1]){sleeve(g,s);leg(g,s)}
}
