import {decode64} from '../../../akasha/bytes.mjs'
import binary from './skin-binary.mjs'

let module
// Group by vertex neighbourhood, then by control. A whole inactive
// channel now costs one weight test per block, even with a dense morph.
// The unmodified rest shape can be reused by more than one actor.
export function skinKernel(bank,vertices){
 if(module===null)return
 let api
 try{
   module??=new WebAssembly.Module(decode64(binary))
   api=new WebAssembly.Instance(module).exports
 }catch{
   // Retain the sparse JS solver if SIMD or WASM is unavailable.
   module=null
   return
 }
 const {memory,solve,blockWidth,__heap_base}=api
 const width=blockWidth(),controls=bank.length
 const entries=Math.ceil(vertices/width)*controls+1
 const terms=bank.reduce((total,b)=>total+b.ids.length,0)
 const offsets=Number(__heap_base)
 const data=offsets+4*entries
 const weights=data+terms*6*4
 const positions=weights+controls*4
 const normals=positions+vertices*3*4
 const keys=normals+vertices*3*4
 const bytes=keys+terms*2
 if(bytes>memory.buffer.byteLength){
   try{memory.grow(Math.ceil((bytes-memory.buffer.byteLength)/65536))}
   catch{return}
 }
 const mem=memory.buffer
 const off=new Uint32Array(mem,offsets,entries)
 const ids=new Uint16Array(mem,keys,terms)
 const d=new Float32Array(mem,data,terms*6)
 const w=new Float32Array(mem,weights,controls)
 const p=new Float32Array(mem,positions,vertices*3),n=new Float32Array(mem,normals,vertices*3)
 for(let k=0;k<controls;k++){
   const src=bank[k].ids
   for(let i=0;i<src.length;i++)off[Math.floor(src[i]/width)*controls+k+1]++
 }
 for(let i=1;i<entries;i++)off[i]+=off[i-1]
 const cursor=off.slice(0,-1)
 for(let k=0;k<controls;k++){
   const {ids:src,xyz,norm}=bank[k]
   for(let j=0,o=0;j<src.length;j++,o+=3){
     const vertex=src[j],block=Math.floor(vertex/width)
     const t=cursor[block*controls+k]++
     ids[t]=(vertex-block*width)*3
     const b=6*t
     d[b]=xyz[o];d[b+1]=xyz[o+1];d[b+2]=xyz[o+2]
     if(norm){d[b+3]=norm[o];d[b+4]=norm[o+1];d[b+5]=norm[o+2]}
   }
 }
 function blend(rest,values,xyz,normal){
   w.set(values)
   p.set(rest.position.array)
   n.set(rest.normal.array)
   solve(vertices,controls,offsets,keys,data,weights,positions,normals)
   xyz.set(p)
   normal.set(n)
 }
 return {blend,scratch:[p,n],vOff:off,tBank:ids,tData:d}
}
