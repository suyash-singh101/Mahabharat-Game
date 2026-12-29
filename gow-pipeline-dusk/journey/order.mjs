import {vec,quat} from '../native-rig/anatomy.mjs'
import {performanceBank} from '../native-rig/poses.mjs'
import {boarderBlock} from '../native-rig/boarding-motion.mjs'
import {track} from './tracking.mjs'
import {turn,UP} from './hold.mjs'
import {at,axis,terrain,rotation} from './fragments.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {road} from './ride.mjs'
import {clamp,mix,bearing,smooth,wrap} from './math.mjs'

const {min,max,PI,sin,cos,exp,abs,atan2}=Math
const swell=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const pulse=(t,w)=>exp(-((t/w)**2))
const between=(p,q,w)=>p.clone().lerp(q,w)
const recoil={JOBack1:.65,JOBack2:.78,JOBack3:.81,JONeck1:.264,JoHead1:.352,joPelvis1:.41}
const face=(actor,mark)=>actor.node('Head').localToWorld(mark)
const eyeLevel=f=>{
 const rig=f.node('Head').getObjectByName('Helmet liner')
 return rig?rig.localToWorld(vec(0,1.65571,.086)):face(f,vec(0,.117,.117))
}

// The last arrow in play and the prince falling on his own cart are one
// event. The king arrives beside him, follows his gaze to the archer and
// signals the six. The camera follows that gesture back to the player.
export function fathersOrder(cast,host){
 const {world,unit,archers,hero}=cast
 const {cars,soil}=world
 const king=unit[1],son=archers[1]
 const actor=cast.rivals[1],body=actor.body,kit=actor.kit
 const movement=performanceBank(body,boarderBlock)
 const marks={son:vec(),king:vec(),fist:vec(),hand:vec(),grief:vec(),signal:vec(),horizon:vec()}
 const royal=cast.performers.rivals[1]
 const youth=cast.performers.archers[1]
 const when=(age,name)=>swell(age,...name)
 const show=(k,values,w)=>{for(const [key,v] of Object.entries(values))k.set(key,v,w)}
 function car(s,i,d,off,k){
   const p=road(s.meters+d,off),c=cars[i]
   c.cart.visible=true
   c.drive(s.time+.37*i,s.meters+d,p.x,p.z,p.yaw,k,0,0,.864)
   return c.cart
 }
 function lakshmana(s,d,x){
   const t=s.age,a=s.riders[1]
   const cart=car(s,1,d,x,.08-.67*swell(t,.65,2.98,4.318,5.894))
   const o=son.group
   const tilt=smooth(t,.763,2.561)
   o.visible=true
   o.position.copy(cart.localToWorld(vec(-.173-.199*tilt,.775-.148*tilt,.273+.12*tilt)))
   o.scale.setScalar(1.08)
   const target=hero.position.clone().add(vec(0,1.38,0))
   sight(son,target,-.288*tilt)
   const release=smooth(t,.061,.75)
   const fall=.011+.32*min(1,t)+.811*smooth(t,.887,2.164)
   const pose=archeryPose(son,s,target,{fallen:fall})
   // The bow arm goes slack, away from the falling prince's face.
   son.node('UpperArmL').rotateX(.458*release)
   son.node('HandL').rotateZ(-.832*release)
   marks.son.copy(eyeLevel(son))
   marks.grief.copy(pose.heart)
   marks.prince=cart.position.clone()
   if(a){a.crown=pose.head;a.socket=pose.heart}
 }
 function father(s,d,x){
   const t=s.age
   const cart=car(s,0,d,x,-.124+.079*sin(t*3.26))
   const o=king.group,b=body
   const foot=cart.localToWorld(vec(-.225,.792,.252))
   const command=terrain(soil,road(s.meters+19.1,-1.73),2.7)
   const look=marks.son.clone().lerp(cast.chest(),smooth(t,2.982,3.823))
   marks.horizon.copy(command)
   marks.signal.copy(look)
   const reach=swell(t,.998,1.956,2.713,3.618)
   const shock=swell(t,1.114,1.471,1.66,2.311)
   const heave=swell(t,3.581,4.274,4.483,5.295)
   const swing=swell(t,4.353,4.638,5.241,6.119)
   const pivot=smooth(t,3.242,4.345)
   const desired=bearing(foot,look)
   let yaw=bearing(cart.position,hero.position)
   yaw+=wrap(desired-yaw)*.418
   const head=clamp(wrap(desired-yaw),-.762,.762)
   const gait=.073*sin(t*16.33)+.028*cos(t*6.41)
   const p={i:1,x:foot.x,z:foot.z,yaw,speed:0,travel:0,at:s.time-t,scale:1.158,clip:'Guard',broken:true}
   o.visible=true
   actor.select('empty',p)
   actor.foundation(p,s.time,{tag:5,frame:(t*30+147)%260})
   o.position.copy(foot);b.frame()
   if(shock)movement('fail',min(35,max(0,t-1.067)*29),shock*.318,recoil)
   const tilt=.092+.195*reach-.121*shock-.044*heave+.14*swing
   b.hip(.025+.091*reach-.063*heave,.779-.077*reach+.127*gait-.082*swing,
      -.012+.052*reach-.125*shock+.095*swing)
   b.turn(b.pelvis,tilt*.29,head*.178+.198*heave,-.06*shock)
   b.turn(b.low,tilt*.565+gait,head*.347+.169*heave-.228*swing,.116*reach-.089*heave)
   b.turn(b.back,.032+.174*reach-.139*shock-.074*heave,head*.156+.184*heave-.129*swing,.095*reach)
   const lookDown=swell(t,1.277,2.314,2.822,3.607)
   b.face(head+.037*sin(t*2.25),-.072-.161*lookDown+.067*heave+.026*sin(t*3.7),.919)
   b.rear.to(vec(-.217,.083,-.221),vec(-.419,0,1),1,b.angle(b.rear.c))
   b.lead.to(vec(.21,.093,.251),vec(.472,0,1),1,b.angle(b.lead.c))
   const h=vec(-.416,.833,.174)
   h.lerp(vec(-.516,.749,.178),reach)
   h.lerp(vec(-.168,1.239,.333),swell(t,2.524,3.211,3.639,3.975))
   h.lerp(vec(-.536,1.726,.071),heave)
   h.lerp(vec(-.224,.959,.616),swing)
   const off=vec(.274,.827,.336)
   off.lerp(vec(.105,1.251,.713),reach)
   off.lerp(vec(.429,.741,.326),pivot)
   kit.place(1,off,vec(.149,.794,-.124),vec(-.23,.143,1),vec(1,-.731,-.526))
   kit.place(0,h,vec(-.215,.824,.168),vec(.252,.242,.921),vec(-1,-.39+.632*heave,-.641))
   kit.open('Left',.942*reach+.362*swing)
   kit.open('Right',.183*reach+.381*swell(t,2.627,3.272,3.677,4.165))
   kit.settle(s.time)
   king.cloth(s.elapsed,world.feet)
   king.expression={time:s.time,age:t,clip:'Guard',wind:0,dead:false}
   marks.king.copy(eyeLevel(king))
   marks.fist.copy(b.world(kit.grip(0)));marks.hand.copy(b.world(kit.grip(1)))
   marks.father=cart.position.clone()
 }
 function before(s){
   const t=s.age
   const left=s.riders[1]
   const base=left?.ahead??9.67
   const at=left?.offset??-2.21
   const drift=smooth(t,1.648,4.619)
   const pull=smooth(t,4.494,7.124)
   // No motion towards another vehicle. The crippled chariot veers off
   // into its own file while the unbroken one draws level with the hero.
   const dx=base-2.232*drift-15.538*smooth(t,2.644,5.568)
   const off=mix(at,-3.81,drift)
   const fore=base+1.497+1.247*smooth(t,0,2.793)-23.376*pull
   if(t<4.74)lakshmana(s,dx,off)
   if(t<6.518)father(s,fore,3.071+.608*pull)
   const aim=marks.king.clone().lerp(marks.son,1-smooth(t,.914,2.969))
   return aim.lerp(marks.horizon,smooth(t,4.273,5.279))
 }
 function after(s){
   if(s.id!=='order')return
   const t=s.age
   const effort=swell(t,1.231,1.572,2.296,3.054)
   const denial=swell(t,2.282,2.544,2.908,3.482)
   const cry=swell(t,3.45,3.781,4.011,4.262)+swell(t,4.317,4.554,4.866,5.267)
   const shout=pulse(t-1.976,.248)+pulse(t-2.318,.167)+cry
   const blink=max(pulse(t-2.644,.071),.674*pulse(t-4.521,.06))
   show(royal,{Blink:blink,BrowFurrow:.433+.286*cry+.326*denial,Flinch:.184*effort,
     Cry:.121+.633*shout+.163*effort+.047*sin(14*t),Squint:.049+.198*cry+.201*denial,
     BattleGrit:.113+.613*cry+.195*denial,Guard:.112+.31*cry,
     Brace:.128+.512*cry+.317*effort,Breath:.19+.317*denial,Vigil:.232+.513*effort},1)
   royal.watch(marks.signal,.922)
   show(youth,{Blink:.981*smooth(t,.245,.819),BrowFurrow:.689-.573*smooth(t,.528,1.782),
     Flinch:.436*pulse(t-.281,.287),Cry:.082+.373*pulse(t-.472,.383),
     Guard:.131,Brace:.153,Breath:.194,Squint:.341},1)
 }
 return {before,after,marks}
}

export function orderShot(camera,cast,frame,blend,s,chase){
 const t=s.age
 const {king,son,fist,grief,hand,horizon}=cast.raid.order.marks
 const narrow=max(0,1.711-camera.aspect)
 const roadYaw=cast.road.yaw
 const lateral=axis(roadYaw-PI/2)
 const forward=axis(roadYaw)
 const at=(p,x,y,z)=>p.clone().addScaledVector(lateral,x).addScaledVector(forward,z).add(vec(0,y,0))
 const fail=track('fail',min(104,t*31))
 const call=track('toss',clamp((t-1.739)*30,0,159))
 const first=frame(at(son,1.311,.337,-1.373),between(son,grief,.218),31.5+narrow*11,1.35,.636,son,.031)
 const final=frame(at(son,1.144+.113*fail.x,.432+.11*fail.h,-1.166-.127*fail.d),between(son,grief,.139),28.6+narrow*11,1.23,.361,son,-.046+.188*fail.roll)
 const see=frame(at(son,1.915,.739,-2.347),between(king,son,.256),46.3+narrow*13,2.253,1.413,king,.059)
 const hear=frame(at(king,-1.192+.162*call.x,-.083+.144*call.h,-1.347+.193*call.d),between(king,hand,.219),
   34.8+narrow*10,1.533,.679,king,.167*call.roll)
 const ache=frame(at(king,-.675,.059,-1.013),at(king,-.015,-.031,0),27.7+narrow*11,1.193,.28,king,.032)
 const raise=frame(at(king,-1.671,-.298,-2.119),between(king,fist,.344),37.2+narrow*11,1.75,.986,king,-.076)
 const follow=frame(at(king,-2.263,.464,-1.012),between(fist,king,.612),47.1+narrow*10,1.876,1.144,king,-.036)
 const rise=at(cast.hero.position,3.91,5.444,-5.93)
 const field=at(cast.hero.position,0,1.859,7.813)
 const reveal=frame(rise,field,58.1+narrow*10,4.762,4.936,field,.061)
 let result=blend(first,final,smooth(t,.379,1.283))
 result=blend(result,see,smooth(t,1.048,1.858))
 result=blend(result,hear,smooth(t,1.797,2.538))
 result=blend(result,ache,smooth(t,2.431,3.329))
 result=blend(result,raise,smooth(t,3.477,4.32))
 result=blend(result,follow,smooth(t,4.387,4.857))
 const back=smooth(t,4.708,6.363)
 result=blend(result,reveal,back)
 result.eye.y+=sin(PI*back)*4.617
 return blend(result,chase,smooth(t,6.228,7.271))
}
