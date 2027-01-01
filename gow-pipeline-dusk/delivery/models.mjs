import assert from 'node:assert/strict'
import {digest} from './cache.mjs'
import {lossless} from './images.mjs'

// Runtime replacements are specific to these source exports. A new sculpt
// defaults to retaining all views, even if its node names match the old one.
const prince='9413634ccbf87779b3665dd050a9dab2a359f16d095159cdbd34a0ee9b88c41b'
const driver='e552cca29c0b7e8b0904e1075fde1e4c4e6e14a4a7b69ed5b5d2e64a6ee72291'
const horse='f313a07744af738612d0b7c96549d732fad3f47b8f39ad2b275c5240b140801a'

function omitUnused(json,id){
  if(id===horse){
    // ashva replaces every glTF material before its first use.
    json.materials=[{name:'Coat'}]
    delete json.textures
    delete json.images
    return
  }
  if(id!==driver&&id!==prince)return
  if(id===prince){
    // hinges.mjs needs the skeleton and transforms from the four original
    // plates. It builds new pauldrons, then removes these meshes. kavacha
    // also hides the inner torso. Preserve names, counts, and node indices
    // while using glTF's implicit zero-initialised storage for those views.
    // The fitted clothes and metalwork also rebuild their normals from
    // the final triangles. Keep the attribute for all preparation passes.
    // journey/tests/delivery.mjs compares every resulting visible buffer.
    for(const index of [1459,1460,1461,1462,1471,1472,1475,1476,1477,1478,1479]){
      for(const primitive of json.meshes[json.nodes[index].mesh].primitives){
        const accessor=json.accessors[primitive.attributes.NORMAL]
        delete accessor.bufferView
        delete accessor.byteOffset
        accessor.min?.fill(0)
        accessor.max?.fill(0)
      }
    }
    for(const index of [1459,1467,1468,1469,1470]){
      const primitive=json.meshes[json.nodes[index].mesh].primitives[0]
      for(const slot of [primitive.indices,...Object.values(primitive.attributes)]){
        const accessor=json.accessors[slot]
        delete accessor.bufferView
        delete accessor.byteOffset
        accessor.min?.fill(0)
        accessor.max?.fill(0)
      }
    }
  }
  // The cart driver gets his roughness and bump from KTX2. The hidden
  // torso's normal map is private to that primitive. Remap only live slots.
  const keep=id===driver?i=>i===1:i=>i!==18
  const images=[],textures=[],imageIds=[],textureIds=[]
  json.images.forEach((image,i)=>{
    if(keep(i))imageIds[i]=images.push(image)-1
  })
  json.textures.forEach((texture,i)=>{
    if(!keep(texture.source))return
    texture.source=imageIds[texture.source]
    textureIds[i]=textures.push(texture)-1
  })
  function visit(node){
    for(const [key,child] of Object.entries(node)){
      if(key.endsWith('Texture')){
        const i=textureIds[child.index]
        if(i===undefined)delete node[key]
        else child.index=i
      }else if(child&&typeof child==='object')visit(child)
    }
  }
  json.materials.forEach(visit)
  json.textures=textures
  json.images=images
}

const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}
const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}
const webp='EXT_texture_webp'
export async function model(data){
  assert.equal(data.readUInt32LE(0),0x46546c67)
  assert.equal(data.readUInt32LE(8),data.length)
  const length=data.readUInt32LE(12)
  const json=JSON.parse(data.subarray(20,20+length))
  assert.equal(json.buffers.length,1)
  const bin=data.subarray(28+length)
  omitUnused(json,digest(data))
  const used=new Set(),rows=new Map(),images=new Map()
  for(const a of json.accessors){
    if(a.bufferView==null)continue
    assert.ok(!a.sparse)
    const i=a.bufferView,view=json.bufferViews[i]
    used.add(i)
    const n=widths[a.type],size=sizes[a.componentType]
    if(!a.byteOffset&&!view.byteStride&&n*size*a.count===view.byteLength&&view.byteLength>=256)
      rows.set(i,[n,size,n===3||n===1?1:0,0])
  }
  for(const im of json.images??[]){
    assert.ok(im.bufferView!=null)
    used.add(im.bufferView)
    images.set(im.bufferView,im)
  }
  const remap=new Map(),blocks=[],views=[]
  for(const [i,v] of json.bufferViews.entries()){
    if(!used.has(i))continue
    const at=v.byteOffset??0,im=images.get(i)
    let bytes=bin.subarray(at,at+v.byteLength)
    assert.equal(bytes.length,v.byteLength)
    if(im?.mimeType==='image/png'){
      const next=await lossless(bytes)
      if(next.length<bytes.length){
        bytes=next
        im.mimeType='image/webp'
      }
    }
    v.byteLength=bytes.length
    remap.set(i,views.push(v)-1)
    blocks.push({v,bytes,hash:digest(bytes),row:rows.get(i)})
  }
  for(const texture of json.textures??[]){
    if(json.images[texture.source]?.mimeType!=='image/webp')continue
    for(const key of ['extensionsUsed','extensionsRequired']){
      const list=json[key]??=[]
      if(!list.includes(webp))list.push(webp)
    }
    const ext=texture.extensions??={}
    ext[webp]={source:texture.source}
    delete texture.source
  }
  for(const a of [...json.accessors,...(json.images??[])]){
    if(a.bufferView!=null)a.bufferView=remap.get(a.bufferView)
  }
  json.bufferViews=views
  return {json,blocks}
}

function header(json,size){
  json.buffers[0].byteLength=size
  const text=Buffer.from(JSON.stringify(json)),n=(text.length+3)&~3
  const h=Buffer.alloc(28+n,32)
  h.write('glTF')
  h.writeUInt32LE(2,4)
  h.writeUInt32LE(h.length+size,8)
  h.writeUInt32LE(n,12)
  h.write('JSON',16)
  text.copy(h,20)
  h.writeUInt32LE(size,20+n)
  h.writeUInt32LE(0x004e4942,24+n)
  return h
}

// Put identical views from both hero rigs into the same independent frame.
// Byte offsets and the JSON stay private to each GLB. Equal source bytes
// remain independent accessors in GLTFLoader.
export function modelFrames({json,blocks},shared=new Set()){
  const unique=new Map()
  for(const b of blocks)if(!unique.has(b.hash))unique.set(b.hash,b)
  const own=[],common=[]
  for(const b of unique.values())(shared.has(b.hash)?common:own).push(b)
  common.sort((a,b)=>a.hash<b.hash?-1:a.hash>b.hash?1:0)
  let total=0
  for(const list of [own,common])for(const b of list){
    b.at=total
    total+=(b.bytes.length+3)&~3
  }
  for(const b of blocks)b.v.byteOffset=unique.get(b.hash).at
  function frame(list,prefix=Buffer.alloc(0)){
    const size=list.reduce((n,b)=>n+((b.bytes.length+3)&~3),prefix.length)
    const bytes=Buffer.alloc(size),rows=[]
    prefix.copy(bytes)
    let at=prefix.length
    for(const b of list){
      b.bytes.copy(bytes,at)
      if(b.row)rows.push([at,b.bytes.length,...b.row])
      at+=(b.bytes.length+3)&~3
    }
    return {bytes,rows}
  }
  const frames=[frame(own,header(json,total))]
  if(common.length)frames.push(frame(common))
  return frames
}
