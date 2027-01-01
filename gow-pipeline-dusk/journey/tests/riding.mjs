import assert from 'node:assert/strict'
import {playPrince} from './prince.mjs'
import {game,s,cast,world,camera,start,step,press,tick,v} from './field.mjs'
import {cinematography} from '../camera.mjs'
import {equipBows} from '../bow-cover.mjs'
import {archery} from '../projectiles.mjs'
import * as T from 'three'
const lens=cinematography(world,cast,{})
// Use a level road on the two production archer mounts.
const drive=function(t,d,x,z,yaw){this.cart.position.set(x,0,z);this.cart.rotation.y=yaw+Math.PI}
const shots=archery(cast,()=>{})
world.cars.push({cart:new T.Group(),drive},{cart:new T.Group(),drive})
world.prince.drive=drive
cast.raid={targets:{volley:[],company:[]},before(){},reset(){}}
cast.shooters=cast.archers
equipBows(cast.archers,cast.material)
function begin(id='road',params={}){lens.reset();shots.clear();start(id,params)}
function run(dt=tick){
 const events=step(dt)
 shots.update(s,events)
 lens.update(s,dt)
 return events
}

const at=o=>o.getWorldPosition(v())
const frequencies=[12,15,20,24,30,45,60,90,120,144]

function launch(hz,key,held,lane){
 begin('road',{lane})
 if(held)game.press(key)
 else press(key)
 const {bow,body,kit}=cast
 for(let i=0;i<hz*2;i++){
   const e=run(1/hz).find(e=>e.type==='loose')
   body.frame()
   assert(body.world(kit.grip(1)).distanceTo(at(bow.root))<.001,'bow grip')
   if(bow.shaft.visible&&s.releaseAt<0)
     assert(body.world(kit.grip(0)).distanceTo(bow.root.localToWorld(bow.nock.clone()))<.001,'string hand')
   if(!e)continue
   const shaft=shots.arrows.find(q=>q.player&&q.serial===e.serial)
   assert(shaft&&!bow.shaft.visible,'one reed at launch')
   if(hz===120){
     const along=v(0,1,0).applyQuaternion(bow.shaft.getWorldQuaternion(new T.Quaternion()))
     const speed=v(Math.sin(cast.road.yaw),0,Math.cos(cast.road.yaw)).multiplyScalar(s.speed)
     assert(along.angleTo(shaft.v.clone().sub(speed))<.043,'player launch follows the arrow')
   }
   return shaft.from
 }
 assert.fail('no release')
}
for(const [key,held,lane] of [['light',false,0],['light',false,-2.15],['light',true,-2.24],['light',true,1.24]]){
 const start=launch(120,key,held,lane)
 for(const hz of frequencies){
   const origin=launch(hz,key,held,lane)
   assert(origin.distanceTo(start)<.012,'release drift at '+hz)
 }
}
console.log('Mounted launch and both grips passed at ten rates.')

// A whole reload crosses several frames even at 15 Hz. Follow the
// actual mesh from the nearest fletching to the string at combat speed.
function carryArrow(arrow,hand){
 const tip=at(arrow)
 const tail=v(0,-.779,0).applyQuaternion(arrow.getWorldQuaternion(new T.Quaternion())).add(tip)
 const line=new T.Line3(tail,tip)
 const gap=p=>p.distanceTo(line.closestPointToPoint(p,true,v()))
 const {body}=cast
 assert(gap(hand)<.001,'shaft in drawing fingers')
 assert(gap(at(body.head))>.155,'arrow clears temple')
 for(const f of [0,.25,.5,.75,1]){
   const wrist=at(body.right.c).lerp(at(body.right.b),f)
   assert(gap(wrist)>.048,'arrow clears bracer')
 }
}
function reload(hz){
 begin('pursuit')
 const {bow,body,kit,player}=cast
 const reed=bow.root.getObjectByName('Fresh reed')
 const quiver=player.root.getObjectByName('Abhimanyu_Quiver')
 const contact=()=>quiver.localToWorld(v(-.041,.592,-.009))
 let count=0,pickup=Infinity,next=0,taken=false,arrived=false
 for(let i=0;i<hz*2;i++){
   if(s.time>=next&&count<3){press('light');next=s.time+.39}
   const events=run(1/hz)
   body.frame()
   const hand=body.world(kit.grip(0))
   if(events.some(e=>e.type==='loose')){
     if(count)assert(taken&&arrived,'skipped the previous reload')
     count++;taken=arrived=false
     pickup=Infinity
   }
   if(reed.visible){
     assert(!bow.shaft.visible,'one arrow between shots')
     carryArrow(reed,hand)
     taken=true
   }
   if(!count)continue
   const t=s.time-s.releaseAt
   if(t>0&&t<.205)pickup=Math.min(pickup,hand.distanceTo(contact()))
   if(taken&&t>=.335&&bow.shaft.visible&&!arrived){
     assert(pickup<(hz===120?.005:2.8/hz),'quiver pickup at '+hz)
     assert(hand.distanceTo(bow.root.localToWorld(bow.nock.clone()))<.001,'new arrow seated')
     arrived=true
     if(count===3)break
   }
 }
 assert.equal(count,3)
 assert(arrived)
}
for(const hz of [15,30,60,120])reload(hz)
console.log('Repeated shots transferred from quiver to fingers to string.')

function answer(id,move,hz){
 begin(id)
 const first=s.riders[0]
 const fan=id==='pursuit'
 const count=fan?5:1
 const player=cast.bow
 let p,used=false,launched=false,counter=false,hot=false
 for(let i=0;i<hz*4;i++){
   const left=p?.at-s.time
   if(!used&&left<(move==='hold'?.422:.178)){
     used=true
     if(move==='split')press('guard')
     if(move==='hold')game.press('guard')
     if(move==='dodge')press('dodge')
   }
   if(move==='split'&&used&&left>0&&left<.092&&!hot){
     press('light');hot=true
   }
   if(move==='steer'&&left<.774)game.press('left')
   const events=run(1/hz)
   p??=first.attack
   if(!p)continue
   const bolts=shots.arrows.filter(q=>q.event===p)
   if(events.some(e=>e.type==='incoming')){
     assert.equal(bolts.length,count)
     launched=true
     const f=cast.shooters[0]
     if(hz===120){
       const dir=f.muzzle.clone().sub(at(f.node('String'))).normalize()
       const forward=v(Math.sin(first.pose.yaw),0,Math.cos(first.pose.yaw))
       const q=bolts[Math.floor(count/2)]
       assert(q.from.distanceTo(f.muzzle)<.001)
       assert(dir.angleTo(q.v.clone().addScaledVector(forward,-s.speed))<.059,'enemy release angle')
     }
   }
   if(events.some(e=>e.type==='parry'||e.type==='blocked')){
     const shaft=bolts[0]
     assert(shaft.impact.distanceTo(player.ward())<.002,'deflection on bow')
     cast.body.frame()
     const pad=player.root.localToWorld(player.parts[0].pad.clone())
     assert(cast.body.world(cast.kit.grip(0)).distanceTo(pad)<.002,'right hand braces bow')
     if(move==='split')assert(shaft.split)
   }
   if(events.some(e=>e.type==='loose')){
     counter=!!s.action?.counter
     assert(counter&&p.outcome==='parry','early riposte waited for contact')
   }
   if(!p.outcome)continue
   assert(launched)
   const avoided=move==='steer'||move==='dodge'
   const expected=avoided?'evade':move==='split'?'parry':move==='hold'&&!fan?'blocked':'hit'
   assert.equal(p.outcome,expected,id+' '+move+' at '+hz)
   if(!counter&&move==='split')continue
   assert.equal(bolts.filter(q=>q.pass).length,count-(avoided?0:1))
   assert.equal(s.hp,p.outcome==='hit'?(fan?75:86):100)
   return
 }
 assert.fail('no outcome '+[id,move,hz])
}
for(const hz of [15,30,60,120]){
 for(const move of ['wait','hold','dodge','steer','split']){
   answer('road',move,hz)
   if(move!=='split')answer('pursuit',move,hz)
 }
}
console.log('Single shots, spreads, guard, early riposte, steering and dodge passed.')

function takeCover(hz){
 begin()
 const r=s.riders[0],f=cast.shooters[0]
 r.until=999
 const times=[.07,.5,.938,1.382,1.787]
 const events=[]
 for(let i=0;i<hz*3.4;i++){
   if(times.length&&s.age>=times[0]){
     times.shift()
     if(times.length)press('light')
     else game.press('light')
   }
   if(!times.length&&s.age>2.08)game.press('light',false)
   const action=run(1/hz)
   if(f.expression.clip==='Block'){
     assert(f.guardMount.root.visible)
     assert(at(f.node('String')).distanceTo(at(f.node('HandR')))<.003)
     assert(!r.attack,'a guard cannot draw')
   }
   for(const e of action)if(e.type==='pierced'){
     events.push(e.blocked?'block':e.broke?'break':'hit')
     if(e.blocked||e.broke){
       const q=shots.arrows.find(q=>q.player&&q.serial===e.serial)
       assert(q.land&&q.node===f.guardMount.cover,'reed in buckler')
     }
   }
 }
 assert.deepEqual(events,['hit','hit','hit','block','break'])
 assert.equal(r.hp,0)
}
for(const hz of [15,30,60,120])takeCover(hz)
console.log('Moving buckler, embedded arrows and guard break passed.')

// Keep the hero's and prince's bows in the test, including the
// frame between the last draw sample and the separated broadhead.
cast.fx={shots,reset:()=>shots.clear()}
function exchange(hz,defend,fire,lane,meters){
 const {body,kit,bow}=cast
 const f=cast.shooters[1]
 const eventsSeen=[]
 let shotsInAir=0
 const project=point=>point.clone().project(camera)
 function draw(dt,events){
   cast.pose(s,dt,events)
   shots.update(s,events)
   lens.update(s,dt)
   const q=s.challenge
   if(!q)return
   const has=type=>events.some(e=>e.type===type)
   const bolts=shots.arrows.filter(x=>x.event===q.attack)
   body.frame()
   const hand=body.world(kit.grip(0))
   assert(body.world(kit.grip(1)).distanceTo(at(bow.root))<.001)
   const carry=bow.root.getObjectByName('Fresh reed')
   if(q.age>=2.411&&q.age<2.926){
     assert(carry.visible&&!bow.shaft.visible&&carry.geometry===bow.wide)
     carryArrow(carry,hand)
   }
   if(!q.next&&has('incoming')){
     assert.equal(bolts.length,3)
     eventsSeen.push('triple')
   }
   if(has('parry')){
     for(const b of bolts){
       assert(b.split)
       assert(b.impact.distanceTo(bow.ward(b.rank-1))<.002)
     }
     assert(hand.distanceTo(bow.root.localToWorld(bow.parts[0].pad.clone()))<.001)
     eventsSeen.push('cut')
   }
   if(events.some(e=>e.type==='hurt'&&e.source==='triple')){
     assert.deepEqual(bolts.map(x=>x.node?.name),['JOLeftUpperArm1','JOBack3','JORightUpperArm1'])
     eventsSeen.push('wounds')
   }
   if(has('drawn')){
     assert(bow.shaft.visible)
     assert.equal(bow.shaft.geometry,bow.wide)
     assert(hand.distanceTo(bow.root.localToWorld(bow.nock.clone()))<.001)
     eventsSeen.push('draw')
   }
   if(!shots.iron.visible)return
   const shaft=shots.arrows.find(x=>x.broadhead)
   const aim=q.r.crown.clone().lerp(q.r.socket,.227)
   const tip=project(shots.iron.position)
   assert(shaft)
   assert(at(f.node('HandR')).distanceTo(at(f.node('String')))<.003)
   if(!shaft.land){
     shotsInAir++
     if(s.time-shaft.start>.018)assert(Math.abs(tip.x)<1&&Math.abs(tip.y)<1&&tip.z<1,'broadhead stays in view')
     if(shaft.end-s.time<.021)assert(shaft.v.length()>38,'no slow-down in the last ten milliseconds')
     const local=f.guardMount.root.worldToLocal(shaft.point.clone())
     assert(Math.abs(local.z)>.057||Math.hypot(local.x,local.y)>.252,'broadhead clears buckler')
     for(const name of ['HandL','HandR','ForeArmL','ForeArmR'])
       assert(shaft.point.distanceTo(at(f.node(name)))>.115,'arm clearance')
   }else if(has('pierced')){
     assert(shaft.point.distanceTo(aim)<.001)
     assert(Math.abs(tip.x)<.25&&Math.abs(tip.y)<.25)
     eventsSeen.push('hit')
   }
 }
 cast.reset();lens.reset()
 playPrince({game,hz,defend,fire,initial:{lane,meters},late:hz===15,draw})
 assert.deepEqual(eventsSeen,['triple',defend?'cut':'wounds','draw',...fire?['hit']:[]])
 assert(fire?shotsInAir>=hz:shotsInAir===0)
}
for(const d of [true,false])for(const f of [true,false])exchange(30,d,f,-1.79,519)
exchange(15,true,true,2.16,233)
exchange(60,false,true,.021,377)
console.log('The three cuts, the wounds and the broadhead passed on both sides of the road.')
