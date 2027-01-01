import {yieldTask} from '../akasha/loading.mjs'
import {battleWear} from './wounds.mjs'
import {spearRack} from './spears.mjs'
import {strikingAge} from './rebound.mjs'
import {nearing} from './muster.mjs'
import {footingOnGear} from './support.mjs'
import {pairedStroke} from './close-in.mjs'
import * as T from 'three'
import {nativeFighter} from '../boss-hero.mjs'
import {travelling,gait} from '../native-rig/watch.mjs'
import {parryFrame} from '../native-rig/sword-forms.mjs'
import {talwar} from '../native-rig/talwar.mjs'
import {fitGuard} from '../native-rig/guards.mjs'
import {footing} from '../akasha/plant.mjs'
import {prepareFall} from '../akasha/collapse.mjs'
import {clearanceHeads} from '../akasha/pole.mjs'
import {playerBody,handles,turn} from './hold.mjs'
import {dhanush,gada,chakra} from './weapons.mjs'
import {troupe} from './perform.mjs'
import {mounted,since} from './mounted.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {mountedPose} from './bow-cover.mjs'
import {opponent} from './opponents.mjs'
import {contactModel} from './contacts.mjs'
import {crossedMaces} from './clasp.mjs'
import {fallenFile} from './fallen-file.mjs'
import {heavyGrip,loadProfile,groundContact} from './heavy.mjs'
import {road,arrowTime,futureCart} from './ride.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {clamp,mix,smooth,bearing} from './math.mjs'
import {evadePose,fallFrame} from '../boss-strides.mjs'

const {sin,cos,max,min,PI,atan2,abs,hypot}=Math
const position=o=>o.getWorldPosition(vec())
const PI2=PI*2
export async function company(world){
 const {stage,scene,cars,prince,soil,camera}=world
 const support=footingOnGear(world),feet=support.sole
 const {fight,nativeHero:actor,root}=stage
 prince.driver.root.position.set(.351,.758,-.523)
 for(const c of cars)c.driver.root.position.set(.348,.754,-.482)
 const {unit,foes}=fight
 const player=nativeFighter(actor,soil)
 player.reset()
 const body=playerBody(actor),kit=handles(body)
 const hand=unit[0].group.getObjectByName('Forged pike')
 const material=hand.material
 await yieldTask()
 const bow=dhanush(player.root,material),wheel=chakra(player.root,prince),mace=gada(player.root,material)
 const sword=talwar(actor,player,body)
 const rider=mounted(kit,player,bow)
 const leverage={wheel:heavyGrip(kit,wheel,true),mace:heavyGrip(kit,mace)}
 const hero=player.root
 const guards=[]
 for(const f of unit){await yieldTask();guards.push(fitGuard(f,support.actor,feet))}
 const clearances=new Map()
 function spearClearance(men){
   let mask=0,poles=false
   for(const p of men){
     if(!p.hp)continue
     if(p.weapon==='spear')poles=true
     mask|=1<<p.i
   }
   if(!poles)return
   if(!clearances.has(mask))clearances.set(mask,clearanceHeads(actor,unit.filter((_,i)=>mask&(1<<i))))
   return clearances.get(mask)()
 }
 const rivals=[],falls=[],boots=[]
 for(const [i,f] of unit.entries()){
   await yieldTask()
   rivals.push(opponent(f,player.blade,material,support.actor,i,feet))
   falls.push(await prepareFall(f,feet))
 }
 for(const o of [actor,...unit]){
   await yieldTask()
   boots.push(footing(o.model,support.pads(o.group??o.root)))
 }
 await yieldTask()
 const archers=[foes[3],foes[2]]
 const elephants=foes.slice(4)
 const head=body.head
 const face=()=>position(head)
 const chest=()=>position(body.back)
 let id='',at=-1,sceneStart=0
 const view={player,body,kit,hero,face,chest,bow,wheel,mace,sword,leverage,guards,unit,archers,elephants,
   material,actor,foes,world,rivals,reset,pose,look,support,feet:boots,falls,sample}
 view.wear=battleWear(actor,body,material)
 const rack=view.rack=spearRack(view,hand)
 const contacts=view.contacts=contactModel(view)
 view.clasp=crossedMaces(view)
 const fallen=view.fallen=fallenFile(world)
 const performers=view.performers=troupe(view)
 world.afterPose=s=>{view.raid?.after?.(s);performers.update(s)}
 let sampled=-1,fitted=-1,lastAction=null,footFrame=0
 const settled=unit.map(()=>null),using=unit.map(()=>null)
 const viewArea=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere()
 function inView(p){
   // Leave a margin for the next camera turn and for a long weapon.
   bounds.center.set(p.x,soil(p.x,p.z)+.91,p.z)
   bounds.radius=2.17*p.scale
   return viewArea.intersectsSphere(bounds)
 }
 const standing=[hero,...unit.map(o=>o.group)]
 scene.userData.combatants=standing
 function rewind(all=false){
   // Rendering plants the boots and fits fallen bodies to the surface.
   // Restore each edited joint once before its next world-space sample.
   if(all)settled.fill(null)
   boots[0]?.reset()
   for(let i=0;i<unit.length;i++){
     if(settled[i]&&settled[i].revision===(feet.revision?.()??0))continue
     settled[i]=null
     unit[i].group.userData.sleeping=false
     boots[i+1]?.reset()
     falls[i].reset()
   }
   fitted=-1
 }
 function reset(){
   rewind(true)
   deferred=0;id='';at=sampled=-1;contacts.reset()
   player.reset();kit.clear()
   fallen.reset()
   fight.effects.reset();view.fx?.reset();view.raid?.reset()
   leverage.mace.reset();leverage.wheel.reset()
   for(const g of guards)g.reset()
   for(const o of rivals)o.reset()
   for(const o of unit){o.group.userData.sleeping=false;o.cloth(-1);o.gear.setBoss(true);o.gear.setBroken(false)}
 }
 function when(s){
   support.update(s)
   if(id===s.id && s.time>=at)return
   rewind(true)
   id=s.id;sceneStart=s.time-s.age
   sampled=-1;contacts.reset();using.fill(null)
   for(const o of rivals)o.reset()
   for(const g of guards)g.reset()
   for(const o of unit){o.group.userData.sleeping=false;o.cloth(-1);o.gear.setBoss(true);o.gear.setBroken(false)}
   for(const o of foes)o.gear.setBoss(false)
 }
 function drawArcher(o,c,r,s,travel,yaw){
   c.cart.visible=true
   const a=r.pose??road(s.meters+r.ahead,r.offset)
   c.drive(s.time+r.i*.37,travel,a.x,a.z,a.yaw,.1)
   const fallen=r.fallen?s.time-r.fallen:-1
   const group=o.group
   group.visible=true
   group.scale.setScalar(r.style==='prince'?1.08:1.01)
   const royal=s.id==='prince'&&r.i===1
   const rise=!royal&&fallen>0?smooth(fallen,.078,.663):0
   group.position.copy(c.cart.localToWorld(vec(-.173,.775-1.22*rise,.273+1.077*rise)))
   const aim=hero.position.clone().add(vec(0,1.38,0))
   sight(o,aim,-.27*rise)
   const pose=archeryPose(o,s,aim,{...mountedPose(s,r),fallen:royal?-1:fallen})
   r.socket=pose.heart
   r.crown=pose.head
 }
 // Lead the bow by the relative movement between decks and by the
 // drop over the flight. The head and bow turn with the committed shot.
 function sightLine(s,mark,r,place){
   const a=s.action
   const charged=a?.id==='pierce'||s.challenge?.pull
   const line=charged&&r?.crown?r.crown.clone():mark.clone()
   let arc=0
   if(s.scene.kind==='ride'&&r?.pose){
     const flight=arrowTime(r,charged)
     const stop=futureCart(s,r,flight)
     const vx=sin(place.yaw)*s.speed,vz=cos(place.yaw)*s.speed
     line.x+=stop.x-r.pose.x-vx*flight
     line.z+=stop.z-r.pose.z-vz*flight
     arc=4.905*flight*flight+.052
   }
   const point=hero.worldToLocal(line)
   const aim=clamp(atan2(point.x+(arc?.139:0),point.z),-.972,.972)
   const pitch=atan2(point.y-1.576+arc,hypot(point.x,point.z))
   return {aim,pitch}
 }
 function sampleRelease(s,e,place){
   const stamp=e.release
   const other=road(stamp.meters,stamp.lane)
   const angle=other.yaw-place.yaw+.043*(stamp.lean-s.lean)
   const track=(p,now,then,yaw=then.yaw-now.yaw)=>{
     const u=vec(now.x,soil(now.x,now.z),now.z)
     const v=vec(then.x,soil(then.x,then.z),then.z)
     return p.clone().sub(u).applyAxisAngle(vec(0,1,0),yaw).add(v)
   }
   // Reconstruct both decks at release without posing either crew.
   const data={...s,...stamp},target=stamp.target
   const r=s.riders[target?.i??e.i]
   const mark=target&&r?.socket?{...target,
     crown:track(r.crown,r.pose,target.pose),socket:track(r.socket,r.pose,target.pose)}:r
   const home=hero.quaternion.clone(),origin=hero.position.clone()
   hero.position.copy(track(origin,place,other,angle))
   hero.quaternion.premultiply(turn(0,angle,0))
   const {aim,pitch}=sightLine(data,mark?.socket??view.target,mark,other)
   hero.quaternion.multiply(turn(0,aim,0))
   rider.pose(data,{y:pitch})
   stamp.tip=bow.worldTip()
   hero.position.copy(origin)
   hero.quaternion.copy(home)
 }
 function ride(s,events){
   const title=s.mode==='title',t=title?s.elapsed:s.time
   const wreck=s.id==='wreck'
   const crash=wreck?smooth(s.age,7.09,8.98):0
   const place=wreck&&view.raid?.wreck?view.raid.wreck.position(s):road(title?0:s.meters,s.lane)
   const d=place.meters??(title?0:s.meters)
   const theta=place.yaw+.043*(s.lean||0)
   view.road=place
   prince.cart.visible=true
   const duck=s.scene.kind==='ride'?.822+.178*smooth(s.aim,.154,.579):
     s.id==='charge'?smooth(s.age,1.48,2.85):s.id==='wreck'?1-smooth(s.age,5.8,7.18):
     s.id==='boarding'?.69+.33*smooth(s.age,.59,1.42):title?0:.87
   prince.drive(t,d,place.x,place.z,theta,s.lean||0,crash,0,duck)
   hero.position.copy(prince.cart.localToWorld(vec(-.384,.813-.417*crash,.296)))
   hero.quaternion.copy(prince.cart.quaternion).multiply(turn(0,PI,0))
   hero.visible=true
   for(const r of s.riders){
     if(r.mount||!r.active&&!r.approach||r.fallen&&s.time-r.fallen>1.52||s.scene.kind!=='ride')continue
     drawArcher(archers[r.i],cars[r.i],r,s,d+r.ahead)
   }
   const sceneTarget=view.raid?.before(s)
   const onRoad=s.scene.kind==='ride'
   const a=s.action
   const selected=a?.target?.hp&&(!a.released||t-s.shotAt<.071)?a.target:s.rider
   view.target=sceneTarget??selected?.socket?.clone()??hero.localToWorld(vec(0,1.5,9.5))
   if(onRoad)for(const e of events)if(e.type==='loose'&&e.id===s.id&&e.release&&!e.release.tip&&t-e.time>1e-6)
     sampleRelease(s,e,place)
   const {aim,pitch:incline}=sightLine(s,view.target,selected,place)
   const settle=a?.released?1-smooth(t-s.shotAt,.075,.291):1
   const turnIn=s.challenge?.pull?smooth(s.challenge.age,2.986,3.069):0
   const bodyAim=onRoad?mix(-s.aim-.043*s.lean,aim,max(turnIn,a?.hit?smooth(t-a.start,0,min(.114,a.hit-.034))*settle:0)):aim
   if(s.id==='boarding')view.raid?.board.prepare(s)
   else hero.quaternion.multiply(turn(0,bodyAim,0))
   view.motion=rider.pose(s,{y:incline},wreck?view.raid?.wreck?.pose:null)
   if(s.mode==='loss')hero.rotation.x-=smooth(s.over,0,.81)*1.2
   view.forward=hero.getWorldDirection(vec())
 }
 function soldier(s,p,exposed,clear,aim){
   const i=p.i,o=guards[i],f=unit[i],r=rivals[i],t=s.time
   if(using[i]!==p){
     if(using[i]){
       boots[i+1]?.reset();falls[i].reset();settled[i]=null;f.group.userData.sleeping=false
       r.reset();o.reset();f.cloth(-1);f.gear.setBoss(true);f.gear.setBroken(false)
     }
     using[i]=p
   }
   o.group.visible=true
   if(settled[i])return
   o.group.scale.setScalar(p.scale)
   o.gear.setBroken(p.broken)
   f.expression={time:t,age:t-p.at,clip:p.clip,dead:!p.hp,wind:p.wind}
   const dodge=s.action?.id==='dodge'&&t-p.at>p.wind-.206
   const target=dodge?null:s.action?.id==='guard'&&!p.red?aim:exposed
   if(r.pose(p,t,target)){
     o.trace()
     o.points[8].copy(r.tip())
   }else{
     o.sample(p,t,target,clear)
     if(p.pair&&p.hp){r.pikeRecoil(p,t);o.trace()}
   }
 }
 // At 120 Hz contact samples only need live threats. A guard already
 // falling has left the hit test. Keep his launch and initial blend,
 // then evaluate the same animation once at the displayed time.
 let deferred=0,fallAim,fallClear,fallTarget
 function onFoot(s,contactOnly=false){
   const h=s.hero,t=s.time
   const a=s.action
   const age=a?t-a.start:0
   hero.position.set(h.x,support.actor(h.x,h.z)-.022,h.z)
   hero.rotation.set(0,h.yaw,0)
   const blade=s.weapon==='sword'
   const apply=(clip,frame,blend=.114,k={})=>{
     const key=clip+'-'+(a?.serial??0)
     if(blade)sword.carry(clip,frame,key,t,blend,k)
     else player.apply(clip,frame,key,t,blend,clip==='1199'||k.drift!=null?()=>{
       body.frame()
       gait(body,clip,frame,k.drift)
     }:null)
   }
   if(s.mode==='loss')player.apply('0200',fallFrame(s.over),'loss',t,.089)
   else if(a?.stroke && age<a.run)apply('1199',age*55,.074)
   else if(a?.form?.gada&&a.stroke)apply('0569',t*30%200,.09)
   else if(a?.stroke&&blade){
     const active=pairedStroke(a,t)
     sword.strike(active,strikingAge(a,t),min(.088,(active.hit-active.run)*.422),t)
   }else if(a?.id==='guard'&&blade){
     const impact=t-(a.received??-5)
     const guard={guard:true,cover:a.cover,incoming:a.incoming,blade:a.blade&&(impact<.253||age<.314),parry:!!a.deflected,impact,
       walk:h.walk==null?null:h.walk-h.yaw,travel:h.travel}
     // A low jab reaches the belt before the high shield can meet it.
     // Catch that edge in the low brace and lift it out of line on contact.
     const low=a.incoming==='sword'&&a.cover==='jab'
     if(a.lift!=null&&(!low||a.deflected)&&(a.received==null||impact<.392)&&age<a.lift+.416){
       const frame=low?impact*30:parryFrame(age,a.lift,a.deflected)
       player.apply('0053',frame,'lift-'+a.serial,t,min(.072,a.lift*.76))
     }else if(impact<.253)apply(a.deflected?'0053':'0056',a.deflected?3.51+impact*9.8:impact*26,.048,guard)
     else apply('0052',age*30%200,.105,{...guard,impact:10})
   }else if(a?.id==='dodge'){
     const {clip,frame,drift}=evadePose(a,age);apply(clip,frame,.071,{drift})
   }else if(a?.id==='hurt')apply('0136',age*(blade?30:43),.068)
   else if(h.walk!=null&&a?.id!=='guard'){
     const {clip,frame,drift}=travelling(h)
     apply(clip,frame,.114,{drift})
   }else apply('0569',t*30%200)
   const heavy=leverage[s.weapon]
   if(a?.id==='spear')rack.pose(a,age)
   else if(heavy){
     const profile=loadProfile(s)
     if(profile.move==='burst'&&s.weapon==='mace'){
       // Local head position at the bottom of the swing. Meet the
       // terrain under the head, even when the rear heel is downhill.
       const x=h.x+groundContact.x*cos(h.yaw)+groundContact.z*sin(h.yaw)
       const z=h.z-groundContact.x*sin(h.yaw)+groundContact.z*cos(h.yaw)
       profile.ground=clamp(soil(x,z)-hero.position.y-.022,-.116,.193)
     }
     heavy.sample(profile)
   }
   const aim=s.weapon==='wheel'?wheel.localToWorld(vec(0,0,.141)):
     s.weapon==='mace'?mace.localToWorld(vec(0,.19,0)):player.disc()
   const exposed=chest(),clear=spearClearance(s.men)
   deferred=0
   for(const p of s.men){
     if(contactOnly&&!p.hp&&p!==s.foe&&p.clip==='Fall'&&t-p.at>.24){
       deferred|=1<<p.i
       fallAim=aim;fallClear=clear;fallTarget=exposed
     }else soldier(s,p,exposed,clear,aim)
   }
   contacts.record(s)
   view.fx?.sample(s)
   sampled=t;lastAction=a
   const foe=s.foe
   view.target=foe?.cart?vec(foe.x,1.47,foe.z):foe?guards[foe.i].points[0]:hero.localToWorld(vec(0,1.45,4))
 }
 // Always sample both sides at 120 Hz for the entire weapon sweep,
 // including a lead-in for the previous tip position and the ribbon.
 // Between exchanges the clip player can seek directly to the next frame.
 function precise(s){
   const a=s.action,t=s.time
   if(id!==s.id||t<sampled||t-sampled>=1/30-1e-7||a!==lastAction)return true
   if(a?.id==='spear'||s.spears.some(p=>p.flight&&!p.flight.landed))return true
   if(a?.stroke){
     if(a.id==='burst'&&t-a.start>=a.run)return true
     if(a.run&&t-a.start>=a.run&&sampled-a.start<a.run)return true
     if(a.pair&&t>=a.pair.at-.173&&t<a.pair.swap+.08)return true
     const dt=(t-a.start-a.hit)*a.stroke.speed
     const lead=s.weapon==='sword'?.103:s.weapon==='wheel'?.224:.194
     if(dt>=-lead&&dt<=.174)return true
   }
   for(const p of s.men){
     if(p.at>=sampled||p.attack&&p.attack.at-t<=.132)return true
   }
   for(const event of s.hazards)if(!event.done&&event.at-t<=.066)return true
   return false
 }
 function sample(s){
   if(!precise(s))return
   if(fitted>=0)rewind()
   when(s)
   at=s.time
   onFoot(s,true)
 }
 function finishFoot(s){
   const same=fitted===s.time
   footFrame++
   const camPos=camera.position
   viewArea.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   for(const p of s.men){
     const f=unit[p.i]
     if(deferred&(1<<p.i))soldier(s,p,fallTarget,fallClear,fallAim)
     f.group.visible=true
     const late=!p.hp&&!s.scene.final&&s.time-p.at>=1.362
     if(settled[p.i]||!late&&s.age>.21&&!inView(p))continue
     if(!same){
       if(!p.hp&&s.time>p.at)falls[p.i].fit()
       boots[p.i+1]?.fit()
     }
     const dx=p.x-camPos.x,dz=p.z-camPos.z
     const farNonFocus=p.hp>0&&p!==s.foe&&dx*dx+dz*dz>25
     if(!farNonFocus||((footFrame+p.i)&1)===0)f.cloth(s.elapsed,feet)
     // The next cut clears the field. Only a guard giving up his rig
     // to a reinforcement needs a second, frozen copy in this battle.
     if(late&&(s.id!=='kalikeya'||s.relief.some(q=>q.i===p.i)))fallen.record(p,f.group)
     if(!p.hp&&s.time-p.at>2.75&&p.push<.02){
       settled[p.i]={revision:feet.revision?.()??0}
       f.group.userData.sleeping=true
     }
   }
   deferred=0
   if(!same)boots[0]?.fit()
   fitted=s.time
 }
 function pose(s,dt,events=[]){
   when(s)
   view.wear.update(s)
   if(fitted!==s.time||s.mode!=='play'||s.scene.kind!=='fight')rewind()
   at=s.time
   for(const o of [...foes,...unit])o.group.visible=false
   for(const car of cars)car.cart.visible=false
   prince.cart.visible=false
   if(stage.hero)stage.hero.root.visible=false
   hero.visible=true
   player.blade.visible=player.shield.visible=s.weapon==='sword'
   bow.root.visible=s.weapon==='bow'
   if(s.action?.id==='spear')player.blade.visible=false
   wheel.visible=s.weapon==='wheel';mace.visible=s.weapon==='mace'
   if(s.action?.id==='spear')mace.visible=false
   if(s.mounted)ride(s,events)
   else {
     view.raid?.before(s)
     if(s.clinch){
       view.clasp.pose(s)
       boots[0]?.fit();boots[s.foe.i+1]?.fit()
       unit[s.foe.i].cloth(s.elapsed,feet)
       return
     }
     if(view.raid&&(s.id==='fall')){
       view.raid.last.motion(s)
       boots[0]?.fit()
       return
     }
     if(view.raid&&(s.id==='disarm'||s.id==='splinter'))view.raid.loss.motion(s)
     else if(sampled!==s.time||s.mode==='loss')onFoot(s)
     finishFoot(s)
   }
   rack.show(s)
   if(s.scene.kind==='scene'){
     const men=nearing(s)
     if(!men)return
     const center=chest(),clear=spearClearance(men)
     for(const p of men){
       soldier(s,p,center,clear)
       boots[p.i+1]?.fit()
       unit[p.i].cloth(s.elapsed,feet)
     }
   }
 }
 function look(s){
   // The lens has now moved to this frame's position.
   fallen.update(s)
   if(s.spears?.length)rack.clearSight(s,camera)
   const a=s.action
   const effort=a?.hit?1-smooth(abs(s.time-a.start-a.hit),.036,.32):s.bow*.43
   const impact=s.impact?s.impact.power*(1-smooth(s.elapsed-s.impact.at,.043,.254)):0
   let aim=view.target
   if(s.mode==='title'||s.id==='charge'&&s.age<1.5)aim=hero.localToWorld(vec(1.45,1.43,4.81))
   const onCart=(s.mounted&&s.id!=='title')||s.scene.kind==='scene'
   const head=onCart?body.head.quaternion.clone():null
   actor.features.update(s.elapsed,camera,{aim,heavy:!!a?.heavy,effort,
     pain:1-smooth(s.time-s.hurtAt,.136,.514),impact})
   if(onCart){
     // Cart translation is faster than the ground gaze filter. Track in
     // deck space, after the neck has taken the turn in the body pose.
     body.head.quaternion.copy(head)
     if(aim?.isVector3)performers.hero.watch(aim)
   }
   view.fx?.render(s)
 }
 return view
}
