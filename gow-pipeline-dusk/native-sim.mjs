// Replay the fitted GLBs at multiple refresh rates. Rebuild contact locations
// from the final world-space targets after both animation layers have run.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createCombat} from './combat.mjs'
import {replayInputs} from './native-rig/pilot.mjs'
import {checkTiming} from './native-combo-check.mjs'


const v=(...xyz)=>new T.Vector3(...xyz)
const position=node=>node.getWorldPosition(v())
const decoder=new GLTFLoader().register(parser=>{
  parser.json.materials=parser.json.materials.map(({name})=>({name}))
  return {name:'GeometryOnly'}
})
const loader={async loadAsync(path){
  const data=readFileSync(new URL(path.replace(/^\/gow-pipeline-dusk\//,''),import.meta.url))
  return decoder.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}}
const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(43,16/9,.1,260),target=v()
const hero={root:new T.Group(),model:(await loader.loadAsync('assets/Abhimanyu.glb')).scene,features:{update(){}}}
scene.add(root)
hero.root.name='Abhimanyu'
root.add(hero.root)
hero.root.add(hero.model)
const soil=()=>0
const gl=await loader.loadAsync('assets/Abhimanyu-Grip.glb')
const byId=[],initial=[]
gl.scene.traverse(o=>{
 const i=gl.parser.associations.get(o)?.nodes
 if(i!=null)byId[i]=o
 if(o.isBone)initial.push([o,o.position.clone(),o.quaternion.clone()])
})
const nativeHero={model:gl.scene,root:new T.Group(),byId,clips:gl.animations,features:{update(){}},reset(){
 this.root.position.set(0,0,0);this.root.quaternion.identity();this.model.position.set(0,0,0)
 for(const [o,p,q] of initial){o.position.copy(p);o.quaternion.copy(q)}
}}
nativeHero.root.add(nativeHero.model);root.add(nativeHero.root);nativeHero.root.visible=false
const N=n=>gl.scene.getObjectByName(n)
const fight=await createCombat({hero,nativeHero,root,scene,soil,loader})
fight.addEffects()
const f=fight.boss
const summary={rates:[],bosses:[],maxMountErrorMm:0,maxParryErrorMm:0,maxSurfaceErrorMm:0}
// The foremost triangle of the raised lotus is at z=0.1 in shield space.
// Probe the actual model during deflections, independently of spear aiming.
const plate=N('Abhimanyu_LotusShield')
const verifyGrip=()=>{
 const g=f.heroReport().grips
 for(const item of [g.sword,g.shield]){
  assert(item.wrist.endsWith('Wrist1'))
  summary.maxMountErrorMm=Math.max(summary.maxMountErrorMm,item.socketErrorMm,item.cuffErrorMm)
 }
}
function tick(t){
 const events=f.advance(t,camera,target,false)
 fight.update(f.bout.s.elapsed,camera,t)
 verifyGrip()
 for(const e of events)if(e.type==='parry'){
  summary.maxParryErrorMm=Math.max(summary.maxParryErrorMm,1000*e.error)
  const hub=plate.worldToLocal(v(...f.heroReport().shield))
  summary.maxSurfaceErrorMm=Math.max(summary.maxSurfaceErrorMm,1000*hub.distanceTo(v(0,0,.1)))
  assert(summary.maxSurfaceErrorMm<.001)
 }
 return events
}
function press(action){
 f.bout.input(action,true)
 f.bout.input(action,false)
}
summary.timing=checkTiming(f,tick,press)
const actions={j:'light',l:'heavy',k:'guard',' ':'dodge'}
// The three suits share the packed asset, never the moving bodies. Track
// the mounted shaft through hand-offs to the drop simulation at 120 Hz.
function checkFormation(){
 f.enter(3)
 const soldiers=scene.userData.combatants.slice(1)
 assert.equal(soldiers.length,3)
 const wrists=new Set()
 const tracks=soldiers.map(g=>{
  const native=[]
  g.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton.bones.length===1200)native.push(o)})
  assert.equal(native.length,4)
  assert.equal(new Set(native.map(o=>o.skeleton)).size,1)
  const get=name=>g.getObjectByName(name)
  const hand=get('JORightWrist1')
  assert(native.every(m=>m.skeleton.bones.includes(hand)))
  wrists.add(hand)
  // Test the visible phalanges and finger pads, independently of a
  // perfectly mounted but potentially disconnected weapon socket.
  const skin=native.find(o=>o.name.endsWith('Arms_and_hands'))
  const pads=[[],[],[],[]],fingers=['Pinky','Ring','Middle','Index']
  const indices=skin.geometry.attributes.skinIndex
  for(let i=0;i<indices.count;i++){
   const name=skin.skeleton.bones[indices.getX(i)].name
   const index=fingers.findIndex(d=>name==='JORight'+d+'C1')
   if(index>=0)pads[index].push(i)
  }
  const joints=['Left','Right'].flatMap(side=>[...fingers,'Thum'].flatMap(d=>
    ['B','C'].map(letter=>get('JO'+side+d+letter+'1'))))
  const modelToGrip=new T.Matrix4(),point=v()
  function verifyPalm(){
   g.updateMatrixWorld(true)
   for(const bone of joints)assert(bone.position.length()>.017,bone.name+' collapsed')
   modelToGrip.copy(get('Kaurava_HandR').matrixWorld).invert().multiply(skin.matrixWorld)
   return pads.map(list=>{
    let r=Infinity
    for(const i of list){
     skin.getVertexPosition(i,point).applyMatrix4(modelToGrip)
     r=Math.min(r,Math.hypot(point.x,point.z))
    }
    return 1000*r
   })
  }
  return {g,hand,verifyPalm,palm:get('Kaurava_HandR'),tip:get('SpearTip'),tail:get('SpearTail'),
          log:{name:g.name,bodyMeshes:native.length,joints:1200,motions:{},minPadRadiusMm:Infinity,maxPadRadiusMm:0,maxGripErrorMm:0,maxTipStepM:0,maxWristStepDeg:0}}
 })
 assert.equal(wrists.size,soldiers.length)
 const schedule=new Map(replayInputs)
 const line=new T.Line3()
 for(let t=0;t<2*(replayInputs.at(-1)[0]+150);t++){
  if(schedule.has(t/2))press(actions[schedule.get(t/2)])
  tick(1/120)
  for(const s of tracks){
   const {motion,sourceId}=s.g.userData,log=s.log
   log.motions[sourceId]=motion
   const tip=position(s.tip),tail=position(s.tail),rot=s.hand.quaternion
   const held=![12,13,14,15].includes(sourceId)
   if(held){
    const palm=position(s.palm)
    if(t%11===0){
     const samples=s.verifyPalm()
     log.minPadRadiusMm=Math.min(log.minPadRadiusMm,...samples)
     log.maxPadRadiusMm=Math.max(log.maxPadRadiusMm,...samples)
    }
    const near=line.set(tail,tip).closestPointToPoint(palm,true,v())
    log.maxGripErrorMm=Math.max(log.maxGripErrorMm,near.distanceTo(palm)*1000)
   }
   if(s.prev){
    log.maxTipStepM=Math.max(log.maxTipStepM,s.prev.tip.distanceTo(tip))
    if(held)log.maxWristStepDeg=Math.max(log.maxWristStepDeg,s.prev.rot.angleTo(rot)*180/Math.PI)
   }
   s.prev={rot:rot.clone(),tip}
  }
 }
 for(const {log,g} of tracks){
  // The handle varies from the bare shaft to the raised leather seam.
  assert(log.minPadRadiusMm>17&&log.maxPadRadiusMm<23,JSON.stringify(log))
  assert(log.maxGripErrorMm<.001,JSON.stringify(log))
  assert(log.maxWristStepDeg<24,JSON.stringify(log))
  assert(log.maxTipStepM<.32,JSON.stringify(log))
  assert(g.userData.fallen>0)
 }
 return tracks.map(t=>t.log)
}
summary.formation=checkFormation()
for(const hz of [30,45,60,90,120,144]){
 f.enter(3)
 const hits=[],clips=new Set(),swings=[]
 let cursor=0
 for(let i=0;i<15*hz;i++){
  const s=f.status()
  clips.add(s.clip)
  if(s.state==='lost'||s.state==='won')break
  while(cursor<replayInputs.length&&i>=Math.round(replayInputs[cursor][0]*hz/60)){
   press(actions[replayInputs[cursor++][1]])
  }
  for(const e of tick(1/hz)){
   if(e.type==='contact')hits.push(e)
   if(e.type==='swing')swings.push(e.id)
  }
 }
 assert.equal(cursor,replayInputs.length)
 assert.deepEqual(swings,['cut','return','ram','riposte','cut','return','cleave','punish','cut'])
 const {hp,state,defended,evaded,life}=f.status()
 console.log(hz,state,hp,life,hits.length,defended,evaded)
 assert.equal(state,'won')
 assert.deepEqual([hp,hits.length,defended,evaded],[100,9,2,1])
 assert.equal(new Set(hits.map(e=>e.enemy)).size,3)
 assert.equal(hits.reduce((x,e)=>x+e.damage,0),348)
 summary.rates.push({hz,state,hp,swings,hits:hits.length,defended,evaded,clips:[...clips]})
}
// Keep a pitched side view fixed while the hero turns toward the fight.
// Measure all eight directions against the screen, independently of his yaw.
const forward=v(.28,0,-.96)
const right=v(-forward.z,0,forward.x)
function sideView(){
 camera.lookAt(camera.position.clone().add(forward).add(v(0,-.4,0)))
}
for(const mode of ['jog','guard','dodge'])for(const x of [-1,0,1])for(const z of [-1,0,1]){
 if(!x&&!z)continue
 f.enter(3)
 const b=f.bout,h=b.s.hero
 if(mode==='guard')b.input('guard',true)
 if(x)b.input(x>0?'right':'left',true)
 if(z)b.input(z>0?'forward':'back',true)
 if(mode==='dodge')b.input('dodge',true)
 let r=0,front=0
 for(let i=0;i<(mode==='dodge'?18:11);i++){
   const px=h.x,pz=h.z
   if(!i||mode!=='dodge')sideView()
   tick(1/120)
   const delta=v(h.x-px,0,h.z-pz)
   r+=delta.dot(right)
   front+=delta.dot(forward)
 }
 const travel=Math.hypot(r,front)
 const aligned=(x*r+z*front)/(Math.hypot(x,z)*travel)
 assert(aligned>.998,'wrong heading '+[mode,x,z,r,front])
 if(mode==='dodge')assert(travel>.96&&travel<1.33)
 else assert(Math.abs(travel-(mode==='guard'?.088:.163))<.005)
}
console.log('Eight camera-relative directions passed on foot, guarding and dodging.')
// A missed defence gives the player time to retreat before the next thrust.
f.enter(3)
f.bout.start()
for(let i=0;i<180&&f.status().hp===100;i++)tick(1/60)
assert(f.status().hp<100)
const rest=f.bout.s.regroupUntil
assert(rest-f.bout.s.time>1.5)
f.bout.input('back',true)
for(let i=0;i<110;i++){
  camera.lookAt(camera.position.clone().add(v(1,0,0)))
  tick(1/60)
  if(f.bout.s.time<rest)assert(!f.bout.s.intent)
}
assert(f.bout.s.hero.x<-5.5,'Retreat stopped at the old arena boundary')
f.bout.clearInput()
// Stand still for a full loss, then reset and deliberately miss while out of range.
f.enter(3)
f.bout.start()
for(let i=0;i<60*25&&f.status().state==='fighting';i++)tick(1/60)
const loss=f.status()
console.log('loss',loss.hp,loss.time)
assert.equal(loss.state,'lost')
// The advancing spear guard can walk back into the longer Ryse arc.
// Retreat further to check the same swing misses outside its actual reach.
for(const [range,expected] of [[2.3,1],[3.1,0]]){
 f.enter(3)
 assert.equal(f.status().hp,100)
 f.bout.input('back',true)
 for(let i=0;i<115&&f.status().range<range;i++){
   const {hero,foe}=f.bout.s
   camera.lookAt(camera.position.clone().add(v(foe.x-hero.x,0,foe.z-hero.z)))
   tick(1/60)
 }
 f.bout.input('back',false)
 assert(f.status().range>=range)
 if(!expected)summary.missRange=f.status().range
 press('light')
 let swings=0
 for(let i=0;i<45;i++)swings+=tick(1/60).filter(e=>e.type==='swing').length
 assert.equal(swings,1)
 assert.equal(f.status().total,expected)
}
summary.idleLossSeconds=loss.time;summary.miss=true
f.enter(3)
f.bout.input('guard',true)
for(let i=0;i<122;i++)tick(1/60)
summary.blockedHp=f.status().hp
assert.equal(summary.blockedHp,100)
f.bout.input('guard',false)
for(const i of [0,1,2]){
 f.enter(i)
 tick(1/60)
 assert(nativeHero.root.visible&&!hero.root.visible)
 const r=f.heroReport()
 assert.equal(r.pose.id,'0569')
 summary.bosses.push({index:i+1,clip:r.pose.clip})
 const h=f.bout.s.hero,from=v(h.x,0,h.z)
 sideView()
 f.bout.input('forward')
 tick(1/30)
 const step=v(h.x,0,h.z).sub(from).normalize()
 assert(step.dot(forward)>.999,'Duel movement ignored the camera')
 sideView()
 f.bout.input('dodge')
 tick(1/30)
 const yaw=f.bout.s.action.yaw
 assert(v(Math.sin(yaw),0,Math.cos(yaw)).dot(forward)>.999,'Duel dodge ignored the camera')
 f.enter(3)
 tick(1/60)
 assert.equal(f.status().index,3)
}
f.leave()
assert(!nativeHero.root.visible&&hero.root.visible)
assert.equal(scene.userData.combatants[0],hero.root)
fight.update(1.45,camera)
assert(summary.maxMountErrorMm<.001)
assert(summary.maxParryErrorMm<1.)
console.log('grips and parries',summary.maxMountErrorMm,summary.maxParryErrorMm)
mkdirSync('captures/Vanguard',{recursive:true})
writeFileSync('captures/Vanguard/simulation.json',JSON.stringify(summary,null,2))
