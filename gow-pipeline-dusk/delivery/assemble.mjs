import {unpack} from './unpack.mjs'
import {browserMap} from './browser-map.mjs'
import {rgba} from './pixels.mjs'
import {splitModel} from './model-views.mjs'
import {sliceBudget,yieldTask} from '../akasha/loading.mjs'

// Models go straight from the decode buffer into GLTFLoader's views.
// Everything else transfers as a single restored buffer.
export async function assemble(frames){
  const blocks=[],model=frames[0].model
  const joined=!model&&frames.length>1?new Uint8Array(frames.reduce((n,f)=>n+f.size,0)):null
  let offset=0
  for(const {bytes,size,compressed,parts,image,expected} of frames){
    if(parts.reduce((n,p)=>n+p.byteLength,0)!==compressed)throw Error('Incomplete game media')
    let input
    if(parts.length===1)input=new Uint8Array(parts[0])
    else{
      input=new Uint8Array(compressed)
      let at=0
      for(const part of parts){
        input.set(new Uint8Array(part),at)
        at+=part.byteLength
      }
    }
    const body=image
      ?await browserMap(input,size,expected)??await rgba(input)
      :await unpack(input,bytes,size,rgba)
    if(body.byteLength!==size)throw Error('Unexpected media dimensions')
    if(model)blocks.push(body)
    else if(joined){
      joined.set(body,offset)
      offset+=size
    }else return body.buffer.byteLength===size?body.buffer:body.slice().buffer
  }
  if(joined)return joined.buffer
  const budget=sliceBudget()
  return splitModel(blocks,typeof document==='undefined'?null:()=>budget()?yieldTask():null)
}
