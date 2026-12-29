import {locate} from './crossing.mjs'
// Run from gow-pipeline-dusk. Advance the same button presses and physics
// clock at two different presentation rates, then check actual posed vertices
// after recoil, secondary motion, and the frame's final skinning transforms.
import assert from 'node:assert/strict'
import * as T from 'three'
import {rehearsal} from './rehearsal.mjs'
const {scene,f,step}=await rehearsal()
const runs=[]
let contact=null
scene.userData.inspectSteel=(hit,state)=>{
 contact=hit&&state.time-hit.time<.009?hit:null
}
for(const span of [1,8]){
 f.enter(3)
 const strokes=new Map(),frames=new Map()
 let maxError=0,peak=0,maxSpeed=0
 for(let i=0;i<1440;i+=span){
   const events=step(i,span)
   for(const e of events){
     if(e.type==='contact')strokes.set(e.serial,e.point)
   }
   if(!contact)continue
   const {prop,o,local,i:k,maxRotation,serial,velocity}=contact
   o.parent.updateMatrixWorld(true)
   const end=locate(contact,new T.Vector3())
   const begin=prop.localToWorld(local.clone())
   const gap=end.distanceTo(begin)*1000
   assert(gap<.1,'Gap of '+gap+' mm on strike '+serial+' after step '+i)
   maxError=Math.max(maxError,gap)
   peak=Math.max(peak,maxRotation*180/Math.PI)
   maxSpeed=Math.max(maxSpeed,velocity.length())
   frames.set(serial,begin.toArray())
 }
 assert.equal(strokes.size,9)
 assert.equal(frames.size,9)
 assert.equal(f.status().state,'won')
 assert(peak<10)
 if(runs.length){
  const first=runs[0]
  for(const [id,point] of strokes){
   const d=new T.Vector3(...point).distanceTo(new T.Vector3(...first.get(id)))
   assert(d<.0001,'Strike drift at '+id+' was '+d+' m')
  }
 }
 runs.push(strokes)
 console.log(120/span+' Hz',frames.size,'strikes. Largest gap',maxError.toFixed(4),'mm, max rotation',peak.toFixed(2),'deg, peak speed',maxSpeed.toFixed(1),'m/s')
}
f.leave()
