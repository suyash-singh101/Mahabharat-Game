import {footSpeed} from '../combat-controls.mjs'
import * as T from 'three'
import {duelLens} from '../akasha/duel-lens.mjs'
import {clearanceHeads} from '../akasha/pole.mjs'
import {fitting} from '../akasha/fitting.mjs'
import {driver} from './driver.mjs'
import {cameraHeading,movementYaw} from '../movement.mjs'
import {keepOnField,openFieldRadius} from '../journey/arena.mjs'
import {chooseStroke,attackEffort,commitEffort,strokes as duelStrokes} from '../boss-moves.mjs'
import {backFoot,commit,retreatStep,swings} from '../boss-strides.mjs'
import {fitGuard} from './guards.mjs'
import {shieldPieces} from '../boss-splinters.mjs'

const {abs,atan2,cos,sin,min,max,exp,hypot,PI}=Math
const {smoothstep,clamp}=T.MathUtils
const v=(...a)=>new T.Vector3(...a)
const step=1/120
const dir=a=>v(sin(a),0,cos(a))
const angle=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const wrap=a=>atan2(sin(a),cos(a))
const turn=(a,b,rate)=>a+clamp(wrap(b-a),-rate,rate)
const slide=(p,yaw,d)=>{p.x+=sin(yaw)*d;p.z+=cos(yaw)*d}
// The overhead attacks use their native 30 Hz wind-ups as the baseline.
const windup=id=>(swings[id][2]-swings[id][1])/30
const baseStrokes={
 ...duelStrokes,
 cleave:{...duelStrokes.cleave,hit:windup('cleave'),link:.725,end:1.08,buffer:.18},
 crush:{...duelStrokes.crush,hit:windup('crush'),link:.93,end:.93}
}
// Scale the swing before commit adds any running approach. Keep the first
// valid queue time so an early second tap survives the longer wind-up.
const attackSpeed=.75
const strokes=Object.fromEntries(Object.entries(baseStrokes).map(([id,m])=>{
 const speed=id==='burst'||id==='finish'?1:attackSpeed
 const hit=m.hit/speed
 return [id,{...m,speed,hit,link:m.link/speed,end:m.end/speed,buffer:(m.buffer??.145)+hit-m.hit}]
}))
export {strokes as vanguardStrokes}
const corpseSleepAge=2.75,corpseDespawnStart=4.6,corpseDespawnDuration=1.65
// The spear line uses its own health scale and allows several targets per pass.
const power={cut:34,return:34,thrust:46,low:48,rise:60,ram:72,pursue:44,crush:80,
 cleave:72,riposte:61,punish:75,flank:58,dash:40,burst:92,finish:150}
export const company={name:'The Vanguard',title:'Ring I   /   The spear line',opening:'Chain J and L. Tap K at the flash to parry and strike back.',life:348,guard:3,phase:'Last stand'}

// One combat clock for inputs, action curves and collision. Impacts pause the
// simulation but let dust, shield fragments, sound and the camera keep moving.
export function createVanguard({scene,root,hero,player,unit,soil,fx,floor=soil,feet}){
 const rig=driver(hero,player),guards=unit.map(o=>fitGuard(o,soil,floor)),pieces=shieldPieces(root,unit[2],floor)
 const spirit=hero.root,fit=fitting(hero,rig,feet)
 const sentries=clearanceHeads(hero,unit)
 const lens=duelLens(),haft=v()
 const shieldSweep=[rig.disc],lastShield=[v()]
 const last=rig.blade.map(()=>v())
 const marks=guards.map(({group})=>{
  group.visible=false
  const m=new T.Mesh(new T.PlaneGeometry(.7,.7),new T.ShaderMaterial({
   transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
   uniforms:{red:{value:0}},vertexShader:'varying vec2 t;void main(){t=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 t;uniform float red;void main(){vec2 a=abs(t);float r=dot(t,t);float k=exp(-22.*r)+.48*exp(-abs(t.x)*52.-r*3.)+.7*exp(-abs(t.y)*77.-r*2.);k+=red*.87*exp(-abs(a.x+a.y-.57)*39.);gl_FragColor=vec4(mix(vec3(4.,1.64,.28),vec3(4.5,.075,.018),red),k);}'
  }));m.name='Vanguard • spear glint';m.visible=false;m.renderOrder=40;root.add(m);return m
 })
 let s,h,men,events,particles,pressed,queued,carry,nextAttack,lastSpend,count,parry,trail,kick,kickAt,history
 let pendingImpact=null,previous=null,serial=0,viewYaw
 const emit=(type,data={})=>events.push({type,at:s.elapsed,...data})
 const flare=(kind,point,yaw,power=1,hit)=>particles.push({kind,time:s.elapsed,point:point.clone(),direction:dir(yaw),power,hit})
 const cue=(text,t=.53)=>{s.cue=text;s.cueUntil=s.time+t}
 function shock(amount,pause){
  kickAt=s.elapsed;kick=amount;s.freeze=max(s.freeze,pause)
 }
 // Damage belongs to the target. Hitstop belongs to the pass of the blade.
 // Let the next 120 Hz sample land before stopping so adjacent contacts
 // share the strongest impulse, even across a display frame boundary.
 function strikeImpact(action,fallen,heavy){
  const amount=fallen?1.27:heavy?1:.68,pause=fallen?.115:heavy?.093:.058
  if(!action.hitStopped){
   action.hitStopped=true
   pendingImpact={at:s.time,amount,pause}
  }else if(pendingImpact){
   pendingImpact.amount=max(pendingImpact.amount,amount)
   pendingImpact.pause=max(pendingImpact.pause,pause)
  }
 }
 function poseGuard(p,key){
  p.clip=key;p.at=s.time
  if(key!=='Guard')p.speed=0
 }
 function reset(){
  fit.reset();player.reset();spirit.visible=true;previous=null;serial=0
  fx.reset();pieces.reset()
  pressed=new Set();queued=null;carry=0;nextAttack=.92;lastSpend=-2;count=0;parry=-1;trail=null;lens.reset();kickAt=-2;kick=0
  particles=[];events=[];history=[];pendingImpact=null
  h={x:-2.12,z:.4,yaw:PI/2,vx:0,vz:0,travel:0,foot:.31}
  men=[[-.655,.32,88,1.05],[.92,-1.25,104,1.125],[2.36,-.29,156,1.16]].map(([x,z,hp,scale],i)=>({
   i,x,z,hp,scale,clip:'Guard',yaw:angle({x,z},h),at:0,speed:0,travel:0,dx:0,dz:0,push:0,pushYaw:0,broken:false,wind:0,
   deadAt:-1,sleeping:false,despawned:false,sinkDust:0
  }))
  s={index:3,boss:company,state:'ready',time:0,elapsed:0,ended:0,hp:100,life:company.life,guard:3,stamina:100,charge:0,
    best:0,chain:0,lastHit:-4,defended:0,evaded:0,total:0,action:null,intent:null,reply:null,cue:'',cueUntil:0,phase:1,
    freeze:0,regroupUntil:0,hero:h,foe:men[0],locked:false,get canFinish(){return this.state==='fighting'&&this.foe.hp>0&&this.foe.hp<=34&&dist(h,this.foe)<2.04&&!this.intent}}
  guards.forEach((o,i)=>{
   o.reset();o.group.visible=true;o.group.scale.setScalar(men[i].scale);o.gear.setBoss(true);o.gear.setBroken(false)
   o.group.userData.sleeping=false;o.group.userData.despawned=false;o.group.userData.sinkY=0;o.group.userData.sunkFinal=false
   o.sample(men[i],0)
  })
  rig.play(2,true,0);syncHero();rig.trace()
  fit.prepare(unit)
  last.forEach((p,i)=>p.copy(rig.blade[i]));lastShield[0].copy(rig.disc)
  scene.userData.combatants=[spirit,...guards.map(o=>o.group)]
 }
 function start(){if(s.state==='ready'){s.time=0;s.state='fighting';emit('start')}}
 function clearInput(){pressed.clear();queued=null}
 function nearest(){
  let best=Infinity,result
  for(const p of men)if(p.hp>0){
   const score=dist(h,p)+.42*abs(wrap(h.yaw-angle(h,p)))-(p===s.foe?.36:0)
   if(score<best){best=score;result=p}
  }
  return result??s.foe
 }
 function end(won){
  s.state=won?'won':'lost';s.ended=s.time;s.intent=null;clearInput()
  if(!won){s.action=null;rig.play(18,false,.11)}
  emit(s.state)
 }
 function axes(){
  return [Number(pressed.has('forward'))-Number(pressed.has('back')),Number(pressed.has('right'))-Number(pressed.has('left'))]
 }
 function input(key,down=true){
  if(!down){pressed.delete(key);return}
  if(s.state==='ready')start()
  if(s.state!=='fighting'||pressed.has(key))return
  pressed.add(key)
  if(key==='lock'){
   s.locked=!s.locked
   cue(s.locked?'Target locked':'Auto target')
   return
  }
  if(key==='target'||key==='previous'){
   const step=key==='target'?1:-1
   for(let i=1;i<men.length;i++){
    const next=men[(s.foe.i+step*i+men.length)%men.length]
    if(!next.hp)continue
    s.foe=next;s.locked=true
    cue('Target locked')
    break
   }
   return
  }
  if(!['guard','light','heavy','dodge','burst','finish'].includes(key))return
  if(key==='burst'&&s.charge<100||key==='finish'&&!s.canFinish)return
  const defense=key==='guard'||key==='dodge'
  if(queued&&!defense&&(queued.key==='guard'||queued.key==='dodge'))return
  const a=s.action,m=a?.stroke
  // Only a fresh press can queue a strike. Holding a button never schedules
  // the following cut, and a defensive input can replace the queued strike.
  let until=s.time+.16
  if(m&&!defense&&s.time-a.start>=m.hit-m.buffer-1e-9)until=max(until,a.start+m.link+.025)
  queued={key,at:s.time,until}
 }
 function play(id,clip,span,blend=.11,extra={}){
  s.action={id,clip,start:s.time,span,...extra}
  rig.play(clip,false,blend,0,!!extra.deflect,extra.heading,extra.lift)
 }
 function spend(cost){if(cost){s.stamina-=cost;lastSpend=s.time}}
 function consume(){
  if(!queued)return
  if(s.time>queued.until){queued=null;return}
  const a=s.action,age=a?s.time-a.start:0,{key,at}=queued
  const defense=key==='dodge'||key==='guard'
  if(a){
   if(a.id==='hurt'||a.id==='finish'||a.id==='dodge'&&age<.37)return
   if(a.id==='guard'&&s.time>=parry&&age<.17)return
   if(a.stroke){
    const m=a.stroke,release=defense?m.hit+(m.heavy?.155:.025):m.link
    if(age+1e-9<release)return
   }
  }
  queued=null
  if(defense){previous=null;parry=-1;s.reply=null}
  if(key==='guard'){
   s.guardTime=s.time
   const lead=s.intent?.at-s.time
   const lift=lead>0&&lead<.278&&!s.intent.spec.red?lead:null
   play('guard',3,.43,.087,{lift})
   emit('guard');return
  }
  if(key==='dodge'){
   if(s.stamina<15){cue('Catch your breath');return}
   const [f,r]=axes()
   // The rig plays a committed dodge in body space, even as the lens moves.
   const heading=r||f?wrap(movementYaw(viewYaw,r,f)-h.yaw):null
   const clip=heading==null?(s.intent?(h.z<0?11:10):12):
     abs(cos(heading))>.707?(cos(heading)>0?13:12):(heading<0?11:10)
   spend(15);play('dodge',clip,.53,.08,{heading});emit('dodge');flare('dodge',spirit.position,h.yaw,1.35);return
  }
  if(key==='finish'&&!s.canFinish||key==='burst'&&s.charge<100)return
  const opening=s.time<parry?'parry':a?.id==='dodge'?'dodge':null
  if(opening)s.regroupUntil=0
  const prior=previous&&at<=previous.until?previous.id:''
  const id=chooseStroke(key,prior,at-s.lastHit,opening)
  const m=strokes[id]
  const effort=attackEffort(s,id,opening)
  if(s.stamina<effort.cost){if(s.time>s.cueUntil)cue('Parry or step back to recover');return}
  if(key==='burst')s.charge=0
  parry=-1;s.reply=null;spend(effort.cost)
  const reverse=id==='cut'?backFoot(h,h.yaw):0
  const motion=commit(id,m,dist(h,s.foe),false,opening,reverse,a??null,age)
  const leverage=commitEffort(s,effort,motion.stroke.link)
  if(leverage<1&&s.time>s.cueUntil)cue('Off balance  ·  Parry or evade')
  // A spearman steps back roughly 40 cm to wind up. Allow that much of
  // the authored stride to finish before the foot plants. The blade still
  // has to sweep through the posed enemy to do damage.
  if(s.intent?.who===s.foe)motion.measure+=.42
  if(motion.form){
   motion.distance=motion.measure
  }else{
   motion.reach-=.12
   motion.measure+=.12
  }
  // The native recoil pulls the chest back. Let the rising cut finish its
  // planted step into that space while the blade is still travelling.
  if(id==='rise')motion.reach-=.28
  previous=null
  s.action={id,...motion,leverage,span:motion.stroke.end,start:s.time,serial:++serial,
    connected:false,landed:false,hit:new Set(),input:key,target:s.foe}
  emit('swing',{id,hit:motion.stroke.hit,serial,input:key})
 }
 function syncHero(){
  spirit.position.set(h.x,soil(h.x,h.z)-.022,h.z);spirit.rotation.y=h.yaw
 }
 function updateHero(dt){
  let a=s.action
  const age=a?s.time-a.start:0
  if(a&&(age>=a.span||a.id==='guard'&&!pressed.has('guard')&&age>.395&&s.time>parry)){
   if(a.id==='guard'&&pressed.has('guard'))play('guard',3,6.65)
   else s.action=null
  }
  consume()
  a=s.action
  const elapsed=a?s.time-a.start:0
  const committed=a?.stroke&&(elapsed-a.stroke.hit)*a.stroke.speed>=-.09
  const rate=a?.id==='dodge'?0:committed ? .45 : 7
  h.yaw=turn(h.yaw,angle(h,s.foe),rate*dt)
  syncHero()
  const controlled=!a||a.id==='guard'&&rig.id===3
  if(controlled){
   const [f,r]=axes()
   const cover=!!a||pressed.has('guard')
   // Steer in view space, then pick the body-relative gait after collision.
   const axis=movementYaw(viewYaw,r,f),speed=f||r?cover?1.61:footSpeed(pressed,3):0
   const follow=1-exp(-dt*(speed?21:28))
   h.vx+=(sin(axis)*speed-h.vx)*follow
   h.vz+=(cos(axis)*speed-h.vz)*follow
   const aim={x:h.x+h.vx*dt,z:h.z+h.vz*dt}
   keepOnField(aim)
   const d=dist(aim,h)
   const walk=d>.19*dt?wrap(angle(h,aim)-h.yaw):null
   const x=sin(walk??0),z=cos(walk??0)
   const clip=cover?3:walk==null?2:abs(z)>.707?(z>0?6:7):(x<0?8:9)
   if(rig.id!==clip)rig.play(clip,true,.119)
   rig.advance(dt,walk,d)
   h.x=aim.x;h.z=aim.z
   if(walk!=null){
    h.travel+=d
    if(h.travel>=h.foot){
     h.foot=h.travel+(cover?.57:1.108)
     emit('step');flare('step',spirit.position,h.yaw,cover?.28:.49)
    }
   }
  }else{
   h.vx=h.vz=0
   const move=a.stroke?rig.strike(a,elapsed,dt,dist(h,s.foe)):rig.advance(dt)
   if(a.retreat)slide(h,h.yaw,-retreatStep(a.retreat,elapsed+dt,dt))
   h.x+=move.x;h.z+=move.z;keepOnField(h)
  }
 }
 function advanceFoes(dt){
  const now=s.time
  const regroup=now<s.regroupUntil
  if(!regroup&&!s.intent&&now>=nextAttack){
   const p=nearest()
   if(p.clip==='Guard'&&dist(p,h)<2.84){
    const red=++count%3===0
    const wind=red?1.04:.77
    s.intent={who:p,at:now+wind,wind,spec:{red,label:red?'Driving thrust':'Spear thrust'},resolved:false}
    if(!s.locked)s.foe=p
    p.wind=wind;p.red=red;poseGuard(p,'Attack');emit('wind',{id:'thrust'})
   }
  }
  for(const p of men){
   if(!p.hp)continue
   if(p.clip==='Hit'&&now-p.at>.67||p.clip==='Block'&&now-p.at>.69||p.clip==='Attack'&&now-p.at>p.wind+.72)poseGuard(p,'Guard')
   const oldX=p.x,oldZ=p.z
   const focus=s.foe===p,d=dist(p,h),a=angle(p,h)
   const strike=s.intent?.who===p
   if(!strike||s.intent.at-now>.21)p.yaw=turn(p.yaw,a,dt*(focus?5:3.5))
   if(p.push>.014){
    slide(p,p.pushYaw,p.push*dt);p.push*=exp(-dt*6.8)
   }
   if(strike){
    const l=s.intent.at-now
    if(l<.255&&!s.intent.flash){emit('glint',{red:s.intent.spec.red});s.intent.flash=true}
    if(l>.115)slide(p,p.yaw,clamp(d-(p.scale*1.82+.075),-dt*1.84,dt*1.64))
   }else if(p.clip==='Guard'){
    if(regroup){
     const space=focus?2.42:3.35
     slide(p,a,clamp((d-space)*2.1,-.91,0)*dt)
    }else if(focus){
     const target=nextAttack-now<.4?2.035:1.24
     slide(p,a,clamp((d-target)*3.8,-.92,d>3.55?1.83:2.42)*dt)
    }else{
     // Reserve guards circle to the far flank and step in as a gap opens.
     const axis=angle(h,s.foe),offset=p.i===2?.33:.87
     const r=p.i===2?3.93:3.01
     const target={x:h.x+sin(axis+offset)*r,z:h.z+cos(axis+offset)*r}
     slide(p,angle(p,target),min(1.85,dist(p,target)*2.2)*dt)
    }
   }
   for(const b of men)if(b!==p&&b.hp){
    const d=dist(b,p)
    if(d<1.24)slide(p,angle(b,p),(1.24-d)*.47)
   }
   const gap=dist(p,h),contact=.79*p.scale
   if(gap<contact){
    const n=angle(h,p),overlap=contact-gap
    slide(p,n,overlap*.69);slide(h,n,-overlap*.31)
   }
   keepOnField(p,openFieldRadius+.38,p.clip==='Guard'?h:null)
   const travel=hypot(p.x-oldX,p.z-oldZ)
   if(p.clip==='Guard'&&travel>.0005){
    p.travel+=travel;p.dx=(p.x-oldX)/travel;p.dz=(p.z-oldZ)/travel
   }
   p.speed+=(min(1.2,travel/dt)-p.speed)*.16
  }
  keepOnField(h);syncHero()
 }
 function faceGuards(){
  const clear=sentries()
  const protect=s.action?.id==='guard'||rig.id===3
  for(const p of men){
   const attack=p.clip==='Attack'&&p.hp
   const slipping=s.action?.id==='dodge'&&s.time-p.at>p.wind-.23
   guards[p.i].sample(p,s.time,attack&&!slipping?(protect&&!p.red?rig.disc:rig.chest):null,clear)
  }
 }
 function swing(){
  const a=s.action
  if(!a?.stroke)return
  const dt=(s.time-a.start-a.stroke.hit)*a.stroke.speed
  const solar=a.id==='burst',heavy=!!a.stroke.heavy,ram=a.stroke.motion==='ram'
  if(!ram&&dt>=-.15&&dt<=.16)trail={base:rig.blade[0],tip:rig.blade[12],power:heavy?1.15:.86,solar,serial:a.serial}
  if(dt<-.078)return
  if(dt>.118){a.landed=true;return}
  for(const p of men){
   if(!p.hp||a.hit.has(p.i)||dist(p,h)>2.62)continue
   if(a.id==='finish'&&p!==a.target)continue
   const f=guards[p.i]
   const touch=ram?f.contact(p,shieldSweep,lastShield,false,.17):f.contact(p,rig.blade,last)
   if(!touch)continue
   const mark=fit.request(a,unit[p.i],touch,s.time)
   const point=mark?.point??touch.point
   a.hit.add(p.i)
   if(!a.connected){
    a.connected=a.landed=true
    previous=a.stroke.endChain?null:{id:a.form?.shield?'ram':a.id,until:s.time+.56}
   }
   const tired=a.leverage<1
   const block=touch.guard&&p.clip==='Guard'&&(tired||!heavy&&p.i===2)&&!a.stroke.slip
   const damage=Math.round((block?14:power[a.id])*a.leverage)
   const before=p.hp;p.hp=max(0,p.hp-damage);s.life-=before-p.hp
   const fallen=!p.hp,kind=fallen?'finish':block?'block':heavy?'heavy':'slash'
   s.chain++;s.total++;s.lastHit=s.time;s.best=max(s.best,s.chain)
   s.charge=min(100,s.charge+(solar?0:tired?3:heavy?22:15))
   const outward=angle(h,p)
   p.pushYaw=outward;p.push=tired?.88:heavy?5.4:3.6
   if(!p.broken&&p.i===2&&(p.hp<=92||heavy)){
    p.broken=true;f.gear.setBroken(true);pieces.launch(s.elapsed,f.points[7],dir(outward));emit('break')
    cue('Shattered guard')
   }
   // A weak cut cannot cancel a committed thrust. Keep the spear
   // aimed through its original contact and end the pause between ranks.
   if(tired&&!fallen){
    s.regroupUntil=0
    nextAttack=min(nextAttack,s.time+.165)
    if(s.intent?.who!==p)poseGuard(p,block?'Block':'Hit')
   }else{
    if(s.intent?.who===p)s.intent=null
    nextAttack=max(nextAttack,s.time+(heavy?1.06:.74))
    poseGuard(p,fallen?'Fall':block?'Block':'Hit')
   }
   strikeImpact(a,fallen,heavy)
   flare(solar?'solar':kind,point,outward,fallen?1.16:1,mark)
   emit('contact',{id:a.id,kind,blocked:block,enemy:p.i,serial:a.serial,damage:before-p.hp,point:point.toArray(),clip:player.pose.clip,frame:player.pose.frame})
   if(fallen){p.deadAt=s.time;s.guard--;if(s.guard===1)s.phase=2}
   if(!s.guard){end(true);break}
  }
 }
 function thrust(){
  const intent=s.intent
  if(!intent||intent.at>s.time)return
  const p=intent.who,tip=guards[p.i].points[8]
  const defended=s.action?.id==='guard'||rig.id===3
  const parried=defended&&s.time-(s.guardTime??-100)<.278
  const dodged=s.action?.id==='dodge'&&rig.time<.488
  const aimed=defended&&!intent.spec.red?rig.disc:rig.chest
  const separation=tip.distanceTo(aimed)
  s.intent=null;nextAttack=s.time+1.165
  // An immediate riposte can re-engage. Otherwise the whole line waits,
  // including the two men who did not throw the thrust.
  s.regroupUntil=s.time+(intent.spec.red?2.42:count%2?1.69:2.18)
  if(dodged||separation>.115||dist(h,p)>2.99){
   s.evaded++;cue('Evaded');emit('evaded',{enemy:p.i});return
  }
  if(defended&&!intent.spec.red&&(parried||s.stamina>=10)){
   if(parried){
    s.defended++;s.charge=min(100,s.charge+26)
    s.stamina=min(100,s.stamina+19);s.exertion=null
    parry=s.time+.82;s.reply={kind:'parry'}
    p.pushYaw=angle(h,p);p.push=.52;poseGuard(p,'Hit')
    nextAttack=s.time+1.52;cue('Deflected  ·  J to counter')
   }else{spend(10);cue('Blocked')}
   play('guard',4,.41,.048,{deflect:parried})
   const haft=unit[p.i].node('LanceGrip').getWorldPosition(v())
   const velocity=v().subVectors(tip,haft).setLength(parried?12.4:8.1)
   const plane=v(0,0,1).transformDirection(rig.shield.matrixWorld)
   flare(parried?'parry':'block',rig.disc,p.yaw,1.19,{velocity,plane,steel:1})
   shock(.76,.073);emit(parried?'parry':'guardHit',{enemy:p.i,error:separation})
  }else{
   s.hp=max(0,s.hp-(intent.spec.red?34:18));s.chain=0
   flare('hurt',rig.chest,p.yaw);emit('hurt',{enemy:p.i,hp:s.hp})
   previous=null;queued=null;play('hurt',5,.436,.075);shock(.89,.088)
   if(!s.hp)end(false)
  }
 }
 function tick(){
  s.elapsed+=step
  if(s.state==='ready'){
    rig.advance(step);rig.trace()
    men.forEach(p=>guards[p.i].sample(p,s.elapsed));return
  }
  if(s.freeze>0){s.freeze=max(0,s.freeze-step);return}
  s.time+=step
  trail=null
  if(s.state!=='fighting'){
   const a=s.action,age=a?s.time-a.start:0
   if(a?.stroke&&age>=a.span){s.action=null;rig.play(2,true,.18)}
   const delta=s.action?.stroke?rig.strike(a,age,step,dist(h,s.foe)):rig.advance(step)
   h.x+=delta.x;h.z+=delta.z;keepOnField(h);syncHero();rig.trace();faceGuards();return
  }
  if(s.time-lastSpend>1)s.stamina=min(100,s.stamina+19*step)
  if(s.time-s.lastHit>2.19)s.chain=0
  if(s.time>=parry)s.reply=null
  if(!s.foe.hp)s.locked=false
  if(!s.locked)s.foe=s.intent?.who??nearest()
  updateHero(step);advanceFoes(step);rig.trace();faceGuards();swing()
  if(pendingImpact&&(s.time>pendingImpact.at||s.state!=='fighting')){
   shock(pendingImpact.amount,pendingImpact.pause)
   pendingImpact=null
  }
  thrust()
  last.forEach((p,i)=>p.copy(rig.blade[i]));lastShield[0].copy(rig.disc)
 }
 function cameraFrame(camera,focus,dt,steady){
  const p=s.foe
  const {sight,view,distance}=lens.aim(s,camera,focus,dt,steady,kick,kickAt)
  // Cut away only a reserve soldier between the lens and the locked duel.
  // Keep all targets live, including those crossing behind the fighters.
  for(const b of men){
   const along=(b.x-view.x)*sight.x+(b.z-view.z)*sight.z
   const lateral=abs((b.x-view.x)*sight.z-(b.z-view.z)*sight.x)
   const obstruction=along>1.18&&lateral<.72+max(0,distance-along)*.33
   guards[b.i].group.visible=!b.despawned&&(b===p||b.hp===0||!obstruction)
  }
 }
 function advance(dt,camera,focus,steady){
  viewYaw=cameraHeading(camera)
  fit.rewind()
  carry+=dt
  while(carry+1e-10>=step){carry-=step;tick();fit.settle(s)}
  cameraFrame(camera,focus,dt,steady)
  const incoming=events;events=[]
  for(const e of incoming)if(e.type!=='step'){history.push(e);if(history.length>192)history.shift()}
  return incoming
 }
 function render(camera){
  const edge=fit.render(s,trail)
  if(scene.userData.inspectSteel)scene.userData.inspectSteel(fit.current,s)
  const lensTarget=s.locked?s.foe:s.intent?.who??s.foe
  let aim=guards[lensTarget.i].points[0]
  if(s.state==='won'){
   const turn=smoothstep(s.time-s.ended,.84,1.92)
   aim=aim.clone().lerp(v(h.x,1.725,h.z).addScaledVector(dir(h.yaw+.25),5.6),turn)
  }
  const effort=s.action?.stroke?1-smoothstep(Math.abs(s.time-s.action.start-s.action.stroke.hit),.016,.335):0
  hero.features.update(s.elapsed,camera,{
   aim:s.state==='lost'?null:aim,effort,heavy:!!s.action?.stroke?.heavy,
   pain:s.action?.id==='hurt'?1-smoothstep(s.time-s.action.start,.124,.425):0,
   victory:s.state==='won'?smoothstep(s.time-s.ended,.21,1.53):0,
   impact:kick*(1-smoothstep(s.elapsed-kickAt,.035,.264))
  })
  pieces.render(s.elapsed)
  particles=particles.filter(p=>s.elapsed-p.time<1.28)
  for(let i=0;i<3;i++){
   const man=men[i],g=guards[i].group
   if(man.hp===0&&man.deadAt>=0){
    const deadAge=s.time-man.deadAt
    if(!man.sleeping&&deadAge>=corpseSleepAge){
     man.sleeping=true
     g.userData.sleeping=true
    }
    if(scene.userData.corpseDespawn!==false&&!man.despawned&&deadAge>=corpseDespawnStart&&
       (s.state==='fighting'||man.sinkDust>0||deadAge>=corpseDespawnStart+1.5)){
     const u=clamp((deadAge-corpseDespawnStart)/corpseDespawnDuration,0,1)
     g.userData.sinkY=u*u*(3-2*u)*.72
     if(man.sinkDust===0){
      man.sinkDust=1
      flare('step',v(man.x,soil(man.x,man.z)+.04,man.z),man.yaw,.82)
     }else if(man.sinkDust===1&&u>=.45){
      man.sinkDust=2
      flare('step',v(man.x,soil(man.x,man.z)+.02,man.z),man.yaw+PI*.5,.64)
     }
     if(u>=1){
      man.despawned=true
      g.userData.despawned=true
      g.visible=false
     }
    }
   }
   if(!man.sleeping){
    unit[i].expression={clip:man.clip,age:s.time-man.at,time:s.elapsed,wind:man.wind,dead:man.hp===0}
   }
   const mark=marks[i],left=s.intent?s.intent.at-s.time:2
   mark.visible=s.intent?.who.i===i&&left<.337
   if(mark.visible){
    mark.material.uniforms.red.value=Number(s.intent.spec.red)
    mark.position.copy(guards[i].points[8])
    if(s.intent.spec.red){
     // Keep the last glint on the visible length of the driving spear as
     // its point disappears behind the dodging player's nearer shoulder.
     unit[i].node('HandR').getWorldPosition(haft)
     mark.position.lerp(haft,.79*(1-smoothstep(left,.018,.117)))
    }
    mark.quaternion.copy(camera.quaternion)
    mark.scale.setScalar(.52+.39*smoothstep(left,0,.27))
   }
  }
  fx.live({time:s.elapsed,camera,events:particles,blade:edge})
 }
 function status(){
  return {active:true,index:3,state:s.state,time:s.time,elapsed:s.elapsed,action:s.action?.id??null,age:rig.time,
   serial:s.action?.serial??null,actionAge:s.action?s.time-s.action.start:0,clip:player.pose.clip,position:[h.x,h.z],hp:s.hp,life:s.life,stamina:s.stamina,charge:s.charge,canFinish:s.canFinish,
   best:s.best,total:s.total,defended:s.defended,evaded:s.evaded,remaining:s.guard,range:dist(h,s.foe),enemy:s.foe.i,locked:s.locked,
   enemies:men.map(p=>[p.hp,p.clip,p.x,p.z]),until:s.intent?s.intent.at-s.time:-1,red:!!s.intent?.spec.red,
   contacts:history.filter(e=>e.type==='contact').length,tip:rig.blade[12].toArray(),cue:s.cueUntil>s.time?s.cue:''}
 }
 function leave(){
  fit.reset();s=null;player.reset();spirit.visible=false
  for(const o of guards){
   o.group.visible=false
   o.group.userData.sleeping=false;o.group.userData.despawned=false;o.group.userData.sinkY=0;o.group.userData.sunkFinal=false
  }
  for(const mark of marks)mark.visible=false
  pieces.reset();fx.reset()
 }
 function heroReport(){return player.report()}
 return {enter:reset,leave,advance,render,status,heroReport,get active(){return !!s},get bout(){return s?{s,input,clearInput,start}:null}}
}

