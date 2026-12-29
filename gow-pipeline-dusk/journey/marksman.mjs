import {vec,quat} from '../native-rig/anatomy.mjs'
import {clamp,smooth} from './math.mjs'
import {coverPose,stringHand} from './bow-cover.mjs'
import {road} from './ride.mjs'

const {min,max,sin,atan2}=Math
const world=o=>o.getWorldPosition(vec())
const getQ=o=>o.getWorldQuaternion(quat())
const turn=(o,delta)=>{
 const q=getQ(o.parent)
 o.quaternion.premultiply(q.clone().invert().multiply(delta).multiply(q))
}
const flight=.65,axis=vec(0,0,1)

// The archer's own motion has the fingers open at .600 and the string
// settle at .650. The arrow in that asset disappears with the fingers.
// Ride it forward on the string until the very frame the shot is free.
export function archeryPose(f,s,aim,params={}){
 const {release=-20,draw=.65,fallen=-1,hurt=-1,cover=false,seed=0,red=false}=params
 const {group,node}=f
 const turnAway=s.challenge?.shoot&&params.rider===s.challenge.r?smooth(s.time-s.challenge.shoot,-.042,.123):0
 let key='Guard',t=(s.time+.317*seed)%2
 const taking=release>=-draw&&release<.694
 if(fallen>=0){key='Fall';t=fallen}
 else if(hurt>=0&&hurt<.319){key='Hit';t=hurt}
 else if(cover){key='Block';t=.061+.11*sin(s.time*6)**2}
 else if(taking){
   key='Attack'
   t=release<-.05?.6*clamp((release+draw)/(draw-.05)):flight+release
   if(turnAway)t+=(.084-t)*turnAway
 }
 f.play(key,t,null,s.time)
 const string=node('String'),head=node('Head'),arrow=node('Arrow')
 const nock=()=>world(string)
 const z=group.getWorldDirection(vec())
 const w=key==='Attack'?smooth(t,0,.351)*(1-smooth(t,.831,1.342)):0
 if(w&&aim){
   const sight=aim.clone().sub(nock())
   const r=params.rider
   if(r?.pose){
     const p=r.salvo&&s.time<r.salvo.at+.27?r.salvo:r.attack
     const dt=p?.flight??(p?.formation ? .57 : .409)
     const here=road(s.meters,s.lane)
     const lane=p?.red||p?.fired?p.mark:s.lane
     const there=road(s.meters+s.speed*dt,lane)
     const d=s.speed*dt
     sight.x+=there.x-here.x-d*sin(r.pose.yaw)
     sight.z+=there.z-here.z-d*Math.cos(r.pose.yaw)
     sight.y+=4.905*dt*dt-.06
   }else if(params.fromBank)sight.y+=1.594
   else sight.y+=red?sight.length()*.417:min(.437,sight.length()*.014)
   const q=quat().setFromUnitVectors(z,sight.normalize())
   const bend=quat().slerp(q,w)
   turn(node('Chest'),bend)
   z.applyQuaternion(bend)
 }
 if(turnAway){
   // The second draw is abandoned when he sees the broadhead leave.
   // Roll off the line, keeping both wrists on their original sockets.
   const left=vec(1,0,0).applyQuaternion(getQ(group))
   const up=vec(0,1,0)
   const roll=quat().setFromAxisAngle(up,.269*turnAway)
   turn(node('Chest'),roll)
   turn(head,quat().setFromAxisAngle(up,-.338*turnAway))
   turn(node('UpperArmL'),quat().setFromAxisAngle(left,.477*turnAway))
 }
 coverPose(f,s,params)
 if(key!=='Fall'&&(key!=='Attack'||t<=.6))stringHand(f,nock())
 if(arrow){
   if(key==='Attack'&&t>.6&&t<flight)arrow.position.copy(arrow.parent.worldToLocal(nock()))
   arrow.scale.setScalar((key==='Attack'&&t>=flight&&t<1.154)||key==='Fall'?1e-5:1)
 }
 const muzzle=key==='Attack'&&t<flight&&arrow?world(node('ArrowTip')):
   nock().addScaledVector(z,.814*group.getWorldScale(vec()).x)
 f.muzzle=muzzle
 f.expression={clip:key,age:t,time:s.time,wind:flight,dead:fallen>=0}
 group.userData.technique=cover?'bow guard':'bow'
 group.userData.performance=key
 group.userData.frame=t*30
 return {head:world(head),heart:world(node('Chest')),muzzle,nock:nock(),z,draw:w}
}

// Turn an archer on the deck or in the howdah. World bearing has to be
// expressed in the seat's own frame, including any cant of the vehicle.
export function sight(f,aim,bank=0){
 const o=f.group
 const local=o.parent.worldToLocal(aim.clone()).sub(o.position)
 o.rotation.set(0,atan2(local.x,local.z),bank,'YXZ')
}
