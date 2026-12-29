// Einherjar channels stay on their original joints. The encounter owns
// planar displacement, the grip pose layers and the final line to the shield.
import * as T from 'three'
import {droppedWeapons} from '../akasha/drop.mjs'
import {spearTechnique} from './spear.mjs'
import {bar} from '../akasha/straps.mjs'
import {wrapFingers,holdAxis,mountPoint} from './fingers.mjs'
const v=(...a)=>new T.Vector3(...a),q=()=>new T.Quaternion()
const {smoothstep,clamp,lerp}=T.MathUtils
const {min,max,abs,sin,cos,PI}=Math
const up=v(0,1,0)
const at=(o)=>o.getWorldPosition(v())
export function sampler(f){
 const {bone,clips}=f
 const all=new Map(),moves=new Map(),grip=[]
 for(const c of clips){
  const tag=Number(c.userData.id),tracks=new Map()
  for(const t of c.tracks){
   const [name,key]=t.name.split('.')
   const obj=bone(name)
   if(!obj)throw Error('Unbound Einherjar track '+t.name)
   const dst=obj[key]
   if(tag>=389){
    const delta=dst.clone().fromArray(t.values)
    const ease=name.includes('Pinky')?.38:name.includes('Ring')?.33:name.includes('Middle')?.246:name.includes('Index')?.14:name.includes('Thum')?.238:0
    grip.push({dst,delta,name,ease,base:dst.clone()})
    continue
   }
   if(!all.has(dst))all.set(dst,{dst,rest:dst.clone(),from:dst.clone(),qa:dst.isQuaternion})
   tracks.set(dst,t.values)
  }
  moves.set(tag,{tracks,duration:c.userData.frames-1,name:c.name})
 }
 // The two weapon layers are offsets from the neutral fingers. Their
 // position samples are all zero, which represents zero displacement.
 // Taking them as local joint positions collapses all three phalanges.
 const neutral=moves.get(5).tracks
 for(const {dst,delta,name,base} of grip){
   if(neutral.has(dst))base.fromArray(neutral.get(dst))
   if(dst.isQuaternion)wrapFingers(name,base.multiply(delta).normalize())
   else base.add(delta)
 }
 const list=[...all.values()]
 for(const m of moves.values())m.channels=list.map(x=>m.tracks.get(x.dst))
 const tmpQ=q(),tmpV=v()
 function sample(m,frame,weight){
  const n=Math.min(m.duration-1,Math.floor(frame)),r=frame-n
  for(let i=0;i<list.length;i++){
   const {dst,rest,qa}=list[i],values=m.channels[i]
   let sample=rest
   if(values){
    if(qa){
     T.Quaternion.slerpFlat(tmpQArray,0,values,4*n,values,4*n+4,r)
     sample=tmpQ.fromArray(tmpQArray)
    }else{
     const j=n*3
     sample=tmpV.set(lerp(values[j],values[j+3],r),lerp(values[j+1],values[j+4],r),lerp(values[j+2],values[j+5],r))
    }
   }
   if(weight>=1)dst.copy(sample)
   else if(qa)dst.slerp(sample,weight)
   else dst.lerp(sample,weight)
  }
 }
 const tmpQArray=new Float32Array(4)
 let last='',blendAt=-5
 const zero=bone('ZeroJoint')
 // A navigation clip includes four steps. Its whole cycle is the
 // displacement of the ZeroJoint, in the soldier's fitted model space.
 const lengths=[0]
 for(let tag=1;tag<=4;tag++){
   const track=moves.get(tag).tracks.get(zero.position)
   const span=Math.hypot(track.at(-3)-track[0],track.at(-1)-track[2])
   lengths.push(span*f.model.scale.x)
 }
 return {
  reset(){last='';blendAt=-5},
  stride(tag,p){return (p.travel/(lengths[tag]*p.scale)+p.i*.31)%1},
  play(tag,frame,age,fade,mix,walking=false,release=0,second=frame%160){
   if(last!==tag){
    if(last)for(const j of list)j.from.copy(j.dst)
    blendAt=last?age:-5
    last=tag
   }
   const m=moves.get(tag)
   const at=walking?frame*m.duration:clamp(frame,0,m.duration)
   sample(m,at,1)
   if(mix>0)sample(moves.get(walking?5:176),walking?(age*30)%260:second,mix)
   const w=1-smoothstep(age-blendAt,0,fade)
   if(w>0)for(const x of list){
    if(x.qa)x.dst.slerp(x.from,w)
    else x.dst.lerp(x.from,w)
   }
   zero.position.x=zero.position.z=0
   for(const {dst,base,ease} of grip){
     if(release&&dst.isQuaternion)dst.slerp(base,1-release*(1-ease))
     else dst.copy(base)
   }
   return m.name
  }
 }
}

export function legion(f,soilHeight,floor=soilHeight){
 const {node,bone,group}=f,player=sampler(f),spear=spearTechnique(f)
 const grip=node('HandR'),lance=node('LanceGrip'),guard=node('HandL')
 const hand=bone('JORightWrist1'),elbow=bone('JORightLowerArm1')
 const axis=holdAxis(1)
 mountPoint(grip,1)
 mountPoint(guard,-1)
 const barAxis=bar(f.shieldRadius>.31)
 const left=guard.parent,leftAxis=holdAxis(-1)
 const shieldRest=guard.quaternion.clone()
 let oldKey='',hit=0,walkTag=0,settled=false,bracing=false
 // Shortest-arc continuity across a deflection, a recoil or a new target.
 const braced=q()
 const wrist=q(),shaft=v(),forearm=q(),upper=q(),shoulder=bone('JORightUpperArm1')
 const equipment=droppedWeapons(f,floor)
 let seated=false,slide=0
 let lastX=0,lastZ=0,lastAt=-1
 function reset(){player.reset();spear.reset();oldKey='';hit=walkTag=0;settled=seated=false;equipment.reset()
  bracing=false
 }
 function sample(p,t,aim,clear){
  if(settled)return
  const age=max(0,t-p.at),key=p.clip,attack=key==='Attack',dead=key==='Fall'
  const arrive=age-p.wind
  const fall=dead?smoothstep(age,.06,1.16):0
  if(key!==oldKey||p.at!==lastAt){
   if(dead&&seated)equipment.loose(p)
   if(key==='Hit')hit=(hit+1)%3
   if(key!=='Guard')walkTag=0
   oldKey=key;lastAt=p.at
  }
  const name=group.userData
  name.fallen=fall
  group.position.set(p.x,(p.ground??soilHeight(p.x,p.z))-.008,p.z)
  group.rotation.y=p.yaw
  const stride=clamp(p.speed/1.25,0,1)
  let tag,frame,fade=.103,mix=0,phase=false
  if(attack){
   // Brace in the native shield guard before transferring the attack.
   tag=176;frame=age*30;fade=.141
  }else if(dead){
   tag=[12,14,15][p.i];frame=age*[37,43,43][p.i]*(p.fallRate||1);fade=.185
  }else if(key==='Block'){tag=p.i===2?177:172;frame=age*34}
  else if(key==='Hit'){tag=[23,24,25][(hit+p.i)%3];frame=age*37;fade=.119}
  else{
   // Cycle the directional walk by ground distance. Hysteresis prevents
   // small shifts in the formation from restarting a half-finished stride.
   if(!walkTag&&p.speed>.36||walkTag&&p.speed>.19){
    const a=p.dx*sin(p.yaw)+p.dz*cos(p.yaw),b=p.dx*cos(p.yaw)-p.dz*sin(p.yaw)
    const dir=abs(a)>.70?(a>0?2:1):(b>0?3:4)
    if(!walkTag||abs(a)>.87||abs(b)>.87)walkTag=dir
   }else walkTag=0
   tag=walkTag||5;phase=!!walkTag
   frame=walkTag?player.stride(walkTag,p):(t*30+p.i*71)%260
   mix=walkTag?.12*(1-smoothstep(p.speed,.9,1.35)):[.51,.61,.55][p.i]
   fade=.17
  }
  name.motion=player.play(tag,frame,t,fade,mix,phase,dead?smoothstep(age,0,.207):0)
  name.sourceId=tag;name.nativeFrame=frame
  const technique=spear.sample(p,t,aim)
  const facing=group.getWorldQuaternion(q())
  if(!dead||!seated){
   // Slow the extreme angular snap of the unladen lower arm when
   // recoiling under the inertia of the long weapon.
   const joint=shoulder.getWorldQuaternion(q())
   if(seated){
     upper.rotateTowards(joint,max(.203,24.42*technique.dt))
     shoulder.quaternion.copy(shoulder.parent.getWorldQuaternion(q()).invert().multiply(upper))
   }else upper.copy(joint)
   const free=elbow.getWorldQuaternion(q())
   if(seated){
    // Limit long-axis pronation through a pole reversal at the elbow.
    // This leaves the point free to cross the target at full speed.
    forearm.rotateTowards(free,max(.156,22.5*technique.dt))
    elbow.quaternion.copy(elbow.parent.getWorldQuaternion(q()).invert().multiply(forearm))
   }else forearm.copy(free)
   const {extension}=technique
   aim=technique.aim
   const direction=technique.carry.clone().applyQuaternion(facing)
   // First transport the previous wrist onto the final shaft axis. The
   // remaining degree of freedom is roll. Damping roll independently avoids
   // losing the grip when an authored walk blends into a long deflection.
   const parent=hand.parent.getWorldQuaternion(q()).invert()
   const native=hand.quaternion.clone()
   const center=at(hand),length=1.796
   const rest=direction.clone()
   const lock=attack?smoothstep(arrive,-.068,-.004)*(1-smoothstep(arrive,.025,.076)):0
   // At the outer boundary the captain cannot take his usual step back.
   // Shorten the exposed haft during the wind-up, then feed it through
   // the grip as the front foot plants. Keep the authored impact pose.
   const brace=clear&&attack&&aim&&p.red?
     smoothstep(age,.037,.227)*(1-smoothstep(arrive,-.184,-.087)):0
   const baseSeat=-.484-.038*p.i
   const reach=brace?clamp((center.distanceTo(aim)-.946)/p.scale-length,-1.318,baseSeat):baseSeat
   const seat=lerp(baseSeat,reach,brace)
   let travel=seat
   const dir=v(),next=q(),dst=v(),offset=v(),twist=q()
   // The hand is offset from the pole. In the plane normal to the
   // shaft, keep the grip on the outside of the elbow and upper arm.
   // Leave a cone of free roll for the original wrist performance.
   const space=v(),outside=v(),higher=v(),away=v(),reachTo=v(),roll=q()
   if(attack){
     const pos=at(hand)
     outside.copy(pos).sub(at(elbow)).applyQuaternion(parent)
     higher.copy(pos).sub(at(shoulder)).applyQuaternion(parent)
   }
   function align(d){
    dir.copy(d).applyQuaternion(parent)
    twist.setFromUnitVectors(dst.copy(axis).applyQuaternion(native),dir).multiply(native)
    if(attack){
     space.copy(grip.position).applyQuaternion(twist)
     space.addScaledVector(dir,-dir.dot(space)).normalize()
     away.copy(outside).addScaledVector(dir,-dir.dot(outside))
     reachTo.copy(higher).addScaledVector(dir,-dir.dot(higher))
     away.normalize().addScaledVector(reachTo.normalize(),1.13)
     if(away.lengthSq()>.0002){
       away.normalize()
       const angle=Math.atan2(dir.dot(reachTo.crossVectors(space,away)),space.dot(away))
       const diff=angle-clamp(angle,-.31,.31)
       twist.premultiply(roll.setFromAxisAngle(dir,diff))
     }
    }
    if(!seated)next.copy(twist)
    else{
     next.setFromUnitVectors(dst.copy(axis).applyQuaternion(wrist),dir).multiply(wrist)
     next.rotateTowards(twist,attack?min(.278,max(.081,32*technique.dt)):min(.19,max(.076,10.7*technique.dt)))
    }
    hand.quaternion.copy(next)
    grip.getWorldPosition(center)
   }
   const count=extension&&aim?6:1
   for(let i=0;i<count;i++){
    if(extension&&aim){
     const line=offset.copy(aim).sub(center)
     // Maintain space until contact. Draw the haft through the fist as
     // the shoulder rotates forward, then feed it out in the last beat.
     const gap=clamp(-arrive*6.88,0,.871)*(1-smoothstep(-arrive,.126,.269))
     travel=lerp(seat,clamp(line.length()/p.scale-length-gap,-1.39,.36),extension)
     direction.copy(rest).lerp(line.normalize(),extension).normalize()
    }
    if(seated){
     const fraction=min(1,max(.001,9*technique.dt)/max(.0001,shaft.angleTo(direction)))
     direction.lerpVectors(shaft,direction,lerp(fraction,1,lock)).normalize()
    }
    align(direction)
   }
   if(clear&&lock<1){
     for(let i=0;i<3;i++){
       clear(f,p,center,direction,shaft,slide,1-lock)
       align(direction)
       if(i<2&&clear.bend(f,elbow,grip)){
         elbow.getWorldQuaternion(forearm)
         hand.parent.getWorldQuaternion(parent).invert()
         grip.getWorldPosition(center)
       }
     }
   }
   shaft.copy(direction)
   const ground=group.position.y+.034
   if(!dead&&shaft.y>.02){
    // Choke down in guard to keep the butt clear of the ground.
    const lift=1.078-(center.y-ground)/(p.scale*shaft.y)
    travel=lerp(max(travel,min(lift,.38)),travel,extension)
   }
   const change=travel-slide
   const rate=max(.066,8.1*technique.dt)
   slide=seated?slide+lerp(clamp(change,-rate,rate),change,lock):travel
   // Cap pitch without shortening the shaft or lifting a falling body.
   const clearance=max(.002,center.y-ground)/p.scale
   const y=clamp(shaft.y,-clearance/(length+slide),clearance/(1.078-slide))
   if(y!==shaft.y&&lock<1){
    shaft.y=0
    shaft.setLength(Math.sqrt(max(0,1-y*y)))
    shaft.y=y
    align(shaft)
   }
   wrist.copy(next)
   seated=true
   direction.copy(shaft)
   const lanceQ=q().setFromUnitVectors(up,direction)
   grip.quaternion.copy(hand.getWorldQuaternion(q()).invert().multiply(lanceQ))
   lance.position.y=slide
  }else{
   equipment.pose(age)
  }
  if(!dead){
   const front=facing.clone().multiply(q().setFromEuler(new T.Euler(-.06,.19+.12*sin(t*1.9+p.i)+(technique.shieldYaw||0),.022,'YXZ')))
   // The hand and dhal share a single fitted line. A little of the
   // authored left arm rotation carries into the shield when a blow lands.
   const handWorld=left.getWorldQuaternion(q())
   const shieldWorld=front.slerp(handWorld.clone().multiply(shieldRest),.09)
   const local=v().copy(leftAxis).applyQuaternion(handWorld),ideal=v().copy(barAxis).applyQuaternion(shieldWorld)
   const inclination=local.angleTo(ideal)
   const adjust=clamp(.23+max(0,inclination-.88)*.36,.23,.77)
   const balance=q().identity().slerp(q().setFromUnitVectors(ideal,local),adjust)
   const desired=shieldWorld.premultiply(balance)
   if(!bracing){braced.copy(desired);bracing=true}
   else braced.rotateTowards(desired,.151)
   const turn=q().setFromUnitVectors(local,ideal.copy(barAxis).applyQuaternion(braced))
   handWorld.premultiply(turn)
   left.quaternion.copy(left.parent.getWorldQuaternion(q()).invert().multiply(handWorld))
   guard.quaternion.copy(handWorld.invert().multiply(braced))
  }
  f.gear.update(t)
  if(dead&&age>2.6&&Math.hypot(lastX-p.x,lastZ-p.z)<.0001)settled=true
  lastX=p.x;lastZ=p.z
 }
 return {sample,reset}
}
