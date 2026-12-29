// Workshop dimensions are in mm, gameplay distances in metres.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {arrow} from '../effects.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {quat,vec} from '../native-rig/anatomy.mjs'

const {sin,cos,PI,pow,abs}=Math
const circular=(a,r,y)=>[sin(a)*r,y,cos(a)*r]
const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const up=vec(0,1,0)
function group(parent,name){
 const o=new T.Group();o.name=name;parent.add(o)
 return o
}
function ring(g,y,r,s,mat,n=32){
 g.tube(line(n,t=>circular(TAU*t,r,y)),mat,s,7)
}
function coil(g,start,end,radius,count,mat){
 g.tube(line(26*count,t=>circular(t*TAU*count,radius,mix(start,end,t))),mat,1.13,6)
}
export function span(o,a,b){
 o.position.copy(a).lerp(b,.5)
 const d=b.clone().sub(a)
 o.scale.y=d.length()
 o.quaternion.setFromUnitVectors(up,d.normalize())
}
function cord(parent,color,radius){
 const s=new T.Mesh(new T.CylinderGeometry(radius,radius,1,6),
  new T.MeshStandardMaterial({color,roughness:.82}))
 parent.add(s)
 return s
}

// A longer cutting edge on the answering arrow. Retain the existing
// nock, reed, socket and fletching so the hand and contact stay exact.
function leafPoint(source){
 const mesh=source.clone()
 const p=mesh.attributes.position
 for(let i=0;i<p.count;i++){
   const y=-p.getY(i)
   if(y>=.11)continue
   const x=p.getX(i),z=p.getZ(i)
   const leaf=y<.064?1:1-smooth(y,.064,.084)
   const fold=smooth(y,.011,.052)*(1-smooth(y,.052,.067))
   const factor=1+leaf*(1.131+.474*fold)
   p.setXYZ(i,x*factor,-y*(1+.609*(1-smooth(y,.041,.112))),z*(1+.417*leaf))
 }
 mesh.computeVertexNormals()
 mesh.computeBoundingSphere()
 return mesh
}

// A pair of reflex limbs, horn tips and gold koftgari. Draw tension
// bends both limbs and follows the nock through the release.
export function dhanush(parent,material){
 const root=group(parent,'Dhanush')
 const handle=new Forge()
 handle.loft([[-157,8,m.gold],[-130,23,m.gold],[-125,24,m.bronze],[-95,16,m.ash],
   [-76,17,m.leather],[74,17,m.leather],[81,19,m.ash],[103,22,m.gold],[114,24,m.enamel],
   [125,24,m.bronze],[130,23,m.gold],[151,6,m.gold]].map(([y,r,c])=>[y,r,r,c]),24)
 coil(handle,-84,78,17.15,28,m.ash)
 for(const s of [-1,1]){
   for(const d of [78,85,104,124,130])ring(handle,s*d, d>103?23:18,1.94,m.gold)
   for(let i=0;i<12;i++)handle.bead(circular(i*TAU/12,22,116*s),2.5,5,2.5,i%3===0?m.garnet:m.light)
 }
 handle.attach(root,{material},'Banded grip',false)
 const parts=[]
 for(const side of [-1,1]){
   const g=new Forge()
   const knots=[[95,0,18],[175,-9,27],[299,-38,32],[404,-77,28],[521,-149,24],
    [620,-207,17],[694,-214,12],[773,-161,8],[821,-147,7],[848,-165,1]]
   const shape=new T.CatmullRomCurve3(knots.map(([y,z,w])=>vec(w,y*side,z)))
   const path=(u,x=0,z=0)=>{
     const a=shape.getPoint(u)
     const d=shape.getTangent(u)
     return [x*a.x,a.y+z*13*d.z*side,a.z-z*13*d.y*side]
   }
   const count=95
   g.tube(line(count,(u,i)=>{
     const w=shape.getPoint(u).x
     return [...path(u),w,Math.min(w*1.19,16.2),u>.884?m.gold:u>.738?m.ash:u>.151?m.enamel:m.leather]
   }),m.wood,17,18)
   for(const s of [-1,1]){
     for(const z of [-.33,.33])g.tube(line(95,t=>path(t*.74+.035,.95*s,z)),m.gold,1.57)
     for(let j=0;j<9;j++){
       const u=.119+j*.057
       g.tube(line(14,t=>path(u+t*.062,s*(.96+.047*sin(PI*t)),.396*sin(2*PI*t))),m.light,1.13)
       g.tube(line(12,t=>path(u+t*.063,s*(.91+.086*sin(PI*t)),-.396*sin(2*PI*t))),m.bronze,1.44)
     }
     for(const x of [-.35,.35])g.tube(line(75,t=>path(t*.586+.145,x,.97*1.17*s)),m.bronze,1.71,6)
   }
   for(const t of [.07,.095,.114,.131,.663,.684,.747,.778,.823,.858,.877,.891]){
     const w=shape.getPoint(t).x,d=Math.min(w*1.19,16.2)
     g.tube(line(22,u=>path(t,cos(u*TAU),sin(u*TAU)*d/13)),m.gold,t>.71?1.72:2.28,6)
   }
   const part=group(root,side<0?'Lower horn':'Upper horn')
   g.attach(part,{material},'Recurved limb',false)
   const mesh=part.children[0],geo=mesh.geometry,base=geo.attributes.position.array.slice()
   const original=geo.attributes.position
   original.setUsage(T.DynamicDrawUsage)
   const cordEnd=vec(...path(.876)).multiplyScalar(.001)
   const pad=vec(...path(.324)).multiplyScalar(.001)
   const block=vec(...path(.158,0,1)).multiplyScalar(.001)
   const tangent=vec(...path(.313)).multiplyScalar(.001).sub(pad).normalize()
   parts.push({part,mesh,base,original,cordEnd,tip:vec(),string:cord(root,0xffdc93,.0016),side,pad,block,tangent})
 }
 const shaft=arrow(),regular=shaft.geometry,wide=leafPoint(regular)
 shaft.name='Nocked reed'
 root.add(shaft)
 const nock=vec(),muzzle=vec()
 function flex(v,weight){
   const bend=smooth(abs(v.y),.132,.784)
   v.z-=.156*bend*weight
   v.y*=1-.113*bend*weight
   return v
 }
 let old=-9
 function tension(amount,drawn,ready=true,tremor=0){
   const weight=clamp(amount+.038*tremor)
   nock.copy(drawn)
   for(const o of parts){
     if(abs(old-weight)>.003){
       const v=vec()
       for(let j=0;j<o.original.count;j++){
         flex(v.fromArray(o.base,j*3),weight)
         o.original.setXYZ(j,v.x,v.y,v.z)
       }
       o.original.needsUpdate=true
     }
     flex(o.tip.copy(o.cordEnd),weight)
     span(o.string,o.tip,nock)
   }
   if(abs(old-weight)>.003)old=weight
   shaft.visible=ready
   const d=vec(-.024,.047,.007).sub(nock).normalize()
   shaft.quaternion.setFromUnitVectors(up,d)
   shaft.position.copy(nock).addScaledVector(d,.779)
   muzzle.copy(shaft.position)
 }
 function worldTip(){return root.localToWorld(muzzle.clone())}
 function broken(lower,upper){
   parts[0].part.visible=lower;parts[1].part.visible=upper
   for(const p of parts)p.string.visible=lower&&upper
 }
 const ward=(rib=0)=>{
   const v=rib>0?parts[1].block.clone():rib<0?parts[0].block.clone().lerp(parts[0].pad,.721):parts[0].block.clone()
   return root.localToWorld(flex(v,Math.max(0,old)))
 }
 return {root,parts,tension,nock,muzzle,shaft,worldTip,broken,ward,regular,wide}
}

export const maceHead=.869
export function gada(parent,material,enemy=false){
 const root=group(parent,enemy?'The son’s iron mace':'Abhimanyu’s gada')
 const g=new Forge(),gold=enemy?m.steel:m.gold,base=enemy?m.black:m.bronze,gem=enemy?m.garnet:m.enamel
 const lathe=(rows,n=32)=>g.loft(rows.map(([y,w,c,t=1])=>[y,w,w,c,t]),n)
 lathe([[-242,1,gold],[-236,19,gold],[-218,31,base],[-210,29,gold],[-201,21,gem],[-184,19,gold],
   [-176,17,m.ash],[217,17,m.leather],[233,23,gold],[244,22,base],[258,19,m.iron],
   [362,19,m.leather],[555,19,m.ash],[598,24,gold],[631,31,base],[657,44,gold],
   [694,53,gem],[729,88,gold],[747,96,base],[767,71,base],[971,38,base],[990,47,gold],
   [1001,28,gem],[1016,31,gold],[1047,5,gold],[1050,0,m.light]])
 coil(g,-173,216,17.1,52,m.ash)
 coil(g,257,557,19.1,18,gold)
 for(const h of [-209,-181,-177,221,228,243,255,557,569,581,592,604,615,632])
   ring(g,h,h>570?26:h>220?21:19,3,h%2?base:gold)
 for(let i=0;i<12;i++){
   const a=i*TAU/12
   g.tube(line(17,t=>circular(a+.13*sin(t*PI),26+60*t,621+105*t)),gold,4.5)
   g.bead(circular(a,47,681),7,18,7,m.garnet)
 }
 // The pumpkin head is fully fluted. Two gilt rings bind the halves.
 g.grid(144,34,(i,j,u,t)=>{
   const a=u*TAU,lobe=pow(.5+.5*cos(12*a),.42)
   const r=54+pow(sin(PI*t),.67)*(78+42*lobe)
   return [circular(a,r,729+259*t),lobe>.48?gold:base,.64+.41*lobe]
 },true)
 for(let i=0;i<12;i++){
   const a=i*TAU/12
   for(const dir of [-1,1]){
     g.tube(line(26,t=>{
       const u=.5+dir*.49*t
       const radius=54+120*pow(sin(PI*u),.67)
       return [...circular(a,radius,729+259*u),2.3+4.8*sin(PI*t)]
     }),enemy?m.iron:m.light)
   }
   g.bead(circular(a,173,858),11,18,11,gem,10)
   for(const y of [746,963])g.bead(circular(a,96,y),8,12,8,gold)
 }
 for(const h of [730,737,974,980])ring(g,h,93,5,base,52)
 g.attach(root,{material},'Fluted gada',false)
 return root
}

export const wheelRadius=.748
export function chakra(parent,chariot){
 const root=group(parent,'The lost wheel')
 const wheel=chariot.vehicle.wheels[0].clone()
 wheel.name='Carved teak and iron'
 wheel.position.set(0,0,0)
 wheel.rotation.set(0,PI/2,0)
 root.add(wheel)
 return root
}

// Clone rigid hardware without its original hand parent. The original
// stays on its joint, so retrying a checkpoint never needs a rebind.
export function replica(parent,object,name){
 const copy=object.clone()
 copy.name=name
 parent.add(copy)
 return copy
}
export function match(source,target){
 const m=target.parent.matrixWorld.clone().invert()
 source.updateWorldMatrix(true,false)
 m.multiply(source.matrixWorld).decompose(target.position,target.quaternion,target.scale)
}
