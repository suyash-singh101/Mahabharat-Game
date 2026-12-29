// Cuirass pattern. Four rigid-looking bowed mirrors are laced together
// over a quilted body. Each piece carries its own engraved field, chased
// border, headed pins and turn-back into a dark lining. Dimensions in mm.
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,pow,abs,max,min,PI,exp}=Math
const {smoothstep,lerp}=T.MathUtils
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const rows=[
 [910,198,154,0],[1001,179,149,-4],[1061,174,143,-6],[1141,189,149,-5],
 [1210,209,159,-5],[1282,224,166,-5],[1327,227,162,-14],
 [1369,213,150,-20],[1417,179,121,-17],[1459,109,87,-7]
]
function body(a,y,w=0){
 let i=1
 while(i<rows.length-1&&rows[i][0]<y)i++
 const t=(y-rows[i-1][0])/(rows[i][0]-rows[i-1][0])
 const k=j=>{
   const x=rows[i-1][j],z=rows[i][j]
   const p=rows[max(0,i-2)][j],q=rows[min(rows.length-1,i+1)][j]
   return lerp(x,z,t*t*(3-2*t))+.5*t*(1-t)*((1-t)*(z-p)-t*(q-x))
 }
 return [(k(1)+w)*sin(a),y,(k(2)+w)*cos(a)+k(3)]
}
function mapField(g,start,n,h,zone,k=0){
 for(let y=0;y<h;y++)for(let x=0;x<n;x++){
  const i=4*(start+n*y+x)
  g.frames[i]=x/(n-1);g.frames[i+1]=y/(h-1)
  g.frames[i+2]=k;g.frames[i+3]=zone
 }
}
function girth(g,h){
 g.grid(108,57,(i,j,u,t)=>{
  const a=u*TAU,y=928+530*t
  const thread=sin(a*22-y*.052)*sin(a*22+y*.052)
  const r=-1.7+3.57*pow(abs(thread),.58)+3*sin(y*.07+a*5)
  return [body(a,y,r),t>.87?h.velvet:h.hide,.77+.24*abs(thread)]
 },true)
 // Six narrow articulated abdominal hoops let the torso shorten about
 // the waist, lapping downwards as the spine turns in a thrust.
 for(let k=0;k<4;k++){
  const y=979+51*k
  const section=[[-3,2,h.hide],[1,9,h.rim],[5,11,h.edge],[8,11,h.rim],
    [11,10,h.black],[15,10.3,h.iron],[22,11,h.iron],[41,9,h.metal],
    [48,9,h.rim],[51,9.4,h.edge],[53,8,h.iron],[57,6,h.black],[75,1,h.hide]]
  g.grid(91,section.length,(i,j,u)=>{
    const [v,r,c]=section[j],a=u*TAU
    return [body(a,y+v+13*sin(a)**2,r+.92*cos(a*9)),c,.8+.18*sin(v*PI/68)]
  },true)
  for(let i=0;i<36;i++){
   const a=(i+k%2*.5)*TAU/36
   g.bead(body(a,y+29+13*sin(a)**2,11),3.8,i%2?4:7,4,h.rim,8)
  }
  for(const d of [-1,1])g.tube(path(258,t=>{
    const a=t*TAU
    return [...body(a,y+28.4+13*sin(a)**2+d*10*cos(a*18),11),1.03]
  }),h.edge,1.1,5)
 }
}
function bib(g,h,index){
 const side=index%2===1
 const mid=PI*index*.5
 const size=side?.631:.872
 function at(u,t,w=0){
   const x=2*u-1,r=abs(x),turn=pow(r,14)
   const a=mid+x*(size-(side?.134:.207)*pow(t,5))
   const b=1137+11*cos(a*2)+23*turn-26*pow(1-r,2)
   const e=side?1304+26*cos(a*2)-17*turn:1384+22*r-28*turn
   const y=lerp(b,e,t)
   const relief=18.6+1.75*cos(a*5)+1.39*sin(a*7)+8*pow(1-r,3)*sin(t*PI)
   return body(a,y,relief+w)
 }
 const cols=side?25:49,lines=36,first=g.points.length/3
 g.grid(cols,lines,(i,j,u,t)=>{
   const margin=min(u,1-u,t,1-t)
   const weather=1.27*sin(u*7.61+t*9.2)+.63*cos(17*t+4*u)
   return [at(u,t,3.5*smoothstep(margin,0,.05)-1.5+weather),margin<.029?h.rim:h.metal,
     .79+.19*cos(u+1.264*t-.943)]
 })
 mapField(g,first,cols,lines,26,index)
 for(const s of [0,1]){
  for(const [gap,w,c,d] of [[.002,4.9,h.rim,.55],[.01,2.46,h.edge,3.67],
   [.02,1.23,h.rim,2.89],[.061,1.72,h.edge,2.29],[.078,.98,h.rim,2.41]]){
   const k=abs(s-gap)
   if(side&&gap>.065)continue
   g.tube(path(32,u=>[...at(u,k,d),w]),c,w,7)
   g.tube(path(25,t=>[...at(k,t,d),w]),c,w,7)
  }
  for(let j=0;j<2;j++){
    g.grid(37,5,(i,k,u,t)=>{
     const z=lerp(-16.5,.34,t)
     return [j===0?at(s,u,z):at(u,s,z),k===3?h.rim:h.black,.48+.5*t]
    },false,s===j)
  }
  const n=side?7:13
  for(let j=0;j<n;j++){
    const v=.045+j*.91/(n-1),p=abs(s-.039)
    g.bead(at(v,p,3),3.5,3.5,3.5,h.edge,7)
    if(!j||j===n-1)continue
    g.bead(at(p,v,3),3.3,3.3,3.3,h.edge,7)
  }
 }
 if(side)return
 // In relief over the middle of the engraved field. A hammered flower
 // replaces the flat stone and its unsealed hexagonal housing.
 const seal=(x,y,z=0)=>at(.5+x/419,.533+y/273,z)
 const boss=[[.1,26,h.iron],[11,23,h.iron],[15,18,h.edge],[18,17,h.rim],
   [24,10,h.black],[32,8,h.rim],[39,9,h.metal],[42,12,h.edge],[47,12,h.rim],[51,5,h.black],[52,1,h.iron]]
 const ray=(a,r,z)=>seal(r*cos(a),r*sin(a),z)
 g.grid(51,boss.length,(i,j,u)=>{
  const [r,z,c]=boss[j]
  return [ray(TAU*u,r,z),h.high&&j===0?m.garnet:c]
 },true,true)
 for(let k=0;k<12;k++){
   const a=k*TAU/12
   g.grid(9,10,(i,j,u,t)=>{
     const angle=a+(u-.5)*.485*sin(PI*t)
     const r=lerp(16,41,t),leaf=sin(PI*t)*sin(PI*u)
     return [ray(angle,r,16.4-6*t+8.7*leaf),i===4?h.edge:h.rim,.74+.28*leaf]
   },false,true)
   g.bead(ray(a,45,12),2.41,2.41,2.41,h.edge,7)
 }
 for(const s of [-1,1])for(const d of [-1,1]){
   for(const k of [0,1]){
    const rad=k?36:23
    g.tube(path(24,t=>{
     const r=rad*(1-.88*t)
     const a=t*5.4-1.18
     return [...seal(s*(87+r*cos(a)),d*(54+r*sin(a)),3.85),1.33-.65*t]
    }),h.edge,1.42,6)
   }
 }
}
function fastenings(g,h){
 for(const s of [-1,1])for(const d of [-1,1]){
   const a=d*(s>0?.91:PI-.91)
   for(const y of [1194,1257]){
    const at=(x,t,w)=>body(a+x,y+t+4.3*sin(7*x),23.1+w)
    g.grid(16,7,(i,j,u,t)=>{
      const x=u*.55-.275
      return [at(x,(t-.5)*31,2*sin(t*PI)+2*sin(u*PI)),j===0||j===6?h.hide:h.patent]
    })
    for(const e of [-1,1]){
      g.bead(at(e*.185,0,3),4.7,4.7,4.7,h.edge,8)
      g.tube(path(24,t=>[...at(t*.55-.275,11.09*e,3.31),.99]),h.lace,1,6)
    }
    g.tube(path(42,t=>{
     const u=cos(t*TAU),v=sin(t*TAU)
     return [...at(.096*u/(.28+.72*abs(u)),18.6*v/(.28+.72*abs(v)),8.7),3]
    }),h.rim,3,8)
    g.tube(path(10,t=>[...at((t-.5)*.221,0,9.6),2.45]),h.edge,2.45,7)
   }
 }
}
function collar(g,h){
 // The ends are tucked into the shoulder cups. Folds twist past one
 // another, the lower edge standing a little proud of the breastplate.
 const cord=(a,t,w=0)=>{
   const y=1369+67*t-33*cos(a+.42)+sin(a*2+.18)*11+4*cos(a*4+5*t)
   const near=body(a,y,30+4.8*cos(a*3-4*t)+w)
   const wrap=1.-smoothstep(t,.65,1.0)*.093
   return [near[0]*wrap,y,near[2]*wrap]
 }
 g.grid(95,28,(i,j,u,t)=>{
   const a=u*TAU
   const fold=2.48*sin(t*PI*7+2*sin(a*3))+.93*sin(t*32+a*4)
   return [cord(a,t,fold),j<=1||j>=26?h.velvet:h.silk,.882+.12*sin(fold)]
 },true)
 for(const side of [0,1]){
  for(const [v,w,m] of [[.0,2.21,h.rim],[.038,1.04,h.edge],[.069,.898,h.edge]]){
    const t=abs(side-v)
    g.tube(path(111,u=>[...cord(TAU*u,t,2.54),w]),m,w,7)
  }
 }
 const layers=[[1368,72],[1382,101],[1396,116],[1401,118],[1417,109],[1431,111],[1442,102],[1457,98],[1461,94],[1474,92],[1484,79],[1499,64],[1517,68]]
 g.grid(72,layers.length,(i,j,u)=>{
    const a=TAU*u,[y,w]=layers[j],fold=3.6*sin(3*a+y*.17)
    return [[w*sin(a),y+7*cos(a)+3*sin(5*a),(w+9+fold)*cos(a)+12],
      j>9?h.velvet:j===5?h.rim:h.lining,.78+.112*sin(12*a+y*.161)]
 },true)
}
// Use the same spine coordinates on a buckle, its fastening and the plate
// underneath. Let the waist slide earlier than the broad upper mirror.
function bind(g,first){
 const joints=['joPelvis1','JOBack1','JOBack2','JOBack3','JoHead1'].map(n=>g.joints.get(n))
 const heights=[946,1041,1155,1280,1575]
 for(let i=first;i<g.points.length/3;i++){
   const y=g.points[i*3+1]*1000
   let j=y>1448?3:y>1155?2:y>1041?1:0
   const q=smoothstep(y,j===3?1448:heights[j],heights[j+1])
   g.ids[i*4]=joints[j]
   g.ids[i*4+1]=joints[j+1]
   g.weights[i*4]=1-q;g.weights[i*4+1]=q
 }
}
export function cuirass(g,h){
 g.bind('JOBack3')
 const first=g.points.length/3
 girth(g,h)
 for(let i=0;i<4;i++)bib(g,h,i)
 fastenings(g,h)
 collar(g,h)
 bind(g,first)
}
