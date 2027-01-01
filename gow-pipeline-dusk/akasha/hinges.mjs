// The shoulder lames ride the clavicle, opening with the raised arm.
// The humerus twists through a much larger angle than the outer plates.
// Decouple those rotations without touching the pose used for contacts.
import {indexedNormals} from './cloth-grid.mjs'
import * as T from 'three'
import {clearance} from './clearance.mjs'
import {pauldrons} from './pauldrons.mjs'
import {fitPrince} from './physique.mjs'
const {sin,asin,atan2}=Math
const {clamp,smoothstep}=T.MathUtils
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
const up=V(0,1,0),face=V(0,0,1)
export function hinges(model){
 const find=n=>model.getObjectByName(n)
 const chest=find('JOBack3'),reference=find('Kavacha_•_blued_bronze')
 const rest=reference.skeleton
 const bones=rest.bones.slice(),inverses=rest.boneInverses.slice()
 const bind=n=>rest.boneInverses[rest.bones.indexOf(n)].clone().invert()
 const spine=bind(chest),thorax=rest.bones.indexOf(chest)
 const update=[],pegs=[],elbows=[]
 let fitSash
 for(const [i,name] of ['Left','Right'].entries()){
  const sign=2*i-1
  const top=find('JO'+name+'UpperArm1'),joint=find('JO'+name+'LowerArm1')
  elbows.push(joint)
  const base=V().setFromMatrixPosition(bind(top)),pin=base.clone().applyMatrix4(spine.clone().invert())
  const direction=V().setFromMatrixPosition(bind(joint)).sub(base).normalize()
  const open=asin(direction.y),home=atan2(-direction.z,direction.x*sign)
  if(i===0){
   // Fold cloth and piping around the same axis as the plate. A field of
   // offsets preserves the fluting of the original textile above the rim.
   const q=V(),radial=V()
   fitSash=(p,j,w,k)=>{
    q.fromBufferAttribute(p,k)
    if(q.y<1.445)return
    const wrap=smoothstep(q.y,1.445,1.578)*(1-smoothstep(q.x,-.104,.004))
    q.sub(base)
    const a=q.dot(direction)
    radial.copy(q).addScaledVector(direction,-a)
    const r=radial.length()
    const h=radial.y
    const blend=wrap*(.15+.85*smoothstep(h,-.119,.008))
    const clearance=.171-.009*smoothstep(a,-.022,.096)
    const pleats=sin(a*181.+h*9.3)+.46*sin(a*371.-q.z*7.3)
    const delta=Math.max(0.,clearance-r)*.797+.007+.00373*pleats
    radial.normalize()
    q.addScaledVector(radial,delta*blend).add(base)
    p.setXYZ(k,q.x,q.y,q.z)
    const t=smoothstep(a,-.097,.048),u=smoothstep(a,-.006,.106)
    j.setXYZW(k,thorax,...pegs[0])
    w.setXYZW(k,1-blend,blend*(1-t),blend*t*(1-u),blend*t*u)
   }
  }
  const arm=V(),d=V(),rise=Q()
  pegs[i]=[]
  for(const [slot,follow] of [.175,.68,1].entries()){
   const o=new T.Bone()
   o.name='Kavacha_'+name+'_hinge_'+slot
   o.position.copy(pin)
   chest.add(o)
   const frame=new T.Matrix4().makeTranslation(pin).premultiply(spine)
   pegs[i].push(bones.length)
   bones.push(o)
   inverses.push(frame.invert())
   update.push(()=>{
    arm.setFromMatrixPosition(top.matrixWorld).applyMatrix4(inverse)
    d.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse).sub(arm).normalize()
    const yaw=clamp(atan2(-d.z,d.x*sign)-home,-1.97,2.492)
    const pitch=clamp(asin(clamp(d.y,-1,1))-open,-.86,1.13)
    const high=smoothstep(pitch,.13,.97)
    o.position.copy(pin).lerp(arm,.53+.47*follow)
    o.position.y+=.005+.011*high
    o.position.x+=sign*high*(1.-follow)*.024
    o.quaternion.setFromAxisAngle(up,sign*yaw*follow)
      .multiply(rise.setFromAxisAngle(face,sign*pitch*follow))
    o.updateMatrixWorld(true)
   })
  }
 }
 const skeleton=new T.Skeleton(bones,inverses)
 pauldrons(reference.parent,reference,skeleton,pegs)
 const retired=[]
 model.traverse(o=>{
  if(!o.isSkinnedMesh)return
  if(/^Kavacha_•_(blued_bronze|chased_gold|niello|garnet)$/.test(o.name))retired.push(o)
  if(!/^Kavacha_•_(kesari_silk|zari)$/.test(o.name))return
  const {position:p,skinIndex:j,skinWeight:w}=o.geometry.attributes
  for(let i=0;i<p.count;i++)fitSash(p,j,w,i)
  indexedNormals(o.geometry)
  o.bind(skeleton,o.bindMatrix)
 })
 for(const mesh of retired)mesh.removeFromParent()
 fitPrince(model,rest)
 const separate=clearance(model,skeleton,pegs,chest)
 const inverse=new T.Matrix4()
 return ()=>{
  for(const elbow of elbows)elbow.updateWorldMatrix(true,false)
  inverse.copy(chest.matrixWorld).invert()
  for(const tick of update)tick()
  separate()
 }
}
