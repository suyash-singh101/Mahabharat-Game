// Validate live geometry and the read-only topology offered to settled
// actors. An inline texture atlas, skeleton and browser are not required.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {rehearsal} from './rehearsal.mjs'
import {loadRanges} from './distance.mjs'

const file=new URL('../assets/Akasha/Indices.bin',import.meta.url)
const tables=await loadRanges(new Response(await readFile(file)))
const {scene,f,step,fight,camera}=await rehearsal()
f.enter(3);step(0,4)
const prepared=new Map()
for(const guard of fight.unit)guard.group.traverse(o=>{
 const level=tables.snapshot(o)
 if(!level)return
 const {index,ends}=level,{geometry:g}=o
 assert.equal(ends.get(0),0)
 assert.equal(ends.get(g.index.count),index.count)
 assert(index.count<g.index.count&&index.count%3===0)
 assert(index.array.every(k=>k<g.attributes.position.count))
 let end=-1
 for(const [from,to]of ends){
   assert(from%3===0&&to%3===0&&to>=end)
   end=to
 }
 prepared.set(o,{index,original:g.index,range:{...g.drawRange}})
})
assert(tables.snapshot(null)===null)
tables.mount(scene)
tables.start({pixelError:1})
const r={getRenderTarget:()=>({width:160,height:90,texture:{name:'Rain • reflected field'}})}
camera.position.set(120,120,120);camera.updateMatrixWorld(true)
let shown=0,triangles=0,reduced=0
for(const [o,{index,original,range}]of prepared){
 const g=o.geometry
 o.onBeforeRender(r,scene,camera,g,o.material,null)
 assert.equal(tables.snapshot(o).index,index)
 const count=Math.min(g.drawRange.count,g.index.count-g.drawRange.start)
 if(count){
  triangles+=Math.min(original.count-range.start,range.count)/3
  reduced+=count/3
  if(g.index===index)shown++
 }
 o.onAfterRender(r,scene,camera,g,o.material,null)
 assert.equal(g.index,original)
 assert.deepEqual(g.drawRange,range)
}
console.log({mounted:tables.size,available:prepared.size,shown,triangles,reduced})
assert(shown>=6&&reduced<triangles*.4)

