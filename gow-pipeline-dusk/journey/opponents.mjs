import {loosen} from './loosen.mjs'
import * as T from 'three'
import {sampler} from '../native-rig/legion.mjs'
import {anatomy,vec,quat} from '../native-rig/anatomy.mjs'
import {swordsman} from './swordsman.mjs'
import {handles} from './hold.mjs'
import {heavyGrip} from './heavy.mjs'
import {gada,replica} from './weapons.mjs'
import {smooth,clamp} from './math.mjs'

const {sin,cos,max,min,abs}=Math
const at=o=>o.getWorldPosition(vec())
// The end of a long lever meets the near edge of a body before crossing
// its centre line. Offset the wind-up for each swing plane so the tip
// reaches a stationary defender as the warning expires.
const toCentre={drive:.027,backhand:.031,haft:.066,breaker:.047,slam:.052,sweep:.048}

// Remove only the triangles bound to the left grip. Armour, crest, boots,
// harness and both hands retain the same original skin and materials.
function bareArm(f){
 const o=f.group.getObjectByName('Kaurava regalia'),original=o.geometry
 const hand=o.skeleton.bones.indexOf(f.node('HandL'))
 const attr=original.attributes.skinIndex
 // Share the animated feather, helmet and skin attributes. A geometry
 // clone would duplicate every vertex and freeze the moving crest.
 const empty=new T.BufferGeometry(),src=original.index.array
 for(const [name,buffer] of Object.entries(original.attributes))empty.setAttribute(name,buffer)
 const keep=new src.constructor(src.length)
 let n=0
 for(let i=0;i<src.length;i+=3){
   if(attr.getX(src[i])===hand)continue
   keep[n++]=src[i];keep[n++]=src[i+1];keep[n++]=src[i+2]
 }
 empty.setIndex(new T.BufferAttribute(keep.slice(0,n),1))
 empty.setDrawRange(0,n)
 empty.userData.noShield=true
 // This topology first becomes visible on the shield-breaking hit.
 // Expose its index to the loader while the soldier is still armed.
 original.userData.unshieldedIndex=empty.index
 return enabled=>{o.geometry=enabled?empty:original}
}

import {yieldToStrike} from './close-in.mjs'
export function opponent(f,weapon,material,soil,index,floor=soil){
 const {group,gear,bone,node}=f
 const b=anatomy(group,bone),kit=handles(b,true),sample=sampler(f)
 const sword=replica(group,weapon,'Kaurava talwar'),mace=index===2?gada(group,material,true):null
 const heft=mace?heavyGrip(kit,mace):null
 const reaction=yieldToStrike(b)
 const duelist=swordsman(f,kit,weapon,sword,reaction)
 const pike=node('LanceGrip'),discard=bareArm(f)
 const bladeTip=()=>sword.localToWorld(vec(.28746042,.9298748,.00602594))
 const boss=node('ShieldBoss')
 const shield=()=>at(boss)
 let owner=null,walk=0
 const dropped=loosen(f,sword,floor)
 function select(which,p){
   const noShield=which==='mace'||p?.broken
   discard(noShield)
   sword.visible=which==='sword'
   if(mace)mace.visible=which==='mace'
   pike.visible=which==='spear'
   owner=which
 }
 function reset(){
   select('spear')
   sample.reset();heft?.reset()
   dropped.reset();duelist.reset();walk=0
 }
 function foundation(p,t,pose){
   const age=max(0,t-p.at)
   const moving=p.clip==='Guard'&&p.speed>(walk?.19:.36)
   if(moving){
     const forward=p.dx*sin(p.yaw)+p.dz*cos(p.yaw),side=p.dx*cos(p.yaw)-p.dz*sin(p.yaw)
     if(!walk||abs(forward)>.87||abs(side)>.87){
       walk=abs(forward)>.7?(forward>0?2:1):(side>0?3:4)
     }
   }else walk=0
   let tag=walk||5,frame=moving?sample.stride(walk,p):(t*30+p.i*71)%260
   if(p.clip==='Fall'){tag=[12,14,15][p.i];frame=age*37*(p.fallRate||1)}
   else if(p.clip==='Hit'){tag=p.i%2?23:25;frame=age*38}
   else if(p.clip==='Block'){tag=172;frame=age*30}
   if(pose){tag=pose.tag;frame=pose.frame}
   group.position.set(p.x,soil(p.x,p.z)-.008,p.z)
   group.rotation.set(0,p.yaw,0)
   group.scale.setScalar(p.scale)
   sample.play(tag,frame,t,.121,pose?.guard??0,moving&&!pose,p.clip==='Fall'?smooth(age,.018,.238):0)
   b.frame()
   group.userData.fallen=p.clip==='Fall'?smooth(age,.06,1.16):0
   return {age,moving}
 }
 // Legion fits the spear before the paired torso reaction. Carry the
 // original grip through the new shoulder, sending the point past the
 // attacker and keeping the heel of the shaft above the actual ground.
 // The release simulation must start from the same two endpoints.
 function pikeRecoil(p,t){
   b.frame()
   const wrist=b.right.c,hand=node('HandR')
   const original=b.angle(wrist)
   reaction(p,t)
   const angle=original.slerp(b.angle(wrist),.222)
   b.orient(wrist,angle)
   const reach=pike.position.y
   const base=1.078-reach,end=1.796+reach
   const press=smooth(t,p.pair.from,p.pair.at+.121)
   const raw=vec(0,1,0).applyQuaternion(b.angle(hand)).normalize()
   const away=raw.clone().lerp(vec(-.661,.174,.731),.657*press).normalize()
   const desired=away.clone()
   for(let i=0;i<2;i++){
     const center=b.at(hand)
     const safe=length=>{
       const v=b.world(center.clone().addScaledVector(desired,length))
       return max(.002,(b.world(center).y-floor(v.x,v.z)-.058)/p.scale)
     }
     const y=clamp(away.y,-safe(end)/end,safe(-base)/base)
     desired.set(away.x,0,away.z).setLength(Math.sqrt(max(0,1-y*y)))
     desired.y=y
     b.orient(wrist,angle.clone().premultiply(quat().setFromUnitVectors(raw,desired)))
   }
 }
 function pose(p,t,aim,command){
   const which=p.style==='mace'?'mace':p.weapon||'spear'
   select(which,p)
   if(which==='spear')return false
   const released=which==='sword'&&p.clip==='Fall'
   if(released)dropped.launch(p)
   const {age,moving}=foundation(p,t,command)
   if(which==='mace'){
     const move=p.clip==='Attack'?p.technique:null
     const hit=(p.wind||1)+(move?(toCentre[move]||0):0)
     const off=t-p.buckled
     const buckle=move||p.clip==='Fall'?0:smooth(off,.028,.361)*(1-smooth(off,.549,1.127))
     const k={enemy:true,t,move,age,hit,end:(p.wind||1)+(p.recovery||.644),heavy:p.red,buckle,
       key:p.clip+p.at,walking:moving,stagger:p.clip==='Hit'?1:0,
       guard:p.clip==='Block'||p.raised?1:0,blockTime:t-(p.guardHit??-5),
       cover:p.clip==='Block'?p.cover:null,...command?.action}
     heft.sample(k,command?.pose)
   }else if(released)dropped.pose(p,age)
   else duelist.stroke(p,t,age,moving)
   gear.update(t)
   return true
 }
 reset()
 return {pose,reset,select,foundation,bladeTip,shield,sword,mace,kit,body:b,heft,pikeRecoil,tip(){return owner==='mace'?heft.edge():bladeTip()}}
}
