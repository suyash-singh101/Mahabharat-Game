// Reconstruct an unbroken lower jaw from a transverse section just above
// the mouth. Preserve the projection of the original coat at the join.
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {PI,sin,cos,hypot,abs,atan2,exp,pow,max,min}=Math
const {smoothstep,lerp}=T.MathUtils
const k=.426,c=1/hypot(1,k),s=c*k
const toFace=(x,y,z)=>[x,1560+y*c+z*s,-1120-y*s+z*c]
const fromFace=(x,y,z)=>[x,(y-1560)*c-(z+1120)*s,(z+1120)*c+(y-1560)*s]
function bevel(g){
 const I=g.index.array,p=g.attributes.position,n=p.count
 const local=new Array(n),q=new T.Vector3(),keep=[],edges=new Map()
 for(let i=0;i<n;i++){
  q.fromBufferAttribute(p,i).multiplyScalar(1e3)
  if(q.z< -928&&q.y<1690)local[i]=fromFace(q.x,q.y,q.z)
 }
 const cut=9.03,cache=new Map(),split=[]
 function at(i,j){
  const key=min(i,j)*n+max(i,j)
  if(cache.has(key))return cache.get(key)
  const a=local[i],b=local[j],v=(cut-a[1])/(b[1]-a[1])
  const idx=n+split.length
  local[idx]=[lerp(a[0],b[0],v),cut,lerp(a[2],b[2],v)]
  cache.set(key,idx)
  split.push([idx,i,j,v])
  return idx
 }
 for(let i=0;i<I.length;i+=3){
  const a=local[I[i]],b=local[I[i+1]],d=local[I[i+2]]
  if(!a||!b||!d||min(a[1],b[1],d[1])>=cut){
   keep.push(I[i],I[i+1],I[i+2]);continue
  }
  if(max(a[1],b[1],d[1])<cut)continue
  const poly=[]
  for(let j=0;j<3;j++){
    const a=I[i+j],b=I[i+(j+1)%3]
    const u=local[a][1]>=cut,v=local[b][1]>=cut
    if(u)poly.push(a)
    if(u!==v)poly.push(at(a,b))
  }
  for(let j=2;j<poly.length;j++)keep.push(poly[0],poly[j-1],poly[j])
  for(let j=0;j<poly.length;j++){
    const a=poly[j],b=poly[(j+1)%poly.length]
    if(a>=n&&b>=n)edges.set(b,a)
  }
 }
 for(const [name,a] of Object.entries(g.attributes)){
   const b=new T.BufferAttribute(new a.array.constructor((p.count+split.length)*a.itemSize),a.itemSize,a.normalized)
   b.array.set(a.array)
   for(const [m,i,j,t] of split){
     if(name.startsWith('skin'))b.copyAt(m,a,t>.5?j:i)
     else for(let c=0;c<a.itemSize;c++)b.setComponent(m,c,lerp(a.getComponent(i,c),a.getComponent(j,c),t))
   }
   g.setAttribute(name,b)
 }
 const next=new Map(edges)
 const first=next.keys().next().value,rim=[]
 let i=first
 while(next.has(i)){
  const a=i
  rim.push(i);i=next.get(i)
  next.delete(a)
 }
 if(i!==first||next.size||rim.length<44)throw Error('Muzzle plane intersects an adjacent loop')
 const length=[],angles=[],dx=(a,b)=>atan2(sin(a-b),cos(a-b))
 let total=0
 for(let j=0;j<rim.length;j++){
  const here=local[rim[j]],end=local[rim[(j+1)%rim.length]]
  length[j]=total
  angles[j]=atan2(here[0],-here[2]*(here[2]>0?.615:.919))
  total+=hypot(end[0]-here[0],end[2]-here[2],.3*(end[1]-here[1]))
 }
 const dir=Math.sign(angles.reduce((x,a,j)=>x+dx(a,angles[(j+angles.length-1)%angles.length]),0))
 const sum=angles.map((a,i)=>a-dir*TAU*length[i]/total)
 const avg=atan2(sum.reduce((s,a)=>s+sin(a),0),sum.reduce((s,a)=>s+cos(a),0))
 const arc=length.map((l,i)=>{
   const a=dir*TAU*l/total+avg
   return a+dx(angles[i],a)*.68
 })
 g.setIndex(keep)
 return {rim,arc,local,dir}
}
const rows=[
 // depth, transverse radius, front & rear extent, pigment and section blend
 [10,66,74,118,1,0],[5,66,76,109,1,.51],[.5,67,78,102,.97,.85],
 [-4,67.3,78,94,.95,1],[-6,67,77,90,.89,1],[-8,65,72,86,.75,1],
 [-10,61,66,83,.362,1],[-12,56,61,80,.049,1],[-14,54.9,59.9,77,.02,1],
 [-16,55.7,60.1,73,.072,1],[-17.6,60,66,69,.35,1],
 [-19,63,68.7,64,.79,1],[-21.4,63,70,59,.96,1],
 [-24,62,68.9,55,1,1],[-28,59,65.65,49,.97,1],[-32,55,58.2,42,.87,1],
 [-35,52,49.2,39,.84,1],[-39,48,41,34,.952,1],
 [-42,44,35,29,.99,1],[-46,37,30,24,1,1],
 [-49,28,21,19,1,1],[-51,19,14,14,1,1],[-52,9,8,8,1,1],[-52.46,.08,.08,.08,1,1]
]
export function lips(f,body){
 f.zone=6;f.bind('Head')
 const {rim,arc,local,dir}=bevel(body.geometry)
 const start=f.points.length/3,n=rim.length
 const anterior=a=>1-smoothstep(-cos(a),.669,.957)
 const vertex=(i,j)=>{
   const [d,r,F,B,v,weight]=rows[j],A=arc[i],t=-cos(A),u=sin(A)
   const near=anterior(A)
   const chin=1-smoothstep(j,10,19)
   const vshape=exp(-64*(t-.62)**2)
   const fluting=(.247*sin(36*A)+.432*cos(23*A+.27*j))*sin(j*PI/23)
   const ridge=exp(-.232*(j-8)**2)
   const tapered=lerp(66-.032*j*j,r,max(near,smoothstep(j,7,17)))
   const x=u*(tapered+fluting-.92*abs(t)*t*chin+2.2*vshape*chin)
   const bend=2.3*(-t)*exp(-.185*(j-14)**2)+sin(6*A)*.527
   const y=d+bend*chin+sin(PI*j/23)*(2.721*near*t+3.197*vshape)
       +.186*fluting-2.149*exp(-122*u*u)*near*smoothstep(j,1,5)*(1-smoothstep(j,10,22))
   const z=t*lerp(F,B,smoothstep(t,-.35,.51))+ridge*2*vshape
   const pp=local[rim[i]]
   return toFace(lerp(pp[0],x,weight),lerp(pp[1],y,weight),lerp(pp[2],z,weight))
 }
 f.grid(n,rows.length,(i,j)=>[vertex(i,j),m.ash],true,dir<0)
 for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){
   const a=(start+j*n+i)*4,t=arc[i]
   f.frames[a]=lerp(.987,rows[j][4],anterior(t))
   f.frames[a+1]=j
   f.frames[a+2]=anterior(t)
   if(!j)(f.patches??=[]).push([rim[i],start+i])
 }
 const last=start+n*(rows.length-1)
 for(let i=2;i<n;i++)if(dir<0)f.indices.push(last,last+i,last+i-1)
 else f.indices.push(last,last+i-1,last+i)
 f.zone=4
 for(let i=0;i<n;i++){
   const a=arc[i]
   if(abs(sin(a))<.26||anterior(a)<.91||i%3===0)continue
   const j=i%4===0?3:12+(i*17%7)
   const [x,y,z]=vertex(i,j)
   const len=11+25*pow(.5+.5*sin(7.9*i),2)
   f.tube(Array.from({length:6},(_,k)=>{
    const v=k/5
    return [x+sin(a)*len*v,y-len*v*(.47+.372*v+.231*cos(37*i)),z+len*v*(.347*cos(83*i)-cos(a)*1.34),.277*(1-v)+.015]
   }),m.ash,1,4)
 }
}
