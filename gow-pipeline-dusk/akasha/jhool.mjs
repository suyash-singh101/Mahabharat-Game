// Quilted saddlecloth, breast girths and a curtain of riveted plates.
// Dimensions in mm. The hidden side of the old blanket is pulled inside
// this envelope, leaving room for the cotton lining to swing on the gait.
import {metals as m,TAU} from '../champions-forge.mjs'
import * as T from 'three'

const {sin,cos,PI,abs,pow,max}=Math
const {smoothstep,lerp}=T.MathUtils
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const custom=(hex,mask)=>({color:new T.Color(hex),mask})
const lace=custom(0xeaac62,[0,92,181,0])
const hose=custom(0x321d20,[0,0,0,0])
const mail=custom(0x655c56,[234,0,0,0])
const rim=custom(0x785138,[0,191,0,0])

// Map the loom from the croup to the withers. Downward pleats converge
// beneath the saddle tree. The free edge lifts over the shoulder.
const hem=u=>1257+222*pow(abs(2*u-1),1.6)+148*smoothstep(u,.745,1)+27*sin(PI*u*5.6+.8)+11*sin(57*u)
export function flankForm(h,z){
 const back=smoothstep(-z,1150,1870)
 const front=smoothstep(z,351,1094)
 const round=pow(max(0,(h-2173)*.00084),1.6)
 return 1041+50*smoothstep(2140-h,0,748)-329*round-164*back-145*front
}
function point(s,u,t,d=0){
 const h=lerp(hem(u),3268,t)
 const rho=1-smoothstep(t,.57,1)
 const a=(u+.019*sin(u*TAU*2.5+1.3)+.012*t+.008*cos(5*u+t*4))*TAU
 const z=lerp(-1833+400*t**3,933-165*t**2,u)-59*rho*sin(2.31+u*4.32)
 const cotton=1-.811*smoothstep(t,.124,.238)
 const drape=cotton*(sin(a*12+.6)+.46*cos(24*a)+.16*sin(a*38))+1.32*sin(a*3-.871)
 const x=flankForm(h,z)+d+14.8*drape*rho+4*cotton*sin(19*a+t*6)-23*rho*sin(6*u)
 return [s*x,h,z]
}

function bindSide(g,s){
 g.bind('Thorax',undefined,s<0?'ClothR':'ClothL',(_,h)=>1-smoothstep(h,1938,2860))
}
function bell(g,s,u,thread,full){
 const [x,y,z]=point(s,u,0,11)
 const length=94+22*sin(57*u)
 const top=y-length
 for(const sign of [-1,1]){
  const first=point(s,u+.013*sign,.014,18)
  g.tube([first,[x+s*11,y-23,z+17*sign],[x,top+34,z]],m.bronze,full?4.1:6,4)
 }
 g.bead([x,top+41,z],10.6,23,11,thread,6)
 g.loft([[-28,29,m.light],[-23,30,m.bronze],[-15,23,m.bronze],[-3,23,m.gold],
   [4,26,m.bronze],[11,22,m.bronze],[18,18,m.gold],[21,10,m.bronze],[30,9,m.gold]]
   .map(([h,r,c])=>[h+top,r,r,c,1,x,z]),full?12:6)
 g.bead([x,top-23,z],13,18,13,m.shadow,5)
 if(full)for(let i=0;i<4;i++){
  const a=i*TAU*.25
  g.bead([x+23*sin(a),top-4,z+23*cos(a)],4,4.4,4,m.light,5)
 }
}
function fringe(g,s,cloth,full){
 const N=full?99:49
 for(let n=0;n<N;n++){
   const u=(n+.5)/N
   const [x,y,z]=point(s,u,.001,3)
   const len=62+9*sin(n*1.41)+11*cos(n*3.12)+8*sin(n*.642)
   const thread=n%5===2?m.cord:n%3===2?m.wine:cloth
   g.tube([[x,y+8,z,5],[x+s*4,y-17,z,6,6,m.bronze],
           [x+s*2,y-25,z,8,8,thread],[x+s*7,y-len,z-6,11,9,thread],
           [x+s*7,y-len-4,z-7,.4,.4,thread,.53]],thread,6,full?6:4)
 }
 for(let j=0;j<9;j++)bell(g,s,.043+j*.114,cloth,full)
}
function girths(g,s,full){
 g.zone=7
 for(const off of [.255,.742]){
  // Raised dark backing with two stitched edges. Centre line follows a
  // diagonal from the seat to the body strap under the chest.
  const sign=off>.5?1:-1
  const p=(u,t,d=0)=>point(s,off+sign*(t-.59)*.168+u*.0245+.017*sin(t*4.85),t,d+21)
  g.grid(9,35,(_,j,u,t)=>[p(2*u-1,t,5*sin(u*PI)),hose,.76+.18*sin(u*PI)],false,s>0)
  for(const k of [-1,1]){
    g.tube(row(36,t=>p(k,t)),m.shadow,8,6)
    g.tube(row(38,t=>p(k*.758,t,5)),lace,2.8,5)
  }
  for(let j=0;j<12;j++)for(const k of [-1,1])g.bead(p(.462*k,.034+.0855*j,7),7,9,9,m.bronze,full?7:5)
  for(const t of [.162,.734]){
   for(let k of [-1,1])g.tube([p(k,t-.041,16),p(k*1.14,t-.023,16),p(k*1.14,t+.032,16),p(k,t+.051,16)],m.gold,11,7)
   for(const k of [-.041,.004,.051])g.tube([p(-1,t+k,16),p(0,t+k,22),p(1,t+k,16)],m.bronze,12,8)
   g.tube([p(-.06,t+.005,27),p(.1,t-.041,38),p(.116,t-.054,16)],m.gold,8,5)
  }
  // Leather returns around the belly. Follow the thigh only at the end.
  g.bind('Thorax',undefined,'Upper'+(off>.5?'Fore':'Hind')+(s<0?'R':'L'),(_,y)=>.55*(1-smoothstep(y,1177,1652)))
  const [x,h,z]=p(0,0)
  const r=new T.CatmullRomCurve3([[x,h+51,z],[x,h,z],[x*.836,h-53,z],[x*.42,1192,z-sign*161],[0,1164,z-sign*204]].map(k=>new T.Vector3(...k)))
  const strap=(u,t)=>r.getPoint(t).add(new T.Vector3(0,-7*sin(PI*u),127*(u-.5))).toArray()
  g.grid(5,17,(_,j,u,t)=>[strap(u,t),m.leather],false,s<0)
  for(const k of [0,1])g.tube(row(16,t=>strap(k,t)),m.shadow,6)
  bindSide(g,s)
 }
}
// Convex steel plates held in rows by an interlinked mail shirt. Edge
// bevels and the rivets are geometry so grazing light can catch them.
function brigandine(g,s,full,gilt){
 const nx=18,ny=6
 const corner=(u,t)=>[.027+.94*u,.209+.681*t+.013*cos(u*12*PI)*(1-t)]
 const base=(u,t,d)=>point(s,...corner(u,t),d)
 g.zone=6
 g.grid(full?141:72,38,(i,j,u,t)=>[base(u,t,57),mail,.561+.23*t],false,s>0)
 g.zone=0
 for(const side of [0,1]){
   g.tube(row(53,t=>base(side,t,67)),m.shadow,13)
   g.tube(row(96,u=>base(u,side,67)),m.bronze,16)
   g.tube(row(96,u=>base(u,side,81)),m.gold,5.3)
 }
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const central=i>6&&i<11&&j>0&&j<5
  const edge=i===0||j===0||i===nx-1||j===ny-1
  const luster=.826+.17*Math.sin(i*76.127+j*21.61)+.166*(j/ny)
  const coat=central?gilt:edge?m.bronze:m.steel
  const width=.433-.058*((i+j)%2)
  const wrap=(u,t,z=0)=>base((i+.5+u*width)/nx,(j+.5+t*.448)/ny,95+z-7*t*t-9*u*u+5.4*t)
  const e=full?5:4
  g.zone=central?4:5
  const start=g.points.length/3
  const fractions=full?[-1,-.86,0,.86,1]:[-1,-.76,.76,1]
  g.grid(e,e,(a,b)=>{
    const u=fractions[a],v=fractions[b]
    const c=abs(u)+abs(v)===2
    const edge=abs(u)===1||abs(v)===1
    const top=wrap(c?.83*u:u,c?.865*v:v,edge?-7:1)
    return [top,edge?m.iron:coat,edge?.568:luster]
  },false,s>0)
  for(let v=0;v<e;v++)for(let a=0;a<e;a++){
   const k=4*(start+v*e+a)
   g.frames[k]=fractions[a];g.frames[k+1]=fractions[v];g.frames[k+2]=i*13+j
  }
  g.zone=0
  if(full){
    const border=[]
    for(let j=0;j<4;j++)for(let k=0;k<e-1;k++){
      const t=fractions[k]
      const [a,b]=[[t,-1],[1,t],[-t,1],[-1,-t]][j]
      border.push(abs(a)+abs(b)===2?[a*.83,b*.865]:[a,b])
    }
    g.grid(border.length,3,(k,j)=>{
      const [u,t]=border[k]
      return [wrap(u,t,[-7,-12,-37][j]),j===0?m.iron:j===1?coat:m.shadow,[.48,.71,.25][j]]
    },true,s<0)
  }
  if(full||edge||central){
   for(const d of [-1,1])g.bead(wrap(.61*d,.67,4),5.8,6.6,6.6,(i+j)%2?m.gold:m.bronze,5)
  }
 }
}
export function jhool(g,variant,full){
 const cloth=variant?m.wine:m.indigo,gilt=variant?m.enamel:m.garnet
 for(const s of [-1,1]){
  bindSide(g,s)
  g.zone=1
  const cols=full?145:75
  const rows=full?58:24
  const start=g.points.length/3
  g.grid(cols,rows,(i,j,u,t)=>{
   const dye=j===0||i===0||i===cols-1?m.cord:cloth
   return [point(s,u,t),dye,.79+.13*cos(37*u)+.067*sin(73*u)]
  },false,s>0)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=4*(start+j*cols+i)
    g.frames[k]=i/(cols-1)
    g.frames[k+1]=j/(rows-1)
  }
  g.zone=0
  for(const [t,c,r] of [[0,m.shadow,18],[.006,m.gold,5],[.025,lace,5],[.109,lace,6],[.127,rim,15],[.128,m.gold,5],[.915,m.cord,9],[1,rim,18]]){
   g.tube(row(cols-1,u=>point(s,u,t,c===m.gold?14:5)),c,r)
  }
  for(const side of [0,1]){
   g.tube(row(47,t=>point(s,side,t)),m.bronze,17,7)
   g.tube(row(47,t=>point(s,side,t,16)),m.cord,7,6)
  }
  fringe(g,s,cloth,full)
  girths(g,s,full)
  brigandine(g,s,full,gilt)
  g.zone=0
 }
 // Cloth turning over the back of the croup. Pull only the outer edges
 // around the hanging side panels. The loose centre clears the tail.
 const behind=(u,t,z=0)=>{
  const w=2*u-1,[x,y,edge]=point(1,0,t)
  return [w*x,y+71*cos(w*1.57)*(1-t),edge-45*cos(PI*w*.5)-89*(1-w*w)-22*sin(35*w)*sin(PI*u)+z]
 }
 g.bind('Thorax')
 g.zone=1
 const start=g.points.length/3
 g.grid(65,36,(_,j,u,t)=>[behind(u,t),cloth,.748+.091*cos(u*48)],false,true)
 for(let j=0;j<36;j++)for(let i=0;i<65;i++){
  const k=4*(start+j*65+i)
  g.frames[k]=i/64;g.frames[k+1]=j/35
 }
 g.zone=0
 for(let t of [0,.121,.155,.73,.868,1])g.tube(row(64,u=>behind(u,t,-5)),t===.155?m.gold:m.cord,t===.155?12:9)
 for(let i=0;i<15;i++){
  const u=.04+.92*i/14
  g.tube(row(18,t=>behind(u,.163+.683*t,-7)),m.shadow,14)
  for(const t of [.23,.51,.765])g.bead(behind(u,t,-18),16,20,11,m.gold,7)
 }
}
