import {StaticDrawUsage} from 'three'
import {MeshoptEncoder} from 'meshoptimizer/encoder'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {buildSteps} from './loading.mjs'

// WebGL has its own copy of these large, immutable streams. Keep an exact
// local copy for recovery, without another full-size array for every horse,
// suit of armour and beard. An index sequence preserves every corner and
// draw range, including the switch between a whole and a splintered shield.
const slots=['skinWeight','skinIndex','finishFrame','finishPaint','follicle','fibre','fibreAxis']
const blockBytes=256*1024

function retain(attribute,chunks,Type,length,stride,index){
 const version=attribute.version
 let values=null
 function read(){
   if(values)return values
   const data=new Type(length)
   let offset=0
   for(const {bytes,count} of chunks){
     const dst=new Uint8Array(data.buffer,offset,count*stride)
     if(index)MeshoptDecoder.decodeIndexSequence(dst,count,stride,bytes)
     else MeshoptDecoder.decodeVertexBuffer(dst,count,stride,bytes)
     offset+=dst.byteLength
   }
   return values=data
 }
 // If the client writes the stream, the live copy becomes authoritative.
 // Restoring WebGL can upload the original any number of times offline.
 attribute.onUpload(()=>{if(attribute.version===version)values=null})
 Object.defineProperty(attribute,'array',{
   get:read,
   set(array){
     attribute.onUpload(()=>{})
     Object.defineProperty(attribute,'array',{value:array,writable:true})
   }
 })
}

function* compact(a,index){
 if(!a||a.usage!==StaticDrawUsage||a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute||
    Object.hasOwn(a,'onUploadCallback'))return 0
 const array=Object.getOwnPropertyDescriptor(a,'array')?.value
 if(!array||array.byteLength<blockBytes||array.byteLength!==array.buffer.byteLength)return 0
 const stride=a.itemSize*array.BYTES_PER_ELEMENT
 if(index){
   if(a.itemSize!==1||!(array instanceof Uint32Array||array instanceof Uint16Array))return 0
 }else if(!stride||stride%4||stride>256)return 0
 const version=a.version,chunks=[],limit=Math.floor(blockBytes/stride)
 let size=0
 for(let i=0;i<a.count;i+=limit){
   const count=Math.min(a.count-i,limit)
   const src=new Uint8Array(array.buffer,i*stride,count*stride)
   const bytes=index?MeshoptEncoder.encodeIndexSequence(src,count,stride):
     MeshoptEncoder.encodeVertexBufferLevel(src,count,stride,0)
   size+=bytes.byteLength
   chunks.push({bytes,count})
   yield
 }
 if(a.version!==version||a.array!==array||size>=.8*array.byteLength)return 0
 retain(a,chunks,array.constructor,array.length,stride,index)
 return array.byteLength-size
}

function* collect(scene){
 const streams=new Map()
 scene.traverse(o=>{
   if(!o.isMesh||!o.geometry)return
   const g=o.geometry
   // Drape contacts, terrain and the fallen guard read their unabridged
   // indices while moving. Leave those CPU paths and shared views alone.
   if(o.name==='Kaurava regalia'||o.name==='Loam • pressure grid')return
   if(o.name!=='Dressed beard'&&g.index)streams.set(g.index,true)
   for(const key of slots){
     const a=g.attributes[key]
     if(a)streams.set(a,false)
   }
 })
 let saved=0
 for(const [a,index] of streams)saved+=yield* compact(a,index)
 return saved
}

export async function compactRestStreams(scene){
 if(!MeshoptEncoder.supported||!MeshoptDecoder.supported)return 0
 await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
 return buildSteps(collect(scene))
}
