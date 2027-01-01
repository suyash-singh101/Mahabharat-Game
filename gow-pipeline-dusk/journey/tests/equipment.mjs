import assert from 'node:assert/strict'
import {Matrix4,Quaternion} from 'three'
import {poses} from '../../akasha/pose-volume.mjs'
import {motionData} from '../../native-rig/poses.mjs'
import {ryseHero} from '../../native-rig/ryse-motion.mjs'
import {s,cast,game,world,step,tick,v,press,start,isolate} from './field.mjs'
import {strokes} from '../../boss-moves.mjs'
import {vanguardStrokes} from '../../native-rig/vanguard.mjs'
import {strokeFor} from '../fight.mjs'
import {distance} from '../math.mjs'

const links=[
 ['cut','return','thrust'],['cut','rise','crush'],['return','ram'],['dash','return','low'],
 ['burst','cut','return'],['cleave','pursue'],['flank','crush'],['cut','return','low'],
 ['riposte','return','ram'],['cleave','crush'],['punish','pursue'],['punish','crush'],
 ['riposte','rise','pursue'],['flank','pursue']
]
// A moving fighter wears several meshes sharing one set of bones. Force
// translation, rotation and re-entry after being hidden. A stale inverse
// can leave a helmet floating metres away while joint contacts still pass.
function wornGear(){
 const {scene,stage}=world
 isolate('vanguard')
 const actor=stage.fight.unit[1].group
 const position=actor.position.clone(),orientation=actor.quaternion.clone()
 const pieces=['Kaurava regalia','Vanguard • fitted armour'].map(name=>actor.getObjectByName(name))
 const volume=poses(scene),product=new Matrix4(),identity=new Matrix4()
 function draw(){
   volume.start()
   try{
     for(const part of pieces){
       assert(part?.isSkinnedMesh&&part.visible)
       product.multiplyMatrices(part.bindMatrixInverse,part.matrixWorld)
       for(let i=0;i<16;i++)assert(Math.abs(product.elements[i]-identity.elements[i])<1e-6,
         part.name+' detached from the fighter')
     }
   }finally{volume.end()}
 }
 const visible=actor.visible
 try{
   actor.visible=true
   actor.position.set(-1.45,.9,-3.7)
   actor.rotation.y=-.8
   draw()
   actor.visible=false
   actor.position.set(5.77,1.1,2.1)
   volume.start();volume.end()
   actor.visible=true
   draw()
 }finally{
   volume.dispose()
   actor.position.copy(position)
   actor.quaternion.copy(orientation)
   actor.visible=visible
   actor.updateMatrixWorld(true)
 }
}

// Check a moving chain against the local fitted joint tracks. This catches
// accidental resampling and broad pose overrides even if hit times survive.
function fitted(body,data,now,label){
   const index=now-data.first,k=Math.floor(index),u=index-k
   const a=new Quaternion(),b=new Quaternion()
   assert(k>=0&&now<data.end)
   for(const [joint,keys] of data.channels){
     a.fromArray(keys,k*4).slerp(b.fromArray(keys,k*4+4),u).normalize()
     assert(body.bone(joint).quaternion.angleTo(a)<.002,label+' '+joint+' lost source motion')
   }
   const hip=v().fromArray(data.pelvis,k*3).lerp(v().fromArray(data.pelvis,k*3+3),u)
   assert(body.at(body.pelvis).distanceTo(hip)<.0002,label+' lost pelvis movement')
}
function faithfulCuts(){
 const {body,player,sword}=cast
 isolate('vanguard')
 const bank=motionData(ryseHero)
 let checks=0
 for(const id in strokes){
   const stroke=strokeFor('sword',id)
   const move={id,stroke,run:0,start:0,serial:++checks}
   player.reset()
   let frame
   for(const time of [stroke.hit-.047,stroke.hit,stroke.hit+.04]){
     sword.strike(move,time,0,time)
     const data=bank[player.root.userData.performance]
     const now=player.pose.frame
     if(time===stroke.hit)frame=now
     if(time>stroke.hit)assert(Math.abs(now-frame-1.2)<1e-6,'changed tempo at '+id)
     fitted(body,data,now,id)
   }
 }
 for(const [id,clip,parry] of [['0569',6094],['0136',5857],['0052',5529],['0053',5416,true],['0056',5529]]){
   player.reset()
   for(const age of [.02,.114,.236]){
     const impact=id==='0052'?10:age
     sword.carry(id,age*30,'test-'+id,age,0,{parry,impact})
     const {performance,frame}=player.root.userData
     assert.equal(performance,clip)
     fitted(body,bank[clip],frame,id)
   }
 }
 console.log('Wearable meshes follow the rig. All '+checks+' sword moves, guard, idle and hit reactions retain fitted motion.')
}

function blades(){
 const {player,body,kit,sword}=cast
 const plate=player.shield,blade=player.blade
 const steel=blade.children.find(o=>o.material.name.includes('Damascus')).geometry.attributes.position
 const local=new Matrix4(),skin=new Matrix4(),pos=v()
 // Test the full steel, including the curve, against the fitted rim,
 // handle and lotus boss. The impact line alone misses crossed wrists.
 function gap(p){
   const r=Math.hypot(p.x,p.y)
   const high=r<.069?.1:r>.233?.037:.062
   return Math.max(r-.275,p.z-high,(r<.112?-.115:-.012)-p.z)
 }
 const head=new Matrix4()
 function inspect(key,t){
   plate.updateWorldMatrix(true,false)
   blade.updateWorldMatrix(true,false)
   body.head.updateWorldMatrix(true,false)
   head.copy(body.head.matrixWorld).invert().multiply(blade.matrixWorld)
   skin.copy(plate.matrixWorld).invert()
   local.copy(skin).multiply(blade.matrixWorld)
   body.frame()
   const hand=body.world(kit.grip(0)).applyMatrix4(skin)
   assert(gap(hand)>.082,'knuckles against the shield '+key+' at '+t)
   for(let j=0;j<steel.count;j++){
     pos.fromBufferAttribute(steel,j).applyMatrix4(local)
     if(gap(pos)<.006)assert.fail('blade against the shield '+key+' at '+t)
     pos.fromBufferAttribute(steel,j).applyMatrix4(blade.matrixWorld)
     if(pos.y<.012)assert.fail('blade buried in the ground '+key+' at '+t)
     // Bounds in JoHead1 space of the fitted portrait and the outer hair.
     pos.fromBufferAttribute(steel,j).applyMatrix4(head)
     const {x,y,z}=pos
     if(Math.abs(x)<.097&&y>-.095&&y<.182&&z>-.148&&z<.077)
       assert.fail('blade against face '+key+' at '+t)
     if(Math.abs(x)<.15&&y>-.064&&y<.252&&z>-.163&&z<.128)
       assert.fail('blade through hair '+key+' at '+t)
   }
 }
 const sources=[['0569',0],['0052',5],['0053',4.7,{parry:true,impact:.135}],['0056',4.2,{impact:.135}],
   ['0758',13],['0760',13],['0761',13],['0763',13],['1199',7],['1200',17],['1198',12],['1202',22],['0136',12]]
 function transitions(classic){
   isolate('vanguard')
   const normal=v()
   for(const [c,frame,k] of sources){
     player.reset()
     sword.carry(c,frame,c,0,0,k)
     inspect(c,frame)
     if(c==='0052'){
       normal.set(0,0,1).transformDirection(plate.matrixWorld)
       assert(normal.dot(player.root.getWorldDirection(v()))>.92,'held dhal turned away from attacker')
     }
   }
   for(const id in strokes){
     const stroke=classic?vanguardStrokes[id]:strokeFor('sword',id)
     const a={id,stroke,serial:serial++,heavy:stroke.heavy,run:0,hit:stroke.hit,span:stroke.end,start:0}
     const fade=classic?Math.min(.096/stroke.speed,stroke.hit*.46):Math.min(.088,stroke.hit*.422)
     const key=(classic?'Vanguard ':'Journey ')+id
     for(const [c,f,k] of sources){
       player.reset()
       sword.carry(c,f,c,0,0,k)
       for(let t=0;t<Math.max(fade,.158)+tick;t+=tick){
         sword.strike(a,t,fade,t+.16)
         inspect(c+' into '+key,t)
       }
     }
     // Leave the strike early, just after the hit, as well as at rest.
     const cancel=stroke.hit+(stroke.heavy?.057:.012)
     for(const stamp of [cancel,cancel+.083,stroke.end-.079,stroke.end]){
       for(const c of ['0052','0758','0760','0761','0763','0136','1199']){
         player.reset()
         sword.strike(a,stamp,0,stamp)
         const span=c==='0052'?.078:c==='1199'?.114:.071
         for(let t=0;t<span+tick;t+=tick){
           sword.carry(c,t*30,c,t+stamp,span)
           inspect(key+' at '+stamp+' into '+c,t)
         }
       }
     }
   }
 }
 let serial=1
 function path(moves,classic){
   isolate('vanguard')
   let clock=0
   for(const [i,id] of moves.entries()){
     const stroke=classic?vanguardStrokes[id]:strokeFor('sword',id)
     const a={id,serial:serial++,stroke,heavy:stroke.heavy,run:0,start:clock,hit:stroke.hit,span:stroke.end}
     const fade=classic?Math.min(.096/stroke.speed,stroke.hit*.46):Math.min(.088,stroke.hit*.422)
     const key=[classic?'Vanguard':'Journey',moves.join(' '),id].join(' / ')
     for(let t=0;t<(i===moves.length-1?stroke.end:stroke.link);t+=tick,clock+=tick){
       sword.strike(a,t,fade,clock)
       inspect(key,t)
     }
   }
 }
 for(const classic of [false,true]){
   transitions(classic)
   for(const id in strokes)path([id],classic)
   for(const moves of links)path(moves,classic)
 }
 console.log('Talwar clearance passed for entries, cancels, all moves and '+links.length+' chains at both combat speeds.')
}

function formation(id,lead,hz,breakAway=false){
 start(id,{charge:100})
 while(s.age+1e-8<lead)step(tick,false)
 press('burst')
 const hits=[],sweeps=[]
 let time,castAt,grip=0,escape
 for(let i=0;i<hz*3.2;i++){
   const ev=step(1/hz,false)
   const a=s.action
   if(!a&&time==null)continue
   if(!a)break
   if(id==='duel')assert(!a.groupSweep,'solo finish retains the close shot')
   time??=a.start
   const w=s.wave
   const weapon=cast.contacts.weapon
   for(const e of ev){
     if(e.type==='dodge')escape=e.time
     if(e.type==='releaseSun'){
       assert.equal(s.charge,0,'the launch spends the Sun')
       assert(!castAt,'duplicated wave')
       castAt=e.time
       if(s.weapon==='mace'&&hz===120){
         const h=weapon.now[0]
         assert(h.distanceTo(e.point)<.008)
         assert(Math.abs(e.time-a.start-a.hit)<.13,'release from the last sweep')
       }
     }
     if(e.type==='contact'){
       assert(e.point&&e.damage>0)
       // Each turn of the gada, and then its wave, can reach a guard once.
       const turn=s.weapon==='mace'?castAt?3:a.turn??0:0
       assert(!hits.some(x=>x.i===e.i&&x.turn===turn),'double damage')
       hits.push(Object.assign(e,{turn}))
       if(e.wave){
         assert(e.time>castAt+.03)
         if(hz===120)assert(Math.abs(distance(w.point,e.point)-w.radius)<.214,'travelling front')
         sweeps.push(e.time)
       }else if(hz===120)assert(weapon.now.some(u=>u.distanceTo(e.point)<.071),'direct strike')
     }
   }
   if(s.weapon!=='sword')grip=Math.max(grip,cast[s.weapon].userData.gripError)
   if(breakAway&&w&&a.id==='burst'&&s.time-a.start>a.hit+.136)press('dodge')
 }
 assert(castAt&&grip<.001)
 assert(!hits[0].wave)
 if(s.weapon==='mace'){
   assert.equal(new Set(hits.map(e=>e.i)).size,id==='duel'?1:3,'everyone nearby is struck')
   assert(hits.some(e=>!e.wave&&e.turn===0),'the first turn strikes before the wave')
 }else{
   assert.equal(hits.length,id==='duel'?1:3)
   assert.equal(sweeps.length,hits.length-1)
 }
 if(sweeps.length>1)assert(sweeps[0]<sweeps[1])
 if(s.weapon==='mace')assert(castAt-hits[0].time>.6,'the wave waits for the last sweep')
 // Leaving the last sweep early cannot recall a wave already on its way.
 if(breakAway)assert(escape>castAt&&escape<sweeps.at(-1),'dodge during wave travel '+[castAt,escape,sweeps])
 return hits.map(e=>[e.i,e.damage,+(e.time-time).toFixed(4)])
}
// The two flanking guards can be cut down on opposite sides of the
// camera. Neither lock change should pull the eye behind the hero.
function sweepCamera(hz){
 start('kalikeya',{charge:100})
 s.nextAttack=s.nextDanger=s.time+5
 s.relief=[]
 const heading=s.cameraYaw=Math.PI
 Object.assign(s.hero,{x:0,z:0,yaw:0})
 const line=[[0,1.7],[2,0],[0,-2]]
 for(const [i,[x,z]] of line.entries())Object.assign(s.men[i],{x,z,hp:500,entering:false,delay:5})
 s.foe=s.men[0]
 s.targetUntil=s.time+3
 press('burst')
 step(1/hz,false)
 if(!s.age)step(1/hz,false)
 assert(s.action?.groupSweep,'include the rear file in the shot')
 const attack=s.action
 while(s.action===attack&&s.time-attack.start<3){
   assert.equal(s.cameraYaw,heading,'hold the axis until recovery')
   step(1/hz,false)
 }
 assert.notEqual(s.action,attack)
 step(1/hz,false)
 assert.notEqual(s.cameraYaw,heading,'return to the surviving target')
}

function empty(){
 const p=isolate('vanguard',0,1.92)
 s.charge=100
 press('burst')
 step()
 const initial=p.hp
 p.stun=s.time+2;p.clip='Hit';p.at=s.time
 const events=[]
 for(let i=0;i<125;i++){
   p.x=4.65;p.z=-3
   events.push(...step(tick,false))
 }
 assert(events.some(e=>e.type==='releaseSun'))
 assert(events.some(e=>e.type==='miss'))
 assert.equal(p.hp,initial)
}
export function equipment(){
 wornGear()
 faithfulCuts()
 blades()
 for(const [id,t] of [['vanguard',.69],['gada',.94],['duel',0]]){
   const base=formation(id,t,120)
   for(const hz of [15,30,60,144])assert.deepEqual(formation(id,t,hz),base)
 }
 for(const hz of [15,30,45,60,120,144])sweepCamera(hz)
 formation('gada',.94,120,true)
 empty()
 game.clearInput()
 console.log('The Sun passed direct contact, wave travel, missed swings and defensive recovery at five rates.')
}
