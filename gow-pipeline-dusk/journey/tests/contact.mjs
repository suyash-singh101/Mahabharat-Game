import {checkExchanges} from './exchanges.mjs'
import {groundCheck} from './ground.mjs'
import {throws} from './throws.mjs'
import {spears} from './spears.mjs'
import {swords} from './swords.mjs'
import assert from 'node:assert/strict'
import {equipment} from './equipment.mjs'
import {game,s,cast,camera,world,start,step,press,isolate,tick,v} from './field.mjs'
import {cinematography} from '../camera.mjs'

const lens=cinematography(world,cast,{})
const club=['drive','backhand','haft','breaker','sweep','slam']
const red=new Set(['skewer','rush','sweep','breaker','slam'])
const resolution=new Set(['parry','blocked','evaded','hurt'])
function incoming(id,slot,m,command){
 const p=isolate(id,slot,2.37,{pattern:m})
 s.nextAttack=0
 if(p.style==='mace')p.flurry=[club[m]]
 let sent=false
 for(let i=0;i<246;i++){
   const attack=p.attack
   if(!sent&&attack&&attack.at-s.time<(command==='hold'?.52:.144)){
     if(command==='hold')game.press('guard')
     else if(command!=='wait')press(command)
     sent=true
   }
   const event=step(tick,false).find(x=>resolution.has(x.type))
   if(!event)continue
   const key=[id,slot,p.weapon,p.technique,command].join(' ')
   const expected=command==='dodge'?'evaded':command==='wait'||red.has(p.technique)?'hurt':
     command==='hold'?'blocked':'parry'
   assert(sent,key)
   assert.equal(event.type,expected,key)
   const dt=s.time-attack.at
   if(command==='wait')assert(Math.abs(dt)<.036,key+' impact offset '+dt)
   if(expected==='parry')assert(dt<=tick+.0001&&dt>=-.094,key+' guard contact '+dt)
   return
 }
 assert.fail('Unresolved attack '+[id,slot,m,command])
}

function paired(id,slot,distance,hz){
 const p=isolate(id,slot,distance)
 Object.assign(p,{clip:'Hit',at:s.time-.08,guard:0,broken:true,hp:15,push:0,
   stun:s.time+.448,openUntil:s.time+.67,delay:s.time+.59})
 lens.reset()
 press('finish')
 const sequence=[]
 let opening=0,lethal=0,lowest=Infinity,maxError=0,released=false
 for(let i=0;i<hz*2.5;i++){
   const events=step(1/hz)
   const a=s.action
   if(!a&&i===0&&hz>1/tick)continue
   if(!a)break
   assert(a.pair)
   assert(!s.canFinish)
   assert.equal(a.target,p)
   for(const e of events){
     if(e.type!=='prise'&&e.type!=='contact')continue
     sequence.push(e.type)
     assert(e.point?.toArray().every(Number.isFinite))
     if(e.type==='prise'){
       assert(p.hp>0&&e.point.y>.79)
       opening=e.time
     }else{
       assert.equal(e.damage,15)
       lethal=e.time
     }
   }
   lens.update(s,1/hz)
   assert(camera.projectionMatrix.elements.every(Number.isFinite))
   if(s.time>=a.pair.at-.03&&s.time<a.pair.release+.05){
     for(const point of [cast.face(),cast.guards[p.i].points[0]]){
       const n=point.clone().project(camera)
       assert(Math.abs(n.x)<.996&&Math.abs(n.y)<.996&&n.z<1,[id,slot,distance,'head',n.toArray()])
     }
   }
   if(p.hp&&p.weapon==='spear'){
     const butt=cast.unit[p.i].node('LanceGrip').localToWorld(v(0,-1.078,0))
     lowest=Math.min(lowest,butt.y,cast.guards[p.i].points[8].y)
   }
   if(s.weapon!=='sword')maxError=Math.max(maxError,cast[s.weapon].userData.gripError)
   if(!p.hp&&s.time-p.at>.025){released=true;break}
 }
 assert.deepEqual(sequence,['prise','contact'],[id,slot,distance,hz].join(' '))
 assert(lethal-opening>.238)
 assert(released&&p.hp===0)
 assert(lowest>-.003,'buried spear '+[id,slot,distance,hz,lowest])
 assert(maxError<.001,'lost grip '+[id,slot,distance,hz,maxError])
 return [opening,lethal]
}

function emptyAir(id){
 const p=isolate(id,0,1.91)
 press('heavy')
 step()
 // Remove the target after the player has committed the strike. The
 // weapon must finish travelling, but cannot deal damage on a timer.
 assert(s.action.stroke)
 const initial=p.hp
 p.stun=s.time+2;p.clip='Hit';p.at=s.time
 let missed=false,passes=0
 for(let i=0;i<165;i++){
   p.x=3.682;p.z=-2.87
   const ev=step(tick,false)
   passes+=ev.filter(x=>x.type==='pass'&&x.i==null).length
   if(ev.some(x=>x.type==='miss')){missed=true;break}
 }
 assert(missed&&passes===1&&p.hp===initial,id+' empty swing')
}

function accents(id){
 for(const hz of [15,60,120]){
   for(const key of ['light','heavy','burst','cancel']){
     const p=isolate(id,id==='kalikeya'?1:0,1.82,{guard:0,hp:1})
     s.charge=100
     press(key==='cancel'?'heavy':key)
     let events=[]
     for(let i=0;i<1.52*hz;i++){
       if(i===1&&key==='cancel')press('dodge')
       events.push(...step(1/hz,false))
     }
     const which=type=>events.filter(e=>e.type===type)
     const air=which('pass'),hit=which('contact'),drop=which('bodyDrop')
     const test=[id,key,hz].join(' ')
     if(key==='cancel'){
       assert(p.hp&&air.length===0&&hit.length===0&&drop.length===0,test+' cancelled wind-up')
     }else{
       assert(air.length===1&&hit.length===1&&drop.length===1,test+' one accent per event')
       assert(air[0].serial===hit[0].serial&&air[0].time<hit[0].time,test+' audible travel')
       assert(drop[0].time-hit[0].time>.295&&drop[0].time-hit[0].time<.335,test+' landing')
     }
   }
 }
}

// A shaft contact alone can still put the lower hand behind the breastplate.
function checkArms({body:b,kit},time,prior){
 const right=b.at(b.right.a),left=b.at(b.left.a),centre=right.clone().lerp(left,.5)
 const torso=[b.mid,b.back,b.neck,b.head].map(b.at)
 const front=left.sub(right).cross(torso[2].clone().sub(torso[0])).normalize()
 for(const [i,{arm}] of kit.arms.entries()){
   const elbow=b.at(arm.b),wrist=b.at(arm.c),palm=kit.grip(i)
   if(prior[i])assert(elbow.distanceTo(prior[i])<.11,'elbow flipped at '+time)
   prior[i]=elbow
   assert(2*Math.acos(Math.abs(arm.c.quaternion.w))<1.2,'wrist folded at '+time)
   for(const p of [wrist,palm])
     assert(p.clone().sub(centre).dot(front)>.08,'hand behind breastplate at '+time)
   for(const p of [elbow,elbow.clone().lerp(wrist,.5),wrist,palm]){
     for(const joint of torso)assert(p.distanceTo(joint)>.18,'arm inside armour at '+time)
   }
 }
}
function lock(branch){
 start('duel')
 const initial=s.hp
 const p=s.foe
 p.hp=602;s.phase=2
 let gap=0,grip=0,points=0,distance=0,ended=false
 const m=cast.clasp.marks,prior=v(),foot=v()
 let approach=0,brake=0,plant=0,impacts=0
 const hit=branch===3
 const elbows=[[],[]]
 for(let i=0;i<1050;i++){
   if(s.prompt){
     const {effect,key}=s.prompt
     if(effect==='resist'&&(branch&1)||effect==='reverse'&&(branch&2))game.press(key)
   }
   const events=step(tick,false)
   if(events.some(e=>e.type==='unlock')){ended=true;break}
   if(!s.clinch)continue
   cast.clasp.pose(s)
   const time=s.clinch.clock
   if(time>.22&&time<3.96){
     checkArms(cast,time,elbows[0])
     checkArms(cast.rivals[2],time,elbows[1])
   }
   const speed=prior.distanceTo(m.iron)/tick
   if(time>.87&&time<.943)approach=Math.max(approach,speed)
   if(events.some(e=>e.type==='lockImpact')){brake=speed;impacts++}
   const heel=cast.body.lead.c.getWorldPosition(v())
   if(time>.91&&time<1.11)plant=Math.max(plant,heel.distanceTo(foot)/tick)
   prior.copy(m.iron);foot.copy(heel)
   if(time>.943&&time<1.97){
     gap=Math.max(gap,Math.abs(m.gap-.0435))
     grip=Math.max(grip,cast.mace.userData.gripError,cast.rivals[2].mace.userData.gripError)
     points++
   }
   if(events.some(e=>['lockHit','lockHurt','evaded'].includes(e.type))){
     distance=hit?m.edge.distanceTo(m.helm):m.iron.distanceTo(m.head)
   }
 }
 assert(ended&&!s.clinch)
 assert.equal(impacts,1)
 assert(approach>6&&approach<12&&brake<approach*.5,'The iron head must brake at contact')
 assert(plant<.04,'Lost the leading foot under the blow')
 assert(points>105&&gap<.0025&&grip<.001)
 assert(branch===2?distance>1.3:distance>.2&&distance<.345)
 assert.equal(s.hp,initial-[29,16,0,0][branch])
 assert.equal(p.hp,hit?465:602)
}

let count=0
for(const [id,slots] of [['vanguard',3],['gada',2],['duel',1]]){
 for(let slot=0;slot<slots;slot++)for(let m=0;m<(id==='duel'?6:slot===1?4:3);m++){
   for(const cmd of ['wait','guard','dodge','hold']){incoming(id,slot,m,cmd);count++}
 }
}
console.log(count+' defences and unopposed strikes passed.')
for(const id of ['vanguard','kalikeya']){
 emptyAir(id)
 accents(id)
 for(const slot of [0,1,2]){
   for(const gap of [1.14,1.48,1.97,2.336,2.741,3.017]){
     const base=paired(id,slot,gap,30)
     if(gap!==2.336)continue
     for(const rate of [15,60,120,144]){
       const result=paired(id,slot,gap,rate)
       result.forEach((x,i)=>assert(Math.abs(x-base[i])<=tick+.0001,'moving contact '+[id,slot,rate,i,x,base[i]]))
     }
   }
 }
}
console.log('Sword and gada passed. Misses, two-stage strikes, grip, spear clearance and camera framing.')
for(const branch of [0,1,2,3])lock(branch)
console.log('All four mace struggle outcomes passed.')
spears()
throws()
swords()
equipment()
groundCheck()
checkExchanges(lens)
