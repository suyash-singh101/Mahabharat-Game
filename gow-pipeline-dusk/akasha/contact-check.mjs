import {crossing,locate} from './crossing.mjs'
// Run from gow-pipeline-dusk. Advance the same button presses and physics
// clock at two different presentation rates, then check actual posed vertices
// after recoil, secondary motion, and the frame's final skinning transforms.
import assert from 'node:assert/strict'
import * as T from 'three'
import {rehearsal} from './rehearsal.mjs'

// Both joint boxes are outside the blade, on opposite sides. Their
// weighted triangle crosses the middle of the sweep. Check a partial
// draw as well as a moving patch that enters after the bounds are built.
{
 const prop=new T.Mesh(),surface=new T.SkinnedMesh(),g=surface.geometry
 prop.name='GoWTalwarMesh_2'
 prop.geometry.userData.edge=[new T.Vector3(-1,0,.5),new T.Vector3(1,0,.5)]
 const bones=[new T.Bone(),new T.Bone()]
 surface.skeleton=new T.Skeleton(bones,bones.map(()=>new T.Matrix4()))
 bones[0].matrixWorld.makeTranslation(4,0,0)
 bones[1].matrixWorld.makeTranslation(-4,0,0)
 const triangle=[-.2,-.1,0,.2,-.1,0,0,.1,0]
 g.setAttribute('position',new T.Float32BufferAttribute([...triangle,...triangle],3))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array(6).fill([0,1,0,0]).flat(),4))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(3).fill([1,0,0,0]).flat().concat(Array(3).fill([.5,.5,0,0]).flat()),4))
 g.setIndex([...Array(128).fill([0,1,2]).flat(),3,4,5])
 const hit=()=>crossing(prop,[surface],new T.Matrix4().makeTranslation(0,0,-1),new T.Vector3())
 assert.deepEqual(hit().face.ids,[3,4,5])
 g.setDrawRange(0,384)
 assert.equal(hit(),undefined)
 g.userData.dynamicRange=[0,9]
 assert.equal(hit(),undefined)
 const p=g.attributes.position
 for(let i=0;i<3;i++)p.setX(i,p.getX(i)-4)
 assert.deepEqual(hit().face.ids,[0,1,2])
}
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
