// Analytic two-link contact, evaluated after the combat tick. Measure the
// low edge of each actual deformed shoe. Ankle and knee rotations are solely
// for drawing, and are unwound before reading the next animation sample.
import * as T from 'three'
const {min,max,abs,sqrt,atan2}=Math
const {smoothstep,clamp}=T.MathUtils
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()
const up=V(0,1,0)

// Include the upper and both edges. During a knockdown the side of a
// shoe can become the lowest point. Store a compact set of skinning
// coefficients so a support test never needs to walk all 1,200 joints.
function pads(shoe,side){
 const {position:p,skinWeight:weights,skinIndex:ids}=shoe.geometry.attributes
 const cells=new Map()
 for(const k of new Set(shoe.geometry.index.array)){
  const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
  if(y>.162||x*side<0)continue
  const key=Math.floor(x*60)+256*Math.floor(z*60)+65536*Math.floor(y*56)
  if(!cells.has(key)||p.getY(cells.get(key))>y)cells.set(key,k)
 }
 const joints=[],lookup=new Map()
 const oneVerts=[],oneJoint=[],multiStream=[]
 for(const k of cells.values()){
  const point=V().fromBufferAttribute(p,k).applyMatrix4(shoe.bindMatrix)
  const localJ=[],localW=[]
  for(let j=0;j<4;j++){
   const w=weights.getComponent(k,j)
   if(!w)continue
   const id=ids.getComponent(k,j)
   if(!lookup.has(id)){
     lookup.set(id,joints.length)
     joints.push([shoe.skeleton.bones[id],shoe.skeleton.boneInverses[id],new T.Matrix4()])
   }
   localJ.push(lookup.get(id))
   localW.push(w)
  }
  if(localJ.length===1&&abs(localW[0]-1)<1e-6){
   oneVerts.push(point.x,point.y,point.z)
   oneJoint.push(localJ[0]*16)
  }else{
   multiStream.push(point.x,point.y,point.z)
   for(let j=0;j<localJ.length;j++)multiStream.push(localJ[j]*16,localW[j])
   multiStream.push(-1)
  }
 }
 const oneV=Float32Array.from(oneVerts)
 const oneJ=Int32Array.from(oneJoint)
 const nOne=oneJ.length
 const multi=Float32Array.from(multiStream)
 const nMulti=multi.length
 const nJoints=joints.length
 const jmats=new Float32Array(nJoints*16)
 const world=new T.Matrix4()
 function search(soil,floor){
   world.multiplyMatrices(shoe.matrixWorld,shoe.bindMatrixInverse)
   for(let j=0;j<nJoints;j++){
    const entry=joints[j]
    entry[2].multiplyMatrices(world,entry[0].matrixWorld).multiply(entry[1])
    jmats.set(entry[2].elements,j*16)
   }
   let gap=Infinity,bestA=0,bestB=0,bestC=0
   for(let i=0,i3=0;i<nOne;i++,i3+=3){
    const x=oneV[i3],y=oneV[i3+1],z=oneV[i3+2],m=oneJ[i]
    const a=x*jmats[m]+y*jmats[m+4]+z*jmats[m+8]+jmats[m+12]
    const b=x*jmats[m+1]+y*jmats[m+5]+z*jmats[m+9]+jmats[m+13]
    const c=x*jmats[m+2]+y*jmats[m+6]+z*jmats[m+10]+jmats[m+14]
    const d=b-soil(a,c)
    if(d<gap){gap=d;bestA=a;bestB=b;bestC=c}
   }
   for(let i=0;i<nMulti;){
    const x=multi[i++],y=multi[i++],z=multi[i++]
    let a=0,b=0,c=0
    for(let m=multi[i++];m>=0;m=multi[i++]){
      const w=multi[i++]
      a+=w*(x*jmats[m]+y*jmats[m+4]+z*jmats[m+8]+jmats[m+12])
      b+=w*(x*jmats[m+1]+y*jmats[m+5]+z*jmats[m+9]+jmats[m+13])
      c+=w*(x*jmats[m+2]+y*jmats[m+6]+z*jmats[m+10]+jmats[m+14])
    }
    const d=b-soil(a,c)
    if(d<gap){gap=d;bestA=a;bestB=b;bestC=c}
   }
   if(gap<Infinity)floor.set(bestA,bestB,bestC)
   return gap
 }
 return {search,length:cells.size,bones:joints.map(entry=>entry[0])}
}
function leg(model,shoe,soil,side){
 const prefix='JO'+(side>0?'Right':'Left')
 const hip=model.getObjectByName(prefix+'UpperLeg1'),knee=model.getObjectByName(prefix+'LowerLeg1')
 const ankle=model.getObjectByName(prefix+'Ankle1')
 if(!hip||!knee||!ankle)return
 const indices=pads(shoe,side)
 const H=V(),K=V(),A=V(),P=V(),X=V(),Y=V(),offset=V(),floor=V()
 const want=V(),kink=V(),raw=Q(),bent=Q(),rot=Q(),parent=Q(),dir=Q()
 const original=[hip,knee,ankle].map(j=>[j,Q()])
 let changed=false
 const restore=()=>{
  if(!changed)return
  for(const [j,q] of original)j.quaternion.copy(q)
  changed=false
 }
 const measure=()=>indices.search(soil,floor)
 function set(j,orientation){
  j.parent.getWorldQuaternion(parent)
  j.quaternion.copy(parent.invert()).multiply(orientation)
  j.updateWorldMatrix(false,false)
 }
 function aim(j,from,to){
  rot.setFromUnitVectors(from.normalize(),to.normalize())
  j.getWorldQuaternion(dir)
  set(j,dir.premultiply(rot))
 }
 function solve(){
  // Retain flexion when pushing a foot up. The projected knee is the pole
  // of the existing animation, so it stays on the same side of the leg.
  let gap=measure()
  const sink=.004
  if(gap>=-sink)return
  changed=true
  for(const [j,q] of original)q.copy(j.quaternion)
  H.setFromMatrixPosition(hip.matrixWorld)
  K.setFromMatrixPosition(knee.matrixWorld)
  A.setFromMatrixPosition(ankle.matrixWorld)
  ankle.getWorldQuaternion(raw)
  // Tip back onto the ball of the foot only for deep toe penetration.
  // This also permits a high trailing heel during a lunge or a dodge.
  if(gap<-.038){
   offset.subVectors(floor,A)
   X.crossVectors(offset,up)
   const lever=X.length()
   if(lever>.025){
    const angle=clamp(atan2(-.028-gap,lever),0,soil.tiltLimit??.74)*
      smoothstep(-gap,.038,.12)*smoothstep(lever,.025,.105)
    bent.setFromAxisAngle(X.normalize(),angle).multiply(raw)
    set(ankle,bent)
    ankle.updateMatrixWorld(true)
    raw.copy(bent)
    gap=measure()
   }
  }
  want.copy(A)
  // The normal ground limit also bounds the response to sudden height changes.
  // A local surface over loose equipment can allow a higher step.
  want.y+=clamp(-sink-gap,0,soil.stepLimit??.186)
  const a=H.distanceTo(K),b=K.distanceTo(A)
  X.subVectors(want,H)
  const distance=clamp(X.length(),abs(a-b)+.0001,a+b-.00003)
  X.normalize()
  Y.subVectors(K,H)
  Y.addScaledVector(X,-X.dot(Y))
  if(Y.lengthSq()<1.e-9)return
  Y.normalize()
  const c=(a*a-b*b+distance*distance)/(2*distance)
  kink.copy(H).addScaledVector(X,c).addScaledVector(Y,sqrt(max(0,a*a-c*c)))
  aim(hip,P.subVectors(K,H),offset.subVectors(kink,H))
  knee.updateWorldMatrix(false,false)
  ankle.updateWorldMatrix(false,false)
  P.setFromMatrixPosition(ankle.matrixWorld).sub(kink)
  aim(knee,P,offset.subVectors(want,kink))
  set(ankle,raw)
  hip.updateMatrixWorld(true)
 }
 return {restore,solve,probes:indices.length,hip,bones:indices.bones}
}
export function footing(model,soil){
 const shoe=model.getObjectByName('Kosala • leather uppers')||model.getObjectByName('Kuru • field shoes')||
   model.getObjectByName('Einherjar Vanguard_Legs_and_boots')
 if(!shoe?.isSkinnedMesh)return
 const legs=[-1,1].map(s=>leg(model,shoe,soil,s)).filter(Boolean)
 const hips=legs.map(l=>l.hip)
 const hipParents=[...new Set(hips.map(h=>h.parent).filter(Boolean))]
 const inHip=bone=>{for(let o=bone;o;o=o.parent)if(hips.includes(o))return true;return false}
 const extraBones=[...new Set(legs.flatMap(l=>l.bones).filter(b=>!inHip(b)))]
 return {
  probes:legs.map(x=>x.probes),
  reset(){for(const l of legs)l.restore()},
  fit(){
   // Refresh only the shoe mesh and the leg/foot bones instead of walking
   // the full 1,200–1,458-bone facial/body armature every frame.
   model.updateWorldMatrix(true,false)
   shoe.updateWorldMatrix(true,false)
   shoe.updateMatrixWorld(true)
   for(const p of hipParents)p.updateWorldMatrix(true,false)
   for(const h of hips)h.updateMatrixWorld(true)
   for(const b of extraBones)b.updateWorldMatrix(true,false)
   for(const l of legs)l.solve()
  }
 }
}
