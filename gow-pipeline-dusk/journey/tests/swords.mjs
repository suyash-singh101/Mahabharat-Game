import assert from 'node:assert/strict'
import {Quaternion} from 'three'
import {motionData} from '../../native-rig/poses.mjs'
import {ryseGuard} from '../../native-rig/ryse-motion.mjs'
import {game,s,cast,step,press,isolate,v} from './field.mjs'

const bank=motionData(ryseGuard)
const clips=[[1213,19.9],[1178,19.83],[1181,10.5],[5770,6.85]]
const compare=new Quaternion(),next=new Quaternion()
const grip=v(0,-.05,-.026)

// Inspect the pose rendered to the player, including the blend out of
// navigation, the holder's palm and the two different leather mounts.
function exchange(id,slot,pattern,command,hz,gap){
 const p=isolate(id,slot,gap,{pattern})
 const f=cast.unit[p.i],foe=cast.rivals[p.i],b=foe.body
 const [clip,mark]=clips[pattern],data=bank[clip]
 const label=[id,clip,hz,gap,command].join(' ')
 assert.equal(p.weapon,'sword',label)
 s.nextAttack=0
 let impact,hit,checks=0,sent=false,follow=false
 const stop=pattern!==2&&command==='hold'
 for(let i=0;i<2*hz;i++){
   if(p.attack){
     impact=p.attack.at
     s.nextAttack=999
     if(!sent&&impact-s.time<(command==='hold'?.505:.159)){
       if(command==='hold')game.press('guard')
       if(command==='dodge')press('dodge')
       sent=true
     }
   }
   const events=step(1/hz)
   const event=events.find(e=>['parry','blocked','evaded','hurt'].includes(e.type))
   if(event){
     assert(!hit,label+' second hit for the same swing')
     assert.equal(event.type,command==='dodge'?'evaded':stop?'blocked':'hurt',label)
     hit=event
   }
   if(!impact)continue
   const dt=s.time-impact
   const {performance,nativeFrame}=f.group.userData
   const hilt=foe.sword.localToWorld(grip.clone())
   assert(hilt.distanceTo(b.world(foe.kit.grip(0)))<.0001,label+' talwar')
   if(!p.broken)assert(f.node('HandL').getWorldPosition(v()).distanceTo(b.world(foe.kit.grip(1)))<.0001,label+' shield')
   if(dt>=-.117&&dt<-.013&&!stop){
     assert.equal(performance,clip,label)
     assert(Math.abs(nativeFrame-(mark+30*dt))<.0001,label+' changed tempo')
     const k=nativeFrame-data.first,j=Math.floor(k)
     // The boots accommodate the actual travel. Only the shield-side
     // wrist has a mount correction between the two variations.
     for(const [bone,q]of data.channels){
       if(/Ankle|Leg|LeftWrist/.test(bone))continue
       compare.fromArray(q,j*4).slerp(next.fromArray(q,j*4+4),k-j).normalize()
       assert(f.bone(bone).quaternion.angleTo(compare)<.002,label+' '+bone)
     }
     checks++
   }
   if(dt>=.05&&dt<.17){
     if(stop)assert.equal(performance,pattern===3?5857:1332,label+' drove through a block')
     else if(dt<.088)assert.equal(performance,clip,label+' cut off the follow-through')
     follow=true
   }
   if(dt>.338)break
 }
 assert((stop||checks)&&follow&&hit,label)
}

export function swords(){
 let count=0
 for(const [id,i]of [['vanguard',1],['rain',0]]){
   for(const [hz,gap]of [[15,1.31],[30,2.34],[60,2.85]]){
     for(let j=0;j<4;j++)for(const command of ['wait','hold','dodge']){
       exchange(id,i,j,command,hz,gap)
       count++
     }
   }
 }
 console.log(count+' sword attacks retained their motion, grips, range and guard reactions.')
}
