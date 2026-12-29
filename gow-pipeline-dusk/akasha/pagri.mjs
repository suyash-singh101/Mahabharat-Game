// Wind the narrow folded end across the forehead, then cross the broader
// passes above the ear. The rear knot falls over the nape onto the collar.
import {metals as m,TAU} from '../champions-forge.mjs'
import * as T from 'three'
const {sin,cos,PI,abs,pow}=Math
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const fabric=hex=>({color:new T.Color(hex),mask:[0,0,255,0]})
const warm=fabric(0xe3b987),light=fabric(0xecc993),silk=fabric(0xf3dbac)
const orange=fabric(0xaa3516),cord=fabric(0xb87541)
const hair={color:new T.Color(0x251818),mask:[0,0,0,0]}
export function pagri(g){
 // Gather the nape into the knot and keep it under the folded edge.
 g.bind('Head')
 const tress={color:new T.Color(0x3b2c26),mask:[0,0,0,0]}
 const nape=(u,t,f=0)=>{
   const x=2*u-1
   const a=(1.23-.114*t)*x
   return [sin(a)*(77-8*t)+3*sin(5*t+3*x),
     1605-(111-22*x*x)*t+3*sin(x*12+t*3),
     -19-(87-24*t)*cos(a)-f+2*sin(x*13+t*4)]
 }
 g.grid(42,22,(_,j,u,t)=>[nape(u,t,-3-t*t*t*16),hair],false)
 for(let k=0;k<86;k++){
   const u=k/85
   g.tube(row(10,t=>{
     const p=t*(.937+.105*cos(k*27.1)+.064*sin(k*1.7))
     const point=nape(u+.019*sin(p*6+2*u)+.004*cos(p*13+k*37),p,1.06*cos(k*41.1)+.68*sin(6*t+8*u))
     return [...point,(1.-.97*pow(t,2))*2.3]
   }),k%7?tress:hair,1,4)
 }
 // Form the entire coil in a single sheet. Each turned edge advances
 // monotonically in the section, even where the winding reverses bias
 // at the temple. The last pleat gathers inward over the crown.
 const n=11,steps=12
 const positions=[0,.033,.063,.144,.193,.307,.349,.482,.55,.69,.769,1]
 function envelope(a,t,d=0) {
   const x=sin(a),z=cos(a),u=sin(T.MathUtils.clamp(t,0,1)*PI*.5)
   const low=1594+32*z+4*x-6*cos(2*a+.71)
   const r=pow(Math.max(0,1-pow(u,4.15)),.471)
   const rolling=(.56*cos(11*a+8*t)+1.84*sin(6*a-5*t)+.85*cos(15*a-6*t))*r
   const lift=sin(a+1.11)+.25*sin(3*a+2.61)
   const y=low+(1761-low)*u+12*lift*t*r+rolling*.58
   const width=(1+.095*sin(PI*u*.97))*r
   return [x*(108*width+rolling+d*r)-9*u,y+d*u**3,z*(129*width+rolling+d*r)-3-8*u]
 }
 function course(a,f,d=0){
   const i=Math.min(n-1,Math.floor(f))
   const t=f-i
   const y=positions[i]+(positions[i+1]-positions[i])*t
   const sweep=sin(a-.38)+.11*cos(2*a-.09)
   const spin=.638*y*(1-y)*sweep+.017*sin(PI*y*2)*cos(a*2+y)
   const warp=.0058*sin(PI*f/n)*sin(a*5.+.785*f)
   const v=T.MathUtils.clamp(y+spin+warp,.058*y,1.)
   const roll=.89+.579*cos(3*a-i*1.13)
   const turn=1.31*sin(PI*t)+1.51*sin(2*PI*t-.4)-2.16*pow(.5+.5*cos(TAU*t),6)
   const fold=1.17*cos(9*a+f*.51)+.67*sin(14*a+3*f)*cos(PI*t)
   return envelope(a,v,d+(fold+roll*turn)*(1.-T.MathUtils.smoothstep(f,n-1,n)))
 }
 g.grid(129,n*steps+1,(i,j,u,t)=>{
   const f=t*n
   const patina=1-.34*pow(.5+.5*cos(TAU*f),3)+.043*sin(16*u+f)
   const c=j<2?orange:j<4?cord:j===5?m.cord:j===6?silk:f<1?warm:j<26?light:warm
   return [course(TAU*u,f),c,patina]
 },true)
 g.grid(129,6,(_,j,u,t)=>{
   const [x,y,z]=course(TAU*u,0)
   return [[x*(1-.36*t),y-3.8*sin(PI*t)+5*t,z*(1-.34*t)],j===1?cord:orange,.79-.49*t]
 },true,true)
 // Pull the final diagonal end over the pleats, then tuck it behind
 // the opposite ear. Vary the pressure and width across the forehead.
 const lap=(a,s,l,d=0)=>{
   const tuck=T.MathUtils.smoothstep(cos(a),-.82,-.38)
   const wrap=1.-T.MathUtils.smoothstep(cos(a),-.98,-.58)
   const f=.34+l*.060+.114*s-.12*sin(a+.23)-.067*cos(a)
   const v=f+.014*cos(3*a)+.022*sin(a*2+.4+l*.26)
   const press=sin(PI*s)*(.93+cos(4*a)*.23)
   return envelope(a,v,6.7+l*1.87+press*3.67+d-(1.-tuck)*22+sin(TAU*s*2+cos(3*a))*.73+2.3*wrap)
 }
 for(let l=0;l<3;l++){
   g.grid(119,20,(_,j,u,t)=>[lap(u*TAU,t,l),l===2&&j===17?cord:l%2?warm:light,.74+.234*sin(t*PI)],true)
   g.tube(row(120,t=>lap(t*TAU,0,l)),l===1?silk:warm,1.6,6)
   for(let t of [0,1])g.grid(119,5,(_,j,u,z)=>[lap(u*TAU,t,l,-8*z),warm,.72-.34*z],true,!t)
 }
 g.bind('Head',undefined,'Chest',(_,y)=>1.-T.MathUtils.smoothstep(y,1457,1604))
 const tail=(t,u)=>{
   const x=2*u-1
   const fold=sin(x*8+t*2.5)+.39*cos(x*16-t*4.1)
   return [-51+(27+12*t)*x-24*t,1629-t*234+7*cos(6*x+t),-107-28*t+5.5*fold+12*sin(4.3*t)+7*t*t*x-58*pow(t,3)]
 }
 g.grid(24,31,(i,j,u,t)=>[tail(t,u),i===2||i===21||j===26?orange:silk],false,true)
 for(let j=0;j<11;j++)g.tube(row(9,t=>{
  const [x,y,z]=tail(1,j/10)
  return [x-3*sin(j+3*t),y-(11+6*cos(3*j))*t,z-t*3]
 }),j%3?silk:cord,1.4,5)
 g.bind('Head')
 // A small brass rosette holds the transverse fold over the temple.
 const [x,y,z]=lap(.746,.15,2,3)
 g.bead([x,y,z],14.1,14.1,14.1,m.bronze,13)
 g.bead([x+8,y,z+8],6.6,6.6,6.6,m.garnet,11)
 for(let j=0;j<9;j++){
   const a=TAU*j/9
   g.bead([x+6+6.7*sin(a),y+10*cos(a),z+6-6.7*sin(a)],2.64,2.61,2.41,m.gold,6)
 }
}
