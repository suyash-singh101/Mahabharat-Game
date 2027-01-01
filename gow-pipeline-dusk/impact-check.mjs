import assert from 'node:assert/strict'
import * as T from 'three'
import {createEffects} from './effects.mjs'
const root=new T.Group(),camera=new T.PerspectiveCamera()
camera.position.set(0,1,3)
const point=new T.Vector3(.5,1,0)
const arrows=[{from:new T.Vector3(-2,1.4,-4),to:point,release:1,hit:1.4}]
const fx=createEffects(root,{arrows,soil:()=>0,contacts:[{t:1.4,point,arrow:true,block:true}]})
const layers=['Loess','Hot metal'].map(n=>root.getObjectByName(n))
const counts=()=>layers.map(o=>o.geometry.drawRange.count/6)
const snapshot=()=>layers.map(o=>o.geometry.attributes.position.array.slice(0,o.geometry.drawRange.count*2))
const live=(time,events=[],blade=null)=>fx.live({time,camera,events,blade})
for(const kind of ['parry','block','hurt','slash','heavy','finish','slam','step','dodge','solar','arrowSoil']){
 const events=[{time:0,kind,point}]
 live(.08,events)
 const before=snapshot()
 assert(before.some(a=>a.length)&&before.every(a=>a.every(Number.isFinite)),kind)
 live(.08,events)
 assert.deepEqual(snapshot(),before)
 live(1.3,events)
 assert.deepEqual(counts(),[0,0])
}
// Directional live events use the fixed cinder pool. A paused redraw
// must neither re-energize the cue nor emit a second batch of particles.
const sparks=root.getObjectByName('Carbon steel • cinders')
for(const kind of ['slash','parry','block','heavy','finish']){
 const cue=Object.freeze({time:0,kind,point,direction:new T.Vector3(1,0,0),power:1})
 const capture=()=>{
   live(.053,[cue])
   const {instanceCount:n,attributes}=sparks.geometry
   assert(n>0&&n<=attributes.energy.count,kind)
   const result=attributes.energy.array.slice(0,4*n)
   assert(result.every(Number.isFinite))
   return result
 }
 const first=capture()
 assert.deepEqual(capture(),first)
 live(1.3,[cue])
 assert(!sparks.visible)
}
const blade=x=>({base:new T.Vector3(),tip:new T.Vector3(x,1,0)})
live(0,[],blade(0));live(.02,[],blade(.2))
assert.deepEqual(counts(),[0,1])
live(.04,[],{...blade(.43),solar:true})
assert(counts()[1]>16)
const solar=snapshot()
live(.04,[],{...blade(.43),solar:true})
assert.deepEqual(snapshot(),solar)
fx.reset();live(0,[],blade(.4));assert.deepEqual(counts(),[0,0])
fx(1.4,1.4,camera)
const atHit=snapshot()
assert(arrows[0].mesh.position.equals(point)&&arrows[0].mesh.visible)
fx(8,8,camera);fx(1.4,1.4,camera)
assert.deepEqual(snapshot(),atHit)
live(.12,Array.from({length:1000},()=>({time:0,kind:'finish',point,power:10})))
assert(!arrows[0].mesh.visible)
assert.deepEqual(counts(),[192,320])
fx.reset();assert.deepEqual(counts(),[0,0])
console.log('Particle checks passed')
