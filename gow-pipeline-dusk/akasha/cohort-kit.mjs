// Coarse, continuous versions of the lance and shield. Fit the local
// coordinates recorded on the full models. This keeps the original hand,
// the shaft and the point aligned across all motion palettes and levels.
import * as T from 'three'
import {metals as m} from '../champions-forge.mjs'
import assert from 'node:assert/strict'
const {sqrt,sin,cos,PI}=Math

export function fit(g,joint,rest=false){
 const {position:p,aPattern:t,aRest,aLink:l}=g.attributes
 const A=new T.Matrix4(),B=new T.Matrix4()
 A.elements.fill(0);B.elements.fill(0)
 const s=new T.Vector4(),y=new T.Vector4()
 for(let i=0;i<p.count;i++){
  if(l.getX(i)!==joint||(!rest&&t.getW(i)===0)||l.getZ(i)!==0)continue
  if(rest)s.set(aRest.getX(i),aRest.getY(i),aRest.getZ(i),1)
  else {s.fromBufferAttribute(t,i);s.w=1}
  y.set(p.getX(i),p.getY(i),p.getZ(i),1)
  for(let r=0;r<4;r++)for(let k=0;k<4;k++){
   const w=s.getComponent(k)
   A.elements[r+k*4]+=s.getComponent(r)*w
   B.elements[r+k*4]+=y.getComponent(r)*w
  }
 }
 const matrix=B.multiply(A.invert())
 assert(Math.abs(matrix.determinant()-1)<.056,'Unexpected bind scale '+matrix.determinant())
 return matrix
}

export function accessories(entry,levels){
 const g=entry.geometry[0],id=entry.id
 const heavy=id===1
 const pike=fit(g,1),dhal=fit(g,47)
 const q=new T.Vector3(),up=new T.Vector3()
 for(const [i,row] of levels.entries()){
   let first,tri
   function start(){
     first=row.position.length/3;tri=row.tris.length
   }
   function end(name){
     row.sections.push({name,start:first,n:row.position.length/3-first,faces:(row.tris.length-tri)/3})
   }
   function point(j,zone,x,y,z,nx,ny,nz,mat,ao=1){
     const basis=j===1?pike:dhal
     const k=row.position.length/3,c=mat.color
     q.set(x*.001,y*.001,z*.001)
     row.aPattern.push(q.x,q.y,q.z,zone)
     row.aRest.push(q.x,q.y,q.z)
     q.applyMatrix4(basis)
     up.set(nx,ny,nz).transformDirection(basis)
     row.position.push(q.x,q.y,q.z)
     row.normal.push(up.x,up.y,up.z)
     row.aLink.push(j,j,0,0)
     row.aDye.push(sqrt(c.r),sqrt(c.g),sqrt(c.b),ao)
     for(const v of mat.mask)row.aAlloy.push(v/255)
     return k
   }
   function loft(n,profile,at,reverse=false){
     let previous=[]
     for(const ridge of profile){
       const rings=ridge[0]?n:1
       const current=Array.from({length:rings},(_,j)=>at(ridge,2*PI*j/n,j))
       if(previous.length)for(let j=0;j<n;j++){
         const a=previous[j%previous.length],b=previous[(j+1)%previous.length]
         const c=current[j%current.length],d=current[(j+1)%current.length]
         if(a!==b)row.tris.push(a,reverse?c:b,reverse?b:c)
         if(c!==d)row.tris.push(c,reverse?d:b,reverse?b:d)
       }
       previous=current
     }
   }
   start()
   const base=[1371,1316,1380][id]
   const radius=[18.5,19.1,19.7,22,25.6][i]
   const r=[68,49,91][id]*(1+.089*i)
   const blade=1+base+(1796-base)*.29
   const profile=[
    [radius,-1077,m.leather],...(i>1?[]:[[radius,-994,m.bronze]]),
    ...(i!==0?[]:[[18,-414,m.wood],[19,-155,m.leather],[19,153,m.leather],[18,159,m.wood]]),
    ...(i<2?[[19,base-181,m.wood],[22,base-140,m.wine],[23,base-79,m.bronze]]:[]),
    [radius,base,m.bronze],...(i<3?[[r*.76,base+38,m.steel,.32]]:[]),
    [r,blade,m.silver,.23],...(i?[]:[[.47*r,1654,m.steel,.21]]),[0,1796,m.silver,.12]
   ]
   loft([8,6,4,4,4][i],profile,([width,h,mat,thin=1],a)=>{
     return point(1,h>base?21:20,width*sin(a),h,width*cos(a)*thin,sin(a)*thin,width?.047:1,cos(a),mat,.91)
   })
   end('pike')
   start()
   const R=heavy?322:302,trim=heavy?m.steel:m.gold,bowl=heavy?m.black:m.enamel
   const lines=[
    [0,102,trim,0],...(i<2?[[55,91,m.bronze,.61],[73,58,trim,.91],[91,57,bowl,.14]]:[]),
    ...(i===2?[[91,55,trim,.36]]:[]),
    ...(i<2?[[164,48,bowl,.26,1],[218,36,bowl,.151,1]]:[]),
    ...(i<3?[[R-34,18,bowl,.22]]:[]),[R,9,trim,.57],
    ...(i<2?[[R,-9,m.bronze,.71],[R-18,-17,m.leather,-.18]]:[]),
    [0,14,m.leather,-.001]
   ]
   loft([36,17,12,12,10][i],lines,([rad,z,metal,k,face],a,j)=>{
     const mat=face&&i===0&&j%3===0?trim:metal
     return point(47,15,rad*cos(a),rad*sin(a),z,k*cos(a),k*sin(a),k>=0?sqrt(1-k*k):-1,mat,k<0?.589:.907)
   },true)
   end('dhal')
 }
}
