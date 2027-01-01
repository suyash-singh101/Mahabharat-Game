// Chariot frame. Use the two wheel carriers only. The nested spokes,
// hub and tyre already inherit the rotating carrier. The rigid deck and
// both occupants take their height from the resulting axle, in metres.
import * as T from 'three'
const {abs,max,sqrt}=Math
const {clamp}=T.MathUtils
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()

// The carved hull and wheels replace every primitive of both original
// carts. Recreate just their shared rig, with the original float32 pivot
// positions. Keep separate carriers for rolling, breaking and lifting.
export function chariotFrame(){
 const root=new T.Group(),frame=new T.Object3D(),hull=new T.Group()
 root.name='Scene';frame.name='ChariotRoot';hull.name='Hull'
 const wheels=['Wheel_L','Wheel_R'].map((name,i)=>{
   const wheel=new T.Group()
   wheel.name=name
   wheel.position.set(Math.fround(i?.907:-.907),Math.fround(.745),0)
   return wheel
 })
 root.add(frame)
 frame.add(hull,...wheels)
 return {root,wheels}
}

export function rolling(vehicle){
 const wheels=[0,1].map(i=>{
   const wheel=vehicle.root.getObjectByName(i?'Wheel_R':'Wheel_L')
   return wheel
 })
 return (travel,lean,crash,curvature=0)=>{
   for(const wheel of wheels)wheel.rotation.x=-travel*(1-wheel.position.x*curvature)/.748
   // Let the box tip over independently during a broken-axle animation.
   vehicle.root.rotation.z=.045*lean+.52*crash
   vehicle.root.position.y=-.37*crash
 }
}

function leg(model,sk,side,driver){
 const a=sk.getBoneByName('Thigh'+side),b=sk.getBoneByName('Shin'+side),c=sk.getBoneByName('Foot'+side)
 const bind=sk.boneInverses[sk.bones.indexOf(c)].clone().invert()
 const qa=Q(),qb=Q(),qc=Q().setFromRotationMatrix(bind),q=Q(),parent=Q()
 const sign=side==='L'?1:-1
 // A wide staggered stance, at the original bind height of the ankle.
 const contact=V().setFromMatrixPosition(bind)
 if(driver)contact.set(.18*sign,.092,-.08*sign)
 const A=V(),B=V(),C=V(),X=V(),Y=V(),pole=V(),knee=V(),want=V()
 function turn(o,axis,dst,base){
   q.setFromUnitVectors(axis.normalize(),dst.normalize()).multiply(base)
   o.quaternion.copy(o.parent.getWorldQuaternion(parent).invert()).multiply(q)
   o.updateWorldMatrix(false,false)
 }
 return ()=>{
   model.getWorldQuaternion(q)
   // When seated at the right rail, tuck the outside knee towards
   // the pole. Preserve the ankle contact, deck pitch and foot yaw.
   pole.set(driver&&side==='R'&&model.position.x>.24?.425:0,0,1).applyQuaternion(q)
   want.copy(contact).applyMatrix4(model.matrixWorld)
   a.getWorldPosition(A);b.getWorldPosition(B);c.getWorldPosition(C)
   a.getWorldQuaternion(qa)
   const ab=A.distanceTo(B),bc=B.distanceTo(C)
   X.subVectors(want,A)
   const d=clamp(X.length(),abs(ab-bc)+.001,ab+bc-.0001)
   const h=(d*d+ab*ab-bc*bc)/(2*d)
   X.normalize()
   pole.addScaledVector(X,-pole.dot(X)).normalize()
   knee.copy(X).multiplyScalar(h).addScaledVector(pole,sqrt(max(0,ab*ab-h*h)))
   turn(a,Y.subVectors(B,A),knee,qa)
   b.getWorldQuaternion(qb)
   b.getWorldPosition(B);c.getWorldPosition(C)
   turn(b,Y.subVectors(C,B),X.subVectors(want,B),qb)
   model.getWorldQuaternion(q).multiply(qc)
   c.quaternion.copy(c.parent.getWorldQuaternion(parent).invert()).multiply(q)
 }
}
export function onDeck(model,driver=false){
 const sk=model.getObjectByProperty('isSkinnedMesh',true).skeleton
 const legs=['L','R'].map(s=>leg(model,sk,s,driver))
 return ()=>{
   model.updateWorldMatrix(true,false)
   for(const bend of legs)bend()
 }
}
