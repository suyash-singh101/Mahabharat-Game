// Readable silhouettes for the named warriors. All additions are in the
// socket of the portrait or an existing joint. The expression rig stays live.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {filaments} from '../akasha/filaments.mjs'
import {follicles} from '../akasha/surface.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {mix,smooth,random} from './math.mjs'

const {sin,cos,PI,abs,sqrt,max}=Math
const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const centre=(a,rx,rz,y)=>[rx*sin(a),y,rz*cos(a)]
const ivory={...m.ivory,color:new T.Color(0xf9f4dd)}
const strand={...m.silk,color:new T.Color(0xf0e4ce)}

function pearl(g,y,xr,zr,h,r,c){
 g.tube(line(54,t=>[...centre(t*TAU,xr,zr,y+h*cos(t*TAU)),r]),c,r,7)
}
function disc(g,x,y,z,r,gem=m.garnet){
 g.bead([x,y,z],r,r,r*.321,m.bronze,21)
 g.bead([x,y,z+3],r*.902,r*.902,r*.364,m.light,21)
 g.bead([x,y,z+4],r*.711,r*.711,r*.517,gem,17)
 for(let i=0;i<14;i++){
   const a=i*TAU/14
   g.bead([x+sin(a)*r*.811,y+cos(a)*r*.811,z+.286*r],r*.082,r*.091,r*.128,m.gold)
 }
}

// Horsehair falls back from the prince's white crest. Each pair of vanes
// has its own length, rib structure and flutter at the trailing edge.
function plume(g){
 const rng=random(1991)
 for(let i=-3;i<=3;i++){
   const sign=i/3
   const curve=(u,side=0,wave=0)=>{
     const width=sin(u*PI)**.716
     return [73*sign*u+side*24*width+11*sin(u*4.3),1668+u*(294-55*abs(sign))+18*side*u,
       141+139*u-307*u*u+side*sign*11+wave]
   }
   g.tube(line(20,t=>[...curve(t),2.5-2.32*t,2.5-2.32*t,t<.195?m.gold:ivory,.98,8*t]),ivory)
   for(const k of [-1,1]){
     g.grid(9,61,(j,h,u,v)=>{
       const t=v*.825+u*.175
       return [curve(t,k*u,2*sin(h*19.58)+2.5*cos(u*5.19)),h%3?strand:ivory,.76+.16*rng(),t*9]
     },false,k<0)
   }
 }
 pearl(g,1717,114,131,-12,8.2,m.ivory)
 pearl(g,1727,114,131,-12,3,m.gold)
 disc(g,0,1703,146,29,m.enamel)
}

// A hooded serpent and a line of scales on the king's circlet.
function serpent(g){
 pearl(g,1741,121,146,-13,8,m.gold)
 pearl(g,1752,120,147,-13,2,m.light)
 for(let i=0;i<27;i++){
   const a=i*TAU/27
   g.bead(centre(a,122,148,1744-13*cos(a)),7,10,7,i%3?m.light:m.garnet)
 }
 const hood=(t,x)=>{
   const r=10+43*sin(t*PI)**1.332
   return [x*r,1725+148*t,147-49*t+7*sin(PI*t)-x*x*r*.26]
 }
 g.grid(33,31,(j,k,u,v)=>{
   const x=u*2-1
   return [hood(v,x),abs(x)>.912||k%4===0?m.gold:abs(x)>.84?m.enamel:m.bronze,
     .74+.22*cos(x*31)]
 })
 for(const sign of [-1,1]){
   g.tube(line(28,t=>hood(t,sign)),m.light,2.6)
   for(let i=0;i<7;i++)g.tube(line(18,t=>hood(.07+i*.118+.06*t,sign*t)),m.gold,1.52)
   g.bead(hood(.542,sign*.612),8,15,8,m.blue)
 }
 g.tube([[0,1713,146,14],[0,1776,156,14],[0,1859,113,14],[0,1894,123,17],[0,1895,153,12]],m.gold,12,14)
 g.bead([0,1899,138],26,15,26,m.gold,19)
 for(const sign of [-1,1])g.bead([sign*15,1903,157],4.3,3.8,4,m.garnet,9)
 disc(g,0,1714,157,26)
}
function solar(g){
 pearl(g,1714,118,131,-19,8,m.gold)
 pearl(g,1727,119,130,-19,3.1,m.silver)
 for(let j=0;j<23;j++){
   const angle=j*TAU/23
   const at=t=>[sin(angle+.092*t)*t,cos(angle+.092*t)*t]
   const ray=(r,y,w,c)=>[at(r*.001)[0]*1000,1746+at(r*.001)[1]*1000,y,w,w*.669,c]
   g.tube([ray(21,150,6,m.light),ray(41,155,5,m.gold),ray(54,153,4,m.bronze),ray(j%2?76:61,147,.4,m.light)],m.light)
 }
 disc(g,0,1746,163,35,m.garnet)
 for(const side of [-1,1]){
   const x=side*84
   g.tube(line(27,t=>[x+16*sin(TAU*t),1587+29*cos(TAU*t),39]),m.gold,4.3)
   disc(g,x,1553,45,13,m.garnet)
 }
}
function teacher(g){
 const linen={...strand,color:new T.Color(0xd0c4a6)}
 for(let i=0;i<6;i++)pearl(g,1715+10*i,116-i,135-i,-16+8*i,9.27,i===1||i===4?ivory:linen)
 pearl(g,1741,127,146,4,1.98,m.bronze)
 g.bead([4,1809,-35],85,91,81,linen,18)
 g.tube(line(80,t=>[64*sin(t*TAU*3.4),1767+51*t,65*cos(t*TAU*3.4)-36]),m.gold,4.8)
 disc(g,0,1723,151,23,m.teal)
}
function teacherBeard(face){
 const sample=follicles(face)
 const {strand,finish}=filaments('Drona • white beard',[.053,.046,.039],[.134,.11,.077],face,true)
 const rng=random(248)
 for(let j=0;j<5694;j++){
   const side=rng()<.5?-1:1
   const u=rng(),v=rng()
   const px=side*(61*u+2*rng()-1)
   const py=76+21*v-38*u*u-12*u**3
   const point=sample(px*.001,1.65571-py*.001,.016)
   if(!point)continue
   const length=(.072+.073*(1-u*u))*(.458+.635*rng())
   const f=rng()*TAU,w=rng()-.5,turn=.012*rng()
   const curve=line(11,t=>{
     const p=point.p.clone()
     p.x+=sin(f+t*6.71)*.0031*t+t*(w*.033-p.x*.271)+.012*t*t
     p.y-=length*t
     p.z+=.033*sin(1.796*t)*(.711+.39*v)+t*turn+t*.0026*cos(t*5.78+f)
     return p
   })
   strand(curve,.000162+.000118*rng(),.943,rng(),(_,k)=>point.morph[k])
 }
 const beard=finish()
 face.parent.add(beard)
 return beard
}

export function lineage(cast){
 const props=[]
 function make(actor,name,builder){
   const socket=actor.node('Head').getObjectByName('Helmet liner')
   if(!socket)return
   const base=new T.Group();base.name=name;socket.add(base)
   const forge=new Forge()
   builder(forge)
   const model=forge.attach(base,{material:cast.material},name,false)
   base.visible=false
   props.push({base,model,name})
   return socket
 }
 const [master,bowman]=cast.archers,king=cast.unit[1]
 const elder=make(master,'Drona',teacher)
 make(bowman,'Karna',solar)
 make(bowman,'Lakshmana',plume)
 make(king,'Duryodhana',serpent)
 const face=elder?.children.find(o=>o.userData.portraitPiece==='face')
 const stubble=elder?.children.find(o=>o.userData.portraitPiece==='beard')
 const grey=face&&teacherBeard(face)
 const ink=stubble?.material.uniforms.ink,origin=ink?.value.clone()
 const white=vec(.058,.047,.044)
 const pair=new Set(['wreck','disarm','wheel','drona','splinter','rain'])
 function update(s){
   const name=s.id
   const prince=name==='prince'||name==='order'
   const shot=pair.has(name)
   bowman.gear.setBoss(shot||name==='six')
   if(grey)grey.visible=shot
   if(ink)ink.value.copy(shot?white:origin)
   for(const prop of props){
     const {base,model,name}=prop
     base.visible=name==='Duryodhana'?s.id==='order':name==='Lakshmana'?prince:shot
     if(base.visible)model.update(s.time)
   }
 }
 return {props,update}
}
