import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {performanceBank,upperBody} from '../native-rig/poses.mjs'
import {heroBlock} from '../native-rig/boarding-motion.mjs'
import {turn,rotate,UP,FORWARD} from './hold.mjs'
import {clamp,smooth,mix,bearing} from './math.mjs'
import {breach,crashRoad} from './route.mjs'
import {replica,match} from './weapons.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {at,rotation,axis,terrain,basis,tumble,place,framePoint} from './fragments.mjs'
import {landingSite,wheelSite,wheelRest,steelOnSand} from './gear.mjs'

const {sin,cos,PI,min,max,hypot,abs,exp,floor}=Math
const ramp=(a,b,t)=>clamp((t-a)/(b-a))
const bump=(x,w)=>exp(-((x/w)**2))
const ease=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const baseMask={...upperBody,joPelvis1:.41,JONeck1:.38,JoHead1:.31}
const here=(p,soil,h)=>terrain(soil,p,h)
export function chariotBreak(cast,fx){
 const {world,bow,player,hero,body:b,kit,archers}=cast
 const {stage,prince,cars,soil,feet}=world
 const clearing=breach(stage,soil)
 const group=new T.Group()
 group.name='The severed bow'
 stage.root.add(group)
 const weapons=steelOnSand(cast,group)
 const broken=bow.parts.map(o=>replica(group,o.part,'Broken horn'))
 const handle=replica(group,bow.root.children[0],'Broken hilt')
 const platform=performanceBank(b,heroBlock)
 const quiver=cast.actor.model.getObjectByName('Abhimanyu_Quiver')
 const lost=replica(group,quiver,'Broken quiver')
 let dropped=null
 const spoke=replica(stage.root,cast.wheel,'The broken axle')
 const ground=here(wheelSite,soil,.169)
 const wheel=prince.vehicle.wheels[0]
 const marks={head:vec(),aim:vec(),point:vec(),strike:vec(),bolt:vec(),boss:vec(),driver:vec(),
   wheel:vec(),arrows:[],target:vec(),deck:vec(),sword:vec(),shield:vec()}
 const timeline=new Set()
 const once=(key,fn)=>{if(!timeline.has(key)){timeline.add(key);fn()}}
 let path=null,launch=null,origin=null,wood=null,pivot=null,knob=null,bodyStart=null
 let deckPose=null,wrecked=false
 const land=weapons.landing
 const qLand=turn(0,landingSite.yaw)
 const driverHead=prince.driver.root.getObjectByName('Head')
 const driver=prince.driver
 const torso=driver.root.getObjectByName('Chest')
 const hands=['R','L'].map(side=>driver.root.getObjectByName('Hand'+side))
 const hitSeat=6.941
 function charioteer(s){
   const t=s.age-hitSeat
   if(t<0)return
   const hit=bump(t-.134,.112)*smooth(t,0,.094)
   const sink=smooth(t,.118,.89)
   // Both of the reins still pull his wrists forward as he folds over the rail.
   const [grip,cover]=hands.map(h=>driver.root.worldToLocal(at(h)).toArray())
   const roll=smooth(s.age,7.09,8.98)
   driver.pose(s.time,{hip:.841-.136*roll-.319*sink-.071*hit,
     bend:.193+.263*hit+.933*sink+.118*roll,tilt:.04+.25*hit+.312*sink,
     chestYaw:-.126*hit-.241*sink,look:-.161*hit+.071*sink,
     headPitch:.18*hit+.716*sink,blink:max(hit,sink),grit:.694*hit,brow:.372+.312*hit,grip,cover})
 }
 function reset(){
   timeline.clear();marks.joint=null
   dropped=null;lost.visible=false;quiver.visible=true
   path=null;launch=null;origin=null;wood=pivot=knob=null;bodyStart=null;deckPose=null
   clearing.restore()
   wheel.visible=true;spoke.visible=false;wrecked=false
   group.visible=false;weapons.reset()
   bow.broken(true,true)
   for(const o of [...broken,handle])o.visible=false
 }
 function position(s){
   if(!path){
     path=crashRoad(s.entryRoad,s.entryLane)
     clearing.enter(path)
     group.visible=true
   }
   const place=path.at(s.age)
   marks.where=place
   return place
 }
 function outside(s){
   if(wrecked){clearing.restore();wrecked=false}
   quiver.visible=s.mounted
   spoke.visible=!s.mounted&&['vanguard','chargeLane','rain','disarm'].includes(s.id)&&!s.taken.lift&&s.prompt?.effect!=='lift'
   if(spoke.visible)place(spoke,ground,wheelRest)
   if(group.visible)group.visible=false
   wheel.visible=true
 }
 function bowmen(s){
   const t=s.age
   const target=hero.localToWorld(vec(.145,1.478,.759))
   for(let i=0;i<2;i++){
     const c=cars[i],f=archers[i],o=f.group
     const loc=path.wing(t,i)
     c.cart.visible=o.visible=!!loc
     if(!loc)continue
     c.drive(s.time+.313*i,loc.meters,loc.x,loc.z,loc.yaw,0,0,0,.89)
     o.position.copy(c.cart.localToWorld(vec(-.223,.788,.373)))
     o.scale.setScalar(i?1.096:1.12)
     const sightAt=target.clone()
     if(!i&&t<5.106)sightAt.lerp(here(path.wing(t,1),soil,2.011),ease(t,.984,1.873,3.921,5.106))
     sight(f,sightAt)
     const release=t-(i?5.15:6.608)
     const info=archeryPose(f,s,sightAt,{release,draw:i?2.127:1.193,seed:i})
     if(i){
       marks.aim.copy(info.head)
       marks.point.copy(info.muzzle)
       marks.target.copy(info.nock)
     }else{
       marks.boss.copy(info.head)
       marks.hunter=info.muzzle
     }
   }
 }
 function before(s){
   group.visible=true;wrecked=true
   const t=s.age
   const at=marks.where
   const steer=smooth(t,6.982,8.268)
   charioteer(s)
   marks.deck.copy(prince.cart.position)
   marks.driver.copy(driverHead.getWorldPosition(vec()))
   hero.position.copy(prince.vehicle.root.localToWorld(vec(-.384+.181*smooth(t,5.72,6.759),.813,.296+.074*smooth(t,5.809,7.167))))
   hero.quaternion.copy(rotation(prince.vehicle.root)).multiply(turn(0,PI,0))
   bowmen(s)
   return hero.localToWorld(vec(1.648,1.678,10.317))
 }
 function splinter(s){
   const t=s.age,w=t-5.57
   const muzzle=marks.joint??bow.root.localToWorld(vec(.012,.152,-.034))
   marks.strike.copy(muzzle)
   const ahead=axis(marks.where.yaw)
   if(w<0||!timeline.has('snap')){
     wood=bow.parts.map(({part})=>basis(part))
     origin=muzzle.clone()
     deckPose=prince.cart.worldToLocal(origin.clone())
     for(const p of [...broken,handle])p.visible=false
   }
   if(t>4.214&&w<0)cast.fx.stars.glint(marks.point,ease(t,4.214,4.748,5.086,5.213)*.364,false,t)
   const end=path.at(5.57)
   const dest=w>=0&&origin?origin.clone():muzzle.clone().add(vec(end.x-marks.where.x,0,end.z-marks.where.z))
   const bolt=w<0&&fx.arrow('karna',t,5.15,5.57,marks.point,dest,{arc:.034,weight:1.53})
   if(bolt||w>=0)marks.bolt.copy(bolt||origin)
   if(w<0)return
   const d=dest.clone().sub(fx.flights.get('karna')?.source??marks.point).normalize()
   if(!wood)wood=bow.parts.map(({part})=>basis(part))
   once('snap',()=>{
     origin=muzzle.clone()
     cast.fx.flare('heavy',origin,d,1.376)
     fx.burst('snap',5.57,origin,d.clone().multiplyScalar(3),'horn',1.24,58)
   })
   marks.strike.copy(prince.cart.localToWorld(deckPose.clone()))
   if(w<.448){
     cast.fx.shots.send(origin.clone().addScaledVector(d,23*w),d,1,1.346)
   }
   for(const [i,o]of broken.entries()){
     const side=i?1:-1
     o.visible=w<1.064
     if(!o.visible)continue
     const v=ahead.clone().multiplyScalar(2.36+i*3.32)
       .addScaledVector(axis(marks.where.yaw-PI/2),side*2.43)
       .add(vec(0,i?3.781:.137,0))
     tumble(o,wood[i],w,v,vec(-8.727*side,5.12,-6.473*side),9.81,vec(0,side*.364,-.09))
   }
   bow.root.visible=false
   if(w<.259){
     handle.visible=true
     match(bow.root.children[0],handle);knob=basis(handle)
   }else if(knob){
     handle.visible=w<1.464
     tumble(handle,knob,w-.259,ahead.clone().multiplyScalar(3.027).add(vec(-2.41,1.32,0)),vec(-6.456,.144,3.411))
   }else handle.visible=false
 }
 function boltStorm(s){
   const t=s.age
   if(t<6.13||t>10.16)return
   const {where}=marks
   const back=axis(where.yaw+PI)
   const heart=at(torso).addScaledVector(back,.068)
   fx.arrow('seat',t,6.608,hitSeat,marks.hunter,heart,{arc:.071,weight:1.495,linger:3.25,color:1,pierce:.088})
   if(t>=hitSeat)once('seat',()=>cast.fx.flare('hit',heart,back,.84))
   for(let i=1;i<17;i++){
     const n=(i*3.579)%1
     const end=6.941+i*.047+(i%2)*.179
     const start=end-.447-.13*n
     if(t<start)continue
     const point=prince.vehicle.root.localToWorld(vec(.648*sin(i*1.593),.973+.337*n,.433*cos(i*2.067)))
     const from=()=>point.clone().addScaledVector(back,8+n*3).add(vec(3.14*cos(i*1.51),7.526*n+1.332,1.764*sin(i)))
     fx.arrow('flank'+i,t,start,end,from,point,{arc:.431,weight:1.184,linger:3.479,color:i%3?2:1,pierce:.064})
     if(t>=end)once('rush'+i,()=>{
       cast.fx.flare(i?'arrow':'heavy',point,back,1)
       fx.burst('storm'+i,end,point,back,'teak',.54,9)
     })
   }
 }
 function sever(s){
   const t=s.age-7.326
   quiver.visible=t<0
   lost.visible=t>=0&&t<1.361
   if(t<-.534||t>1.391)return
   const anchor=quiver.localToWorld(vec(0,.23,.034))
   const right=axis(marks.where.yaw-PI/2)
   const along=axis(marks.where.yaw)
   const side=right.clone().multiplyScalar(-2.116).addScaledVector(along,1.749)
   if(t<0){
     fx.arrow('quiver',t,-.524,0,()=>anchor.clone().addScaledVector(right,6.233)
       .addScaledVector(along,-7.797).add(vec(0,2.128,0)),anchor,{weight:1.32,arc:.074})
     return
   }
   once('quiver',()=>{
     dropped=basis(quiver)
     dropped.v=side.clone().add(vec(0,2.179,0))
     fx.burst('strap',s.age,anchor,side,'horn',.629,22)
     cast.fx.flare('arrow',anchor,side,.94)
   })
   tumble(lost,dropped,t,dropped.v,vec(.41,3.21,-6.872),9.81,vec(0,.183,0))
   for(let i=0;i<6;i++){
     const v=dropped.v.clone().add(vec(.96*sin(i*3.8),1.618+.628*sin(i),.83*cos(i*1.9)))
     const point=framePoint(dropped,vec(0,.243,.021)).addScaledVector(v,t)
     point.y-=4.905*t*t
     if(point.y<soil(point.x,point.z))continue
     const q=turn(2.713*t+t*i,0,t*(2.96+sin(i))).multiply(dropped.q)
     cast.fx.shots.send(point,vec(0,-1,0).applyQuaternion(q),0,1)
   }
 }
 function axle(s){
   const t=s.age,u=t-7.197
   wheel.visible=u<0
   spoke.visible=!wheel.visible
   if(u<0||!pivot){
     const pose=basis(wheel)
     pose.q.multiply(turn(0,-PI/2,0))
     pivot=pose
   }
   if(u<0)return
   once('axle',()=>{
     cast.fx.flare('slam',pivot.p,axis(marks.where.yaw),1.77)
     fx.burst('axle',7.197,pivot.p,axis(marks.where.yaw),'teak',1.551,97)
   })
   const r=clamp(u/4.107),progress=1-(1-r)**1.394
   const y=4*r*(1-r)*1.73
   const track=pivot.p.clone().lerp(ground,progress)
   const road=soil(track.x,track.z)
   const roll=smooth(r,.526,1)
   const bounces=abs(sin(3.451*r*PI))*.529*(1-r)
   track.y=max(track.y,road+.744)+bounces
   track.y=mix(track.y,road+.169,roll)
   const travel=ground.clone().sub(pivot.p)
   const yaw=Math.atan2(travel.x,travel.z)
   track.addScaledVector(axis(yaw-PI/2),2.587*sin(PI*progress))
   const upright=turn(0,yaw+PI/2,-9.734*u)
   const q=pivot.q.clone().slerp(upright,smooth(u,0,.098))
   q.slerp(wheelRest,roll)
   place(spoke,track,q)
   marks.wheel.copy(track)
   if(u<3.6&&bounces<.146)once('roll'+floor(u*6),()=>cast.fx.flare('step',terrain(soil,track),axis(yaw),1.215))
 }
 function scramble(s){
   const t=s.age
   if(t<5.528)return
   const w=t-5.57
   const hand=b.angle(b.left.c)
   if(w<=0){kit.settle(s.time);return}
   marks.joint=bow.root.localToWorld(vec(.012,.152,-.034))
   const leap=s.taken.leap
   const gather=leap?max(0,t-leap.age):0
   const fail=leap&&!leap.good
   const brace=smooth(t,6.81,7.659)
   const tumble=ease(t,6.905,7.395,7.89,8.513)
   const fall=t-10.587
   const flight=leap?clamp((gather-.235)/(10.587-leap.age-.235)):0
   const launchTime=smooth(gather,0,.235)
   const kick=sin(flight*PI)
   const hit=bump(w-.129,.225)
   const pull=ease(t,5.577,5.826,6.128,6.72)
   const braceFrame=clamp(28+(t-6.699)*36.31,5,72)
   const reach=ease(t,6.37,6.978,7.751,8.571)
   const spin=smooth(flight,.093,.882)
   if(!flight||!launch)launch=basis(hero)
   if(flight){
     const p=launch.p.clone().lerp(land,flight*(1.27-.27*flight))
     p.y+=(fail?.394:.941)*4*flight*(1-flight)
     const lean=turn(kick*(fail?-.374:.247),-.47*kick,(fail?-.598:.178)*kick)
     const q=launch.q.clone().slerp(qLand,spin).multiply(lean)
     place(hero,p,q)
   }
   b.frame()
   if(!flight||flight<.32){
     const load=1-smooth(flight,.001,.319)
     const amount=load*smooth(w,0,.247)
     const strain=reach*.514*load
     const start=b.at(b.pelvis),l=b.angle(b.lead.c),r=b.angle(b.rear.c)
     const cut=hit*smooth(w,0,.08)*load
     if(cut)platform('miss',clamp(w*32+8,0,44),.252*cut,baseMask)
     if(strain)platform('swerve',braceFrame,strain,baseMask)
     const y=.848-.119*hit-.149*tumble-.196*brace+.248*launchTime
     const coil=vec(.044-.124*tumble+.081*reach,y,-.091*pull+.047*reach+.122*launchTime)
     coil.lerp(start,1-amount)
     b.hip(coil.x,coil.y,coil.z)
     const recoil=load*smooth(w,0,.131)
     b.turn(b.low,(-.103*hit+.19*pull+.129*reach)*recoil,(-.35*reach-.34*pull)*load,-.169*tumble)
     b.turn(b.mid,(-.167*hit+.214*pull+.216*reach)*recoil,(-.32*reach-.316*pull)*load,(-.093*hit-.121*tumble)*recoil)
     b.rear.to(vec(-.23,.092,-.191-.071*pull),vec(-1,0,.5),amount,r)
     b.lead.to(vec(.239,.092,.253+.071*reach),vec(1,0,.75),amount,l)
     b.face(-.582*reach-.231*brace+.163*hit+.216*pull,.077*pull-.103*hit+.067*reach+.268*brace,.951*amount)
     const catchRail=vec(-.559,1.172+.238*hit-.294*brace,.087-.437*hit+.603*reach)
     const reachDriver=vec(.396,1.064-.207*pull-.264*tumble,.514-.347*tumble)
     kit.place(0,catchRail,vec(.217,1,.241),vec(-.073,-.258,1),vec(-1,-.78,-.31),amount)
     kit.place(1,reachDriver,vec(.227,1,.076),vec(.313,.124,1),vec(1,-.72,-.233),amount)
     if(w<.259){
       bow.root.position.copy(kit.grip(1))
       bow.root.quaternion.premultiply(b.angle(b.left.c).multiply(hand.invert()))
     }
     kit.open('Left',.254*amount)
     kit.open('Right',.53*amount)
   }
   if(flight){
     const u=smooth(flight,0,.301)
     if(fall<-.235){
       if(fail)kit.take(122,6+flight*11,.435*kick,baseMask)
       kit.take(323,flight*39,u,null,true)
       const tuck=1-smooth(fall,-.516,-.235)
       b.turn(b.mid,.091*kick*tuck,-.281*kick*tuck,-.117*kick*tuck)
       b.turn(b.low,.076*kick*tuck,.423*kick*tuck,.136*kick*tuck)
       b.face(.133*kick,-.268+.144*spin,.728*u*tuck)
       const l=b.at(b.lead.c),r=b.at(b.rear.c)
       b.lead.to(l.add(vec(0,.356*kick,.224*kick).multiplyScalar(tuck)),vec(.447,0,1),u*tuck,b.angle(b.lead.c))
       b.rear.to(r.add(vec(0,.391*kick,-.139*kick).multiplyScalar(tuck)),vec(-.626,0,1),u*tuck,b.angle(b.rear.c))
       kit.open('Right',.842*u);kit.open('Left',.891*u)
     }
     if(fall>=-.235){
       // Ease into the compression before the soles strike the earth.
       // The first three landing samples cover over a metre of vertical travel.
       const frame=fall<.108?(fall+.235)*9.427:fall<.403?3.233+(fall-.108)*30.02:fall<1.032?12.09+(fall-.403)*11.917:
         min(50,19.583+(fall-1.032)*32.268)
       kit.take(325,frame,1,null,true)
       kit.open('Left',.894*(1-smooth(fall,-.235,.137)))
       kit.open('Right',.836*(1-smooth(fall,-.235,.123)))
       const stagger=fail?ease(fall,.016,.196,.612,1.088):0
       if(stagger){
         b.turn(b.low,.174*stagger,.038*stagger,-.183*stagger)
         b.turn(b.back,.124*stagger,.055*stagger,-.126*stagger)
       }
       b.face(.071*sin(t*2.63),-.397+.307*smooth(fall,.357,1.569),.723*smooth(fall,.239,1.375))
     }
   }
   weapons.update(t,s.time)
   if(t>=9.007)cast.target=hero.localToWorld(vec(0,.239+1.313*smooth(fall,.596,1.382),1.14+6.432*smooth(fall,.122,1.637)))
   else if(t>=6.073&&t<7.925)cast.target=marks.driver.clone()
   else if(w>0&&t<6.073)cast.target=at(handle)
   hero.userData.technique=player.blade.visible?'sword and shield':'disarmed'
   hero.userData.performance=flight===0?'brace':flight<1?'leap':'land'
 }
 function pose(s){
   if(s.age<5.528)return
   scramble(s)
 }
 function update(s){
   const t=s.age
   splinter(s);boltStorm(s);axle(s);sever(s)
   marks.head.copy(cast.face())
   if(t<10.973)marks.sword.copy(at(weapons.gear[0]))
   else marks.sword.copy(at(player.blade))
   if(t<11.278)marks.shield.copy(at(weapons.gear[1]))
   else marks.shield.copy(player.disc())
   if(t>10.69)once('dust',()=>{
     for(let i=0;i<4;i++){
       const d=axis(i*1.571-.34)
       cast.fx.flare('slam',land.clone().addScaledVector(d,.177),d,.794+i*.149)
     }
   })
   if(t>=10.97&&t<=11.674)cast.fx.stars.glint(marks.sword,.331*ease(t,10.97,11.052,11.246,11.654),false,s.time)
 }
 reset()
 return {position,before,pose,update,outside,reset,spoke,marks,group,weapons,ground,
   get path(){return path},get launch(){return launch}}
}
