// Share bytes only within one stage. Array identity is meaningful for
// simulation and draw ranges, so pool individual immutable attributes,
// never the mesh, skeleton, geometry or material that refers to them.
import {StaticDrawUsage} from 'three'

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
  return {name:'Kurukshetra portrait images',loadTexture(k){
   const def=json.textures[k]
   const img=json.images?.[def.source]
   if(img?.bufferView==null||img.mimeType!=='image/png'||def.extensions)return null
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
const rest=/^(?:Kuru • field shoes|Hair_|Combed ends|Dressed beard|Chased caparison|Abhimanyu • (?:eyelashes|roots|brows|flyaway strands)|Ashva • (?:tack|eyelids and muzzle)|Gaja • war elephant|Forged pike|Sumitra_Body|Elephant-[AB]$|Archer_[AB]_|.+ • face$)/
export function shareStorage(root){
 const table=new Map(),geometries=new Set(),pooled=new WeakMap()
 let saved=0,count=0
 function find(a,slot){
  if(!a||a.isInstancedBufferAttribute||a.isInterleavedBufferAttribute||
     a.usage!==StaticDrawUsage||a.array.byteLength<24576)return a
  if(pooled.has(a))return pooled.get(a)
  const data=bytes(a.array)
  const group=bucket(table,data,[slot,a.name,a.array.constructor.name,a.itemSize,a.normalized,
    a.gpuType,!!a.isFloat16BufferAttribute].join(':'))
  const same=group.find(b=>equal(data,bytes(b.array)))
  if(!same)group.push(a)
  else {saved+=data.byteLength;count++}
  pooled.set(a,same||a)
  return same||a
 }
 root.traverse(o=>{
  const g=o.geometry
  if(!o.isMesh||!g||geometries.has(g))return
  geometries.add(g)
  const rigid=rest.test(o.name)
  if(g.index)g.setIndex(find(g.index,'index'))
  for(const [name,a] of Object.entries(g.attributes)){
   if(fixed.has(name)||rigid&&/^(position|normal|color)$/.test(name))g.setAttribute(name,find(a,name))
  }
  // The renderer also retains rest-space morph attributes on the CPU.
  for(const [key,list] of Object.entries(g.morphAttributes)){
   g.morphAttributes[key]=list.map(a=>find(a,'morph-'+key))
  }
 })
 return {count,saved}
}
