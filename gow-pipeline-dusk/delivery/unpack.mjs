import {ZSTDDecoder} from 'three/addons/libs/zstddec.module.js'
import {yieldTask,sliceBudget} from '../akasha/loading.mjs'
import {filter} from './filters.mjs'

const decoder=new ZSTDDecoder()

export async function unpack(input,frameSize,size,pixels){
  // On the main thread, neither a resolved WASM promise nor a decoded
  // WebP yields a browser task. Separate the long decompression, each
  // group of crowd atlas decodes and the predictor from one another.
  const local=typeof document!=='undefined'
  if(local)await yieldTask()
  let raw
  if(input[0]===31&&input[1]===139){
    // Builds made with Node releases predating node:zlib's Zstandard API.
    const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'))
    raw=new Uint8Array(await new Response(stream).arrayBuffer())
  }else{
    await decoder.init()
    raw=decoder.decode(input,frameSize)
  }
  const head=frameSize-size
  if(raw.byteLength!==frameSize||head<0||head%24)throw Error('Damaged media frame')
  if(!head)return raw
  if(local&&frameSize>1048576)await yieldTask()
  const budget=local&&sliceBudget()
  const table=new Uint32Array(raw.buffer,0,head/4)
  const rows=[]
  const body=raw.subarray(head)
  for(let i=0;i<table.length;i+=6){
    const row=table.subarray(i,i+6)
    const [start,length,,,mode,count]=row
    if(mode!==6){rows.push(row);continue}
    if(start+length>body.length||count>length)throw Error('Invalid crowd texture')
    const map=await pixels(body.slice(start,start+count))
    if(map.byteLength!==length)throw Error('Unexpected crowd texture size')
    body.set(map,start)
    if(local&&budget())await yieldTask()
  }
  if(!local)return filter(body,rows,true)
  for(let i=0;i<rows.length;){
    const first=i
    let bytes=0
    do{bytes+=rows[i++][1]}while(i<rows.length&&bytes<512*1024)
    filter(body,rows.slice(first,i),true)
    if(budget())await yieldTask()
  }
  return body
}
