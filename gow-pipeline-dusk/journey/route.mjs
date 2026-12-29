import * as T from 'three'
import {road} from './ride.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {clamp,smooth} from './math.mjs'
const {sin,cos,PI,min,max,abs,atan2,hypot}=Math
const dir=a=>vec(sin(a),0,cos(a))
const ground=(x,z)=>vec(x,0,z)

// At the film handoff the lane selects one of two surveyed approaches.
// The team, the axle and both pursuing chariots must all clear the fires.
// Integrate a smooth drop in speed after the axle breaks so that the
// position AND velocity match the skid where the player leaps clear.
function distanceAt(t,speed,exit){
 const brake=7.006
 const u=clamp((t-brake)/(8.75-brake))
 return t*speed+(8.75-brake)*(exit-speed)*u*u*u*(1-u*.5)
}
export function crashRoad(start,lane=0){
 const a=road(start,lane)
 const south=a.z+.32*cos(a.yaw)*hypot(a.x,a.z)>0
 const change=clamp(lane/2.24,-1,1)
 const layout=south?
   [[-80,31],[-65.79,66.86],[-7.39,12.64],[.658,5.867],[6.51,3.558]]:
   [[34.7,-85.53],[-3.92,-102.04],[-1.5,-8.48],[.17,-.782],[6.336,4.231]]
 const [p0,p1,p2,p3,p4]=layout.map(([x,z])=>ground(x,z))
 p1.x+=change
 const curve=new T.CubicBezierCurve3(p0,p1,p2,p3)
 // Sample more tightly at the join. The default arc table loses nearly
 // half a metre per second where the approach bends sharply into the skid.
 curve.arcLengthDivisions=1024
 const length=curve.getLength()
 const dir0=curve.getTangentAt(1)
 const y1=south?1.579:1.669
 const skid=new T.CubicBezierCurve3(p3,p3.clone().addScaledVector(dir0,south?2.43:3.55),
   p4.clone().addScaledVector(dir(y1),-1.96),p4)
 skid.arcLengthDivisions=384
 const total=skid.getLength()
 const exit=2*total/1.911
 const speed=(length-.872*exit)/(8.75-.872)
 function at(age,lat=0,offset=0){
   const brake=clamp((age-8.75)/1.911)
   const walk=age<8.75?distanceAt(max(0,age),speed,exit):length+brake*(2-brake)*total
   const d=clamp(walk+offset,0,length+total)
   const track=d<length?curve:skid
   const u=clamp(d<length?d/length:(d-length)/total)
   const p=track.getPointAt(u)
   const line=track.getTangentAt(u)
   const yaw=atan2(line.x,line.z)
   p.addScaledVector(dir(yaw-PI/2),lat)
   return {x:p.x,z:p.z,yaw,meters:start+d,south}
 }
 // Measure the standoff on the same arc instead of converting metres
 // to seconds at a nominal speed. Their withdrawal survives braking.
 function wing(t,i){
   const u=smooth(t,.923,4.565),leave=smooth(t,5.52,8.23)
   if(t>=(i?8.745:8.383))return null
   return i?at(t,-3.68+.413*u-.936*leave,-3.44+.619*u-11.885*leave):
     at(t,3.168+.893*u+1.17*leave,1.316-3.526*u-11.459*leave)
 }
 function swept(){
   const points=[]
   for(let j=0;j<=54;j++){
     const t=3.524+j*(10.661-3.524)/54
     for(const p of [at(t),wing(t,0),wing(t,1)]){
       if(!p)continue
       const d=dir(p.yaw)
       for(const n of [0,3.37,5.16])points.push(ground(p.x,p.z).addScaledVector(d,n))
     }
   }
   return points
 }
 return {at,wing,swept,south,length,curve,start,lane}
}

// Make room for the turn before drawing it. The formation's immutable
// instance order is retained. On retry the display may take the other road.
export function breach(stage,soil){
 const staticRows=[]
 const cache=[]
 const beasts=[]
 stage.root.updateWorldMatrix(true,true)
 stage.root.traverse(o=>{
   if(o.isGroup&&o.name.startsWith('Gaja • guard'))beasts.push(o)
   if(!o.isInstancedMesh||!(/Lances •|Guidons •|Elephant company|Company colours|Standards|Kuru file|Windbreak|Thorn scrub/.test(o.name)))return
   const wide=/Elephant|Windbreak/.test(o.name)
   staticRows.push({o,wide})
 })
 function restore(){
   for(const {o,i,value} of cache){
     if(value===null)o.visible=true
     else{o.setMatrixAt(i,value);o.instanceMatrix.needsUpdate=true}
   }
   cache.length=0
 }
 function enter(path){
   restore()
   const points=path.swept?.()??path.curve.getSpacedPoints(47)
   const x0=min(...points.map(o=>o.x))-12,x1=max(...points.map(o=>o.x))+12
   const z0=min(...points.map(o=>o.z))-12,z1=max(...points.map(o=>o.z))+12
   const near=(x,z,range)=>{
     if(x<x0||x>x1||z<z0||z>z1)return false
     for(const p of points)if((p.x-x)**2+(p.z-z)**2<range*range)return true
     return false
   }
   const m=new T.Matrix4(),p=vec()
   for(const {o,wide} of staticRows){
     const gap=wide?4.7:2.798
     o.updateWorldMatrix(true,false)
     // Twigs are instanced at their own tips. Clear the whole tree as
     // one obstacle, retaining the individual matrices for a retry.
     const bases=o.userData.trunkBase
     for(let i=0;i<o.count;i++){
       o.getMatrixAt(i,m)
       if(bases&&bases.length>=3*i+3)p.fromArray(bases,3*i)
       else p.setFromMatrixPosition(m)
       p.applyMatrix4(o.matrixWorld)
       if(!near(p.x,p.z,gap))continue
       cache.push({o,i,value:m.clone()})
       m.elements[13]-=55
       o.setMatrixAt(i,m);o.instanceMatrix.needsUpdate=true
     }
   }
   for(const o of beasts){
     o.getWorldPosition(p)
     if(!o.visible||!near(p.x,p.z,4.72))continue
     cache.push({o,value:null});o.visible=false
   }
 }
 return {enter,restore}
}
