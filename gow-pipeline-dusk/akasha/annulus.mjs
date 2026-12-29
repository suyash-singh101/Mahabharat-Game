// Remove the triangles under a new sculpt and bridge the two boundaries.
// The capture has UV seams. Geometric half edges must be paired by position.
import * as T from 'three'
const {round}=Math
const V=()=>new T.Vector3()
export function cutDisc(g,project,rx,ry,depth=147){
 const indices=g.index.array,p=g.attributes.position,ring=new Map()
 const samples=[],keep=[],weld=new Map()
 for(let i=0;i<p.count;i++){
  const x=V().fromBufferAttribute(p,i).multiplyScalar(1000)
  const q=project(x)
  if(Math.abs(q.z)>depth||Math.hypot(q.x/rx,q.y/ry)>2.31)continue
  const id=x.toArray().map(k=>round(k*20)).join(',')
  if(!weld.has(id))weld.set(id,{i,q})
  samples[i]=weld.get(id)
 }
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  if(samples[a]&&samples[b]&&samples[c]){
   const p=samples[a].q,q=samples[b].q,r=samples[c].q
   if(Math.hypot((p.x+q.x+r.x)/rx,(p.y+q.y+r.y)/ry)<3){
    for(let j=0;j<3;j++){
     const id=samples[indices[i+j]].i,next=samples[indices[i+(j+1)%3]].i
     if(!ring.delete(next*samples.length+id))ring.set(id*samples.length+next,[id,next])
    }
    continue
   }
  }
  keep.push(a,b,c)
 }
 const next=new Map(ring.values()),first=next.keys().next().value,rim=[]
 let a=first
 while(next.has(a)){
   const prev=a
   rim.push(a);a=next.get(a);next.delete(prev)
 }
 if(next.size||a!==first||rim.length<9)throw Error('Sculpt needs a single closed opening')
 g.setIndex(keep)
 return rim
}
// Ear clipping gives a legal fill but makes a fan of long needles near a
// curved boundary. Swap only shared diagonals that increase the minimum
// angle. Never cross a boundary or shuffle the original vertex data.
function triangulate(outside,inside){
 const xy=[...outside,...inside]
 const tris=T.ShapeUtils.triangulateShape(outside,[inside])
 if(tris.length!==xy.length)throw Error('Missing annulus faces '+[tris.length,xy.length])
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y)
 const d=(a,b)=>a.distanceToSquared(b)
 function quality(a,b,c){
   const x=cross(a,b,c)
   return x/(d(a,b)+d(b,c)+d(c,a))
 }
 for(let pass=0;pass<32;pass++){
  const edges=new Map(),used=new Set()
  for(let t of tris)for(let k=0;k<3;k++){
    const a=t[k],b=t[(k+1)%3],c=t[(k+2)%3]
    const pair=edges.get(b*xy.length+a)
    if(!pair){edges.set(a*xy.length+b,[t,c]);continue}
    const [u,e]=pair
    if(used.has(t)||used.has(u))continue
    const A=xy[a],B=xy[b],C=xy[c],D=xy[e]
    const prev=Math.min(quality(A,B,C),quality(B,A,D))
    const next=Math.min(quality(C,A,D),quality(D,B,C))
    if(next<prev+.0001)continue
    t.splice(0,3,c,a,e);u.splice(0,3,e,b,c)
    used.add(t);used.add(u)
  }
  if(used.size===0)break
 }
 return tris
}
export function bridge(f,body,rim,inner,project,dye){
 const g=body.geometry,p=g.attributes.position
 const links=f.patches??=[]
 const outside=rim.map(i=>{
   const j=f.points.length/3
   f.vertex(V().fromBufferAttribute(p,i).multiplyScalar(1e3).toArray(),dye)
   links.push([i,j])
   return j
 })
 const flat=j=>{
   const {x,y}=project(V().fromArray(f.points,3*j).multiplyScalar(1e3))
   return new T.Vector2(x,y)
 }
 const indices=[...outside,...inner]
 const tris=triangulate(outside.map(flat),inner.map(flat))
 for(const [a,b,c] of tris)f.indices.push(indices[a],indices[b],indices[c])
}
export function stitch(f,g,h){
 const {normal:a,skinIndex:j,skinWeight:w}=g.attributes
 const {normal:b,skinIndex:J,skinWeight:W}=h.attributes
 for(const [i,k] of f.patches??[]){
   const norm=V().fromBufferAttribute(a,i)
   b.setXYZ(k,norm.x,norm.y,norm.z)
   for(let ch=0;ch<4;ch++){
     J.setComponent(k,ch,j.getComponent(i,ch));W.setComponent(k,ch,w.getComponent(i,ch))
   }
 }
}
