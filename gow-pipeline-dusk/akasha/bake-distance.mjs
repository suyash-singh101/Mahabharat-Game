// Run from the project root with the Vite preview available. Let the same
// stage builders used by WebGL supply all character and procedural geometry.
import {test} from '../browser.mjs'
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import assert from 'node:assert/strict'
const levels={},blobs=[]
let offset=0
await MeshoptDecoder.ready
await test(async page=>{
 await page.exposeFunction('topology',({key,name,n,counts,table})=>{
  console.log(name,counts.reduce((a,b)=>a+b)/3,'triangles',table.map(e=>e.sizes.reduce((a,b)=>a+b)/3).join(' '))
  if(!table.length)return
  const records=[]
  for(const {error,sizes,raw} of table){
   const data=Buffer.from(raw,'base64')
   const length=sizes.reduce((a,b)=>a+b)
   const test=new Uint32Array(length)
   MeshoptDecoder.decodeIndexBuffer(new Uint8Array(test.buffer),length,4,data)
   assert(test.every(x=>x<n)&&length%3===0)
   blobs.push(data)
   records.push({error,sizes,start:offset,bytes:data.length})
   offset+=data.length
  }
  levels[key]={n,counts,records}
 })
 await page.evaluate(async()=>{
  const {generate}=await import('/gow-pipeline-dusk/akasha/cut-index.mjs')
  await generate(__GOW__.studyRoot().parent,window.topology)
 })
},{w:772,h:435})
const header=Buffer.from(JSON.stringify(levels))
const start=Buffer.alloc(4)
start.writeUInt32LE(header.length+4)
const packed=gzipSync(Buffer.concat([start,header,...blobs]),{level:9})
writeFileSync('assets/Akasha/Indices.bin',packed)
console.log(Object.keys(levels).length,'discrete surfaces',packed.length,'bytes')
