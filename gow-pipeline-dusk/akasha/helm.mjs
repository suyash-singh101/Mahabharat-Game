// The original brow ring establishes the two offsets of the fitted heads.
// Same head joint throughout, including the liner, articulated lames,
// embossed cheek flaps and the hinged nose bar. Units are millimetres.
import {metals as m,TAU} from '../champions-forge.mjs'
const {cos,sin,PI,pow,abs,sqrt,exp}=Math
const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const flower=(g,x,y,z,r,coat)=>{
 for(let k=0;k<8;k++){
  const a=TAU*k/8
  g.bead([x+r*.63*sin(a),y+r*.63*cos(a),z],.28*r,.32*r,.24*r,coat,6)
 }
 g.bead([x,y,z+.2*r],.49*r,.49*r,.37*r,m.gold)
 g.bead([x,y,z+.5*r],.29*r,.29*r,.14*r,m.garnet,12)
}

function cheek(g,s,plate,edge){
 // A bent plate that follows the hollow of the cheek. The opening is cut
 // away around the temples, with a leather welt under the rolled lip.
 function point(u,t,lift=0){
  const front=pow(u,3)
  const relief=sin(u*PI)
  const z=-19+99*u+front*(18*exp(-((t-.24)**2)*18)-7*sin(t*6.2))
  const y=t*154-88+(1-t)*(51*(1-u)**2+23*front+9*cos(u*4.2))
  const x=81+18*t+11*relief-16*front-7*cos(t*PI)+3.8*sin(u*PI*5)*relief
  return [s*(x+lift*.86),y,z+lift*u*.49]
 }
 for(const side of [0,-9]){
  g.grid(24,22,(i,j,u,t)=>{
   const mat=side?m.leather:i<=2||i>=21||j<=2?edge:i===3||i===20||j===3?m.shadow:plate
   return [point(u,t,side),mat,.79+.18*sin(PI*t)+.092*cos(31*u)]
  },false,(s>0)!==!!side)
 }
 const boundary=[...path(19,t=>point(0,1-t)),...path(20,u=>point(u,0)).slice(1),...path(20,t=>point(1,t)).slice(1)]
 g.tube(boundary.map(p=>[...p,4.38]),m.bronze,4,8)
 for(const u of [.08,.9])g.tube(path(19,t=>[...point(u,t,1.9),1.25]),m.light,1.25,6)
 for(const j of [0,1]){
  const v=j?1:-1
  g.tube(path(24,t=>{
   const u=.50+.29*v*sin(t*2*PI)*(1-.5*t)
   return [...point(u,.116+.722*t,2.1),.42+sin(PI*t)*1.38]
  }),edge,.82,5)
 }
 for(let k=0;k<7;k++)g.bead(point(.89,.099+.123*k,2.5),2.48,2.64,2.48,m.light,7)
 const [x,y,z]=point(.5,.77,2)
 // Round hinge with eight radial fasteners.
 for(const [h,r,c] of [[0,19,m.shadow],[3,17,m.gold],[5,13,plate],[7,7,m.light],[10,4,m.garnet]]){
  g.tube([[x+s*(h-1),y,z,r,r],[x+s*(h+3),y,z,r,r],[x+s*(h+4),y,z,r*.9,r*.9]],c,r,24)
 }
 for(let j=0;j<8;j++){
  const a=j*TAU/8
  g.bead([x+s*10,y+10.4*cos(a),z+10.4*sin(a)],1.65,1.68,1.63,edge,6)
 }
}

function coif(g){
 // The binding inside a helmet is broad enough to remain under its lower
 // course as the wearer turns. It sinks into the scarf in a crouch.
 const rows=[
  [-164,96,90,m.shadow],[-147,105,94,m.wine],[-142,108,95,m.silk],
  [-137,107,93,m.bronze],[-129,100,89,m.wine],[-124,106,98,m.wine],
  [-107,110,103,m.silk],[-104,108,99,m.shadow],[-98,108,102,m.wine],
  [-83,102,100,m.wine],[-79,102,98,m.shadow],[-61,102,99,m.wine],
  [-47,96,93,m.wine],[-28,91,90,m.leather],[2,91,82,m.leather]
 ]
 g.loft(rows.map(([y,x,z,c])=>[y,x,z,c,.82,0,-17]),72,(p,a,j)=>{
  const fold=sin(a*4+j*.27)
  p[1]+=7*sin(a)+3*fold+5*cos(2*a)
  p[2]-=14*cos(a)
  return .81+.1*fold-.15*cos(a*17)
 })
 for(let j=0;j<41;j++){
  const a=TAU*(j+.5)/41
  if(cos(a)>.15)continue
  const z=-17+91*cos(a)
  const h=-104+7*sin(a)+5*cos(a*2)+4*cos(a*11)
  g.tube([[109*sin(a),h,z,1.85],[111*sin(a+.074),h+5,z-2,1.84]],m.gold,1.85,6)
 }
}

function lappets(g,plate){
 // Rear rolling courses are carried by a quilted coif.
 g.loft([[-85,52,71,m.shadow,.65,0,-11],[-49,92,88,m.ash,.7,0,-13],
  [24,98,98,m.ash,.84,0,-12],[79,99,96,m.leather,1,0,-12]],40)
 for(let row=0;row<5;row++){
  const depth=5-row
  const y0=41-22*row
  function at(u,t,h=0){
   const a=PI+(u-.5)*3.44
   const y=y0+34*t+5*sin(a*13)+15*cos(a)
   const x=(98+1.7*depth-3.7*t+h)*sin(a)
   const z=(106+2.9*depth-4.4*t+h)*cos(a)-9
   return [x,y,z]
  }
  g.grid(109,6,(i,j,u,t)=>[at(u,t),j===0?m.gold:j===1?m.bronze:plate,1.11-.36*t],false)
  g.tube(path(89,u=>[...at(u,0,.4),1.5]),m.gold,1.5,4)
  for(let j=0;j<15;j++)g.bead(at((j+.5)/15,.34,2),2.7,2.7,2.7,m.gold,5)
 }
}

export function fittedHelm(g,heavy){
 const lord=g.rank===2
 const plate=heavy?m.black:m.blue,edge=heavy?m.steel:m.gold
 coif(g)
 lappets(g,plate)
 for(const side of [-1,1])cheek(g,side,plate,edge)
 // Liner compressed between the cap and brow. Higher over the sockets.
 const lift=(a)=>11*exp(-((abs(sin(a))-.325)**2)*27)*Math.max(0,cos(a))
 g.loft([[40,77,96,m.leather],[44,92,115,m.leather],[49,106,120,m.shadow],
  [54,112,127,m.leather],[68,111,129,m.shadow],[86,82,101,m.ash]],72,(p,a,j)=>{
   p[1]+=(1-j/6)*lift(a)
   return .67-.13*cos(a*48)
 })
 g.zone=19
 g.loft([[51,108,125,m.shadow],[54,110,128,m.gold],[58,111,129,m.light],
   [61,111,129,m.bronze],[64,112,130,plate],[81,114,131,plate],[100,112,129,plate],
   [103,112,129,edge],[109,111,128,m.gold],[112,108,127,m.shadow]],96,(p,a,j)=>{
    p[1]+=lift(a)*(1-j/10)
    return .93+.065*cos(32*a)
   })
 g.zone=0
 const shoulder=heavy?155:185
 const curve=(t)=>[110-15*t-56*t*t,127-15*t-67*t*t]
 function dome(u,t,extra=0){
  const a=u*TAU
  const [x,z]=curve(t)
  const ridge=cos(16*a)*3.7*sin((1-t)*2.72)
  return [(x+ridge+extra)*sin(a),103+(shoulder-103)*t,(z+ridge+extra)*cos(a)]
 }
 g.grid(144,20,(i,j,u,t)=>[dome(u,t),j<3?m.bronze:plate,.72+.29*cos(16*u*TAU)],true)
 for(let j=0;j<16;j++){
  g.tube(path(13,t=>[...dome(j/16,t,1.35),2.55-.96*t]),edge,2,7)
  for(const s of [-1,1]){
   g.tube(path(14,t=>[...dome((j+.5+s*.324*sin(PI*t)*(.96-.25*t))/16,.19+t*.674,1.35),.77]),m.gold,.8,4)
  }
  g.bead(dome((j+.5)/16,.38,2.7),2.97,4.4,3.12,m.light,6)
 }
 for(const [h,x,z,r] of [[58,112,130,2.38],[64,113,131,1.35],[100,113,131,1.88],[107,113,130,2.1]]){
  g.tube(path(96,u=>{
   const a=u*TAU
   return [x*sin(a),h+(h<70?.69:.05)*lift(a),z*cos(a),r]
  }),h===64?m.bronze:m.light,r,6)
 }
 for(let i=0;i<32;i++){
  const a=(i+.5)*TAU/32
  g.bead([114*sin(a),84+lift(a)*.32,132*cos(a)],3.35,3.38,3.18,i%2?m.light:m.gold,7)
 }
 // Hinged nasal with a raised rib, mounting leaf and a cabochon.
 g.tube([[0,8,147,2,2],[0,16,148,7,3,m.gold],[0,26,146,6,5,plate],
  [0,55,138,8,5,m.bronze],[0,66,134,13,6,m.gold],[0,81,133,17,7,m.gold],
  [0,110,130,10,5,m.bronze],[0,137,108,1,1,m.light]],m.gold,4,14)
 g.tube([[0,9,149,1],[0,19,151,2.27],[0,48,145,1.55],[0,64,141,2.03]],m.light,1.2,5)
 for(const s of [-1,1]){
  const inset=path(30,t=>{
   const a=.481*t*PI
   return [s*(4+23*sin(PI*2*t)*(.72-.35*t)+11*sin(a)),57+63*t,135.-.29*t*20.,.32+2.46*sin(PI*t)]
  })
  g.tube(inset,m.light,1.82,6)
 }
 const jewel=lord?m.garnet:heavy?m.steel:m.teal
 for(const [r,z,h,c] of [[24,133,2.51,m.bronze],[21,136,1.94,m.gold],[17,140,1.81,m.light],[13,142,1.97,m.gold]]){
  g.tube(path(48,t=>{
   const a=TAU*t
   return [(1.-.21*cos(a))*r*sin(a),87+1.38*r*cos(a),z,h]
  }),c,h,7)
 }
 g.bead([0,87,141],13.7,18.1,6.68,jewel,16)
 for(const s of [-1,1])flower(g,s*28,83,130,6.3,m.light)
 if(lord){
  // Inlaid swept leaf wings are reserved for the last man in the line.
  for(const s of [-1,1])for(let j=0;j<3;j++){
   const a=j*19.
   const wing=[[s*(97-a*.14),81,24+a,12,7],[s*(121-a*.11),106,9+a,11,6,m.gold],
    [s*(142-a*.19),153-a*.49,-41+a,9,4,plate],[s*(150-a*.24),197-a,-81+a,1,1,m.light]]
   g.tube(wing,m.gold,5,12)
   g.tube(wing.map(([x,y,z])=>[x+6*s,y,z+2,1.6]),m.light,1.6,6)
  }
 }
}
