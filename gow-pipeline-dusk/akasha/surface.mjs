// Project facial landmarks onto an expression rig, in the millimetre frame
// of the eye sockets. Store barycentric weights for every expression.
import * as T from 'three'
import {nativeFace} from './neck.mjs'
const {min,max,floor}=Math

export function headSpace(face){
 const native=nativeFace(face)
 return function copy(a,i,delta=false){
  const p=new T.Vector3().fromBufferAttribute(a,i)
  if(native){
   if(!delta){p.y-=.111765703;p.z+=.010651681}
   p.multiplyScalar(1/1.085)
   p.x*=-1;p.z*=-1
  }
  if(!delta){p.x-=.002;p.y+=.085;p.z-=.009}
  return p
 }
}

export function follicles(face){
 const copy=headSpace(face)
 const g=face.geometry,P=g.attributes.position,I=g.index
 const bins=new Map(),cell=x=>floor(x*160)
 const point=Array.from({length:P.count},(_,i)=>copy(P,i))
 for(let k=0;k<I.count;k+=3){
  const i=I.getX(k),j=I.getX(k+1),l=I.getX(k+2)
  const a=point[i],b=point[j],c=point[l]
  if(max(a.z,b.z,c.z)<.012)continue
  const u=b.x-a.x,v=b.y-a.y,s=c.x-a.x,t=c.y-a.y
  if(Math.abs(u*t-v*s)<1.e-12)continue
  const tri={a,b,c,i,j,l,u,v,s,t,w:1/(u*t-v*s)}
  for(let y=cell(min(a.y,b.y,c.y));y<=cell(max(a.y,b.y,c.y));y++)
   for(let x=cell(min(a.x,b.x,c.x));x<=cell(max(a.x,b.x,c.x));x++){
    const key=x+y*256
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(tri)
   }
 }
 return function sample(x,y,depth=.012){
  let hit
  for(const tri of bins.get(cell(x)+cell(y)*256)??[]){
   const {a,b,c,u,v,s,t,w}=tri
   const dx=x-a.x,dy=y-a.y
   const f=(dx*t-dy*s)*w,q=(dy*u-dx*v)*w
   if(f<-.0001||q<-.0001||f+q>1.0001)continue
   const z=a.z*(1-f-q)+b.z*f+c.z*q
   if(z<depth)continue
   depth=z
   hit={tri,f,q}
  }
  if(!hit)return null
  const {tri:{i,j,l,a,b,c},f,q}=hit
  const morph=g.morphAttributes.position.map(m=>copy(m,i,true).multiplyScalar(1-f-q)
    .addScaledVector(copy(m,j,true),f).addScaledVector(copy(m,l,true),q))
  const normal=new T.Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize()
  if(normal.z<0)normal.negate()
  return {p:new T.Vector3(x,y,depth),morph,normal}
 }
}
