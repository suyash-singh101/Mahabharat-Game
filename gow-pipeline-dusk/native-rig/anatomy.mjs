// Constraints in actor coordinates (Y up, +Z forward). Every correction
// rotates existing joints. Bone lengths, skin weights and prop scale stay put.
import * as T from 'three'
export const vec=(...a)=>new T.Vector3(...a),quat=()=>new T.Quaternion()
const {max,min,sqrt}=Math
const {clamp}=T.MathUtils
const pos=o=>o.getWorldPosition(vec()), rot=o=>o.getWorldQuaternion(quat())
const after=(bone,q)=>bone.quaternion.copy(rot(bone.parent).invert().multiply(q))

export function anatomy(group,bone){
 const origin=vec(),basis=quat(),inv=quat(),scale=vec()
 function frame(){
   group.updateWorldMatrix(true,false)
   group.matrixWorld.decompose(origin,basis,scale)
   inv.copy(basis).invert()
 }
 const world=p=>p.clone().multiply(scale).applyQuaternion(basis).add(origin)
 const local=p=>p.clone().sub(origin).applyQuaternion(inv).divide(scale)
 const at=o=>local(pos(o))
 const angle=o=>rot(o).premultiply(inv)
 const orient=(o,q)=>after(o,q.clone().premultiply(basis))
 function turn(o,x=0,y=0,z=0){
   orient(o,angle(o).premultiply(quat().setFromEuler(new T.Euler(x,y,z,'YXZ'))))
 }
 const [pelvis,low,mid,back,neck,head]=['joPelvis1','JOBack1','JOBack2','JOBack3','JONeck1','JoHead1'].map(bone)
 function offset(o,x,y,z){
   const d=vec(x,y,z).multiply(scale).applyQuaternion(basis)
   o.position.add(d.applyQuaternion(rot(o.parent).invert()).divide(o.parent.getWorldScale(vec())))
 }
 function hip(x,y,z){const p=at(pelvis);offset(pelvis,x-p.x,y-p.y,z-p.z)}
 // The pole is a direction from the shoulder/hip. Its projection into the
 // hinge plane resolves the two possible bends even in near-extension.
 function limb(side,isArm){
   const name='JO'+(side>0?'Left':'Right')
   const get=k=>bone(name+k+'1')
   const a=get(isArm?'UpperArm':'UpperLeg'),b=get(isArm?'LowerArm':'LowerLeg'),c=get(isArm?'Wrist':'Ankle')
   function to(target,pole,weight=1,rotation){
     if(weight<=0)return
     const start=at(a),mid=at(b),end=at(c)
     const old=angle(c)
     const d=target.clone().sub(start)
     let reach=d.length()
     if(reach<.00001)return
     d.divideScalar(reach)
     const u=mid.sub(start),w=end.sub(start).sub(u)
     const A=u.length(),B=w.length()
     reach=clamp(reach,Math.abs(A-B)+.00005,A+B-.0006)
     const t=(A*A-B*B+reach*reach)/(2*reach)
     const e=pole?.clone()??u.clone()
     e.addScaledVector(d,-e.dot(d))
     if(e.lengthSq()<1e-9)e.set(side,0,0).addScaledVector(d,-side*d.x)
     e.setLength(sqrt(max(0,A*A-t*t))).addScaledVector(d,t)
     const g=d.multiplyScalar(reach).sub(e)
     const move=quat().setFromUnitVectors(u.normalize(),e.normalize())
     const bend=quat().setFromUnitVectors(w.normalize().applyQuaternion(move),g.normalize())
     const upper=angle(a),lower=angle(b)
     const endA=upper.clone().premultiply(move),endB=lower.clone().premultiply(move).premultiply(bend)
     orient(a,upper.slerp(endA,weight))
     orient(b,lower.slerp(endB,weight))
     orient(c,rotation?old.slerp(rotation,weight):old)
   }
   return {a,b,c,clavicle:isArm?get('Clavicle'):null,to}
 }
 const right=limb(-1,true),left=limb(1,true),rear=limb(-1,false),lead=limb(1,false)
 function face(yaw,pitch=0,weight=1){
   // Face forward in model space, independent of the torso's coil.
   const target=quat().setFromEuler(new T.Euler(pitch,Math.PI+yaw,0,'YXZ'))
   const start=angle(head)
   const delta=target.clone().multiply(start.clone().invert())
   orient(neck,angle(neck).premultiply(quat().slerp(delta,.42*weight)))
   orient(head,start.slerp(target,weight))
 }
 return {frame,world,local,at,angle,orient,turn,offset,hip,face,group,bone,
   pelvis,low,mid,back,neck,head,right,left,rear,lead}
}

// Build a hand orientation from two nonparallel correspondences. Align the
// grip axis exactly, using the second vector to determine pronation.
export function fittedFrame(axis,across){
 const z=axis.clone().normalize()
 const y=across.clone().addScaledVector(z,-across.dot(z)).normalize()
 const x=vec().crossVectors(y,z)
 return quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}
export function palmFit(axis,socket){
 const local=fittedFrame(axis,socket).invert()
 return (along,out)=>fittedFrame(along,out).multiply(local)
}
