// Three forged spearheads sharing the original grip, slide and collision
// endpoints. Dimensions in mm. Fullers and edge bevels are cross-sections,
// so the silhouettes and highlights turn with the actual weapon.
import * as T from 'three'
import {frame,metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,PI,abs,pow,max,min}=Math
const {lerp,smoothstep}=T.MathUtils
const line=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const paint=(hex,steel=0,brass=0,cloth=0)=>({color:new T.Color(hex),mask:[steel,brass,cloth,0].map(q=>Math.round(255*q))})
const iron=paint(0x45515b,.94),deep=paint(0x27292a,.81),steel=paint(0x93a1a8,.99)
const silver=paint(0xdce2e3,.99),wire=paint(0xe6b562,0,.97)
const leather=paint(0x5d2a1e),grip=paint(0x321710),black=paint(0x231612),red=paint(0x8f2011,0,0,1)
const lacquer=paint(0x67241b),shaft=paint(0x854725)

function blade(g,rank,base){
 const captain=rank===2,guard=rank===1
 const height=1796-base
 // A diamond spine, a paired channel and a thin silver edge on each face.
 const levels=[
  [0,1.0,guard?silver:m.light],[.086,.948,steel],[.168,.487,iron],[.235,.35,deep],
  [.284,.362,deep],[.302,.435,wire],[.329,.461,wire],[.383,.45,iron],
  [.469,.434,steel],[.683,.311,steel],[.782,.257,iron],[.841,.231,steel],
  [.864,.218,silver],[.994,.013,silver],[1,.008,iron]
 ]
 const half=levels.length-1
 const width=t=>.26+(1.-t)*[16.9,14.5,23.5][rank]+[76,44,96][rank]*
   pow(max(0.,sin(PI*pow(t,.672))),[.994,1.42,.69][rank])*pow(1.-t,.919)
 const xAt=t=>(guard?-14:captain?5:0)*sin(t*PI)
 function at(u,t,sign,depth){
   const r=(guard?12:16)*(.043+pow(1.-t,.633))*(1.+.18*sin(PI*t))
   return [xAt(t)+u*width(t),base+height*t,sign*r*depth]
 }
 g.zone=21
 g.grid(4*half,42,(i,j,u,t)=>{
   const back=i>2*half,id=abs((i+half)%(2*half)-half)
   const k=half-id
   const [s,r,c]=levels[k]
   return [at((i<half||i>3*half?-1:1)*s,t,back?-1:1,r),c,
    (.757+.237*smoothstep(t,.02,.41))*(k===3?.43:1.)]
 },true)
 for(const sign of [-1,1]){
  for(const side of [-1,1]){
   const a=(u,t,h=.32)=>at(u*side,t,sign,h)
   if(captain||guard)g.tube(line(26,t=>[...a(.48+.161*sin(t*PI),.063+t*.67,.43),.41+.47*sin(t*PI)]),guard?m.silver:wire,1,5)
   // Sprays chased in gold extend from the langets into the groove.
   for(let row=0;row<3;row++){
    const top=.106+.086*row
    g.grid(4,11,(i,j,w,t)=>{
      const curl=.34+.372*sin(t*1.29)+.108*sin(t*PI)*(w-.5)
      return [a(curl,top+.096*t,.473-.129*sin(t*1.29)+.047*sin(PI*w)),captain?m.light:m.gold]
    },false,side===sign)
   }
   g.tube(line(22,t=>{
     const q=.037+.116*t
     const p=a(.18+.456*sin(PI*t*.86),q,.51)
     return [...p,1.16+1.64*sin(PI*t)]
   }),m.bronze,1,7)
  }
 }
 g.zone=0
 // A separate collar carries the granulated petals on both broad faces.
 for(const sign of [-1,1]){
  g.bead([0,base+41,sign*16],13.4,24,6.7,m.bronze,20)
  g.bead([0,base+41,sign*20],10.4,19.6,5.7,wire,18)
  g.bead([0,base+41,sign*22],7.1,13.2,5.3,captain?m.garnet:deep,16)
  for(let i=0;i<18;i++){
   const a=TAU*i/18
   g.bead([10.8*sin(a),base+41+19.06*cos(a),sign*21],1.43,1.94,1.41,wire,6)
  }
 }
}

function ferrule(g,rank,base){
 const gilded=rank===2,grey=rank===1
 const colour=gilded?m.bronze:grey?steel:iron
 const bands=[[-151,20,black],[-147,22,m.bronze],[-143,24,wire],[-138,22,iron],
  [-125,20,colour],[-90,19,colour],[-71,18,iron],[-52,17,deep],[-43,19,colour],
  [-36,22,wire],[-19,28,m.bronze],[-7,32,wire],[3,31,iron],[16,22,m.bronze],[32,15,deep]]
 g.zone=22
 g.loft(bands.map(([y,r,c])=>[base+y,r,r,c]),36,(p,a,k)=>{
  const t=sin(k*.21)
  p[0]+=1.51*cos(a*8)*t*sin(a);p[2]+=1.51*cos(a*8)*t*cos(a)
  return .98+.12*sin(12*a)
 })
 for(const [y,r] of [[-132,22.4],[-101,21],[-74,19.2],[-37,23],[-15,31],[1,32.6]]){
  g.loft([[-5,-2,deep],[-3,1,m.bronze],[0,2.5,grey?m.silver:m.light],[3,1.4,m.gold],[4,-2,m.shadow]].map(
    ([u,d,col])=>[base+y+u,r+d,r+d,col]),32)
 }
 for(let j=0;j<12;j++){
   const a=j/12*TAU
   g.bead([30.8*sin(a),base-8,30.8*cos(a)],3.1,3.7,3.1,gilded?m.garnet:m.gold,7)
   g.tube(line(10,t=>{
     const r=18+12*t
     return [r*sin(a),base-38+26*t,r*cos(a),1.24+1.19*sin(t*PI)]
   }),m.gold,1.6,6)
 }
 g.zone=0
}
function bound(g,start,end,n,r,tone,edge){
 const core=tone===grip?leather:tone
 g.loft([[start,r-3,r-3,black],[start+4,r+.1,r+.1,core],[end-3,r+.1,r+.1,core],[end,r-3,r-3,black]],24)
 const step=(end-start)/n
 const bands=[[-.51,-.37,black],[-.45,.46,tone],[-.32,.92,core],[.36,.79,core],[.446,.47,tone],[.51,-.46,edge]]
 g.grid(n*16+1,bands.length,(i,j,t)=>{
   const [h,depth,m]=bands[j]
   const a=t*n*TAU,d=r+depth+.25*sin(a*.37)+.23*cos(a*.165)
   return [[sin(a)*d,lerp(start,end,t)+h*step,cos(a)*d],m,.889+.117*cos(j+2.9)]
 })
 for(const y of [start-6,end+6]){
   g.loft([[-8,-4,black],[-5,1.2,m.bronze],[-3,2,m.gold],[1,2.18,edge],[5,1,m.gold],[7,-3,m.shadow]].map(
     ([u,k,c])=>[y+u,r+k,r+k,c]),28)
 }
}
export function sang(g,pole){
 const rank=g.rank,high=rank===2
 const base=[1371,1316,1380][rank]
 // The whole sculpt occupies the grip's local +Y, including the counterweight.
 g.bind('HandR',frame(0,0,0,0,[.326,-.34,.654][rank],0))
 g.zone=20
 const wood=rank===1?leather:high?lacquer:shaft
 g.loft([[-1016,13],[-980,17],[-865,16.6],[-374,17],[-130,17.6],[527,17.8],[869,17.1],[base-151,17.8],[base-108,17.3]].map(
    ([h,r])=>[h,r,r,wood]),26)
 g.zone=0
 g.loft([[-1078,1,1,iron],[-1062,9,9,silver],[-1022,15,15,iron],[-1003,21,21,m.bronze],
  [-999,22,22,m.gold],[-987,19,19,deep],[-949,19,19,iron],[-941,20,20,m.light],[-936,18,18,m.bronze],[-928,16,16,deep]],28)
 for(let j=0;j<8;j++){
   const a=j*TAU/8
   g.bead([19*sin(a),-972,19*cos(a)],2.21,5.3,2.21,wire,7)
 }
 bound(g,-414,806,67,19.3,grip,m.bronze)
 bound(g,base-213,base-151,6,20.5,high?m.saffron:red,m.cord)
 for(const h of [-836,946,977,1001]){
   const r=18.4
   g.loft([[h-5,r-1,r-1,deep],[h-3,r,r,m.bronze],[h+2,r+.3,r+.3,wire],[h+4,r-1,r-1,deep]],22)
 }
 ferrule(g,rank,base)
 blade(g,rank,base)
 for(const o of [...pole.children])if(o.isMesh&&/^Lance[_ ]/.test(o.name))o.removeFromParent()
 pole.userData.bound=true
 return base-186
}
