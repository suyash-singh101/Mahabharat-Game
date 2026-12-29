// Two pinned saddles. One beam rolls about the pole as the horses change
// lead. The base of the pole stays wholly below the chariot's footboard.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {gilt} from './gilt.mjs'
const {sin,cos,PI,abs}=Math
const V=(...p)=>new T.Vector3(...p)
const points=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const curve=k=>new T.CatmullRomCurve3(k.map(p=>V(...p)))
const rope={color:new T.Color(0x865031),mask:[0,0,133,0]}

export function stripHull(root){
 const hull=root.getObjectByName('ChariotHullMesh_2')
 const g=hull.geometry=hull.geometry.clone(),p=g.attributes.position,I=g.index.array
 const split=new Map(),keep=[],cut=new Set()
 const parent=Int32Array.from({length:p.count},(_,i)=>i)
 function find(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 const x=V()
 for(let i=0;i<p.count;i++){
   const key=x.fromBufferAttribute(p,i).multiplyScalar(1000).round().toArray().join(',')
   if(split.has(key))parent[i]=split.get(key)
   else split.set(key,i)
 }
 for(let i=0;i<I.length;i+=3){
   const a=find(I[i])
   parent[find(I[i+1])]=a;parent[find(I[i+2])]=a
 }
 for(let i=0;i<p.count;i++)if(p.getZ(i)<-1.156)cut.add(find(i))
 for(let i=0;i<I.length;i+=3)if(!cut.has(find(I[i])))keep.push(I[i],I[i+1],I[i+2])
 g.setIndex(keep)
 return cut.size
}

const attached=(g,cart,material,name)=>{
 g.attach(cart,{material},name,false)
 const o=cart.children.at(-1)
 o.frustumCulled=true
 return o
}
function head(cart,material){
 const g=new Forge()
 const beam=curve([[-617,18,0],[-545,4,0],[-424,-17,0],[-318,-76,0],[-196,-135,0],
   [0,-133,0],[196,-135,0],[318,-76,0],[424,-17,0],[545,4,0],[617,18,0]])
 g.zone=8
 g.tube(points(82,t=>[...beam.getPointAt(t).toArray(),33+7*sin(t*PI),33+5*sin(t*PI)]),m.wood,1,14)
 g.zone=0
 for(let v of [-1,1]){
   g.tube(points(52,t=>{
    const p=beam.getPointAt(t)
    p.z+=v*(32+4.8*sin(t*PI))
    return p.toArray()
   }),m.bronze,3.46,6)
 }
 for(let side of [-1,1]){
   for(let t of [.009,.024,.042,.162,.182,.275,.311,.435]){
     const a=side>0?t:1-t
     g.tube(points(3,u=>[...beam.getPointAt(a+.014*(u-.5)).toArray(),39+4*sin(a*PI)]),t===.024||t===.182?m.gold:m.bronze,1,13)
   }
   g.bead([side*615,16,0],31,42,42,m.shadow,10)
   g.bead([side*633,17,0],22,31,31,m.gold,10)
   g.bead([side*651,17,0],11,17,17,m.garnet,9)
   g.tube(points(4,t=>[side*(458+92*t),7*t-4,0,48,43]),m.bronze,1,14)
   g.tube(points(117,t=>{
    const h=11*TAU*t,d=45+3.54*cos(2*h)
    return [side*(301+96*t)+11*sin(h),-86+59*t+d*cos(h),d*sin(h)]
   }),rope,4.17,6)
 }
 g.bead([0,-131,-28],84,89,48,m.shadow,16)
 g.bead([0,-131,-42],77,74,52,m.bronze,16)
 for(const r of [69,44])g.tube(points(38,t=>[r*cos(t*TAU),-131+r*sin(t*TAU),r>61?-68:-85]),m.gold,4.8,6)
 g.bead([0,-131,-87],39,38,22,m.blue,14)
 g.bead([0,-131,-103],14,14,11,m.light,9)
 return attached(g,cart,material,'Yuga • crossbeam')
}
function shaft(cart,material){
 const g=new Forge()
 const guide=curve([[0,0,0],[0,-6,-692],[0,-3,-821],[0,48,-956],[0,199,-1140],
  [0,637,-1548],[0,944,-2014],[0,1061,-2515],[0,1093,-2999]])
 g.zone=8
 g.tube(points(125,t=>[...guide.getPointAt(t).toArray(),53-21*t,51-15*t]),m.wood,1,14)
 g.zone=0
 for(const s of [-1,1]){
   g.tube(points(68,t=>{
    const p=guide.getPointAt(t)
    p.x=s*(52-21*t)
    return p.toArray()
   }),m.gold,2.84,5)
 }
 for(let i of [.045,.16,.214,.24,.327,.476,.518,.661,.765,.882,.927,.974,.998]){
   const r=58-18*i
   g.tube(points(4,t=>[...guide.getPointAt(i-.013*t).toArray(),r+(t===.25||t===.75?2:0)]),m.bronze,1,14)
   const v=guide.getPointAt(i-.008)
   for(let s of [-1,1])g.bead([r*s,v.y,v.z],5,9,9,m.light,7)
 }
 for(let i of [.121,.462,.851]){
   g.tube(points(150,t=>{
    const a=TAU*14*t,v=i+t*.041,p=guide.getPointAt(v),d=guide.getTangentAt(v)
    const r=54-19*v
    return [p.x+r*sin(a),p.y-r*d.z*cos(a),p.z+r*d.y*cos(a)]
   }),rope,4.8,6)
 }
 return attached(g,cart,material,'Isha • draught pole')
}
export function drawbar(cart,rig,horses,gi){
 const mat=gilt()
 gi?.injectGI(mat,{rimSpec:.052})
 const yoke=head(cart,mat),pole=shaft(cart,mat)
 const a=V(),b=V(),x=V(),y=V(),z=V(),front=V(),back=V(),d=V()
 const basis=new T.Matrix4()
 return ()=>{
   cart.worldToLocal(horses[0].pivot.getWorldPosition(a))
   cart.worldToLocal(horses[1].pivot.getWorldPosition(b))
   yoke.position.lerpVectors(a,b,.5)
   x.subVectors(b,a)
   yoke.scale.x=x.length()/1.008
   x.normalize()
   y.set(0,1,0)
   z.crossVectors(x,y).normalize()
   y.crossVectors(z,x)
   yoke.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
   front.copy(yoke.position).addScaledVector(y,-.133)
   back.set(0,.634,-.432).applyQuaternion(rig.quaternion).add(rig.position)
   d.subVectors(front,back)
   pole.position.copy(back)
   pole.rotation.y=Math.atan2(-d.x,-d.z)
   pole.scale.set(1,d.y/1.093,Math.hypot(d.x,d.z)/2.999)
 }
}
