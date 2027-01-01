import {yieldTask,sliceBudget} from './loading.mjs'
import {compactRestStreams} from './rest-streams.mjs'
// Compile with the same PMREM, lighting and linear HDR output as the field.
// A compile on the default framebuffer warms a different program in Three.
// Draw the cast once as well: compilation alone doesn't upload the GLBs,
// initialise morph atlases or exercise the first shadow draw.
import * as T from 'three'

const cues=new Set(['Shattered sun dhal','Vanguard • spear glint','Carbon steel • cinders',
 'Loess','Hot metal','Spear tell','Elephant lane','Spear slam','The closing ring','Split silk pennant',
 'The answering arrow','Throwing spear'])

// compileAsync resolves programs, but Three only uploads element buffers
// when binding a draw. Zero-length draws keep the loader cheap and avoid
// touching the live meshes' visibility, draw ranges or LOD hysteresis.
function primeIndices(renderer,camera,indices){
 const batch=new T.Scene(),geo=new T.BufferGeometry(),mat=new T.MeshBasicMaterial()
 geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0],3))
 geo.setDrawRange(0,0)
 for(const index of indices){
   const proxy=new T.Mesh(geo,mat)
   proxy.frustumCulled=false
   proxy.onBeforeRender=()=>{geo.index=index}
   batch.add(proxy)
 }
 try{renderer.render(batch,camera)}
 finally{
   geo.setIndex(null) // the borrowed buffers belong to the field
   geo.dispose();mat.dispose()
 }
}

// A driver may defer the expensive native pipeline work until a draw.
// Poll non-blockingly so that the next WebGL query cannot drain a whole
// queue of texture uploads and first-use shaders on the UI thread.
export async function waitForGPU(renderer){
 const gl=renderer.getContext()
 const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
 if(!fence)return yieldTask()
 try{
   gl.flush()
   const end=performance.now()+5000
   do{
     await new Promise(resolve=>setTimeout(resolve,4))
   }while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED&&performance.now()<end)
 }finally{
   if(!gl.isContextLost())gl.deleteSync(fence)
 }
}

// Prepare the HDR material variants before the first shadow, probe or
// title draw can synchronously wait on them. The target scene supplies
// lights and fog. Batches borrow references without reparenting any actor.
export async function prepareField(renderer,scene,camera,report=()=>{},all=false){
 const previous=renderer.getRenderTarget()
 const target=new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType})
 const meshes=[],textures=new Set(),geometry=new Set()
 const visit=all?'traverse':'traverseVisible'
 scene[visit](o=>{
   if(!(o.isMesh||o.isPoints||o.isLine||o.isSprite)||!o.material)return
   meshes.push(o)
 })
 // Upload immutable texture sources and large vertex buffers in short
 // batches while the driver links programs. A hidden material lets Three
 // update its buffer cache without executing the mesh's real draw hooks.
 scene.traverseVisible(o=>{
   if(!o.isMesh)return
   geometry.add(o.geometry)
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
     for(const key of ['map','normalMap','metalnessMap','roughnessMap','aoMap','alphaMap']){
       const t=m?.[key]
       if(t?.image&&!t.isRenderTargetTexture&&t.version)textures.add(t)
     }
   }
 })
 const batch=new T.Group(),jobs=[],budget=sliceBudget()
 const uploads=new T.Scene(),hidden=new T.MeshBasicMaterial({visible:false})
 try{
   renderer.setRenderTarget(target)
   for(let i=0;i<meshes.length;i+=32){
     batch.children=meshes.slice(i,i+32)
     jobs.push(renderer.compileAsync(batch,camera,scene))
     batch.children=[]
     if(budget()){
       report(.45*i/meshes.length)
       await yieldTask()
     }
   }
   // Custom materials also bind maps through onBeforeCompile. These are
   // absent from MeshStandardMaterial.map, including the soil and skin.
   for(const o of meshes){
     const uniforms=renderer.properties.get(o.material).uniforms
     if(!uniforms)continue
     for(const {value:t} of Object.values(uniforms)){
       if(t?.isTexture&&t.image&&!t.isRenderTargetTexture&&!t.isDepthTexture&&t.version)textures.add(t)
     }
   }
   // Avoid serial image decoding inside WebGL. GLB images are already
   // ImageBitmaps, DOM-loaded maps can still need decoding at first use.
   const images=new Set([...textures].map(t=>t.image).filter(image=>typeof image?.decode==='function'))
   const decoded=new Map([...images].map(image=>[image,image.decode().catch(()=>{})]))
   // ImageBitmap uploads can synchronously drain the GPU command queue.
   // Let pending links finish off-thread before the first large copy.
   await Promise.all(jobs)
   await waitForGPU(renderer)
   let i=0
   for(const tex of textures){
     const image=tex.image
     if(decoded.has(image))await decoded.get(image)
     renderer.initTexture(tex)
     i++
     // An upload can return before the driver has finished copying. Keep
     // several full-size maps from stalling the next synchronous upload.
     if(!tex.isCompressedTexture&&image.width*image.height>=1536*1536)await waitForGPU(renderer)
     if(budget()){
       report(.45+.2*i/textures.size)
       await yieldTask()
     }
   }
   let bytes=0
   i=0
   for(const g of geometry){
     for(const a of Object.values(g.attributes))bytes+=a.array.byteLength
     if(g.index)bytes+=g.index.array.byteLength
     const o=new T.Mesh(g,hidden)
     o.frustumCulled=false
     o.boundingSphere=new T.Sphere()
     uploads.add(o)
     if(++i===geometry.size||bytes>4194304||uploads.children.length>=48){
       renderer.render(uploads,camera)
       if(!all){
         // The first shadow draw sees every visible caster at once.
         // Do not leave its index upload queued until that draw.
         const indices=uploads.children.map(o=>o.geometry.index).filter(Boolean)
         if(indices.length)primeIndices(renderer,camera,indices)
       }
       uploads.clear()
       if(bytes>=4194304)await waitForGPU(renderer)
       bytes=0
       if(budget()){
         report(.65+.22*i/geometry.size)
         await yieldTask()
       }
     }
   }
   await waitForGPU(renderer)
   const programs=renderer.info.programs
   for(let i=0;i<programs.length;i++){
     programs[i].getUniforms()
     if(budget()){
       report(.87+.13*i/programs.length)
       await yieldTask()
     }
   }
 }finally{
   renderer.setRenderTarget(previous)
   hidden.dispose();target.dispose()
 }
}

// Exercise morph textures, skinning, depth materials and vertex layouts
// in small groups. Leave the lights, camera and transforms intact. Restore
// every mask even if WebGL is lost in the middle of a group.
async function drawBatches(renderer,scene,camera){
 const list=[]
 scene.traverseVisible(o=>{
   if((o.isMesh||o.isLine||o.isPoints||o.isSprite)&&o.layers.test(camera.layers))list.push([o,o.layers.mask])
 })
 const shadow=renderer.shadowMap
 // The inner shadow camera runs with no scene lights. Three uses that
 // previous light state when selecting the next set of depth programs.
 // Match it before each batch without changing layers on the live view.
 const unlit=new T.Camera(),empty=new T.Group()
 unlit.layers.disableAll()
 try{
   for(const [o] of list)o.layers.mask=0
   for(let i=0;i<list.length;){
     const first=i
     let size=0
     do{
       const [o,mask]=list[i++]
       o.layers.mask=mask
       const g=o.geometry
       size+=(g?.attributes?.position?.count??0)*(1+(g?.morphAttributes?.position?.length??0))
     }while(i<list.length&&i-first<96&&size<850000)
     renderer.compile(empty,unlit,scene)
     renderer.render(scene,camera)
     await waitForGPU(renderer)
     for(let j=first;j<i;j++)list[j][0].layers.mask=0
     await yieldTask()
   }
 }finally{
   for(const [o,mask] of list)o.layers.mask=mask
   shadow.needsUpdate=true
 }
}

// A tiny draw with the real materials initializes shadow programs, morph
// banks and the instance buffers missing from a geometry-only upload.
export async function primeCasters(renderer,scene,camera){
 const saved=renderer.getRenderTarget()
 const target=new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType})
 try{
   renderer.setRenderTarget(target)
   await drawBatches(renderer,scene,camera)
 }finally{
   renderer.setRenderTarget(saved)
   target.dispose()
 }
}

export async function warmField(renderer,scene,camera,stage,composer,imprint,toggles,extra=[],closeUps,report){
 const roots=[stage.nativeHero.root,...stage.fight.unit.map(u=>u.group),...stage.fight.foes.map(o=>o.group),...extra]
 const hidden=[],culled=[],ranges=[],counts=[],ranks=[]
 function show(o){
   for(let p=o;p;p=p.parent)if(!p.visible){hidden.push(p);p.visible=true}
 }
 function reveal(o){
   if(!o.visible){hidden.push(o);o.visible=true}
   if(o.isMesh&&o.frustumCulled){culled.push(o);o.frustumCulled=false}
 }
 const target=new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType})
 const saved=renderer.getRenderTarget()
 try{
   for(const root of roots){show(root);root.traverse(reveal)}
   const indices=await stage.detail?.prewarm?.(6)??new Set()
   scene.traverse(o=>{
     if(o.geometry?.index&&(o.name==='Loam • pressure grid'||o.isSkinnedMesh||
        o.name==='Chakra • carved teak'||o.name==='Karnikara • Pandava ratha'||o.name==='Crest • Kaurava ratha')){
       indices.add(o.geometry.index)
     }
     const alternate=o.geometry?.userData.unshieldedIndex
     if(alternate)indices.add(alternate)
     if(o.isInstancedMesh&&(o.name==='Reeds in flight'||o.name.startsWith('Kuru • file ')||
        o.name.startsWith('Kuru file')||o.name.startsWith('Live road file')||
        o.name.startsWith('Yutha • ')||o.name.startsWith('Elephant company '))){
       // Upload the geometry and material variants for all sides of the ring.
       // A single instance suffices, including the dormant detail levels.
       ranks.push([o,o.count,o.layers.mask])
       o.layers.enable(0)
       o.count=1
     }else if(!cues.has(o.name))return
     show(o)
     reveal(o)
     const g=o.geometry
     if(!g)return
     if(g.isInstancedBufferGeometry&&g.instanceCount===0){counts.push(g);g.instanceCount=1}
     if(g.drawRange.count===0){ranges.push([g,g.drawRange.start]);g.setDrawRange(0,3)}
   })
   await yieldTask()
   await prepareField(renderer,scene,camera,report,true)
   renderer.setRenderTarget(target)
   await yieldTask()
   primeIndices(renderer,camera,indices)
   await yieldTask()
   imprint.draw(camera,toggles)
   await yieldTask()
   await waitForGPU(renderer)
   await drawBatches(renderer,scene,camera)
   // Close portraits switch to private vertex buffers and morph textures.
   if(closeUps){
     await closeUps.prime()
     await yieldTask()
     renderer.render(scene,camera)
     await waitForGPU(renderer)
   }
   // Postprocessing warms private targets. The field can compact its CPU
   // recovery data while the graphics queue finishes the remaining work.
   await Promise.all([composer.prewarm(camera),compactRestStreams(scene)])
   await waitForGPU(renderer)
   // Includes the lazy effects (dust, splash, weapons) with no active
   // particles yet. Resolve their layouts before the first hit.
   const budget=sliceBudget()
   for(const program of renderer.info.programs){
     program.getUniforms()
     if(budget())await yieldTask()
   }
 }finally{
   renderer.setRenderTarget(saved)
   target.dispose()
   for(const [o,count,mask] of ranks){o.count=count;o.layers.mask=mask}
   for(const g of counts)g.instanceCount=0
   for(const [g,start] of ranges)g.setDrawRange(start,0)
   for(const o of culled)o.frustumCulled=true
   for(const o of hidden)o.visible=false
 }
}
