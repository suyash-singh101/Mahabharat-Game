import {buildSteps,finishSteps} from './loading.mjs'
// One shared point on each edge of the cubic PN triangle. Evaluate the
// curved edge once per full expression, then subtract the neutral result.
// A rotating glancing light still has the authored split normals to follow.
// Vlachos, Peters, Boyd & Mitchell, "Curved PN Triangles", I3D 2001.
import * as T from 'three'
import {sculptPrince} from './prince.mjs'
import {nativeFace} from './neck.mjs'

const V=()=>new T.Vector3()
const {smoothstep}=T.MathUtils
const {max}=Math
function topology(g){
 const shared=new Map(),pairs=[],n=g.attributes.position.count
 const source=g.index.array,ids=new Uint32Array(4*source.length)
 function split(i,j){
  const key=i<j?i*n+j:j*n+i
  const cached=shared.get(key)
  if(cached!==undefined)return cached
  const m=n+pairs.length
  shared.set(key,m)
  pairs.push([i,j,m])
  return m
 }
 for(let k=0;k<source.length;k+=3){
   const a=source[k],b=source[k+1],c=source[k+2]
   const u=split(a,b),v=split(b,c),w=split(c,a)
   ids.set([a,u,w,u,b,v,v,c,w,w,u,v],k*4)
 }
 g.setIndex(new T.BufferAttribute(ids,1))
 return {pairs,total:n+pairs.length}
}
function room(a,n){
 const arr=new a.array.constructor(n*a.itemSize)
 arr.set(a.array)
 const b=new T.BufferAttribute(arr,a.itemSize,a.normalized)
 b.name=a.name
 return b
}
function splitRig(attrs,pairs,total){
 const {skinIndex:j,skinWeight:w,uv}=attrs
 const merged=room(w,total),indices=room(j,total),st=room(uv,total)
 for(const [a,b,c] of pairs){
  const weights=new Map()
  for(const i of [a,b])for(let k=0;k<4;k++){
   const id=j.getComponent(i,k),mass=w.getComponent(i,k)
   if(mass)weights.set(id,(weights.get(id)||0)+mass)
  }
  const terms=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4)
  const sum=terms.reduce((s,t)=>s+t[1],0)
  for(let k=0;k<terms.length;k++){
   indices.setComponent(c,k,terms[k][0])
   merged.setComponent(c,k,terms[k][1]/sum)
  }
  st.setXY(c,.5*(uv.getX(a)+uv.getX(b)),.5*(uv.getY(a)+uv.getY(b)))
 }
 attrs.skinIndex=indices;attrs.skinWeight=merged;attrs.uv=st
}

export const subdivide=g=>finishSteps(refinement(g))
export function* refinement(g){
 const {pairs,total}=topology(g)
 splitRig(g.attributes,pairs,total)
 const {position:p,normal:n}=g.attributes
 const positions=room(p,total),normals=room(n,total)
 const x=V(),y=V(),a=V(),b=V(),chord=V(),target=V(),avg=V(),v=V()
 const channels=g.morphAttributes
 for(let k=-1;k<(channels.position?.length||0);k++){
  yield
  const dp=channels.position?.[k],dn=channels.normal?.[k]
  const xyz=dp?room(dp,total):positions
  const axis=dn?room(dn,total):normals
  for(const [i,j,m] of pairs){
    x.fromBufferAttribute(p,i);y.fromBufferAttribute(p,j)
    a.fromBufferAttribute(n,i);b.fromBufferAttribute(n,j)
    if(dp){
     x.add(v.fromBufferAttribute(dp,i));y.add(v.fromBufferAttribute(dp,j))
     a.add(v.fromBufferAttribute(dn,i)).normalize()
     b.add(v.fromBufferAttribute(dn,j)).normalize()
    }
    chord.subVectors(y,x)
    const width=chord.lengthSq()
    // Fall back on collapsed edges and preserve sharp changes at the lips.
    const bend=smoothstep(a.dot(b),-.02,.67)*smoothstep(width,1.e-9,4.e-8)
    target.lerpVectors(x,y,.5)
     .addScaledVector(a,-.125*bend*chord.dot(a)).addScaledVector(b,.125*bend*chord.dot(b))
    avg.addVectors(a,b)
    avg.addScaledVector(chord,-bend*avg.dot(chord)/max(1.e-14,width))
    if(avg.lengthSq()<.002)avg.copy(a)
    avg.normalize()
    if(dp){
     target.sub(v.fromBufferAttribute(positions,m));avg.sub(v.fromBufferAttribute(normals,m))
    }
    xyz.setXYZ(m,target.x,target.y,target.z)
    axis.setXYZ(m,avg.x,avg.y,avg.z)
  }
  if(dp){channels.position[k]=xyz;channels.normal[k]=axis}
 }
 g.setAttribute('position',positions);g.setAttribute('normal',normals)
 g.computeBoundingBox();g.computeBoundingSphere()
}

export const refine=model=>finishSteps(faceSteps(model))
export const refineAsync=model=>buildSteps(faceSteps(model))
function* faceSteps(model){
 const faces=[]
 model.traverse(o=>{
  if(o.userData.portraitPiece!=='face'||!nativeFace(o)||o.geometry.userData.curved)return
  faces.push(o.geometry)
 })
 for(const g of faces){
  sculptPrince(g)
  yield* refinement(g)
  g.userData.curved=true
 }
}
