import {portraitBuffers} from '../portrait-buffers.mjs'
import {skinUploads,stressRegion,queueStress} from '../../work/face-lab/runtime/volume/upload.mjs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {waterline} from '../../akasha/waterline.mjs'
import {surfaceHeight,contactCeiling} from '../../akasha/bed.mjs'
import {pressure} from '../../akasha/pressure.mjs'
import {heave} from '../../akasha/berms.mjs'
import {visibility} from '../../akasha/visibility.mjs'
import {frameStats} from './frame-stats.mjs'
import {frameClock,frameBudget} from '../../akasha/pacing.mjs'
import {comb} from '../../akasha/mane.mjs'
import {shareStorage} from '../../akasha/storage.mjs'
import {skinKernel} from '../../work/face-lab/runtime/skin-kernel.mjs'
import {portraitPages} from '../../work/face-lab/runtime/fields.mjs'
import {bullMaps,fieldReadAhead} from '../read-ahead.mjs'
import {fallenFile} from '../fallen-file.mjs'
import {frontRank} from '../ranks.mjs'
import {road as station} from '../ride.mjs'

import {gzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {rangeKey} from '../../akasha/range-key.mjs'
import {loadRanges} from '../../akasha/distance.mjs'
import {restorable,compactTextures} from '../../delivery/volumes.mjs'
import {freezePalette,poses} from '../../akasha/pose-volume.mjs'
import {indexedNormals} from '../../akasha/cloth-grid.mjs'
import {clearLens,prepareLens} from '../sightlines.mjs'

// The moving cart can see much farther down the road than the light.
// Check both lists against the exact same generated soldiers. Turning
// the light away must leave the colour pass and pose phases untouched.
{
 const root=new T.Group(),camera=new T.PerspectiveCamera(57,16/9,.06,728)
 const sun=new T.DirectionalLight()
 sun.shadow.camera.layers.enable(9)
 const off=new T.Vector3(12,19,-4)
 const g=new T.BoxGeometry()
 g.setAttribute('aBank',new T.InstancedBufferAttribute(new Float32Array(3),3))
 g.setAttribute('aCompany',new T.InstancedBufferAttribute(new Float32Array(4),4))
 const model=new T.InstancedMesh(g,new T.MeshBasicMaterial(),1)
 model.name='Kuru file • 0 / 1'
 root.add(model)
 const ranks=frontRank({root},()=>0,camera,sun)
 const s={id:'charge',scene:{kind:'scene'},mounted:true,meters:12}
 const a=station(s.meters),b=station(s.meters+21)
 camera.position.set(a.x,1.68,a.z);camera.lookAt(b.x,1,b.z);camera.updateMatrixWorld()
 const sample=(x,z)=>{
   sun.target.position.set(x,1,z)
   sun.position.copy(sun.target.position).add(off)
   ranks.update(s,{retinueMainLod:true})
   let shadows=0
   const screen=[]
   for(const batch of ranks.pool){
     if(!batch.visible)continue
     const cast=batch.layers.isEnabled(9)
     assert.equal(batch.castShadow,cast)
     assert.notEqual(batch.layers.isEnabled(0),cast)
     if(cast)shadows+=batch.count
     else screen.push(...batch.geometry.attributes.aCompany.array.slice(0,batch.count*4))
   }
   return {shadows,screen}
 }
 const near=sample(a.x,a.z),away=sample(-1000,0)
 assert(near.shadows>0&&near.screen.length>4*near.shadows)
 assert.equal(away.shadows,0)
 assert.deepEqual(near.screen,away.screen)
 assert.deepEqual(sample(a.x,a.z),near)
}
console.log('Road files respected the moving sun and preserved visible phases')

// The packed path is used on caparisons, armour and ground. Include open
// seams, an isolated vertex and a degenerate face in the reference.
{
 const g=new T.SphereGeometry(1,38,29)
 const p=g.attributes.position
 for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+.07*Math.sin(.81*i))
 g.index.array.fill(0,0,12)
 g.deleteAttribute('normal')
 const other=g.clone()
 other.computeVertexNormals()
 indexedNormals(g)
 assert.deepEqual(g.attributes.normal.array,other.attributes.normal.array)
}

// Staging camera clearance over multiple paint frames must keep every
// world-space obstruction. Include instanced trees and a static wreck.
{
 const root=new T.Group(),g=new T.BoxGeometry(.5,.5,.5,5,5,5)
 const trees=new T.InstancedMesh(g,new T.MeshBasicMaterial(),2)
 trees.name='Windbreak'
 trees.setMatrixAt(0,new T.Matrix4().makeTranslation(4,1,0))
 trees.setMatrixAt(1,new T.Matrix4().makeTranslation(-6,1,0))
 const wreck=new T.Mesh(g)
 wreck.name='Chariot wreck'
 wreck.position.set(-4,1,0)
 root.add(trees,wreck)
 const world={stage:{root},soil:()=>0},sync=clearLens(world),staged=await prepareLens(world)
 for(const x of [-6,-4,4])assert(staged.gap(x,1,0)<.4)
 for(let i=-74;i<=74;i++){
   const x=i*.17
   assert.equal(staged.gap(x,1,.1),sync.gap(x,1,.1))
 }
}

// An empty bone chain must still deform the skin, and a weapon attached
// between frames must be found during every draw, including a reverse shot.
{
 const scene=new T.Scene(),hip=new T.Bone(),grip=new T.Bone(),sword=new T.Mesh()
 scene.add(hip);hip.add(grip)
 const pass=poses(scene)
 for(const held of [false,true,false]){
   if(held)grip.add(sword)
   else sword.removeFromParent()
   hip.position.x+=.2
   grip.position.x+=.05
   for(const shadow of [true,false]){
     pass.start(shadow)
     const list=[]
     scene.traverseVisible(o=>list.push(o))
     assert.equal(list.includes(sword),held)
     assert.equal(list.includes(hip),held)
     assert(Math.abs(grip.matrixWorld.elements[12]-hip.position.x-grip.position.x)<1e-6)
     pass.end()
     assert(hip.visible&&grip.visible&&scene.matrixWorldAutoUpdate)
   }
 }
 pass.dispose()
}

// A prop can share the skin palette without sharing a single joint with
// the character. Check secondary weights, a hidden garment, reuse between
// passes, and the full-palette fallback when a new prop is attached.
for(const late of ['attachment','edit']){
 const scene=new T.Scene(),bones=Array.from({length:600},()=>new T.Bone())
 scene.add(...bones)
 const skeleton=new T.Skeleton(bones)
 skeleton.computeBoneTexture()
 function wear(j,k){
   const mesh=new T.SkinnedMesh(),g=mesh.geometry
   g.setAttribute('position',new T.Float32BufferAttribute([.3,0,.5],3))
   g.setAttribute('skinIndex',new T.Uint16BufferAttribute([j,0,0,k],4))
   g.setAttribute('skinWeight',new T.Float32BufferAttribute([.75,0,0,.25],4))
   mesh.bind(skeleton,new T.Matrix4())
   scene.add(mesh)
   return mesh
 }
 const body=wear(0,59),cape=wear(92,581)
 cape.visible=false
 // A second skeleton can sample an otherwise unused terminal joint.
 const other=wear(0,0)
 other.bind(new T.Skeleton([bones[378]]),new T.Matrix4())
 let visits=0
 const socket=bones[599],compose=socket.updateMatrix
 socket.updateMatrix=function(){visits++;return compose.call(this)}
 const pass=poses(scene)
 visits=0
 function sample(ids){
   for(let i=0;i<bones.length;i++){
     bones[i].position.x+=i*.017-.03
     bones[i].rotation.y+=.071
   }
   const version=skeleton.boneTexture.version
   pass.start(true)
   skeleton.update()
   pass.end()
   pass.start()
   skeleton.update()
   pass.end()
   assert.equal(skeleton.boneTexture.version,version+1)
   const data=skeleton.boneMatrices.slice()
   T.Skeleton.prototype.update.call(skeleton)
   for(const i of ids){
     const block=row=>row.subarray(i*16,i*16+16)
     assert.deepEqual(block(data),block(skeleton.boneMatrices))
   }
   return data
 }
 const ids=[0,59,92,581]
 assert.equal(sample(ids)[599*16+12],0,'unused socket was copied')
 assert.equal(visits,0,'unbound control bone was composed during a draw')
 assert.equal(bones[378].matrixWorld.elements[12],bones[378].position.x)
 const fixed=freezePalette(skeleton)
 const saved=fixed.boneMatrices.slice()
 const fallen=new T.SkinnedMesh(body.geometry)
 fallen.bind(fixed,new T.Matrix4())
 scene.add(fallen)
 sample(ids)
 fixed.update()
 assert.deepEqual(fixed.boneMatrices,saved,'an earlier fall followed the live guard')
 assert.equal(visits,0,'a frozen guard activated unused sockets on the live rig')
 const prop=new T.Object3D()
 prop.position.set(-.13,.89,1.17)
 socket.add(prop)
 cape.visible=true
 sample(ids)
 assert(visits>0,'new equipment did not wake its socket')
 const held=prop.matrixWorld.clone()
 prop.updateWorldMatrix(true,false)
 assert.deepEqual(prop.matrixWorld.elements,held.elements)
 socket.remove(prop)
 if(late==='attachment')wear(190,599)
 else{
   const attr=body.geometry.attributes.skinIndex
   attr.setW(0,599)
   attr.needsUpdate=true
 }
 const data=sample([599])
 scene.updateMatrixWorld(true)
 T.Skeleton.prototype.update.call(skeleton)
 assert.deepEqual(data,skeleton.boneMatrices,'changed bindings require a complete pose')
 fixed.dispose()
 other.skeleton.dispose()
 pass.dispose()
 assert.equal(skeleton.update,T.Skeleton.prototype.update)
 skeleton.dispose()
}
console.log('Shared skeleton palettes matched all weighted joints and updated late attachments')

// A tiny compressed range switches resolution between the two views.
// Reflections have a separate budget, but motion must use the same
// triangles as the main scene, even for a large camera displacement.
{
 await MeshoptEncoder.ready
 const g=new T.PlaneGeometry(1,1,76,76),piece=new T.Mesh(g)
 const compressed=MeshoptEncoder.encodeIndexBuffer(new Uint32Array([0,1,2]),3,4)
 const entry={n:g.attributes.position.count,counts:[g.index.count],
   records:[{sizes:[3],bytes:compressed.length,start:0,error:.01}]}
 const payload=Buffer.from(JSON.stringify({[rangeKey(piece)]:entry}))
 const header=Buffer.alloc(4)
 header.writeUInt32LE(4+payload.length)
 const lod=await loadRanges(new Response(gzipSync(Buffer.concat([header,payload,compressed]))))
 lod.mount(piece)
 const cam=new T.PerspectiveCamera(90,1,.01,120)
 const target={height:200,texture:{}},driver={getRenderTarget:()=>target}
 function sample(name,distance){
   target.texture.name=name
   cam.position.z=distance;cam.updateMatrixWorld()
   piece.onBeforeRender(driver,null,cam,g,piece.material)
   const topology=g.index
   piece.onAfterRender(driver,null,cam,g,piece.material)
   return topology
 }
 for(const lite of [false,true]){
   lod.start({motionLite:lite})
   assert.equal(sample('Scene.HDR',1.1),g.index)
   assert.equal(sample('Rain • reflected field',6).count,3)
   assert.equal(sample('TAA.Velocity',1.1),g.index)
   const lodFar=sample('Scene.HDR',2.4)
   assert.equal(lodFar.count,3)
   assert.equal(sample('TAA.Velocity',2.4),lodFar)
 }
 g.dispose();piece.material.dispose()
}

// The uploaded GPU topology can be reused for many draws. A CPU reader
// or a new GL context must get every index back from the retained stream.
for(const side of [80,258]){
 const g=new T.PlaneGeometry(1,1,side,side),piece=new T.Mesh(g)
 const indices=g.index.array.slice(0,12000)
 const compressed=MeshoptEncoder.encodeIndexBuffer(indices,indices.length,indices.BYTES_PER_ELEMENT)
 const entry={n:g.attributes.position.count,counts:[g.index.count],
   records:[{sizes:[indices.length],bytes:compressed.length,start:0,error:.01}]}
 const payload=Buffer.from(JSON.stringify({[rangeKey(piece)]:entry}))
 const header=Buffer.alloc(4)
 header.writeUInt32LE(4+payload.length)
 const lod=await loadRanges(new Response(gzipSync(Buffer.concat([header,payload,compressed]))))
 const {index}=lod.snapshot(piece)
 const first=index.array
 assert.equal(index.count,indices.length)
 index.onUploadCallback()
 assert.notEqual(index.array,first)
 assert.deepEqual(index.array,first)
 assert.equal(index.array.BYTES_PER_ELEMENT,indices.BYTES_PER_ELEMENT)
 g.dispose();piece.material.dispose()
}
{
 const data=Uint8Array.from({length:64},(_,i)=>i*3)
 const t=new T.Data3DTexture(data,4,2,2)
 let reads=0
 restorable(t,async()=>{reads++;return data.slice()})
 t.onUpdate(t)
 assert.equal(t.image.data,data)
 const restore=compactTextures(t,null)
 for(let i=1;i<=2;i++){
   assert.equal(t.image.data,null)
   await restore();await restore()
   assert.equal(reads,i)
   assert.deepEqual(t.image.data,data)
   t.onUpdate(t)
 }
 t.dispose()
}

{
 const smooth=new Array(45).fill(16)
 assert.equal(frameStats(smooth.slice(1)).floor,null)
 assert.equal(frameStats(smooth).floor,62.5)
 const burst=frameStats([...smooth,...new Array(45).fill(32),...smooth])
 assert.equal(burst.floor,31.25)
 assert.equal(burst.late,45)
 assert.ok(burst.mean>45)
}
const dt=frameClock()
let time=0,sim=0
for(let i=0;i<300;i++){
 const frame=[.0166,.0167,.0167][i%3]
 const step=dt(frame)
 assert.equal(step,2/120)
 time+=frame
 sim+=step
}
for(let i=0;i<300;i++){
 const frame=[1/60,1/60,1/30,1/144,1/48,.0484][i%6]
 time+=frame
 sim+=dt(frame)
 assert.ok(Math.abs(sim-time)<.00076,'wall time must carry through missed refreshes')
}
assert.equal(dt(0),0)
assert.equal(dt(.1),.1)

const budget=frameBudget()
budget.resize(1920,1080)
const initial=budget.scale
const run=(n,seconds)=>{for(let i=0;i<n;i++)budget.sample(seconds)}
run(20,1/60)
budget.sample(.087)
run(25,1/60)
assert.equal(budget.scale,initial,'ignore a single hitch')
run(160,1/45)
assert.equal(budget.scale,initial,'stable at the target rate')
run(90,1/30)
assert.ok(budget.scale<initial,'back off when persistently over budget')
run(300,1/25)
const low=budget.scale
assert.ok(low>=.60)
run(120,1/60)
assert.equal(budget.scale,low,'wait for sustained recovery')
run(1200,1/60)
assert.ok(budget.scale>initial&&budget.scale<=1)
budget.resize(1280,720)
assert.equal(budget.scale,1)
run(300,1/30)
assert.ok(budget.scale>=.80&&budget.scale<1)
console.log('Frame timing and automatic resolution passed')

const forecast=frameBudget(),guesses=[]
forecast.resize(1920,1080)
const startScale=forecast.scale
const forecastStep=()=>forecast.sample(1/30,s=>guesses.push(s))
for(let i=0;i<19;i++)forecastStep()
assert.equal(guesses.length,0)
for(let i=19;i<22;i++)forecastStep()
assert.equal(forecast.scale,startScale,'preparing a target must not change the current frame')
assert.ok(guesses.length>=2)
forecastStep()
assert.ok(forecast.scale<startScale)
assert.ok(guesses.every(s=>s===forecast.scale))

// Share only complete, identical banks. A different normal in just one
// target, or a different mode, must get its own renderer texture.
function face(variant){
 const g=new T.BufferGeometry()
 const stream=()=>new T.BufferAttribute(new Float32Array(3*2200),3)
 g.setAttribute('position',stream())
 g.morphTargetsRelative=variant!=='absolute'
 g.morphAttributes.position=[stream(),stream()]
 g.morphAttributes.normal=[stream(),stream()]
 if(variant==='bent')g.morphAttributes.normal[1].setY(18,.5)
 return new T.Mesh(g)
}
{
 const controls=Array.from({length:11},(_,i)=>({base:i*10,N:9,l:.3+.05*i}))
 const [bay,white]=comb({rows:[controls],forelocks:controls,horsetail:controls},0)
 assert.equal(bay.index,white.index)
 assert.equal(bay.attributes.pull.itemSize,2)
 for(const [key,a] of Object.entries(bay.attributes)){
   assert.equal(a.count,bay.attributes.position.count)
   if(key==='color')assert.notDeepEqual(a.array,white.attributes.color.array)
   else assert.equal(a,white.attributes[key])
 }
}
const a=face(),b=face(),bent=face('bent'),absolute=face('absolute')
shareStorage(a,b,bent,absolute)
assert.equal(b.geometry.morphSource,a.geometry)
assert.notEqual(a.geometry.attributes.position,b.geometry.attributes.position)
assert.equal(bent.geometry.morphSource,undefined)
assert.equal(absolute.geometry.morphSource,undefined)
assert.notEqual(bent.geometry.morphAttributes.normal[1],b.geometry.morphAttributes.normal[1])
b.morphTargetInfluences[0]=1
assert.equal(a.morphTargetInfluences[0],0)
{
 const scene=new T.Scene(),group=new T.Group()
 const camera=new T.PerspectiveCamera()
 const file=fallenFile({scene,camera,soil:()=>0,
   stage:{detail:{snapshot:()=>null}}})
 b.geometry.setIndex([0,1,2])
 group.add(b)
 const guard={name:'Guard',x:0,z:-4}
 file.record(guard,group)
 const frozen=file.root.children[0].children[0]
 assert.notEqual(frozen.geometry,b.geometry)
 assert.equal(frozen.geometry.morphSource,a.geometry)
 b.morphTargetInfluences[0]=.25
 assert.equal(frozen.morphTargetInfluences[0],1)
 const old=file.root.children[0]
 file.update({time:1,men:[guard]})
 assert(!old.visible,'A live rig and its saved copy overlapped')
 file.update({time:2,men:[]})
 assert(old.visible)
 camera.rotation.y=Math.PI;camera.updateMatrixWorld()
 file.update({time:3,men:[]})
 assert(!old.visible)
 camera.rotation.y=0;camera.updateMatrixWorld()
 file.update({time:3.5,men:[]})
 assert(old.visible,'A quick turn removed the fallen guard')
 camera.rotation.y=Math.PI;camera.updateMatrixWorld()
 file.update({time:4,men:[]})
 file.update({time:5,men:[]})
 assert.equal(file.root.children.length,0)
 file.record(guard,group)
 file.reset()
 assert.equal(file.root.children.length,0)
}
console.log('Render target forecasts and independent facial animation passed')

{
 const pack=(id,weight,normalized=false)=>{
   const g=new T.BufferGeometry()
   const indices=new Uint16Array(4*4096),weights=new Float32Array(indices.length)
   indices[indices.length-1]=id
   weights[weights.length-1]=weight
   g.setAttribute('skinIndex',new T.BufferAttribute(indices,4,normalized))
   g.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
   const mesh=new T.Mesh(g)
   shareStorage(mesh)
   const {skinIndex,skinWeight}=g.attributes
   assert.deepEqual(Uint16Array.from(skinIndex.array),indices)
   assert.deepEqual(Float32Array.from(skinWeight.array),weights)
   return [skinIndex.array.BYTES_PER_ELEMENT,skinWeight.array.BYTES_PER_ELEMENT]
 }
 assert.deepEqual(pack(255,1),[1,1])
 assert.deepEqual(pack(256,.999),[2,4])
 assert.deepEqual(pack(1,-0,true),[2,4])
}
console.log('Joint indices and rigid skin weights packed without rounding')

// Sparse rows have different lengths, inactive vertices and non-consecutive
// controls. The second blend must start from rest even with a shared bank.
{
 const count=1613
 // Straddle both tile boundaries. Cover unsorted vertex lists, multiple
 // contributions from one action, position-only offsets and a partial tile.
 const bank=[[0,2,3,6,767,768,769,1536],[2,1,0,1600,6],[768,3,1535,6,2,2],
   [3,0,6,769],[0,3,6,1612]].map((list,k)=>({
     ids:Uint32Array.from(list),
     xyz:Float32Array.from({length:list.length*3},(_,i)=>Math.cos(i*.181+k)),
     norm:k===3?null:Float32Array.from({length:list.length*3},(_,i)=>Math.sin(i*.331-k)),
   }))
 const kernel=skinKernel(bank,count)
 assert.ok(kernel,'Reference Node should support the WebAssembly SIMD implementation')
 const field=phase=>Float32Array.from({length:count*3},(_,i)=>Math.sin(phase+i))
 const rest={position:{array:field(.4)},normal:{array:field(2.6)}}
 const xyz=new Float32Array(count*3),norm=new Float32Array(count*3)
 for(const values of [Float32Array.of(.7,0,-1,.1,.333),Float32Array.of(0,1,.2,0,-.005),new Float32Array(5)]){
   const p=Float64Array.from(rest.position.array),n=Float64Array.from(rest.normal.array)
   for(const [k,row] of bank.entries()){
     const w=values[k]
     if(!w)continue
     for(let i=0;i<row.ids.length;i++)for(let j=0;j<3;j++){
       p[3*row.ids[i]+j]+=row.xyz[i*3+j]*w
       if(row.norm)n[3*row.ids[i]+j]+=row.norm[i*3+j]*w
     }
   }
   kernel.blend(rest,values,xyz,norm)
   assert.deepEqual(xyz,Float32Array.from(p))
   assert.deepEqual(norm,Float32Array.from(n))
 }
 console.log('SIMD matched the reference positions and normals on every blend')
}

// The same soldier must appear exactly once, with his own animation data,
// across level transitions. The reflection and main view share placements.
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.05,80)
const rank=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4)
const phase=new T.InstancedBufferAttribute(new Float32Array([1,2,3,4]),1)
rank.name='Kuru file • test'
rank.geometry.setAttribute('aCompany',phase)
rank.castShadow=true
rank.userData.envelope=.1
rank.userData.arenaRows=[0,2,3]
rank.userData.lowDetail={geometry:new T.BoxGeometry()}
rank.userData.fieldDetail={geometry:new T.BoxGeometry(),material:new T.MeshBasicMaterial()}
for(const [i,z] of [-2,-7,-16,6].entries())rank.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z))
scene.add(rank)
const draw=visibility(scene,new T.Vector3(0,1,0))
function inspect(height,options,mirror=false){
 const slots=[]
 const renderer={
   getRenderTarget:()=>({height,texture:{name:mirror?'Rain • reflected field':'Scene.HDR'}}),
   render(){
     for(const mesh of scene.children){
       const ids=[]
       if(mesh.visible&&mesh.layers.test(camera.layers)){
         for(let j=0;j<mesh.count;j++)ids.push(mesh.geometry.attributes.aCompany.getX(j))
       }
       slots.push(ids)
     }
   }
 }
 draw(renderer,camera,options,mirror)
 assert.equal(rank.geometry.attributes.aCompany,phase)
 assert.equal(rank.count,4)
 assert(rank.castShadow)
 assert(scene.children.slice(1).every(o=>!o.visible))
 return slots
}
const balanced={fastShadow:true,retinueMainLod:true}
assert.deepEqual(inspect(1024,balanced),[[1],[2],[3]])
assert.deepEqual(inspect(1024,{...balanced,innerArena:true}),[[1],[],[3]])
assert.deepEqual(inspect(1450,balanced),[[1],[2],[3]])
assert.deepEqual(inspect(1850,balanced),[[1,2],[],[3]])
assert.deepEqual(inspect(1024,{},true),[[],[1,2,3],[]])
assert.deepEqual(inspect(1024,{}),[[1,2,3],[],[]])
console.log('Crowd detail, hysteresis and instance restoration passed')
// An unchanged prefix need not move when a camera reveals a new soldier.
// Keep the last pending range if a pass was culled before reaching WebGL.
{
 const s=new T.Scene(),cam=new T.OrthographicCamera(-1,7,1,-1,.1,9)
 const o=new T.InstancedMesh(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial(),7)
 const attr=new T.InstancedBufferAttribute(Float32Array.from([1,2,3,4,5,6,7]),1)
 o.geometry.setAttribute('rank',attr)
 o.userData.envelope=.05
 for(let i=0;i<7;i++)o.setMatrixAt(i,new T.Matrix4().makeTranslation(i*2,0,-2))
 s.add(o)
 const draw=visibility(s,new T.Vector3(0,1,0))
 const uploaded=new Map()
 function check(n,start,end,full=false,submit=true){
   cam.right=n*2-1
   cam.updateProjectionMatrix()
   const render=()=>{
     assert.equal(o.count,n)
     for(const [src,dst] of [[o.instanceMatrix,matrix],[o.geometry.attributes.rank,attr]]){
       const width=src.itemSize,from=full&&width===1?0:start
       const expected=from===end?[]:[{start:from*width,count:(end-from)*width}]
       assert.deepEqual(src.updateRanges,expected)
       if(!submit)continue
       if(!uploaded.has(src))uploaded.set(src,new Float32Array(src.array.length))
       const actual=uploaded.get(src)
       for(const {start,count} of src.updateRanges)actual.set(src.array.subarray(start,start+count),start)
       assert.deepEqual(actual.subarray(0,n*width),dst.array.subarray(0,n*width))
       src.clearUpdateRanges()
     }
   }
   draw({render,getRenderTarget:()=>({height:1080})},cam,{},true)
   assert.equal(o.instanceMatrix,matrix)
   assert.equal(o.geometry.attributes.rank,attr)
 }
 const matrix=o.instanceMatrix
 check(3,0,3)
 check(4,3,4,false,false)
 check(5,3,5)
 check(2,2,2)
 attr.setX(0,47);attr.needsUpdate=true
 check(4,2,4,true)
 check(4,4,4)
 console.log('Incremental army uploads preserved order, skipped passes and changed phases')
}

{
 const make=()=>new T.BufferAttribute(new Float32Array(81000),3)
 const position=make(),normal=make(),faceStress=make(),face={geometry:{attributes:{position,normal,faceStress}}}
 const mask=new Uint8Array(position.count)
 mask[399]=1
 skinUploads(position,mask)
 stressRegion(face,marked=>{marked[20020]=1})
 queueStress(face)
 const rows=[{start:1197,count:3},{start:60060,count:3}]
 assert.deepEqual(position.updateRanges,rows)
 assert.deepEqual(normal.updateRanges,rows)
 assert.deepEqual(faceStress.updateRanges,rows.slice(1))
 stressRegion(face,marked=>{marked[401]=1})
 queueStress(face)
 const expanded=[{start:1197,count:9},rows[1]]
 assert.deepEqual(position.updateRanges,expanded)
 assert.deepEqual(normal.updateRanges,expanded)
 assert.deepEqual(faceStress.updateRanges,[{start:1203,count:3},rows[1]])
 console.log('Facial updates included all muscle, volume and newly fitted contact regions')

 position.setUsage(T.DynamicDrawUsage)
 const streams=portraitBuffers([{face}]),attributes=face.geometry.attributes
 const targets=new Map()
 let spare
 for(let n=0;n<13;n++){
   if(n!==5){
     position.setX(n%2?399:20020,n+1)
     position.needsUpdate=true
     queueStress(face)
   }
   try{
     streams.begin()
     assert.equal(attributes.normal,normal,'Static attribute should stay bound')
     const bound=attributes.position
     if(n===1){spare=bound;assert.notEqual(spare,position)}
     assert.equal(bound,n===5?position:(n<5?n:n-1)%2?spare:position)
     assert.equal(bound.array,position.array)
     // Keep drawing with the previous visible expression when the
     // solver holds a pose. Simulate two passes skipped by culling.
     if(n===6||n===7)continue
     if(!targets.has(bound))targets.set(bound,bound.array.slice())
     const copy=targets.get(bound)
     for(const {start,count} of bound.updateRanges)copy.set(bound.array.subarray(start,start+count),start)
     assert.deepEqual(copy,position.array)
     bound.clearUpdateRanges()
   }finally{streams.end()}
   assert.equal(attributes.position,position)
 }
 assert.equal(targets.size,2)
 console.log('Portrait buffers shared one CPU array and restored the latest visible pose')
}


// Contact queries use the same irregular A–D triangles as the rendered
// ground. A footprint may move y after the horizontal index has been built.
const xs=[-160,-1,-.25,0,.03125,12],zs=[-2,-.125,.75,200]
const points=new T.Float32BufferAttribute(zs.flatMap(z=>xs.flatMap(x=>[x,0,z])),3)
const ground=surfaceHeight(points,xs.length)
const vertex=(i,j)=>i+j*xs.length
for(let i=0;i<points.count;i++)points.setY(i,Math.sin(i))
for(let j=0;j+1<zs.length;j++)for(let i=0;i+1<xs.length;i++){
 const at=(a,b)=>points.getY(vertex(i+a,j+b))
 for(const [u,v] of [[0,0],[.25,.75],[.875,.25],[.5,.5],[1,1],[1,0],[0,1]]){
   const x=xs[i]+u*(xs[i+1]-xs[i]),z=zs[j]+v*(zs[j+1]-zs[j])
   const expected=(1-Math.max(u,v))*at(0,0)+Math.min(u,v)*at(1,1)+Math.abs(u-v)*(u>v?at(1,0):at(0,1))
   assert.ok(Math.abs(ground(x,z)-expected)<1e-9)
 }
}
assert.equal(ground(-500,-300),points.getY(0))
assert.equal(ground(500,300),points.getY(points.count-1))
const cap=contactCeiling(points,xs.length)
for(let revision=0;revision<4;revision++){
 for(let i=0;i<points.count;i++)points.setY(i,.03*Math.cos(i*1.17+revision*4)+revision*.06)
 for(const dx of [0,-1e-7,.04125,.124999]){
   for(let j=-128;j<128;j+=3)for(let i=-128;i<128;i++){
     const x=i*.125+dx,z=j*.125+dx
     assert.ok(ground(x,z)<=cap(x,z,revision),'Raised terrain was rejected by its ceiling')
   }
 }
}
assert.equal(cap(16,0,4),Infinity)
assert.equal(cap(-16.01,0,4),Infinity)
for(let i=0;i<points.count;i++)points.setY(i,Math.sin(i))
console.log('Ground sampling passed after deformation and across grid boundaries')

// A round switch should not rebuild the original wheel tracks unless
// something actually wrote to the soil. A real heel print must still reset.
const soil=pressure(xs,zs)
soil.fit(points)
soil.stampFootstep(-1,-.125)
soil.seal()
soil.update(0)
const image=soil.trailUniform.value,initialVersion=image.version
const boot=()=>soil.foot(.03125,-.125)
const sealedHeight=boot()
const sealedImage=image.image.data.slice()
soil.sole(.03125,-.125,0)
soil.restore()
soil.update(0)
assert.equal(image.version,initialVersion,'Unchanged bed triggered another upload')
assert.equal(boot(),sealedHeight)
soil.sole(.03125,-.125,0)
soil.update(1/60)
assert.notEqual(boot(),sealedHeight)
assert(image.updateRanges.length>0)
image.clearUpdateRanges()
soil.restore()
soil.update(0)
assert(image.updateRanges.length>0,'A single footprint forced a full 36 MiB terrain upload')
assert(image.updateRanges.reduce((n,r)=>n+r.count,0)<65536)
assert.deepEqual(image.image.data,sealedImage)
assert.equal(boot(),sealedHeight)
assert.equal(image.version,initialVersion+2)
soil.restore()
soil.update(0)
assert.equal(image.version,initialVersion+2)
// The heel and wheel can overlap an existing mark, each other and a
// tile boundary. Reconstruct just what a partial GPU upload would change.
for(const direction of [1,-1]){
 for(let i=0;i<8;i++){
   soil.sole(-1+i*.051,-.125,direction*i*.25)
   soil.stampWheelPair(-.21,-.14,direction*.03)
   soil.sole(direction*17.98,-4+direction*17.99,0)
   soil.update(1/60)
 }
 const uploaded=image.image.data.slice()
 image.clearUpdateRanges()
 soil.restore()
 soil.update(0)
 for(const {start,count} of image.updateRanges){
   assert.equal(Math.floor(start/(4*3072)),Math.floor((start+count-1)/(4*3072)))
   uploaded.set(image.image.data.subarray(start,start+count),start)
 }
 assert.deepEqual(uploaded,sealedImage)
 assert.deepEqual(image.image.data,sealedImage)
 assert.equal(boot(),sealedHeight)
}
soil.dispose()
console.log('Terrain restored only after an actual footprint')

// The movie owns presentation. Prefetch only in spare time, never queue
// multiple callbacks, and leave no callback alive at a skip or handoff.
{
 const jobs=new Map(),reads=[]
 let job=0
 globalThis.requestIdleCallback=fn=>{jobs.set(++job,fn);return job}
 globalThis.cancelIdleCallback=id=>jobs.delete(id)
 const actors=['hero','archer','guard','driver'].map(kind=>({kind,rig:{readAhead(){reads.push(kind)}}}))
 const c={at:0,duration:10,film:{next:'crossfire',rest:[]}}
 const warm=fieldReadAhead(new T.Scene(),{faces:{actors}})
 const run=ms=>{
   warm.schedule(c)
   warm.schedule(c)
   assert.equal(jobs.size,1)
   const fn=jobs.get(job)
   jobs.delete(job)
   fn({timeRemaining:()=>ms})
 }
 try{
   warm.schedule(c)
   assert.equal(jobs.size,0)
   c.at=6
   run(5);run(1)
   assert.deepEqual(reads,[])
   run(5);run(5);run(5)
   assert.deepEqual(reads,['hero','archer'])
   for(const [next,expected] of [['charge','driver'],['six','archer'],['vanguard','guard']]){
     warm.stop()
     c.film.next=next
     reads.length=0
     run(5);run(5);run(5);run(5)
     assert.deepEqual(reads,['hero',expected])
   }
   warm.schedule(c)
   warm.stop()
   assert.equal(jobs.size,0)
   c.returning=true
   warm.schedule(c)
   assert.equal(jobs.size,0)
 }finally{
   delete globalThis.requestIdleCallback
   delete globalThis.cancelIdleCallback
 }
}
console.log('Cinematic read-ahead respected the idle budget and cancelled on skip')

{
 const group=new T.Group(),mesh=new T.Mesh(),map=new T.Texture(),orm=new T.Texture()
 mesh.name='Gaja • war elephant'
 mesh.material=new T.MeshStandardMaterial({map,roughnessMap:orm,metalnessMap:orm})
 const armour=new T.Mesh(),g=armour.geometry
 armour.name='Chased caparison'
 for(const [key,width] of Object.entries({position:3,normal:3,color:3,uv:2,finishFrame:4,skinWeight:4})){
   g.setAttribute(key,new T.BufferAttribute(new Float32Array(257*width),width))
 }
 g.setIndex([0,1,2])
 group.add(mesh,armour)
 const fight={foes:Array(6).fill({group})}
 const original={}
 let active=original,calls=0
 const sample=bullMaps({getRenderTarget:()=>active,setRenderTarget(rt){active=rt},
   render(batch){
     calls++
     assert.notEqual(active,original)
     assert.deepEqual(batch.children[0].material.uniforms.sheets.value,[map,orm])
     assert.equal(batch.children.length,2)
     const proxy=batch.children[1].geometry
     assert.equal(proxy.attributes.weights,g.attributes.skinWeight)
     assert.equal(proxy.attributes.position,g.attributes.position)
     assert.deepEqual([...proxy.index.array],[0,128,256])
     assert.deepEqual([...g.index.array],[0,1,2])
     if(calls===2)throw Error('Interrupted draw')
   }},fight)
 sample()
 sample(false)
 assert.equal(calls,1)
 assert.equal(active,original)
 assert.throws(()=>sample(),/Interrupted draw/)
 assert.equal(active,original)
}
console.log('Bull sampled shared maps and armour without changing the source or active render target')

// Registration also happens lazily when an actor first fits the jaw and
// cheek. A narrow slice and a wider one share a cursor, never a copy or
// write to the actor's pose. A spent deadline must interrupt either walk.
{
 const pages=portraitPages(),clock=globalThis.performance
 const data=new Float32Array(65536).fill(.125)
 const original=data.slice()
 let polls=0
 try{
   globalThis.performance={now(){return ++polls}}
   pages.readAhead(Infinity)
   assert.equal(polls,0)
   pages.include(data.subarray(512,20000),null)
   pages.readAhead(0,true)
   assert.equal(polls,1,'read-ahead ignored the deadline')
   pages.include(data.subarray(20000))
   polls=0
   pages.readAhead(Infinity)
   const narrow=polls
   polls=0
   pages.readAhead(Infinity,true)
   assert(narrow>1&&polls>narrow&&polls<=256,'unbounded portrait walk')
   assert.deepEqual(data,original)
 }finally{globalThis.performance=clock}
}
console.log('Portrait preparation respected the deadline and preserved live buffers')

// Move a detailed road patch across a tile and back again. Check both
// CPU indices and the slice the driver actually receives on each reuse.
const road=new T.Mesh(new T.BufferGeometry())
const size=33
const xy=new T.BufferAttribute(new Float32Array(size*size*3),3)
for(let j=0;j<size;j++)for(let i=0;i<size;i++)xy.setXYZ(j*size+i,32+i,0,j)
for(const name of ['position','normal','aSilt'])road.geometry.setAttribute(name,xy)
const indices=new T.BufferAttribute(Uint32Array.from({length:32*32*6},(_,i)=>i),1)
const tile={i:0,j:0,w:32,h:32,detail:[indices]}
const path=heave(road,[tile],size,size,0,0,{height:()=>0,berm:{value:new T.Vector4()}})
const copies=new Map()
for(const z of [9,11,18,15,22,19,24,7,8,2]){
 camera.position.set(48,1,z+1.351)
 camera.updateMatrixWorld()
 assert(path.select(camera,{}))
 const {open,remaining}=tile
 if(!copies.has(open))copies.set(open,open.array.slice())
 const copy=copies.get(open)
 for(const {start,count} of open.updateRanges)copy.set(open.array.subarray(start,start+count),start)
 const expected=indices.array.filter(k=>{
   const x=Math.floor(k/6)%32,y=Math.floor(k/192)
   return x<8||x>=24||y<z-8||y>=z+8
 })
 assert.deepEqual(copy.subarray(0,remaining),expected)
 path.restore()
}
assert.equal(copies.size,2)
console.log('Alternating terrain buffers matched the reference cuts')

// Sorting consults geometry bounds even with frustum culling disabled.
// Check dormant emitters too, including those beyond the first three clips.
const tracks=Array.from({length:3},()=>({
 position:new T.BufferAttribute(new Int16Array(3),3),
 velocity:new T.BufferAttribute(new Int8Array(3),3),
 tag:new T.BufferAttribute(new Uint8Array(1),1,true),
}))
const water=waterline({},tracks,{uLens:{value:new T.Matrix4()},tDepth:{value:null}})
const warmDraws=[]
let links=0,retired=0
const staging={
 SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,
 fenceSync(){return {}},flush(){},clientWaitSync(){return 0},
 isContextLost:()=>false,deleteSync(){retired++},
}
await water.prewarm({getContext:()=>staging,async compileAsync(){links++},compile(){},render(scene){
 assert.equal(links,2)
 assert.equal(retired,Math.floor(warmDraws.length/2))
 assert.ok(scene.children.length>tracks.length)
 const seen=[]
 for(const o of scene.children){
   assert.ok(o.geometry.boundingSphere,'Missing splash sort bounds')
   if(!o.visible)continue
   assert.equal(o.geometry.drawRange.count,1)
   seen.push(o.geometry.attributes.position)
 }
 warmDraws.push(seen)
}},camera)
assert.deepEqual(warmDraws,tracks.flatMap(c=>[[c.position],[c.position]]))
assert.equal(retired,tracks.length)
water.dispose()
console.log('Splash uploads and sort bounds passed')
