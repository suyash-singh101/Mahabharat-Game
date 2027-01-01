import {vec,quat} from '../native-rig/anatomy.mjs'
import {wheelLift} from './wheel-lift.mjs'
import {gadaLift} from './gada-lift.mjs'
import {turn,rotate} from './hold.mjs'
import {wheelSite,wheelRest,maceSite,maceRest} from './gear.mjs'
import {terrain,at} from './fragments.mjs'
import {mix,smooth} from './math.mjs'
import {turnFromGround} from './blocking.mjs'

const {max,min,sin,PI,abs}=Math
export function pickup(cast,rim){
 const {kit,hero,body:b,world}=cast
 const {soil}=world
 const gear=rim?cast.wheel:cast.mace
 const heft=rim?cast.leverage.wheel:cast.leverage.mace
 const from=rim?wheelSite:maceSite
 const rotation=rim?wheelRest:maceRest
 const rest=terrain(soil,from,rim?.169:.101)
 const marks={base:rest,rotation,centre:vec(),handle:vec(),error:0,pitch:0}
 // Six alternating steps turn the load back toward the formation.
 // Between steps each ankle is a fixed point on this piece of ground.
 function pivot(t){
   if(t<.961||t>3.487)return
   const amount=smooth(t,.961,1.409)*(1-smooth(t,2.946,3.487))
   const cadence=(t-1.073)/.322
   const hip=b.at(b.pelvis)
   b.hip(hip.x-.076*sin(cadence*PI)*amount,hip.y-.055*amount-.032*abs(sin(cadence*PI))*amount,hip.z)
   const current=turnFromGround(rim,t)
   const point=(side,k)=>{
     const pose=turnFromGround(rim,1.073+k*.322)
     const spot=rotate(vec(.214*side,0,.289*side),turn(0,pose.yaw))
     spot.x+=pose.x;spot.z+=pose.z
     spot.y=soil(spot.x,spot.z)+.079
     return {p:b.local(spot),yaw:pose.yaw-current.yaw}
   }
   for(const [index,leg]of [b.lead,b.rear].entries()){
     const side=index===0?1:-1
     const beat=max(0,cadence-index)
     const k=min(4,Math.floor(beat/2)*2)+index
     const a=point(side,max(0,k-.54)),d=point(side,k+1.554)
     const u=smooth(cadence,k+.01,k+1.037)
     const up=sin(PI*u)
     const p=a.p.lerp(d.p,u)
     p.y+=.168*up;p.x+=side*.045*up
     leg.to(p,vec(side*.713,0,1),amount,b.angle(leg.c).premultiply(turn(-.184*up,mix(a.yaw,d.yaw,u))))
   }
 }
 function lift(s,clip,frame){
   const {arrive,stand,pull:t}=s.blocking
   const started=!!s.taken[rim?'lift':'take']
   const locked=started||!!s.prompt?.wait
   const approach=smooth(s.age,arrive-.419,arrive+.094)
   const upright=smooth(t,.984,1.647)
   const carry=smooth(t,1.414,2.113)
   const moving=smooth(t,1.665,2.047)*(1-smooth(t,2.553,2.993))
   const end=smooth(t,rim?2.577:2.472,rim?3.472:3.448)
   if(approach<1)b.face(.183,-.25,.821*(1-approach))
   if(upright){
     const effort=upright*(1-end)
     b.turn(b.low,.126*effort,(rim?.361:-.163)*effort,-.093*effort)
     b.turn(b.mid,.067*effort,-.162*effort,.071*effort)
     b.turn(b.back,(-.128+.207*carry)*effort,.117*effort,.044*effort)
     b.face(.044,-.057,.81*upright)
   }
   const ground=b.local(rest)
   const root=hero.getWorldQuaternion(quat()).invert().multiply(rotation)
   const {position,q,grip,reach,fingers,slide=0}=rim?wheelLift(cast,s,ground,root):gadaLift(cast,s,ground,root)
   position.y+=(rim?.063:.042)*moving
   pivot(s.age-stand)
   const k={t:s.time,key:rim?'recover-wheel':'recover-mace',guard:rim?.362:0}
   if(end>0){
     const idle=sin(s.time*2.031)
     position.lerp(rim?vec(-.13+.038*idle,.883+.031*idle,.486).add(rotate(vec(0,.654,.02),turn(.254,-.381,-.173))):
       vec(-.192,1.093+.031*idle,.359),end)
     q.slerp(rim?turn(.254,-.381,-.173):turn(.102+.058*idle,.052,.63),end)
   }
   heft.sample(k,{body:true,position,rotation:q,lock:true,approach:reach,grounded:!started,grip})
   if(rim){
     // Reach past the outside of each spoke with the fingers. Leave
     // the opposed thumb on top to close the grip from the other side.
     for(const side of ['Right','Left'])kit.open(side,.92*fingers,false,.08*fingers)
   }else{
     kit.open('Right',.641*fingers+.34*sin(PI*slide));kit.open('Left',.669*fingers)
   }
   gear.visible=locked
   marks.handle.copy(hero.localToWorld(kit.grip(0))).lerp(hero.localToWorld(kit.grip(1)),.5)
   marks.error=gear.userData.gripError
   marks.centre.copy(locked?at(gear):rest)
   marks.pitch=q.x
   const ahead=hero.localToWorld(vec(.049,1.414,6.032))
   if(rim){
     // Look across the field just before the hands close, then follow
     // the leading edge up without tracking the hub past eye level.
     const glance=hero.localToWorld(vec(-1.591,.976,5.4))
     cast.target=marks.centre.clone().lerp(glance,smooth(t,-.394,-.108)).lerp(ahead,smooth(t,.274,1.238))
   }else cast.target=marks.centre.clone().lerp(ahead,smooth(t,.47,1.324))
   Object.assign(hero.userData,{technique:started?(rim?'wheel':'gada'):'recover',performance:Number(clip),frame})
 }
 return {lift,marks,rest,rotation,gear}
}
