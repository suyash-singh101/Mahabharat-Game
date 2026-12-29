import assert from 'node:assert/strict'
import * as T from 'three'
import {breach,crashRoad} from '../route.mjs'
import {sites} from '../../akasha/hearths.mjs'
import {clamp,wrap} from '../math.mjs'
const root=new T.Group()
root.position.x=32
const quad=new T.PlaneGeometry(),paint=new T.MeshBasicMaterial()
const twigs=new T.InstancedMesh(quad,paint,4),trunks=new T.InstancedMesh(quad,paint,2)
trunks.name='Windbreak • peepal • limbs'
twigs.name='Windbreak • peepal • foliage'
root.add(trunks,twigs)
const bases=twigs.userData.trunkBase=new Float32Array(12)
for(let i=0;i<4;i++){
 const near=i<2
 twigs.setMatrixAt(i,new T.Matrix4().makeTranslation([8.4,-9.2,6,12][i],4+i,0))
 bases[3*i]=near?1:9
 if(i%2===0)trunks.setMatrixAt(i/2,new T.Matrix4().makeTranslation(near?1:9,0,0))
}
const path=x=>({curve:new T.LineCurve3(new T.Vector3(x,0,-1),new T.Vector3(x,0,1))})
const b=breach({root})
const heights=()=>[trunks,twigs].map(o=>Array.from({length:o.count},(_,i)=>o.instanceMatrix.array[16*i+13]))
const start=heights()
b.enter(path(32));assert.deepEqual(heights(),[[-55,0],[-51,-50,6,7]])
b.enter(path(42));assert.deepEqual(heights(),[[0,-55],[4,5,-49,-48]])
b.restore();assert.deepEqual(heights(),start)
console.log('Whole-tree clearance and retry passed on a translated parent.')

// The road has to be clear as far as the leading team. Testing only the
// axle misses intersections with fires on the inside of the turn.
const {cos,sin,hypot,min,abs}=Math
const gap=(p,x,z)=>{
 const n=sin(p.yaw),c=cos(p.yaw),dx=x-p.x,dz=z-p.z
 const u=clamp(dx*n+dz*c,-.46,5.76)
 return hypot(dx-n*u,dz-c*u)
}
let room=Infinity,margin=Infinity
const directions=new Set()
for(const metres of [870,1078])for(const lane of [-2.24,-1,0,1,2.24]){
 const road=crashRoad(metres,lane)
 directions.add(road.south)
 const swept=road.swept()
 const step=1/120
 let prev
 for(let i=0;i<=857;i++){
   const age=min(10.661,3.524+i*step)
   const lead=road.at(age)
   if(prev)assert.ok(abs(wrap(lead.yaw-prev.yaw))<1.72*step,'abrupt turn')
   prev=lead
   for(const p of [lead,road.wing(age,0),road.wing(age,1)]){
     if(!p)continue
     for(const [x,z,r] of sites)room=min(room,gap(p,x,z)-1.21*r-1.16)
     for(const offset of [0,1.72,3.39,5.76]){
       const x=p.x+sin(p.yaw)*offset,z=p.z+cos(p.yaw)*offset
       if(p!==lead)margin=min(margin,gap(lead,x,z))
       if(i%5===0)assert.ok(swept.some(q=>(x-q.x)**2+(z-q.z)**2<2.1**2),'clearance sample lost')
     }
   }
 }
 const speed=(t,dt)=>{
   const a=road.at(t),b=road.at(t+dt)
   return hypot(b.x-a.x,b.z-a.z)/abs(dt)
 }
 assert.ok(abs(speed(8.75,.002)-speed(8.75,-.002))<.15,'skid changes speed at the leap')
 assert.ok(speed(10.661,-.012)<.04&&speed(10.661,.1)===0,'wreck keeps rolling')
}
assert.equal(directions.size,2)
assert.ok(room>.82&&margin>3.1,'team too close to fires or pursuers')
console.log('Both approaches clear at 120 Hz with',room.toFixed(2),'m to spare and',margin.toFixed(2),'m between teams.')
