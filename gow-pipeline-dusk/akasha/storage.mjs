// Share bytes only within one stage. Array identity is meaningful for
// simulation and draw ranges, so pool individual immutable attributes,
// never the mesh, skeleton, geometry or material that refers to them.
import {StaticDrawUsage,Uint8BufferAttribute} from 'three'
import {buildSteps,finishSteps} from './loading.mjs'

// Rigid armour often stores four float weights even though every one is
// zero or one. WebGL converts unnormalised byte attributes to the same
// floats. Require an exact round trip for the entire stream, including
// the final vertex. Blended rigs keep all of their original precision.
function skinBytes(a,slot){
 if(a.normalized||a.itemSize!==4)return a
 const x=a.array
 if(slot==='skinIndex'&&x instanceof Uint16Array){
   for(let i=0;i<x.length;i++)if(x[i]>255)return a
 }else if(slot==='skinWeight'&&x instanceof Float32Array){
   for(let i=0;i<x.length;i++)if(x[i]!==1&&!Object.is(x[i],0))return a
 }else return a
 const packed=new Uint8BufferAttribute(x,4)
 packed.name=a.name
 packed.gpuType=a.gpuType
 return packed
}

const bytes=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
function equal(a,b){
 if(a.byteLength!==b.byteLength)return false
 const n=a.byteLength>>2
 if(n&&!(a.byteOffset%4||b.byteOffset%4)){
  const x=new Uint32Array(a.buffer,a.byteOffset,n),y=new Uint32Array(b.buffer,b.byteOffset,n)
  for(let i=0;i<n;i++)if(x[i]!==y[i])return false
  for(let i=n*4;i<a.byteLength;i++)if(a[i]!==b[i])return false
 }else for(let i=0;i<a.byteLength;i++)if(a[i]!==b[i])return false
 return true
}
function bucket(table,data,type){
 // Use sparse samples only to narrow the search. Every match is then
 // checked byte for byte, including NaNs, signed zeroes and trailing bytes.
 let code=0x811c9dc5
 for(let i=0;i<127;i++)code=Math.imul(code^data[Math.floor(data.length*(i+.34)/127)],16777619)
 const key=type+'|'+data.length+'|'+code
 if(!table.has(key))table.set(key,[])
 return table.get(key)
}

// A glTF plugin for Abhimanyu's two rigs. Reuse the image decode and
// texture source only for identical embedded images and sampler states.
// glTF UV transforms, colour space and actor-specific edits remain separate.
export function portraitImages(){
 const table=new Map()
 function plugin(parser){
  const json=parser.json
  // Resolve the production lossless WebP sources before the extension
  // loader can bypass the shared portrait image pool.
  for(const t of json.textures??[]){
    const image=t.extensions?.EXT_texture_webp
    if(image&&t.source==null&&Object.keys(t.extensions).length===1){
      t.source=image.source
      delete t.extensions
    }
  }
  return {name:'Kurukshetra portrait images',loadTexture(k){
   const def=json.textures[k]
   const img=json.images?.[def.source]
   if(img?.bufferView==null||!['image/png','image/webp'].includes(img.mimeType)||def.extensions)return null
   return parser.getDependency('bufferView',img.bufferView).then(raw=>{
    const data=new Uint8Array(raw)
    const group=bucket(table,data,JSON.stringify(json.samplers?.[def.sampler]??{}))
    let job=group.find(item=>equal(data,item.data))
    if(!job){
     job={data,promise:parser.loadTexture(k)}
     group.push(job)
    }
    return job.promise.then(src=>{
     if(!src)return src
     const t=src.clone()
     t.name=def.name||img.name||''
     parser.associations.set(t,{textures:k})
     return t
    })
   })
  }}
 }
 return {plugin,clear:()=>table.clear()}
}

const fixed=new Set(['index','uv','uv1','skinIndex','skinWeight','aRelief','finishFrame','finishPaint',
  'follicle','fibre','fibreAxis','bend','along','coil','equineMark','coatBind','aQuill'])
// Explicit opt-in for rest coordinates. CPU-driven cloth, tassels, reins,
// deforming anatomy, tracks, arrows and impact streams stay private.
const rest=/^(?:WarhorseMesh$|Kuru • field shoes|Hair_|Combed ends|Dressed beard|Chased caparison|Driver • bracers and gloves$|Abhimanyu • (?:eyelashes|roots|brows|flyaway strands)|Ashva • (?:tack|eyelids and muzzle)|Gaja • war elephant|Forged pike|Sumitra_Body|Elephant-[AB]$|Archer_[AB]_|.+ • face$)/
export const shareStorage=(...roots)=>finishSteps(pool(roots))
export const prepareStorage=(...roots)=>buildSteps(pool(roots))
function* pool(roots){
 const table=new Map(),geometries=new Set(),pooled=new WeakMap(),morphs=new Map()
 let saved=0,count=0
 function find(source,slot){
  if(!source||source.isInstancedBufferAttribute||source.isInterleavedBufferAttribute||
     source.usage!==StaticDrawUsage||source.array.byteLength<24576)return source
  if(pooled.has(source))return pooled.get(source)
  const a=skinBytes(source,slot)
  saved+=source.array.byteLength-a.array.byteLength
  const data=bytes(a.array)
  const group=bucket(table,data,[slot,a.name,a.array.constructor.name,a.itemSize,a.normalized,
    a.gpuType,!!a.isFloat16BufferAttribute].join(':'))
  const same=group.find(b=>equal(data,bytes(b.array)))
  if(!same)group.push(a)
  else {saved+=data.byteLength;count++}
  pooled.set(source,same||a)
  return same||a
 }
 const meshes=[]
 for(const root of roots)root.traverse(o=>{
  const g=o.geometry
  if(!o.isMesh||!g||geometries.has(g))return
  geometries.add(g)
  meshes.push(o)
 })
 for(const o of meshes){
  const g=o.geometry
  const rigid=rest.test(o.name)
  if(g.index)g.setIndex(find(g.index,'index'))
  for(const [name,a] of Object.entries(g.attributes)){
   if(fixed.has(name)||rigid&&/^(position|normal|color)$/.test(name))g.setAttribute(name,find(a,name))
  }
  // The renderer also retains rest-space morph attributes on the CPU.
  for(const [key,list] of Object.entries(g.morphAttributes)){
   const targets=[]
   for(const a of list){
     targets.push(find(a,'morph-'+key))
     if(targets.length%8===0)yield
   }
   g.morphAttributes[key]=targets
  }
  // Identical immutable targets can be shared even on two different
  // sculpts. Never pool the animated position, normal or weight channels.
  const shapes=g.morphAttributes
  if(shapes.position?.length){
    const matches=(x,y)=>x===y||x&&y&&x.length===y.length&&x.every((a,i)=>a===y[i])
    const group=morphs.get(shapes.position[0])??[]
    const other=group.find(src=>src.attributes.position.count===g.attributes.position.count&&
      src.morphTargetsRelative===g.morphTargetsRelative&&
      matches(src.morphAttributes.position,shapes.position)&&
      matches(src.morphAttributes.normal,shapes.normal)&&matches(src.morphAttributes.color,shapes.color))
    if(other)g.morphSource=other
    else{
      group.push(g)
      morphs.set(shapes.position[0],group)
    }
  }
  yield
 }
 return {count,saved}
}
