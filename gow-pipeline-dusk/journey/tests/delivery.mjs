// The delivery pack can omit hidden or regenerated views only if the
// fully dressed actor, its animation and its morphs are still identical.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,Mesh} from 'three'
import {compactRestStreams} from '../../akasha/rest-streams.mjs'
import {chariotFrame,rolling} from '../../akasha/axle.mjs'
import {decodeRetinue} from '../../akasha/retinue.mjs'
import {formationStorage} from '../../delivery/formations.mjs'
import {decode64} from '../../akasha/bytes.mjs'
import {splitModel} from '../../delivery/model-views.mjs'
import {parseModel} from '../../delivery/client.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {trimGloves} from '../../native-rig/leather.mjs'
import {tailor,collar} from '../../akasha/drape.mjs'
import {throat} from '../../akasha/neck.mjs'
import {refine} from '../../akasha/curves.mjs'
import {kavacha} from '../../akasha/kavacha.mjs'
import {hinges} from '../../akasha/hinges.mjs'
import {model,modelFrames} from '../../delivery/models.mjs'
import {browserMap} from '../../delivery/browser-map.mjs'
import {filter} from '../../delivery/filters.mjs'
import {mediaBytes,transfers} from '../../delivery/transfer.mjs'

// A single consumer takes ownership even if the transfer finishes first.
{
 const calls=[]
 const source=new Uint8Array([1,2,3]).buffer
 const files=transfers(async(path,priority)=>{
   calls.push([path,priority])
   return source
 })
 files.prepare('/a')
 files.prepare('/a')
 await Promise.resolve()
 assert.equal(await files.take('/a'),source)
 files.prepare('/b')
 files.clear()
 assert.equal(await files.take('/b'),source)
 assert.deepEqual(calls,[['/a','low'],['/b','low'],['/b',undefined]])
 const request=globalThis.fetch
 try{
   let attempts=0
   globalThis.fetch=async()=>{attempts++;return new Response(null,{status:404})}
   await assert.rejects(mediaBytes('/missing'),/game file/)
   assert.equal(attempts,1)
   globalThis.fetch=async()=>{
     attempts++
     return new Response(null,{status:503,headers:{'Retry-After':'60'}})
   }
   await assert.rejects(mediaBytes('/busy'),/game file/)
   assert.equal(attempts,2)
 }finally{globalThis.fetch=request}
}

// The road, reserve and prince use the same rigid frame. Compare it with
// both art exports so a new transform or a surviving mesh is never missed.
for(const army of ['pandava','kaurava']){
 const file=new URL('../../../public/charge-ultra/models/chariot_'+army+'.glb',import.meta.url)
 const glb=readFileSync(file)
 const {scenes,nodes,animations}=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
 assert.equal(animations?.length??0,0)
 const cart=chariotFrame()
 assert.deepEqual(scenes,[{name:cart.root.name,nodes:[3]}])
 assert.deepEqual(nodes,[
    {mesh:0,name:cart.root.getObjectByName('Hull').name},
    ...cart.wheels.map((w,i)=>({mesh:i+1,name:w.name,translation:w.position.toArray()})),
    {children:[0,1,2],name:cart.root.children[0].name}
 ])
 assert.deepEqual(cart.root.children[0].children.map(o=>o.name),nodes.slice(0,3).map(o=>o.name))
 rolling(cart)(4.25,.18,.7,.16)
 assert(cart.wheels[0].rotation.x<cart.wheels[1].rotation.x)
 assert.equal(cart.root.position.y,-.37*.7)
}

// Compare all bits, including signed zero, across chunk boundaries.
for(const Index of [Uint16Array,Uint32Array]){
 const geo=new BufferGeometry(),scene=new Group(),mesh=new Mesh(geo)
 const count=162003,range=Index===Uint16Array?60000:125000
 const index=Index.from({length:count},(_,i)=>(i%2?i+3:i)%range)
 const weights=Float32Array.from({length:count*4},(_,i)=>[.375,.625,0,-0][i%4])
 const xyz=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
 geo.setIndex(new BufferAttribute(index.slice(),1))
 geo.setAttribute('skinWeight',new BufferAttribute(weights.slice(),4))
 geo.setAttribute('position',xyz)
 const shared=new Uint8Array(count*4+12).subarray(12)
 geo.setAttribute('skinIndex',new BufferAttribute(shared,4))
 scene.add(mesh,new Mesh(geo))
 assert(await compactRestStreams(scene)>index.byteLength/2)
 const attr=geo.attributes.skinWeight
 for(let i=0;i<3;i++){
   assert.deepEqual(geo.index.array,index)
   assert.deepEqual(new Uint32Array(attr.array.buffer),new Uint32Array(weights.buffer))
   assert.equal(geo.attributes.skinIndex.array,shared)
   assert.equal(geo.attributes.position,xyz)
   geo.index.onUploadCallback()
   attr.onUploadCallback()
 }
 assert.equal(await compactRestStreams(scene),0)
 attr.setX(0,.2125);attr.needsUpdate=true
 attr.onUploadCallback()
 assert.equal(attr.getX(0),Math.fround(.2125))
 const replacement=index.slice()
 geo.index.array=replacement
 geo.index.onUploadCallback()
 assert.equal(geo.index.array,replacement)
}

const digest=a=>createHash('sha256').update(a).digest('hex')
// Ask the browser for its native layout. Zero alpha must preserve
// the data in the other three channels, including for BGRA inputs.
{
 const rgba=Uint8Array.of(17,36,84,0,214,95,36,182)
 const bgra=Uint8Array.of(84,36,17,0,36,95,214,182)
 let closed=0
 const decoder=(format,bytes)=>class {
   async decode(){
     return {image:{format,copyTo(out){out.set(bytes)},allocationSize:()=>bytes.length,close(){closed++}}}
   }
   close(){closed++}
 }
 const read=(format,data)=>browserMap(new Uint8Array(),rgba.length,digest(rgba),decoder(format,data))
 assert.deepEqual(await read('BGRA',bgra),rgba)
 assert.deepEqual(await read('RGBA',rgba),rgba)
 assert.equal(await read('RGBA',bgra),undefined)
 assert.equal(await read('RGBA',rgba.slice(0,4)),undefined)
 assert.equal(await read('I420',rgba),undefined)
 assert.equal(closed,10)
 console.log('Native map decoding preserved transparent RGB and rejected altered or incomplete frames')
}
async function inspect(bytes){
 // Texture channels are checked by the production pack. Use headless
 // materials to run the actual modelling operations in Node.
 const loader=new GLTFLoader().register(parser=>{
   parser.json.materials=parser.json.materials.map(({name})=>({name}))
   return {name:'GeometryOnly'}
 })
 const {scene:actor,animations}=bytes.views?await parseModel(loader,bytes,''):
   await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 actor.traverse(o=>{if(o.isMesh&&o.material.name==='Kavacha leather gloves')trimGloves(o)})
 tailor(actor)
 collar(actor)
 throat(actor)
 refine(actor)
 kavacha(actor)
 hinges(actor)
 const rows=[]
 actor.traverseVisible(o=>{
   if(!o.isMesh)return
   const g=o.geometry
   function add(name,a){
     if(a)rows.push([o.name,name,a.itemSize,a.normalized,digest(a.array)])
   }
   add('index',g.index)
   for(const [k,a] of Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b)))add(k,a)
   for(const [k,group] of Object.entries(g.morphAttributes).sort(([a],[b])=>a.localeCompare(b)))group.forEach((a,i)=>add(k+'#'+i,a))
 })
 return {rows,clips:animations.map(c=>[c.name,c.duration,c.tracks.map(t=>[t.name,digest(t.times),digest(t.values)])])}
}

// Use a subarray to exercise non-zero offsets and protect the next
// frame against a view whose declared length crosses the boundary.
const bytes=Uint8Array.from({length:4097},(_,k)=>k*91&255)
assert.deepEqual(decode64(Buffer.from(bytes).toString('base64')),bytes)
const invalidView=async byteOffset=>{
 const json=Buffer.from(JSON.stringify({buffers:[{byteLength:8}],bufferViews:[{buffer:0,byteOffset,byteLength:4}]}))
 const len=(json.length+3)&~3
 const first=Buffer.alloc(len+32,32)
 Buffer.from(new Uint32Array([0x46546c67,2,first.length+4,len,0x4e4f534a]).buffer).copy(first)
 json.copy(first,20)
 first.writeUInt32LE(8,20+len)
 first.writeUInt32LE(0x004e4942,24+len)
 await assert.rejects(splitModel([first,Buffer.alloc(4)]),/buffer view/)
}
for(const offset of [-4,.5,2,8])await invalidView(offset)

const read=name=>readFileSync(new URL('../../assets/'+name+'.glb',import.meta.url))
const source=read('Abhimanyu-Grip')
const rig=await model(source)
const seen=new Set((await model(read('Abhimanyu'))).blocks.map(b=>b.hash))
const frames=modelFrames(rig,seen)
assert.equal(frames.length,2)
const old=await inspect(source)
assert.ok(old.rows.length>400)
const packet=await splitModel(frames.map(f=>f.bytes))
assert.equal(packet.views.length,rig.blocks.length)
for(const [i,view] of packet.views.entries())assert.ok(rig.blocks[i].bytes.equals(new Uint8Array(view)))
assert.deepEqual(await inspect(packet),old)
const copy=await splitModel(frames.map(f=>f.bytes))
assert.deepEqual(await inspect(copy),old)
console.log('Dressed hero matched all',old.rows.length,'visible buffers and',old.clips.length,'animation clips')

const original=Buffer.alloc(4096)
for(let i=0;i<original.length;i++)original[i]=(i*97^(i>>4))&255
for(let mode=0;mode<=5;mode++)for(const width of [1,2,4]){
 const plan=[[8,original.length-16,4,width,mode,4*15]]
 const bytes=Buffer.from(original)
 filter(bytes,plan,false)
 filter(bytes,plan,true)
 assert.deepEqual(bytes,original)
}
assert.throws(()=>filter(original,[[0,4096,2,4,2,0]],true),/layout/)
console.log('All reversible predictors and byte layouts passed')

// Recreate the renderer's upload callbacks across repeated context losses.
// A few levels do not enter the frustum until after the first warm-up.
for(const name of ['Retinue','Yutha']){
 const compressed=readFileSync(new URL('../../assets/Akasha/'+name+'.bin',import.meta.url))
 const data=gunzipSync(compressed)
 const buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
 const entries=decodeRetinue(buffer)
 let reads=0
 const storage=formationStorage(entries,async()=>{reads++;return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)})
 const views=[]
 function add(o){
   const array=()=>o.isTexture?o.image.data:o.array
   if(array().buffer!==buffer)return
   const upload=()=>o.isTexture?o.onUpdate(o):o.onUploadCallback()
   views.push({array,upload,hash:digest(array())})
 }
 for(const squad of entries){
   add(squad.poses)
   for(const g of squad.geometry){
     add(g.index)
     if(g.userData.print)add(g.userData.print)
     for(const a of Object.values(g.attributes))add(a)
   }
 }
 assert.ok(views.length>50)
 for(const [i,v] of views.entries())if(i%7)v.upload()
 await storage.compact()
 await storage.compact()
 if(buffer.transfer)assert.equal(buffer.byteLength,0)
 for(const [i,v] of views.entries()){
   if(i%7)assert.equal(v.array(),null)
   else{
     assert.notEqual(v.array().buffer,buffer)
     assert.equal(digest(v.array()),v.hash)
     v.upload()
     assert.equal(v.array(),null)
   }
 }
 for(let round=1;round<=2;round++){
   await storage.restore()
   await storage.restore()
   assert.equal(reads,round)
   for(const v of views){
     assert.equal(digest(v.array()),v.hash)
     v.upload()
     assert.equal(v.array(),null)
   }
 }
 console.log(name,views.length,'formation streams and maps survived two restores')
}
