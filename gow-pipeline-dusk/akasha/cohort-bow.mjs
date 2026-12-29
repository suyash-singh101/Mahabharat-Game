// Retain the recurve, the two halves of the live string and a separate
// arrow joint. A thin string can disappear in a voxel remeshing pass.
import * as T from 'three'
import {fit} from './cohort-kit.mjs'
const v=(...p)=>new T.Vector3(...p)
const grip=v(.27,1.174,.469),notch=v(-.109,1.267,.226)
const axis=v(.15,.982,-.108).normalize()
const dir=grip.clone().addScaledVector(axis,.072).add(v(-.013,0,0)).sub(notch).normalize()
const {sin,cos,PI}=Math

export function bowAndArrow(entry,out){
 const g=entry.geometry[0],hand=fit(g,14,true),shaft=fit(g,17,true)
 const {aLink:l,position:p}=g.attributes
 const nock=v()
 let m=0
 for(let i=0;i<l.count;i++)if(l.getX(i)===16){nock.add(v().fromBufferAttribute(p,i));m++}
 nock.divideScalar(m)
 for(const [lod,row] of out.entries()){
   function point(pos,normal,j){
     const k=row.position.length/3
     row.position.push(pos.x,pos.y,pos.z);row.normal.push(normal.x,normal.y,normal.z)
     row.aLink.push(j,j,0,0)
     row.aRest.push(pos.x,pos.y,pos.z)
     row.aPattern.push(pos.x,pos.y,pos.z,0)
     row.aDye.push(.47,.32,.22,.91)
     row.aAlloy.push(0,0,0,0)
     return k
   }
   function cord(path,n){
     const up=v(1,0,0),r=v()
     for(const [i,[q,width,id]] of path.entries()){
       const axis=path[Math.min(i+1,path.length-1)][0].clone().sub(path[Math.max(0,i-1)][0]).normalize()
       if(Math.abs(axis.dot(up))>.97)up.set(0,1,0)
       r.crossVectors(up,axis).normalize()
       up.crossVectors(axis,r).normalize()
       const k=row.position.length/3
       for(let u=0;u<n;u++){
         const angle=2*PI*u/n
         const normal=up.clone().multiplyScalar(cos(angle)).addScaledVector(r,sin(angle))
         const j=point(q.clone().addScaledVector(normal,width),normal,id)
         if(!i)continue
         const b=k+(u+1)%n
         row.tris.push(j-n,j,b,b,j-n,b-n)
       }
     }
   }
   const arc=[[0,0,19],[115,0,18],[175,26,23],[273,44,25],[383,36,23],[491,1,19],[604,-73,16],[722,-216,11],[773,-229,10],[819,-188,6]]
   const keep=[[0,1,2,3,4,5,6,7,8,9],[0,2,3,5,6,8,9],[0,3,6,8,9],[0,3,6,8,9],[0,3,6,9]][lod]
   const path=[]
   for(const s of [-1,1]){
     const half=[]
     for(const i of keep){
       const [y,z,r]=arc[i]
       const q=grip.clone().addScaledVector(axis,s*y*.001).addScaledVector(dir,z*.001).applyMatrix4(hand)
       half.push([q,Math.max(9,r)*(.001+.000097*lod),14])
     }
     if(lod<3)cord([half.at(-1).map((v,i)=>i===1?.0027:v),[nock,.0027,16]],3)
     if(s<0)path.push(...half.reverse())
     else path.push(...half.slice(1))
   }
   cord(path,[6,4,3,3,3][lod])
   // Preserve the clenched hand when the forearm is reduced to a wedge.
   const palm=[[-67,23],[-18,47],[6,54],[36,39]].map(([d,w])=>[
     grip.clone().addScaledVector(dir,d*.001).applyMatrix4(hand),w*.001,14])
   cord(lod>2?[palm[0],palm[2],palm[3]]:palm,lod<2?6:4)
   if(lod<3){
     const shaftPath=[[-787,6],[-107,5],[-50,13],[0,1]]
     cord(shaftPath.map(([y,r])=>[v(0,y*.001,0).applyMatrix4(shaft),r*.001,17]),lod===0?5:3)
   }
 }
}
