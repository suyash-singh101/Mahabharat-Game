import {buildSteps,finishSteps} from '../akasha/loading.mjs'
// Refit the existing Kaurava wardrobe to the native Einherjar bind pose.
// Armour sockets have no keyframes. Each is a child of its anatomical joint.
import * as T from 'three'
import {shoes} from '../akasha/shoes.mjs'
import {harnessSteps} from '../akasha/harness.mjs'
import {subdivide} from '../akasha/curves.mjs'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
const V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion()
const xyz=o=>o.getWorldPosition(V())
const scale=.855
const alias={Hips:'joPelvis1',Spine:'JOBack2',Chest:'JOBack3',Head:'JoHead1'}
for(const side of ['L','R']){
 for(const [src,dest] of Object.entries({Thigh:'UpperLeg',Shin:'LowerLeg',Foot:'Ankle',UpperArm:'UpperArm',ForeArm:'LowerArm',Hand:'Wrist'})){
  alias[src+side]='JO'+(side==='R'?'Right':'Left')+dest+'1'
 }
}

export const equip=(...args)=>finishSteps(equipSteps(...args))
export const buildEquipment=(...args)=>buildSteps(equipSteps(...args))
function* equipSteps(wardrobe,library,index){
 const {group,gear,node}=wardrobe
 const lance=node('LanceGrip'),tip=node('SpearTip'),shield=node('ShieldBoss')
 const suits=[]
 group.traverse(o=>{if(o.isSkinnedMesh&&o.name!=='Grip fittings')suits.push(o)})
 const [original]=suits
 group.updateMatrixWorld(true)
 const pattern=original.skeleton
 const rest=Object.fromEntries(pattern.bones.map(b=>[b.name,xyz(b)]))
 const model=clone(library.scene)
 model.rotation.y=Math.PI;model.scale.setScalar(scale)
 model.updateMatrixWorld(true)
 const native=new Map()
 let bodySkin
 model.traverse(o=>{
  if(o.isBone)native.set(o.name,o)
  // SkeletonUtils creates one copy per mesh even when the source GLB
  // uses a single skin. Upload those 1,200 matrices once per soldier.
  if(o.isSkinnedMesh){
   bodySkin??=o.skeleton
   if(o.skeleton!==bodySkin){
    const same=o.skeleton.bones.length===bodySkin.bones.length&&o.skeleton.bones.every((b,i)=>
     b===bodySkin.bones[i]&&o.skeleton.boneInverses[i].equals(bodySkin.boneInverses[i]))
    if(!same)throw Error('Inconsistent skin on '+o.name)
    o.skeleton=bodySkin
   }
  }
  if(o.isMesh){
   o.castShadow=o.receiveShadow=true;o.frustumCulled=false
   if((o.name==='Vanguard_Undercoat'||o.name==='Vanguard_Liner')&&!o.geometry.userData.tailored){
    const p=o.geometry.attributes.position
    const sx=o.name==='Vanguard_Liner'?.802:.873
    for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*sx,p.getY(i),p.getZ(i)*.712)
    o.geometry.userData.tailored=true
   }
   if(o.name==='Vanguard_Arms_and_hands'&&!o.geometry.userData.curved){
    subdivide(o.geometry)
    o.geometry.userData.curved=true
   }
   o.name='Einherjar '+o.name
  }
 })
 const bone=k=>native.get(k)
 if(native.size!==1200)throw Error('Incomplete Einherjar rig '+native.size)
 const socket={}
 for(const [name,key] of Object.entries(alias)){
  const target=bone(key),adapter=new T.Bone(),rot=Q()
  adapter.name='Kaurava_'+name
  const off=V(),side=name.slice(-1)
  let size=1
  if(name==='Head'){off.set(0,-.108,.006); size=1.025}
  if(name==='Chest'){off.set(0,-.036,-.006);size=1.065}
  if(name==='Spine'){off.set(0,-.05,-.006);size=1.055}
  if(name==='Hips'){off.set(0,-.027,0);size=1.065}
  if(name.startsWith('Hand')){
   const grip=bone(side==='R'?'JOMeleeHolster1_JORightWrist1_0':'JOMeleeHolster2_JOLeftWrist1_0')
   off.copy(xyz(grip)).sub(xyz(target))
  }
  const next={UpperArm:'ForeArm',ForeArm:'Hand',Thigh:'Shin',Shin:'Foot'}[name.slice(0,-1)]
  if(next){
   const a=rest[next+side].clone().sub(rest[name])
   const b=xyz(bone(alias[next+side])).sub(xyz(target))
   rot.setFromUnitVectors(a.normalize(),b.normalize())
   size=name.startsWith('ForeArm')?1.10:1.04
  }
  const inv=target.getWorldQuaternion(Q()).invert()
  adapter.position.copy(off).applyQuaternion(inv).divideScalar(scale)
  adapter.quaternion.copy(inv).multiply(rot)
  adapter.scale.setScalar(size/scale)
  target.add(adapter);socket[name]=adapter
 }
 gear.setBoss(true)
 const binding=new T.Skeleton(pattern.bones.map(o=>socket[o.name]),pattern.boneInverses.map(m=>m.clone()))
 // Keep the fitted helmet and breakable shield on their retargeted
 // sockets. The torso, legs and hands have their own native binding.
 group.clear();group.add(model)
 for(const suit of suits){
  if(suit===original)continue
  group.add(suit)
  suit.bind(binding,new T.Matrix4())
 }
 yield
 shoes(model,index)
 yield
 const cloth=yield* harnessSteps(group,index,bone,original.material)
 socket.HandR.add(lance)
 socket.HandL.add(shield)
 group.name=['Vanguard • first rank','Vanguard • guard','Vanguard • captain'][index]
 const lookup=k=>socket[k]||({SpearTip:tip,ShieldBoss:shield,LanceGrip:lance})[k]||bone(k)
 return {group,gear,cloth,shieldRadius:index===1?.322:.302,node:lookup,model,bone,clips:library.animations,scale}
}
