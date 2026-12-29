// Keep the seven-joint muscular hydrostat inside the ivory pair. Fit the
// rest-space rings against the curved tusks, including their metal sleeves.
// Solve lateral constraints in the moving head frame so a turn or a sudden
// head lift never changes the envelope. The centreline can bend but no
// segment scales or translates to accommodate contact.
import * as T from 'three'
import {ivory} from './ivory.mjs'
const {max,min,sqrt,abs}=Math
const {clamp}=T.MathUtils
const V=(...v)=>new T.Vector3(...v),Q=()=>new T.Quaternion()

function pair(raised){
 const result=[]
 for(const s of [-1,1]){
   const {curve,radius,rings}=ivory(s,raised)
   for(let i=0;i<=90;i++){
     const t=i/90,p=curve.getPoint(t).multiplyScalar(.001)
     const mount=rings.some(([a,b])=>t>=a-.012&&t<=b+.012)
     const r=(radius(t)+(mount?16:0))*.001
     result.push({x:p.x,y:p.y,z:p.z,r,s})
   }
 }
 return result
}
export function barrier(mesh,raised,{cols,n,end}){
 const teeth=pair(raised)
 const {skeleton,geometry:{attributes:{position,skinIndex,skinWeight}}}=mesh
 const bones=Array.from({length:7},(_,j)=>skeleton.getBoneByName('Trunk'+j))
 const skull=V(0,2.5,1.16)
 const pose=[{p:skull,q:Q(),origin:skull}]
 const idx=new Map()
 for(const o of bones){
   const i=skeleton.bones.indexOf(o)
   idx.set(i,pose.length)
   const origin=V().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert())
   pose.push({p:V(),q:Q(),origin,o})
 }
 const rings=[],p=V(),q=V(),v=V()
 const begin=end-cols*n
 const step=n>300?8:4
 for(let j=0;j<=n;j+=step){
   const first=begin+j*cols,at=V()
   for(let k=first;k<first+cols;k++)at.add(p.fromBufferAttribute(position,k))
   at.multiplyScalar(1/cols)
   let radius=0
   for(let k=first;k<first+cols;k++)radius=max(radius,at.distanceTo(p.fromBufferAttribute(position,k)))
   const i=idx.get(skinIndex.getX(first))||0,b=idx.get(skinIndex.getY(first))||0
   rings.push({i,b,w:skinWeight.getY(first),a:at.clone().sub(pose[i].origin),c:at.clone().sub(pose[b].origin),r:radius+.006})
 }
 const turns=Q(),axis=V(),hit=V()
 function apply(){
  for(let iteration=0;iteration<7;iteration++){
    for(let k=1;k<pose.length;k++){
      const {p,q,o}=pose[k],parent=pose[k-1]
      p.copy(o.position).applyQuaternion(parent.q).add(parent.p)
      q.multiplyQuaternions(parent.q,o.quaternion)
    }
    let worst=0,dir=0,joint=0
    for(const {i,b,w,a,c,r} of rings){
      p.copy(a).applyQuaternion(pose[i].q).add(pose[i].p)
      if(w>0)p.lerp(q.copy(c).applyQuaternion(pose[b].q).add(pose[b].p),w)
      for(const z of teeth){
        const lateral=z.s*(p.x-z.x)
        const d=r+z.r+.041
        if(lateral+d<=worst)continue
        const y=p.y-z.y,along=p.z-z.z
        const h=d*d-y*y-along*along
        // Continue the circular section along a tangent as it turns away
        // from the centre. Avoid a discontinuity at the top of the tusk.
        const gap=lateral+(h<.0036?.03+h/.12:sqrt(h))
        if(gap>worst){
          worst=gap;dir=-z.s;hit.copy(p);joint=i
        }
      }
    }
    if(worst<.001||joint<1)return
    // Squared distance to the contact is the diagonal of J J^T. Share
    // the correction over its ancestors, with more flex beyond the jaw.
    let den=0
    for(let i=1;i<=joint;i++){
      const {p}=pose[i]
      v.subVectors(hit,p)
      den+=(v.z*v.z+v.y*v.y)*i
    }
    const gain=dir*max(worst-.005,0)*.943*min(1,worst*24.3)/max(.001,den)
    if(abs(gain)<.00004)return
    for(let j=joint;j>=1;j--){
      const {o,p}=pose[j]
      v.subVectors(hit,p)
      axis.set(0,v.z,-v.y)
      const weight=axis.length()*j
      if(weight<.00001)continue
      axis.normalize().applyQuaternion(turns.copy(pose[j-1].q).invert())
      o.quaternion.premultiply(turns.setFromAxisAngle(axis,clamp(weight*gain,-.124,.124)))
    }
  }
 }
 return apply
}
