// A restrained Loop pass on the two existing dental arches and tongue.
// Weld at geometric seams for the stencil, preserve the artist's UV splits,
// and apply the *same linear operator* to every native relative morph.
// The upper/lower arches are disconnected and never share a stencil.
import {BufferAttribute,BufferGeometry} from 'three'
import {bell,ease} from './math.mjs'
const refined=new WeakMap()
const {round,min,max}=Math
function refine(g,strength){
 const I=g.index.array,P=g.attributes.position
 const N=P.count,duplicates=new Map(),ids=new Int32Array(N),origin=[],rings=[]
 for(let i=0;i<N;i++){
   const key=round(P.getX(i)*1e6)+'/'+round(P.getY(i)*1e6)+'/'+round(P.getZ(i)*1e6)
   if(!duplicates.has(key)){
     duplicates.set(key,origin.length)
     origin.push(i);rings.push(new Map())
   }
   ids[i]=duplicates.get(key)
 }
 const mid=new Map(),split=[],F=[]
 function edge(i,j,k){
   const a=ids[i],b=ids[j],c=ids[k]
   if(!rings[a].has(b))rings[a].set(b,[])
   if(!rings[b].has(a))rings[b].set(a,[])
   rings[a].get(b).push(c);rings[b].get(a).push(c)
   const code=min(i,j)*N+max(i,j)
   if(!mid.has(code)){mid.set(code,N+split.length);split.push([i,j])}
   return mid.get(code)
 }
 for(let i=0;i<I.length;i+=3){
   const a=I[i],b=I[i+1],c=I[i+2]
   const ab=edge(a,b,c),bc=edge(b,c,a),ca=edge(c,a,b)
   F.push(a,ab,ca, b,bc,ab, c,ca,bc, ab,bc,ca)
 }
 const stencil=[],linear=[]
 for(let i=0;i<N;i++){
   const around=rings[ids[i]],n=around.size
   const w=strength*(n===3?3/16:3/(8*n))
   let row=[i,1]
   if(n>=3){
     row=[i,1-w*n]
     for(const j of around.keys())row.push(origin[j],w)
   }
   stencil.push(row);linear.push([i,1])
 }
 for(const [a,b] of split){
   const ring=rings[ids[a]].get(ids[b]),c=.125*strength
   stencil.push(ring.length===2?[a,.5-c,b,.5-c,origin[ring[0]],c,origin[ring[1]],c]:[a,.5,b,.5])
   linear.push([a,.5,b,.5])
 }
 function apply(attr,rows){
   const size=attr.itemSize,values=new Float32Array(size*rows.length)
   for(let i=0,at=0;i<rows.length;i++){
     const row=rows[i]
     for(let k=0;k<size;k++){
       let v=0
       for(let j=0;j<row.length;j+=2)v+=attr.getComponent(row[j],k)*row[j+1]
       values[at++]=v
     }
   }
   return new BufferAttribute(values,size)
 }
 const out=new BufferGeometry()
 out.setIndex(F)
 for(const [k,a] of Object.entries(g.attributes))out.setAttribute(k,apply(a,k==='position'?stencil:linear))
 for(const [key,attr] of Object.entries(g.morphAttributes)){
   out.morphAttributes[key]=attr.map(a=>apply(a,key==='position'?stencil:linear))
 }
 out.morphTargetsRelative=g.morphTargetsRelative
 return out
}

// Reduce the long triangular notch at the middle of the supplied upper
// edge. Only the free edge and outer enamel move, on the lab copy. Keep
// the fitted roots, interdental gaps, cusp angles and slight asymmetry.
function edges(g,cry){
 const p=g.attributes.position,lower=g.morphAttributes.position[cry]
 for(let i=0;i<p.count;i++){
   if(lower.getY(i)<-.00001)continue
   const x=p.getX(i)*1000+.125,y=1655.71-p.getY(i)*1000,z=p.getZ(i)*1000
   if(y<53||z<71||Math.abs(x)>16)continue
   const u=Math.abs(x),l=Math.sign(x)
   const end=ease(y,57.6,60.26)*ease(z,73,80)
   const middle=(1-ease(u,7.5,9.86))
   const fill=1.142*bell(u,.591)+.326*bell(u,1.461)
   const neck=.116*bell(u-4.25,2.71)
   const lobes=(.046*Math.cos(2.3*u+.41*l)-.031*Math.cos(1.07*u+.3))
   const round=.186*bell(u-7.62,.833)
   const side=ease(u,8.22,9.5)*(1-ease(u,12.6,15.95))
   const bevel=side*(.24+.21*bell(u-11.24,1.32))
   const offset=end*(fill+middle*(neck+lobes-round+.056*l)-bevel)
   const front=ease(z,78,82)*ease(y,53,58)
   const relief=front*(-.267*bell(u,.65)+.223*bell(u-4.4,2.14)-.177*bell(u-8.79,1.08)
     +.023*Math.cos(2.3*u+.41*l)+.075*side)
   p.setY(i,p.getY(i)-.001*offset)
   p.setZ(i,p.getZ(i)+.001*relief)
 }
}
export function dentition(source,tooth,cry){
 let state=refined.get(source)
 if(!state){
   const first=refine(source,tooth?.57:.84)
   const mesh=refine(first,tooth?.69:.88)
   first.dispose()
   if(tooth)edges(mesh,cry)
   const guide=mesh.attributes.normal.clone()
   mesh.computeVertexNormals()
   const nor=mesh.attributes.normal
   for(let i=0;i<nor.count;i++){
     const k=3*i
     let d=0
     for(let j=k;j<k+3;j++)d+=nor.array[j]*guide.array[j]
     const a=d<0?.94:tooth?.29:.21
     for(let j=k;j<k+3;j++)nor.array[j]=guide.array[j]*a+(1-a)*nor.array[j]
   }
   mesh.normalizeNormals()
   // Native oral targets are displacements only. Shade relative to the
   // smooth fixed dental frame and the live mandibular hinge.
   mesh.setAttribute('mouthRest',mesh.attributes.position)
   const arc=mesh.morphAttributes.position[cry]
   const jaw=new Float32Array(arc.count)
   for(let i=0;i<arc.count;i++)jaw[i]=tooth?(arc.getY(i)<-.00001?1:0):.73
   mesh.setAttribute('mouthArc',new BufferAttribute(jaw,1))
   mesh.computeBoundingSphere()
   mesh.name=source.name+(tooth?' • enamel':' • dorsum')
   state={mesh,users:0}
   refined.set(source,state)
 }
 state.users++
 return {mesh:state.mesh,release(){
   if(--state.users===0){refined.delete(source);state.mesh.dispose()}
 }}
}
