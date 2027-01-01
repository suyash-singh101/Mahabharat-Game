// Reconstruct the surface behind the scan's fused reins. The coat is
// projected in object space so the original cut UV islands can be welded.
// Keep only the connected skin. Fair the closures in the jaw, withers and
// dock against a fixed collar of intact skin before PN subdivision.
import * as T from 'three'
import {neckline} from './brachial.mjs'
const V=(...p)=>new T.Vector3(...p)
const {abs,round,min,max}=Math
const smooth=T.MathUtils.smoothstep
function rein({x,y,z}){
 const a=abs(x),k=z+1
 if(k<-.047||k>.576||y<1.436||y>1.622)return false
 const radius=.053-.018*smooth(k,.025,.25)
 const w=.091+.238*k
 const h=1.474+1.23*(k-.273)**2
 return abs(a-w)<radius&&abs(y-h)<.043
}
export function* unfetter(g){
 const {position:p}=g.attributes
 const points=[],original=[],weld=new Map(),indices=[]
 const merged=Array.from({length:p.count},(_,i)=>{
   const x=V().fromBufferAttribute(p,i)
   if(rein(x))return -1
   const key=x.toArray().map(n=>round(n*1e5)).join(',')
   if(!weld.has(key)){
    weld.set(key,points.length);points.push(x);original.push(i)
   }
   return weld.get(key)
 })
 yield
 const n=points.length,parent=Int32Array.from({length:n},(_,i)=>i)
 function root(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 const pairs=g.index.array
 for(let i=0;i<pairs.length;i+=3){
   const a=merged[pairs[i]],b=merged[pairs[i+1]],c=merged[pairs[i+2]]
   if(a<0||b<0||c<0||a===b||b===c||c===a)continue
   indices.push(a,b,c)
   const r=root(a)
   parent[root(b)]=r;parent[root(c)]=r
 }
 const count=new Uint32Array(n)
 for(const i of indices)count[root(i)]++
 const body=count.indexOf(max(...count))
 yield
 const edges=new Map()
 const id=new Map(),pos=[],out=[],ids=[],near=[]
 function add(i){
  const j=pos.length
  pos.push(points[i]);ids.push(original[i]);near.push(new Set())
  id.set(i,j);return j
 }
 function link(x,y){
  near[x].add(y);near[y].add(x)
 }
 for(let i=0;i<indices.length;i+=3){
  if(root(indices[i])!==body)continue
  for(let k=0;k<3;k++){
    const a=indices[i+k],b=indices[i+(k+1)%3]
    const x=id.get(a)??add(a),y=id.get(b)??add(b)
    link(x,y)
    out.push(x)
    if(!edges.delete(y*n+x))edges.set(x*n+y,[x,y])
  }
 }
 yield
 const chain=new Map(edges.values())
 if(edges.size!==chain.size)throw Error('Bridle cut crosses itself')
 const fair=new Set()
 while(chain.size){
  const first=chain.keys().next().value,loop=[],v=V()
  let k=first
  while(chain.has(k)){
   v.add(pos[k]);loop.push(k);fair.add(k)
   const next=chain.get(k);chain.delete(k);k=next
  }
  if(k!==first)throw Error('Unclosed edge on coat')
  const m=pos.length
  pos.push(v.divideScalar(loop.length));ids.push(ids[k]);near.push(new Set())
  fair.add(m)
  for(let i=0;i<loop.length;i++){
    const a=loop[i],b=loop[(i+1)%loop.length]
    out.push(b,a,m)
    link(a,m)
  }
 }
 const influence=new Float32Array(pos.length)
 for(const j of fair)influence[j]=1
 for(const r of [.88,.54,.21,.068]){
  for(const j of [...fair])for(const k of near[j])if(!fair.has(k)){
   influence[k]=r;fair.add(k)
  }
 }
 // Also ease the raised ridges of the old noseband, mane and breast strap.
 for(let j=0;j<pos.length;j++){
  const {x,y,z}=pos[j]
  const ridge=(1-smooth(y,2.02,2.14))*smooth(y,1.08,1.54)*(1-smooth(z,-.15,.17))
  const flank=smooth(y,.89,1.26)*(1-smooth(y,1.4,1.7))*smooth(abs(x),.06,.18)
  const tip=1-smooth(z,-1.112,-1.063)
  const clasp=(1-smooth(Math.hypot((y-1.827)/.104,(z+.903)/.104),.34,1))*smooth(abs(x),.071,.121)
  const f=(.149*ridge+.066*flank)*(1-.62*tip)+.791*clasp
  if(f>.001){fair.add(j);influence[j]=max(f,influence[j])}
 }
 const copy=pos.map(p=>p.clone())
 for(let pass=0;pass<22;pass++){
   if(pass%6===0)yield
   for(const j of fair){
    const v=copy[j].set(0,0,0)
    for(const k of near[j])v.add(pos[k])
    v.multiplyScalar(1/near[j].size)
   }
   for(const j of fair)pos[j].lerp(copy[j],.558*influence[j])
 }
 yield
 neckline(pos)
 const xyz=new Float32Array(pos.length*3)
 for(let i=0;i<pos.length;i++)pos[i].toArray(xyz,3*i)
 for(const [name,old] of Object.entries(g.attributes)){
  if(!['skinIndex','skinWeight','uv'].includes(name))g.deleteAttribute(name)
  else{
   const a=new T.BufferAttribute(new old.array.constructor(pos.length*old.itemSize),old.itemSize,old.normalized)
   ids.forEach((i,j)=>a.copyAt(j,old,i))
   g.setAttribute(name,a)
  }
 }
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 g.setIndex(out)
 g.computeVertexNormals()
}
