import {Box3,Vector3} from 'three'
import {yieldTask,sliceBudget} from './loading.mjs'

// The outer plain spans four kilometres. A sphere around the entire
// annulus always contains the eye. Cluster its *finished* triangles in
// angular order, keeping the normal calculation and the shared seam intact.
export async function plainSectors(mesh){
 const g=mesh.geometry,position=g.attributes.position
 const indices=g.index.array
 const tags=new Uint8Array(indices.length/3)
 const sectors=Array.from({length:96},()=>({box:new Box3(),start:0,count:0}))
 const sample=new Vector3(),budget=sliceBudget()
 for(let t=0,i=0;i<indices.length;i+=3,t++){
   if((t&8191)===0&&budget())await yieldTask()
   sample.fromBufferAttribute(position,indices[i])
   const {x,z}=sample,r=Math.max(Math.abs(x),Math.abs(z))
   const side=r===Math.abs(x)?x>0?1:3:z>0?2:0
   const u=(side===0?x:side===1?z:side===2?-x:-z)/r
   const angle=side*8+Math.min(7,Math.floor((1+u)*4))
   const id=angle*3+(r<260?0:r<450?1:2)
   tags[t]=id
   const s=sectors[id]
   s.count+=3
   s.box.expandByPoint(sample)
   s.box.expandByPoint(sample.fromBufferAttribute(position,indices[i+1]))
   s.box.expandByPoint(sample.fromBufferAttribute(position,indices[i+2]))
 }
 const active=sectors.filter(s=>s.count)
 let total=0
 for(const s of active){
   // Protect silhouettes against raster jitter and float precision.
   s.box.expandByScalar(.25)
   s.start=s.write=total
   total+=s.count
 }
 const sorted=new indices.constructor(indices.length)
 for(let t=0,i=0;i<indices.length;i+=3,t++){
   const slot=sectors[tags[t]]
   const dst=slot.write
   sorted[dst]=indices[i];sorted[dst+1]=indices[i+1];sorted[dst+2]=indices[i+2]
   slot.write+=3
 }
 g.index.array=sorted
 g.index.needsUpdate=true

 const pool=active.map(()=>({start:0,count:0,materialIndex:0}))
 const world=new Box3(),groups=[],original=g.groups,materials=[mesh.material]
 let drawing=false
 function select(frustum){
   if(!mesh.visible||mesh.castShadow||mesh.material!==materials[0]||g.groups.length)return
   let last=null
   for(const s of active){
     if(!frustum.intersectsBox(world.copy(s.box).applyMatrix4(mesh.matrixWorld)))continue
     if(last&&last.start+last.count===s.start)last.count+=s.count
     else{
       last=pool[groups.length]
       last.start=s.start;last.count=s.count
       groups.push(last)
     }
   }
   // Three can draw adjacent sectors together without an index upload.
   drawing=true
   mesh.material=materials
   g.groups=groups
 }
 function restore(){
   if(!drawing)return
   mesh.material=materials[0]
   g.groups=original
   groups.length=0
   drawing=false
 }
 return {select,restore}
}
