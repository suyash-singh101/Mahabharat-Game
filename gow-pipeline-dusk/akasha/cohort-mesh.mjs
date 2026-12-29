// Offline crowd LOD authoring. A weapon gets its own triangle budget.
// Preserve the shaft, the moving wrist and the separation of the arms
// from the torso, even when only the silhouette will be seen.
import * as T from 'three'
import {MeshoptEncoder as encoder,MeshoptSimplifier as simplify} from 'meshoptimizer'
import {bowAndArrow} from './cohort-bow.mjs'
import {accessories} from './cohort-kit.mjs'
import {projection} from './projection.mjs'
import assert from 'node:assert/strict'
const {min,max,round,sqrt}=Math
const V=()=>new T.Vector3()
const budgets={
 //                     5k  1800  654  300  144
 body:  {cell:.0145,n:[3950,1250,487,241,108]},
 head:  {cell:.009,n:[1100, 374, 111, 48, 20]},
 hand:  {cell:.011,n:[ 503, 115,  48, 20,  8]},
 brace: {cell:.013,n:[ 408, 103,  37, 18,  8]},
 pike:  {cell:.013,n:[ 198,  71,  32, 22, 14]},
 dhal:  {cell:.011,n:[ 747, 247,  84, 48, 26]},
 coat:  {cell:.017,n:[1544, 521, 194, 76, 34]},
 left:  {cell:.014,n:[ 521, 176,  71, 35, 16]},
 right: {cell:.014,n:[ 521, 176,  71, 35, 16]}
}
function kind(e,j){
 if(e.launch)return j===14||j===16?'pike':j===17?'dhal':'body'
 const name=e.joints[j]
 if(j===0)return 'head'
 if(j===1)return 'pike'
 if(j===47)return 'dhal'
 // Shoulder courses, knees and upper leg hinges meet the same folds as
 // the belt. Each lower leg ends in its own sole. Split at the greave.
 if(/LowerLeg|Ankle|Toe|knee cup/.test(name))return name.includes('Left')?'left':'right'
 if(/LowerArm|Wrist/.test(name))return name.includes('Left')?'brace':'hand'
 return 'coat'
}
function sections(e,g,mode){
 const index=g.index.array,link=g.attributes.aLink
 const sets=new Map()
 for(let i=0;i<index.length;i+=3){
   const a=kind(e,link.getX(index[i])),b=kind(e,link.getX(index[i+1])),c=kind(e,link.getX(index[i+2]))
   let key=b===c?b:a
   if(mode==='whole'&&key!=='pike'&&key!=='dhal')key='body'
   if(!sets.has(key))sets.set(key,[])
   sets.get(key).push(index[i],index[i+1],index[i+2])
 }
 return sets
}
function original(g,ix){
 const remap=new Map(),p=[],indices=[]
 for(const i of ix){
   let k=remap.get(i)
   if(k==null){
     k=remap.size;remap.set(i,k)
     p.push(g.attributes.position.getX(i),g.attributes.position.getY(i),g.attributes.position.getZ(i))
   }
   indices.push(k)
 }
 return {position:Float32Array.from(p),index:Uint32Array.from(indices)}
}
function covering({position,index},cell){
 const b=new T.Box3().setFromArray(position).getSize(V())
 const dim=min(256,max(11,Math.ceil(max(b.x,b.y,b.z)/cell)))
 const raw=simplify.remesh(index,position,3,dim,['Solve'])
 const weld=simplify.generatePositionRemap(raw,3)
 const faces=[]
 for(let i=0;i<weld.length;i+=3){
   const a=weld[i],b=weld[i+1],c=weld[i+2]
   if(a!==b&&a!==c&&b!==c)faces.push(a,b,c)
 }
 return {position:raw,index:Uint32Array.from(faces)}
}
function geometry(skin,name,lod,direct){
 const budget=budgets[name],count=budget.n[lod]
 let {position,index}=skin
 const opt=['Prune','Permissive','RegularizeLight','ErrorAbsolute']
 if(!direct&&name!=='pike'){
   index=index.slice();position=position.slice()
   const info=new Float32Array(position.length/3)
   const [n]=simplify.simplifyWithUpdate(index,position,3,info,1,[0.],null,count*3,2.,opt)
   index=index.subarray(0,n)
 }else{
   const [ix]=simplify.simplify(index,position,3,count*3,2.,opt)
   index=ix
 }
 if(!index.length)throw Error('Lost '+name)
 const [remap,n]=encoder.reorderMesh(index,true,true)
 const p=new Float32Array(n*3)
 for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)p.set(position.subarray(3*i,3*i+3),3*remap[i])
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setIndex(new T.BufferAttribute(index,1))
 g.computeVertexNormals()
 return g
}
const clamp=x=>min(1,max(0,x))
export function publish(data){
 return {points:Float32Array.from(data.position),unit:Int16Array.from(data.normal,x=>round(32767*min(1,max(-1,x)))),
   link:Uint8Array.from(data.aLink),color:Uint8Array.from(data.aDye,x=>round(255*clamp(x))),
   paint:Uint8Array.from(data.aAlloy,x=>round(255*clamp(x))),
   local:Uint16Array.from(data.aPattern,T.DataUtils.toHalfFloat),
   rest:Uint16Array.from(data.aRest,T.DataUtils.toHalfFloat),tris:Uint16Array.from(data.tris)}
}

export async function reduceCohort(e,method='shell'){
 await Promise.all([simplify.ready,encoder.ready])
 const direct=method==='reduce'
 const g=e.geometry[0],parts=sections(e,g,method)
 const out=Array.from({length:5},()=>({position:[],normal:[],aLink:[],aDye:[],aAlloy:[],aPattern:[],aRest:[],tris:[],sections:[]}))
 for(const [name,ix] of parts){
   if(name==='pike'||name==='dhal')continue
   const {cell}=budgets[name]
   const transfer=projection(g,ix)
   const raw=original(g,ix)
   const base=direct||name==='pike'?raw:covering(raw,cell)
   const n=V(),p=V(),report=[]
   for(const [i,row] of out.entries()){
     const small=geometry(base,name,i,direct)
     const offset=row.position.length/3
     let err=0,total=0
     for(let j=0;j<small.attributes.position.count;j++){
       p.fromBufferAttribute(small.attributes.position,j)
       n.fromBufferAttribute(small.attributes.normal,j)
       const dist=transfer(p,n,cell,row)
       total+=dist;err=max(err,dist)
       row.position.push(p.x,p.y,p.z)
     }
     for(const j of small.index.array)row.tris.push(j+offset)
     row.sections.push({name,start:offset,n:small.attributes.position.count,faces:small.index.count/3})
     report.push([small.index.count/3,round(1e3*total/small.attributes.position.count),round(err*1000)].join('/'))
   }
   if(process.env.VERBOSE)console.log(name,raw.index.length/3,base.index.length/3,report.join(' '))
 }
 if(e.launch)bowAndArrow(e,out)
 else accessories(e,out)
 return out.map(data=>{
   for(const [k,a] of Object.entries(data))if(k!=='sections')assert(a.every(Number.isFinite),k+' broken')
   assert(data.tris.every(k=>k>=0&&k<data.position.length/3&&k<65535))
   return {...publish(data),sections:data.sections}
 })
}

