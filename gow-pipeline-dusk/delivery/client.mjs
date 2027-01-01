import {catalog,Decoder,fallback} from './catalog.mjs'
import {mediaBytes,transfers} from './transfer.mjs'
import {yieldTask,sliceBudget} from '../akasha/loading.mjs'

// Respect offline URL modifiers and ordinary requests for third-party,
// alternate or developer assets. No global fetch or Three loader patches.
function record(url){
  if(!catalog||typeof location==='undefined')return
  const u=new URL(url,document.baseURI)
  if(u.origin===location.origin)return catalog[u.pathname]
}
// Load these as ordinary files in source and file:// builds. On the
// production site, finish the transfer before handing the bytes to Three.
// Its image loader reports only an Event, and a failed Basis download
// would otherwise poison all the texture jobs sharing that transcoder.
export async function withLocalFiles(paths,read){
  if(!catalog)return read(paths)
  const data=await Promise.all(paths.map(path=>mediaBytes(path)))
  const urls=data.map((bytes,i)=>{
    const type=paths[i].endsWith('.png')?'image/png':paths[i].endsWith('.wasm')?'application/wasm':'text/javascript'
    return URL.createObjectURL(new Blob([bytes],{type}))
  })
  try{return await read(urls)}
  finally{for(const url of urls)URL.revokeObjectURL(url)}
}

export function surface(url){
  const image=record(url)
  if(!image?.width)return
  const {width,height,path}=image
  // Keep just the lossless source after the first upload. Recovery can
  // decode the identical map offline, even if the HTTP cache evicted it.
  const packed=fetchPart(path)
  async function read(){
    const part=await packed
    const result=await deliver(()=>[{
      image:true,expected:image.rgba,shared:true,parts:[part],compressed:part.byteLength,size:4*width*height,
    }])
    return new Uint8Array(result)
  }
  return {width,height,read}
}

const pending=new Map(),reuse=new Map(),textures=new Map()
let decoder,id=0,unavailable=false
const jobs=new Map()
const workerFailed=new Error('Media worker unavailable')
function stop(instance){
  if(decoder!==instance)return
  unavailable=true
  decoder.terminate()
  decoder=null
  for(const job of jobs.values())job.reject(workerFailed)
  jobs.clear()
}

function start(){
  if(decoder||unavailable)return
  try{
    const instance=decoder=new Decoder({name:'Dusk media'})
    instance.onmessage=({data:{id,result,error}})=>{
      const job=jobs.get(id)
      if(!job)return
      jobs.delete(id)
      if(error)job.reject(Error(error))
      else job.resolve(result)
    }
    instance.onerror=instance.onmessageerror=e=>{
      e.preventDefault()
      stop(instance)
    }
  }catch{unavailable=true}
}
function decode(frames){
  start()
  if(!decoder)return fallback().then(mod=>mod.assemble(frames))
  return new Promise((resolve,reject)=>{
    const key=++id
    jobs.set(key,{resolve,reject})
    try{
      decoder.postMessage({id:key,frames},frames.flatMap(f=>f.shared?[]:f.parts))
    }catch{
      stop(decoder)
    }
  })
}

// A CSP can reject a worker asynchronously after it accepted transfers.
// Reacquire those detached buffers once, using the browser's HTTP cache,
// and run the identical decoder locally. Never retry bad data as a worker error.
async function deliver(prepare){
  try{return await decode(await prepare())}
  catch(e){
    if(e!==workerFailed)throw e
    return decode(await prepare())
  }
}

const incoming=transfers()
const fetchPart=incoming.take
export function stageMedia(...paths){
  if(!catalog)return
  for(const file of paths){
    const frames=record('/gow-pipeline-dusk/assets/'+file)
    if(!Array.isArray(frames))continue
    for(const frame of frames){
      for(let i=3;i<frame.length;i++)incoming.prepare(frame[i])
    }
  }
}

async function readFrame([bytes,size,compressed,...paths],shared=false){
  // A second frame is shared by both hero rigs. Send this one by copy
  // until both consumers have it, even when their requests overlap.
  let work=shared&&reuse.get(paths[0])
  if(!work){
    work=Promise.all(paths.map(fetchPart))
    if(shared){
      reuse.set(paths[0],work)
      work.catch(()=>reuse.delete(paths[0]))
    }
  }
  return {bytes,size,compressed,shared,parts:await work}
}

function load(url,frames){
  const key=frames[0][3]
  if(pending.has(key))return pending.get(key)
  const task=deliver(()=>Promise.all(frames.map(row=>readFrame(row)))).catch(e=>{
    pending.delete(key)
    throw Error('Loading '+url+' failed. '+e.message,{cause:e})
  })
  pending.set(key,task)
  // Several squads and teams ask for the same immutable source at
  // different times. Retain only the small buffers between those calls.
  if(frames[0][1]>2*1024*1024)task.then(()=>pending.delete(key),()=>{})
  return task
}

export async function gameBytes(url,gzip=false,input=null){
  const frames=record(url)
  if(!input&&frames)return load(url,frames)
  const response=input??await fetch(url)
  if(!response.ok)throw Error('Missing game media '+url+' ('+response.status+')')
  if(!gzip)return response.arrayBuffer()
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// Keep the immutable volumes and formations as source frames in this
// tab so recovery does not need the network or a second copy of the field.
export async function volumeSource(url){
  const frames=record(url)
  if(!frames){
    const response=await fetch(url)
    if(!response.ok)throw Error('Missing game media '+url+' ('+response.status+')')
    const blob=await response.blob()
    return ()=>new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  }
  const packed=await Promise.all(frames.map(row=>readFrame(row)))
  for(const frame of packed)frame.shared=true
  return ()=>deliver(()=>packed)
}

// GLTFParser normally constructs every animation and slices all of a
// model's images in one chain of microtasks. Space those jobs across real
// tasks. The parser still constructs the same objects, in source order.
const scheduled=new WeakSet(),models=new WeakMap()
function pacedModel(parser){
  const budget=sliceBudget()
  let clips=Promise.resolve(),images=Promise.resolve()
  const plugin={name:'ChakravyuhaLoading'}
  if(parser.json.animations?.length>4){
    plugin.loadAnimation=index=>clips=clips.then(async()=>{
      if(!index||budget())await yieldTask()
      return parser.loadAnimation(index)
    })
  }
  const views=models.get(parser.json)
  const embedded=new Set(parser.json.images?.map(im=>im.bufferView))
  function buffer(index){
    if(!views)return parser.loadBufferView(index)
    return Promise.resolve(views[index])
  }
  if(views||embedded.size>1)plugin.loadBufferView=index=>{
    if(!embedded.has(index))return views?buffer(index):null
    return images=images.then(async()=>{
      if(budget())await yieldTask()
      return buffer(index)
    })
  }
  return plugin
}

function schedule(loader){
  if(loader.register&&!scheduled.has(loader)){
    loader.register(pacedModel)
    scheduled.add(loader)
  }
}

export async function gameModel(loader,url){
  const frames=record(url)
  if(!frames||!loader.parseAsync||!loader.register){
    schedule(loader)
    return loader.loadAsync(url)
  }
  // Fitting modifies the loaded vertices in place. Decode each rig once
  // per parser. Share the compressed parts for the smaller recurring cast
  // members and the immutable frame common to both large prince rigs.
  const packet=await deliver(async()=>{
    const shared=frames[0][2]<2*1024*1024
    const parts=await Promise.all(frames.map((row,i)=>readFrame(row,shared||i>0)))
    parts[0].model=true
    return parts
  })
  return parseModel(loader,packet,url.slice(0,url.lastIndexOf('/')+1))
}

export async function parseModel(loader,packet,path){
  schedule(loader)
  const json=JSON.parse(packet.header)
  models.set(json,packet.views)
  await yieldTask()
  return loader.parseAsync(json,path)
}

export async function gameKTX(loader,url,ready){
  const frames=record(url)
  if(!frames&&(!catalog||!url.startsWith('/')||loader.manager.resolveURL(url)!==url))return loader.loadAsync(url)
  // The Basis loader transfers the restored ArrayBuffer to its own worker.
  // Share its result instead of attempting to transfer a detached buffer
  // on the second request. Callers can set their own wrapping and repeat.
  if(textures.has(url))return (await textures.get(url)).clone()
  const source=frames?load(url,frames):fetchPart(url)
  const task=Promise.all([source,ready]).then(([data])=>{
    if(frames)pending.delete(frames[0][3])
    return new Promise((resolve,reject)=>loader.parse(data,resolve,reject))
  })
  textures.set(url,task)
  task.catch(()=>textures.delete(url))
  return task
}

export function releaseDelivery(){
  incoming.clear()
  textures.clear()
  pending.clear()
  reuse.clear()
  if(!jobs.size){
    decoder?.terminate()
    decoder=null
  }
}
