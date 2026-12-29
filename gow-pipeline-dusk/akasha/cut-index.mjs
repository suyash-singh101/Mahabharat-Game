// Offline authoring only. Restrict decimation to the existing vertices.
// All levels thus share the exact skin, expression, occlusion and paint
// data, and keep the same winding on both sides of an animated garment.
import {MeshoptSimplifier as simplify} from '../../node_modules/meshoptimizer/meshopt_simplifier.js'
import {MeshoptEncoder as encoder} from '../../node_modules/meshoptimizer/meshopt_encoder.js'
import {rangeKey} from './range-key.mjs'
const {floor,min,max}=Math

function materialAttributes(g){
 const a=g.attributes
 const weights=[],channels=[]
 // Weights are the approximate positional cost (m) of a unit error.
 function append(attribute,weight,n=attribute?.itemSize){
  if(!attribute)return
  for(let i=0;i<n;i++){
    weights.push(weight)
    channels.push(k=>attribute.getComponent(k,i))
  }
 }
 append(a.normal,.00265)
 append(a.aWeather,.006)
 append(a.uv,.009)
 append(a.color,.008,3)
 append(a.finishPaint,.013)
 if(a.skinWeight){
  // Preserve articulated seams even where two plates coincide at rest.
  for(const phase of [1.742,3.9304]){
    const tags=Float32Array.from({length:65536},(_,i)=>Math.sin(phase*i))
    channels.push(k=>{
     let signature=0
     for(let j=0;j<a.skinWeight.itemSize;j++){
      const weight=a.skinWeight.getComponent(k,j)
      if(weight)signature+=tags[a.skinIndex.getComponent(k,j)]*weight
     }
     return signature
    })
    weights.push(.021)
  }
 }
 const arr=new Float32Array(a.position.count*channels.length)
 for(let i=0;i<a.position.count;i++)for(let j=0;j<channels.length;j++)arr[i*channels.length+j]=channels[j](i)
 if(!arr.every(Number.isFinite))throw Error('Non-finite simplification data on '+g.name+' channel '+arr.findIndex(x=>!Number.isFinite(x))%weights.length)
 return {arr,weights}
}
// Collapse segments along *each* centreline. Crossing fibres can be much
// closer than a pixel yet still need independent opacity, colour and motion.
// Never discard a strand. Constrain both edges and discourage long chords
// on articulated guides where the next pose can differ from the rest pose.
function comb(g){
 const a=g.attributes,p=a.position,n=p.count
 const strand=a.fibre||a.yarn||a.bend
 const arc=i=>strand.getComponent(i,a.fibre?3:1)
 const roots=[]
 for(let i=0;i<n;i+=2)if(arc(i)===0)roots.push(i)
 roots.push(n)
 const counts=[g.index.count],table=[]
 if(roots[0]!==0||(n/2+1-roots.length)*6!==counts[0])throw Error('Invalid strand runs')
 let prev=counts[0]
 const target=new Uint32Array(prev)
 for(const error of [.000132,.00031,.00068,.00146,.00339,.0078,.0176,.038]){
  let size=0
  function order(i,j){
   let best=error*error,split=-1
   const start=arc(i),span=arc(j)-start
   for(let k=i+2;k<j;k+=2){
    const t=(arc(k)-start)/span,s=1-t
    for(let q=0;q<2;q++){
     const x=p.getX(k+q)-s*p.getX(i+q)-t*p.getX(j+q)
     const y=p.getY(k+q)-s*p.getY(i+q)-t*p.getY(j+q)
     const z=p.getZ(k+q)-s*p.getZ(i+q)-t*p.getZ(j+q)
     const bend=a.yarn?1.78*t*s*span*span:0
     const metric=x*x+y*y+z*z+bend*bend
     if(metric>best){best=metric;split=k}
    }
   }
   if(split>=0){order(i,split);order(split,j);return}
   if(a.yarn)target.set([i,j,i+1,j,j+1,i+1],size)
   else target.set([i,i+1,j,j,i+1,j+1],size)
   size+=6
  }
  for(let i=0;i<roots.length-1;i++)order(roots[i],roots[i+1]-2)
  if(size>prev*.85)continue
  prev=size
  const encoded=encoder.encodeIndexBuffer(target.subarray(0,size),size,4)
  table.push({error,sizes:[size],raw:encoded.toBase64()})
 }
 return {counts,n,table}
}
function decimate(g){
 if(g.attributes.fibre||g.attributes.yarn||g.attributes.bend)return comb(g)
 const p=g.attributes.position,n=p.count
 const xyz=new Float32Array(n*3)
 for(let i=0;i<n;i++){
  xyz[3*i]=p.getX(i);xyz[3*i+1]=p.getY(i);xyz[3*i+2]=p.getZ(i)
 }
 const {arr,weights}=materialAttributes(g)
 const counts=g.userData.sections?.filter(Boolean)??[g.index.count]
 let first=0
 const faces=counts.map(n=>{
   const active=Uint32Array.from(g.index.array.subarray(first,first+n))
   first+=n
   return active
 })
 const table=[]
 let prev=g.index.count
 for(const error of [.00061,.00133,.00294,.00688,.0153,.0353]){
  const opts=['ErrorAbsolute','Prune','Permissive']
  const reduced=faces.map(source=>{
    const [ix]=simplify.simplifyWithAttributes(source,xyz,3,arr,weights.length,weights,null,0,error,opts)
    return ix
  })
  const sizes=reduced.map(x=>x.length)
  const size=sizes.reduce((a,b)=>a+b,0)
  if(size>prev*.86)continue
  if(size<24)break
  const ix=new Uint32Array(size)
  let k=0
  for(const part of reduced){ix.set(part,k);k+=part.length}
  if(!ix.every(x=>x<n))throw Error('Invalid detail index')
  prev=size
  const encoded=encoder.encodeIndexBuffer(ix,ix.length,4)
  table.push({error,sizes,raw:encoded.toBase64()})
 }
 return {counts,n,table}
}
export async function generate(root,report){
 await Promise.all([simplify.ready,encoder.ready])
 const tasks=new Map()
 root.traverse(o=>{
   if(!o.isMesh)return
   const key=rangeKey(o)
   if(!key)return
   if(!tasks.has(key))tasks.set(key,o)
 })
 // Journey adds the prince's ceremonial rail after building the stage.
 // It has the same footprint but different crest and inlay geometry.
 const {bodyStock}=await import('./rathakara.mjs')
 const rail={name:'Karnikara • Pandava ratha',geometry:bodyStock(true)}
 tasks.set(rangeKey(rail),rail)
 for(const [key,o] of tasks){
   let data
   try{data=decimate(o.geometry)}catch(e){throw Error(o.name+' '+e.message)}
   await report({key,name:o.name,...data})
 }
}
