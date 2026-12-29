// The two attachment rings on each side follow a surviving Indian
// snaffle (Met 36.25.548). The mouthpiece is a smooth bar. We take the
// hardware as a craft reference, not a date for the epic.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {clothier} from './sections.mjs'
import {gilt} from './gilt.mjs'
const {sin,cos,abs,pow,sign,PI,max,min}=Math
const {smoothstep,lerp}=T.MathUtils
const V=(...p)=>new T.Vector3(...p)
const list=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const curve=p=>new T.CatmullRomCurve3(p.map(k=>V(...k)))
const soft=v=>sign(v)*pow(abs(v),.462)
const carnelian={color:new T.Color(0x771806),mask:[75,23,0,0]}
const worn={color:new T.Color(0x321712),mask:[0,0,0,0]}
const oxblood={color:new T.Color(0x5f1711),mask:[0,0,0,0]}

function band(g,samples,r=12,d=4,material=m.leather,nails=0,heavy=false){
 const n=samples.length-1
 // Relax sampled radial creases without pulling the strap into the skin.
 const fit=samples.map(([p,v],i)=>{
   const a=samples[max(0,i-2)][0],b=samples[min(n,i+2)][0]
   const lift=max(0,.5*(a.dot(v)+b.dot(v))-p.dot(v))
   return p.clone().addScaledVector(v,lift*.43)
 })
 const section=fit.map((p,i)=>{
   const near=fit[max(0,i-1)],far=fit[min(n,i+1)]
   const t=far.clone().sub(near).normalize()
   const width=t.clone().cross(samples[i][1]).normalize()
   const normal=width.clone().cross(t)
   return (x,y)=>p.clone().addScaledVector(width,x*r).addScaledVector(normal,d*y)
 })
 g.zone=7
 g.grid(12,n+1,(_,j,t)=>{
  const x=soft(sin(t*TAU)),y=soft(cos(t*TAU))
  return [section[j](x,y).toArray(),material,.81+.19*y]
 },true,true)
 g.zone=0
 for(const s of [-1,1]){
   g.tube(section.map(at=>at(s*.949,.68).toArray()),heavy?m.bronze:worn,heavy?2.23:1.48,6)
   g.tube(section.map(at=>at(s*.765,1).toArray()),heavy?m.gold:m.cord,heavy?1.31:.651,5)
 }
 if(nails)for(let i=1;i<=nails;i++){
   const at=section[Math.round((i-.5)*n/nails)]
   const k=heavy?5.9:3.34
   g.bead(at(0,1).toArray(),k,k,k,m.bronze,7)
   if(heavy)g.bead(at(0,1.93).toArray(),k*.54,k*.58,k*.61,m.light,6)
 }
 return section
}
function rein(g,points,dir,steps,r,d,coat,nails,heavy){
 const c=curve(points)
 return band(g,list(steps,t=>{
   const p=c.getPointAt(t)
   return [p,dir(p,t)]
 }),r,d,coat,nails,heavy)
}
function flower(g,center,normal,r,jewel,deep=true){
 const p=V(...center),z=normal.clone().normalize()
 const x=V(0,1,0).cross(z).normalize(),y=z.clone().cross(x)
 const at=(a,d,h)=>p.clone().addScaledVector(x,cos(a)*d*r).addScaledVector(y,sin(a)*d*r).addScaledVector(z,h*r).toArray()
 const rim=[[1,-.147,worn],[1,-.037,m.shadow],[.991,.055,m.bronze],[.914,.121,m.light],[.849,.103,m.gold],[.836,.054,m.bronze],[.771,.028,m.shadow],[.389,.083,m.bronze],[.346,.199,m.light],[.269,.208,m.bronze],[.255,.134,jewel],[.185,.255,jewel],[.061,.294,jewel],[.001,.291,jewel]]
 g.grid(deep?36:20,rim.length,(_,j,u)=>{
   const [w,h,c]=rim[j],a=u*TAU
   return [at(a,w*(1+(j<6?.053:0)*cos(8*a)),h),c]
 },true)
 for(let i=0;i<8;i++){
   const a=TAU*i/8
   g.tube([[.35,.093,.026],[.496,.143,.096],[.641,.157,.121],[.753,.136,.044],[.782,.125,.011]].map(([v,d,w])=>[...at(a+.067*cos(7*v),v,d),w*r]),i%2?m.bronze:m.gold,1,deep?7:5)
   if(deep)g.bead(at(a+PI/8,.87,.127),r*.05,r*.05,r*.05,m.light,6)
 }
}
export const bitSocket=s=>[s*133,1612,-992]
function bit(g,s){
 g.bind('Head')
 const bar=(x,y,z)=>[x*s,y,z]
 const near=bar(97,1584,-1067)
 const pin=bar(124,1584,-1067)
 g.tube([bar(0,1571,-1069),bar(49,1573,-1069),bar(62,1574,-1068),bar(76,1577,-1068),near,pin,bar(137,1584,-1067)],m.steel,7,10)
 const eye=t=>bar(97,1605+23*cos(TAU*t),-1067+23*sin(TAU*t))
 g.tube(list(40,eye),m.bronze,4.1,8)
 const [x,y,z]=bitSocket(s)
 const large=t=>[x-4.5*(1-cos(t*TAU)),y-14*(1-cos(t*TAU))+38*sin(t*TAU),z-37.5*(1-cos(t*TAU))-14*sin(t*TAU)]
 g.tube(list(48,large),m.steel,4.05,9)
 g.bead(pin,13,14,14,m.shadow,12)
 flower(g,bar(134,1584,-1067),V(s,.096,.039),14,m.garnet,false)
 g.tube(list(19,t=>[x-8.3*cos(TAU*t),y+2.56*sin(TAU*t),z+8.3*sin(TAU*t)]),worn,4,6)
}
function headgear(g,measure){
 g.bind('Head')
 const nose=measure(V(0,1687,-1042),V(0,.405,-.914).normalize())
 const bridge=band(g,list(84,t=>nose((t-.5)*TAU,false,4.1)),14.22,4.66,oxblood,21)
 const brow=measure(V(0,2048,-915),V(0,0,-1))
 const chaplet=band(g,list(68,t=>{
  const [p,v]=brow((t-.5)*4.284,false,9.91)
  p.y-=10.41*cos(PI*(t-.5))**4
  return [p,v]
 }),15.5,5.71,m.leather,15,true)
 const center=chaplet[34](0,1).toArray()
 flower(g,center,V(0,.33,-1),36,carnelian)
 const browDrop=curve([[0,2027,center[2]-3],[0,1993,-1073],[0,1962,-1085],[0,1939,-1091]])
 g.tube(list(19,t=>browDrop.getPoint(t).toArray()),m.gold,4,7)
 flower(g,[0,1969,-1087],V(0,.42,-1),15,m.blue,false)
 flower(g,[0,1941,-1099],V(0,.342,-1),10,m.gold,false)
 for(const s of [-1,1]){
   bit(g,s)
   const n=bridge[42+s*21](0,1.38).toArray()
   const c=rein(g,[[97*s,1627,-1069],[102*s,1652,-1056],n,[124*s,1739,-1009],[132*s,1779,-982],
    [143*s,1811,-953],[154*s,1857,-919],[152*s,1908,-891],[151*s,1978,-884],[146*s,2022,-876],[135*s,2048,-877],
    [111*s,2106,-819],[79*s,2144,-758],[15*s,2178,-743],[-4*s,2177,-742]],
    (p,t)=>V(s,min(.51,(p.y-1881)*.00165),-.121+.21*sin(PI*t)).normalize(),67,12.21,4.52,m.leather,16)
   flower(g,n,V(s,.24,-.083),22.3,m.garnet,false)
   flower(g,[s*141,2048,-881],V(s,.32,-.21),33,carnelian)
   const lower=c[26](0,1).toArray()
   flower(g,lower,V(s,.07,-.31),16,m.blue,false)
   rein(g,[[132*s,2073,-872],[133*s,2023,-828],[133*s,1959,-825],[134*s,1895,-838],[134*s,1827,-839],[136*s,1764,-852],[132*s,1717,-861],[112*s,1672,-892],[64*s,1645,-908],[24*s,1641,-914],[-2*s,1641,-914]],
    p=>V(s,(p.y-2023)*.0018,.43).normalize(),46,10,3.4,worn,0)
   g.tube(list(18,t=>[s*(138+10*sin(PI*t)),2051-107*t,-869+61*t]),m.bronze,2,6)
   for(let i=0;i<4;i++){
    const t=.22+.185*i
    const x=s*(138+10*sin(PI*t)),y=2051-107*t,z=-869+61*t
    g.bead([x+5*s,y,z],6.9,7.7,6.6,m.light,7)
   }
 }
}

// A broad breastband transfers the pull into a leather-covered pad.
// The girth runs diagonally behind the elbows. Its planes come directly
// from the neutral horse rather than a generic cylinder scaled to fit.
export const yokePin=[0,1879,-111]
export const terret=s=>[s*242,1824,-85]
function collar(g,fit){
 g.bind('Barrel')
 const upright=V(0,.976,-.215).normalize()
 const across=(u,v)=>fit(V(0,1344+u,-19+v),upright)
 const saddle=across(0,0)
 const belt=band(g,list(120,t=>saddle((t-.5)*TAU,true,6.7)),37,7.3,worn,17,true)
 const rib=t=>saddle(t*1.54,true,13.14)
 const pad=band(g,list(80,t=>rib(2*t-1)),74,12.4,m.wine,0,true)
 for(let i=-1;i<=1;i++)g.tube(pad.map(a=>a(i*.471,1).toArray()),i===0?m.bronze:m.cord,i?2.41:3.4,6)
 const cards=[]
 for(let i=0;i<=12;i++){
   const h=i*23.5
   cards.push(fit(V(0,1288+h,-302),V(0,0,-1)))
 }
 const chest=band(g,list(96,t=>{
    const a=4.49*(t-.5)
    const rise=pow(abs(a)/2.245,1.364)*11.39,j=Math.floor(rise)
    const [p,v]=cards[j](a,false,18.4),[q]=cards[j+1](a,false,18.4)
    p.lerp(q,rise-j)
    return [p,v]
 }),42,9.74,oxblood,20,true)
 // Raised bronze petals at the junction with the martingale.
 const star=chest[48](0,1.2)
 const at=i=>chest[48+i](0,1.16)
 flower(g,star.toArray(),V(0,-.26,-1),74,m.blue)
 for(let i of [-1,1]){
   for(let k of [11,21,31,42]){
     const v=at(i*k)
     flower(g,v.toArray(),V(i*sin(.044*k),.03,-cos(.044*k)),k===42?44:23.5,k===42?m.garnet:m.blue,k===42)
   }
 }
 const throat=star.clone()
 const foot=belt[0](0,.95)
 rein(g,[throat.toArray(),[0,1191,-651],[0,1104,-615],[0,1002,-551],[0,924,-424],[0,884,-263],[0,899,-106],foot.toArray()],
  p=>V(0,min(-.057,(p.y-1300)*.00412),min(-.093,p.z*.003)).normalize(),48,24,6,worn,11)
 for(let s of [-1,1]){
   // Timber cheek, cushion and a bronze lip beneath the cross pin.
   const wood=curve([[0,1812,-111],[78*s,1798,-105],[148*s,1751,-94],[224*s,1672,-84],[271*s,1591,-71],[322*s,1452,-32]])
   g.zone=8
   g.tube(list(34,t=>[...wood.getPoint(t).toArray(),31-9.15*t,40-10*t]),m.wood,1,12)
   g.zone=0
   for(let k of [1,5,9,15,24,31]){
    const r=k/34
    g.tube(list(3,t=>[...wood.getPoint(r+(t-.5)*.046).toArray(),36-8*r,44-8*r]),k===24?m.gold:m.bronze,1,12)
   }
   const head=chest[48+s*42](0,1)
   const lower=belt[60+s*33](0,1)
   rein(g,[head.toArray(),[314*s,1424,-63],[331*s,1271,-3],lower.toArray()],
    p=>V(s,-.041,-.1).normalize(),34,21,5.7,m.leather,5)
   const [x,y,z]=terret(s)
   g.tube([[211*s,1687,-84],[232*s,1729,-84],[x,1771,z],[x,1791,z]],m.bronze,12,8)
   g.bead([x,y-34,z],17,14,18,m.gold,8)
   g.tube(list(30,t=>[x+35*sin(TAU*t),y+35*cos(TAU*t),z]),m.light,5.28,8)
   g.bead([x,y+35,z],10,9,11,m.garnet,8)
   for(let j of [s]){
     const z=j*42-111
     g.tube([[0,1799,z],[0,1847,z+4*j],[0,1879,z+3*j],[0,1895,z]],m.bronze,14,10)
   }
 }
 g.bead([0,1818,-111],71,39,64,worn,14)
 g.bead([0,1856,-111],54,31,44,m.bronze,14)
 g.tube([[0,1879,-174],[0,1879,-48]],m.gold,14.2,12)
 flower(g,[0,1879,-177],V(0,0,-1),31,carnelian)
}


export function harness(body){
 const g=new Forge(body),measure=clothier(body.geometry)
 headgear(g,measure)
 collar(g,measure)
 const material=gilt()
 const parts=g.attach(body.parent,{skeleton:body.skeleton,bindMatrix:body.bindMatrix,material},'Ashva • tack')
 const mesh=body.parent.children.at(-1)
 mesh.boundingSphere=new T.Sphere(V(0,1.47,-.34),1.997)
 mesh.frustumCulled=true
 return {mesh,parts}
}
