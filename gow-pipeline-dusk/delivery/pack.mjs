import * as zlib from 'node:zlib'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {battleMedia,chariotMedia} from '../media.mjs'
import {cached,digest} from './cache.mjs'
import {filter} from './filters.mjs'
import {model,modelFrames} from './models.mjs'
import {textureFrame} from './ktx.mjs'
import {surfaceTiles,surfaceChannels} from '../akasha/field-maps.mjs'
import {tableFrame} from './layouts.mjs'
import {lossless,packMap,mapPixels} from './images.mjs'
import {unpack} from './unpack.mjs'

// These URLs belong to the active game only. Alternate tools and offline
// builds continue to consume the unmodified art, bakes and models.
export function inputs(faceMedia){
  const files=new Map()
  for(const path of Object.values(battleMedia).flat()){
    if(/\.(glb|png|bin|ktx2)$/.test(path))files.set(path,path.slice(1))
  }
  for(const path of chariotMedia)files.set(path,'public'+path)
  for(const name of Object.keys(surfaceTiles))for(const channel of surfaceChannels){
    const path='/charge-ultra/tex/'+name+'_'+channel+'.ktx2'
    files.set(path,'public'+path)
  }
  for(const name of ['env_bounce.f32','env_direct.f32','chariot_lm.f32','probes_sh.bin']){
    const path='/charge-ultra/gi/'+name
    files.set(path,'public'+path)
  }
  for(const [path,file] of faceMedia)if(/\.(bin|png)$/.test(path))files.set('/'+path,file)
  return files
}

const level=16
const codec=zlib.zstdCompressSync?'zstd'+level:'gzip9'
const encode=bytes=>zlib.zstdCompressSync?zlib.zstdCompressSync(bytes,{params:{
  [zlib.constants.ZSTD_c_compressionLevel]:level,
  [zlib.constants.ZSTD_c_checksumFlag]:1,
}}):zlib.gzipSync(bytes,{level:9})

async function packet({bytes,rows,images=[]},emit,limitSize=Infinity){
  // Store each two-layer crowd atlas in its original byte range and
  // compress the zero padding with the remainder of the frame.
  const encoded=images.length?Buffer.from(bytes):bytes
  const table=rows.slice()
  for(const [start,length,width] of images){
    const target=encoded.subarray(start,start+length)
    const map=await packMap(target,width)
    if(map.length>=length)continue
    target.fill(0)
    target.set(map)
    table.push([start,length,0,0,6,map.length])
  }
  const head=Buffer.from(new Uint32Array(table.flat()).buffer)
  const raw=Buffer.concat([head,encoded])
  const packed=await cached(codec+digest(readFileSync(new URL('./filters.mjs',import.meta.url))),raw,()=>{
    filter(raw.subarray(head.length),rows,false)
    return encode(raw)
  })
  // Run the actual player decoder, even on cache hits. This also rejects
  // a bad predictor, invalid offsets or a mismatched native codec.
  const copy=await unpack(packed,raw.length,bytes.length,mapPixels)
  assert.ok(bytes.equals(copy),'Inexact game media pack')
  if(packed.length>=limitSize)return
  const parts=[]
  const limit=8*1024*1024
  for(let i=0;i<packed.length;i+=limit)parts.push(emit(packed.subarray(i,i+limit),'dat'))
  return [raw.length,bytes.length,packed.length,...parts]
}

export async function pack(files,emitFile){
  const manifest={},emitted=new Set()
  let total=0
  function emit(bytes,ext){
    const file='media/'+digest(bytes).slice(0,32)+'.'+ext
    if(!emitted.has(file)){
      emitted.add(file)
      emitFile(file,bytes)
      total+=bytes.length
    }
    return '/'+file
  }
  const rigs=[...files.keys()].filter(x=>/\/Abhimanyu(-Grip)?\.glb$/.test(x))
  if(rigs.length===2){
    const [a,b]=await Promise.all(rigs.map(url=>model(readFileSync(files.get(url)))))
    const first=new Set(a.blocks.map(b=>b.hash))
    const both=new Set(b.blocks.filter(b=>first.has(b.hash)).map(b=>b.hash))
    for(const [i,rig] of [a,b].entries()){
      manifest[rigs[i]]=[]
      for(const frame of modelFrames(rig,both))manifest[rigs[i]].push(await packet(frame,emit))
    }
    assert.deepEqual(manifest[rigs[0]][1],manifest[rigs[1]][1],'Hero rigs must share their common frame')
  }
  for(const [url,file] of files){
    if(manifest[url])continue
    const data=readFileSync(file)
    if(url.endsWith('.ktx2')){
      const frame=textureFrame(data)
      const item=frame&&await packet(frame,emit,data.length)
      if(item)manifest[url]=[item]
      continue
    }
    if(url.endsWith('.png')){
      const texture=await lossless(data)
      if(texture.length<data.length){
        const hash=await cached('rgba-1',texture,async raw=>Buffer.from(digest(await mapPixels(raw))))
        manifest[url]={path:emit(texture,'webp'),width:data.readUInt32BE(16),height:data.readUInt32BE(20),rgba:hash.toString()}
      }
      continue
    }
    if(url.endsWith('.glb')){
      const [frame]=modelFrames(await model(data))
      manifest[url]=[await packet(frame,emit)]
    }else{
      manifest[url]=[await packet(tableFrame(url,data),emit)]
    }
  }
  return {total,manifest}
}
