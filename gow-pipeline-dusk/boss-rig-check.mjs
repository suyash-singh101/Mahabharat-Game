// Replay the fitted GLBs at multiple refresh rates. Rebuild contact locations
// from the final world-space targets after both animation layers have run.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rootStep,swings,bank,unpack} from './boss-strides.mjs'
import {createCombat} from './combat.mjs'
import {strokes as allStrokes} from './boss-moves.mjs'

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
 this.root.position.set(0,0,0);this.root.quaternion.identity()
 for(const [o,p,q] of initial){o.position.copy(p);o.quaternion.copy(q)}
}}
nativeHero.root.add(nativeHero.model);root.add(nativeHero.root);nativeHero.root.visible=false
const N=n=>gl.scene.getObjectByName(n)
const fight=await createCombat({hero,nativeHero,root,scene,soil,loader})

assert.equal(byId.slice(0,1458).filter(o=>o.isBone).length,1458)
for(const id of ['0018','0035']){
  const src=gl.animations.find(c=>c.userData.id===id).tracks.find(t=>t.name==='ZeroJoint.position')
  for(let i=1;i<src.times.length;i++){
    const delta=rootStep(id,0,i)
    assert(Math.abs(delta.x+src.values[i*3]-src.values[0])<1e-6)
    assert(Math.abs(delta.z+src.values[i*3+2]-src.values[2])<1e-6)
  }
}
const zero=N('ZeroJoint'),ankles=[N('JOLeftAnkle1'),N('JORightAnkle1')]
const swordNode=N('Abhimanyu_Talwar'),shieldNode=N('Abhimanyu_LotusShield')
assert.equal(swordNode.parent,N('JORightWrist1'))
assert.equal(shieldNode.parent,N('JOLeftWrist1'))
// Independent checks use the final rendered matrices, the actual steel and
// lotus triangles and the source rotations, including subframe contacts.
import {ryseHero} from './native-rig/ryse-motion.mjs'
const witnesses=new Map()
function witness(id,side){
  const key=id+side
  if(witnesses.has(key))return witnesses.get(key)
  const wrist=N('JO'+side+'Wrist1')
  const source=gl.animations.find(c=>c.userData.id===id)
  let track=source?.tracks.find(t=>t.name===wrist.name+'.quaternion')
  if(!track&&id.startsWith('sword-')){
    const row=ryseHero[id.slice(6)],frames=row.end-row.first+1
    const index=row.keys.indexOf(wrist.name)
    assert(index>=0)
    const bytes=Buffer.from(row.q,'base64')
    const raw=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
    const values=Float32Array.from(raw.subarray(index*frames*4,(index+1)*frames*4),v=>v/32767)
    track=new T.QuaternionKeyframeTrack(wrist.name+'.quaternion',Float32Array.from({length:frames},(_,i)=>(row.first+i)/30),values)
  }
  if(!track){
    const row=bank[id],frames=row.end-row.start+1
    const index=row.q.ids.indexOf(byId.indexOf(wrist))
    assert(index>=0)
    const times=Float32Array.from({length:frames},(_,i)=>(i+row.start)/30)
    const data=unpack(row.q.samples).subarray(index*frames*4,(index+1)*frames*4)
    track=new T.QuaternionKeyframeTrack(wrist.name+'.quaternion',times,data)
  }
  const curve=track.createInterpolant()
  const test=frame=>{
    const source=new T.Quaternion().fromArray(curve.evaluate(frame/30)).normalize()
    return source.angleTo(wrist.quaternion.clone().normalize())
  }
  witnesses.set(key,test)
  return test
}
function surface(prop,steel){
  const triangles=[]
  prop.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {geometry}=mesh
    geometry.computeBoundingBox()
    if(steel&&geometry.boundingBox.max.y<.8)return
    const p=geometry.attributes.position,ix=geometry.index
    const points=Array.from({length:p.count},(_,i)=>
      prop.worldToLocal(mesh.localToWorld(v().fromBufferAttribute(p,i))))
    for(let i=0;i<ix.count;i+=3)triangles.push(new T.Triangle(points[ix.getX(i)],points[ix.getX(i+1)],points[ix.getX(i+2)]))
  })
  assert(triangles.length)
  return point=>{
    const here=prop.worldToLocal(point.clone()),nearest=v()
    let delta=Infinity
    for(const face of triangles){
      delta=Math.min(delta,face.closestPointToPoint(here,nearest).distanceToSquared(here))
      if(delta<1e-15)break
    }
    return 1000*Math.sqrt(delta)
  }
}
const onSteel=surface(swordNode,true),onDhal=surface(shieldNode,false)
const mounts=[swordNode,shieldNode].map(node=>{
  node.updateMatrix()
  const pose=node.matrix.clone()
  return ()=>Math.max(...[v(),v(0,.12,0),v(0,0,.12)].map(p=>{
    const wanted=node.parent.localToWorld(p.clone().applyMatrix4(pose))
    return node.localToWorld(p).distanceTo(wanted)*1000
  }))
})

fight.addEffects()
const {boss}=fight
function draw(dt){
  const events=boss.advance(dt,camera,target,false)
  fight.update(boss.bout.s.elapsed,camera,dt)
  return events
}
const press=(g,key)=>{g.input(key);g.input(key,false)}

const attacks=['light','light','heavy','light','heavy','heavy','light','heavy','light']
function choose(g,policy,frame,timer){
  if(policy==='guard')return
  if(policy==='light'||policy==='heavy'){
    if(frame%(policy==='light'?9:11)===0)press(g,policy)
    return
  }
  const x=g.status()
  if(x.until>0 && x.until<.18 && x.action!=='dodge' && x.action!=='guard')press(g,x.red?'dodge':'guard')
  else if(x.canFinish)press(g,'finish')
  else if(!(x.until>0&&x.until<.53) && x.time>=timer.next && (policy==='varied'||x.until<0||
    policy==='pressure'&&(x.time<1.2||['Shattered guard','Staggered','The charge'].includes(x.cue)))){
    if(!x.action||x.link&&x.age>=x.link-.07||x.reply){
      press(g,x.charge===100?'burst':attacks[timer.step++%attacks.length])
      timer.next=x.time+.19
    }
  }
}
const count={},worst={},strokes=new Set()
function check(label,mm,tolerance,info){
  assert(mm<tolerance,label+' '+mm+' mm, '+JSON.stringify(info))
  count[label]=(count[label]||0)+1
  worst[label]=Math.max(mm,worst[label]??0)
}
// The normal policies rarely wait between the second and third cut. Exercise
// that branch and the positional difference between a low feint and a ram.
const pieces=root.getObjectByName('Shattered sun dhal')
for(const delayed of [false,true]){
  const g=boss.enter(0)
  draw(0)
  assert(!pieces.visible)
  for(const key of ['light','light',delayed?'light':'heavy']){
    const before=g.s.total
    if(before===2&&delayed)for(let t=0;t<51;t++)draw(1/120)
    press(g,key)
    for(let t=0;t<100&&g.s.total===before;t++)draw(1/120)
    assert.equal(g.s.total,before+1)
  }
  const h=boss.status().lastHit
  if(delayed){
    assert.equal(h.id,'low')
    const target=fight.foes[0].node('Chest').localToWorld(v(0,.092,.148))
    target.y-=.42
    check('low',v(...h.point).distanceTo(target)*1000,1,h)
    strokes.add(h.id)
  }else{
    assert.equal(h.id,'ram')
    assert(pieces.visible)
    const hub=position(fight.foes[0].node('ShieldBoss'))
    const parts=pieces.skeleton.bones
    assert.equal(parts.length,8)
    assert(parts.every(p=>p.position.distanceTo(hub)<.34))
    for(let t=0;t<36;t++)draw(1/120)
    assert(parts.every(p=>p.position.distanceTo(hub)>.36))
    const frozen=parts.map(p=>p.position.clone())
    draw(0)
    assert.deepEqual(parts.map(p=>p.position),frozen)
  }
}
let rounds=0
for(const index of [0,1,2])for(const policy of ['light','heavy','pressure','varied','defensive','guard']){
 for(const hz of [30,45,60,90,120,144]){
   const g=boss.enter(index),s=g.s,f=fight.foes[index],timer={step:0,next:0}
   draw(0)
   assert.equal(boss.status().arrows,0)
   assert(nativeHero.root.visible&&!hero.root.visible)
   assert.equal(boss.status().pose.id,'0569')
   assert(scene.userData.combatants[0]===nativeHero.root)
   g.start()
   if(policy==='guard')g.input('guard')
   for(let frame=0;frame<90*hz&&s.state==='fighting';frame++){
     choose(g,policy,frame,timer)
     const events=draw(1/hz)
     const a=s.action,info={index,policy,hz,frame,id:a?.id,foe:s.intent?.id}
     for(const e of events) {
       if(e.type==='contact') {
         const h=boss.status().lastHit
         let target=f.node('Chest').localToWorld(v(0,.092,.148))
         if(a.stroke.motion==='low')target.y-=.42
         const ram=a.stroke.motion==='ram'
         if(s.boss.archer&&ram)target=f.node('Chest').localToWorld(v(0,.09,.205))
         else if(e.blocked||ram){
           target=position(f.node('ShieldBoss'))
           target.addScaledVector(target.clone().sub(position(f.node('HandL'))),21/159)
         }
         assert.equal(h?.id,e.id)
         assert.equal(boss.status().pose.id,a.form?(a.form.shield?'0054':'sword-'+a.form.clip):swings[e.id][0])
         const prop=ram?shieldNode:swordNode
         const {id,frame}=boss.status().pose
         for(const side of ['Left','Right'])assert(witness(id,side)(frame)<.0001,'Native wrist changed on '+e.id)
         check('surface',prop===shieldNode?onDhal(target):onSteel(target),.1,info)
         check('mounted',prop.localToWorld(v(...h.local)).distanceTo(target)*1000,1,info)
         strokes.add(e.id)
         check('contact',v(...h.point).distanceTo(target)*1000,1,info)
       }
       if(e.type==='parry'||e.type==='guardHit'){
         const {spear,shield}=boss.status()
         check('lotus',onDhal(v(...shield)),.1,info)
         check('defense',v(...spear).distanceTo(v(...shield))*1000,1,info)
       }
       if(e.type==='slam')check('slam',Math.abs(boss.status().spear[1]-.025)*1000,1,info)
       if(e.type==='loose'){
         const {arrows}=boss.status()
         assert(arrows>=(e.id==='volley'?8:e.id==='fan'?5:1)&&arrows<=28)
       }
       if(e.type==='miss'){
         // A miss and an enemy strike can occur in the same 120 Hz tick.
         assert(!events.some(hit=>hit.type==='contact'&&hit.serial===e.serial))
         if(a?.serial===e.serial)assert.equal(a.connected,false)
         else assert.equal(a?.id,'hurt')
       }
       if(['contact','guardHit','parry','slam'].includes(e.type)){
         const {foes}=fight.report().grips
         check('grips',Math.max(...mounts.map(test=>test()),foes[index].shaftErrorMm??0),1,info)
       }
     }
     if(s.lane){
       const l=s.lane,x=f.group.position.x-l.x,z=f.group.position.z-l.z
       const along=x*Math.sin(l.angle)+z*Math.cos(l.angle)-(s.time-l.at)*5.91+2.10
       const away=x*Math.cos(l.angle)-z*Math.sin(l.angle)
       if(Math.abs(along)<1.94)assert(Math.abs(away)>1.4,'Guard in elephant lane')
     }
     // Only vertical motion stays on the bone after horizontal extraction.
     const rootPoint=position(zero)
     check('root',Math.hypot(rootPoint.x-s.hero.x,rootPoint.z-s.hero.z)*1000,.1,info)
     const low=Math.min(position(ankles[0]).y,position(ankles[1]).y)
     check('belowFloor',Math.max(0,-low)*1000,1,{...info,pose:boss.status().pose})
     const point=swordNode.localToWorld(v(.28746042,.9298748,.00602594))
     check('bladeBelowFloor',Math.max(0,-point.y)*1000,1,{...info,pose:boss.status().pose})
     shieldNode.updateWorldMatrix(true,false)
     const m=shieldNode.matrixWorld.elements
     const rim=m[13]-.275*Math.hypot(m[1],m[5])-.04*Math.abs(m[9])
     check('rimBelowFloor',Math.max(0,-rim)*1000,1,info)
   }
   assert(['won','lost'].includes(s.state))
   if(s.state==='lost'&&policy==='guard'&&hz===60){
     for(let k=0;k<205;k++){
       draw(1/60)
       shieldNode.updateWorldMatrix(true,false)
       const m=shieldNode.matrixWorld.elements
       assert(m[13]>.275*Math.hypot(m[1],m[5])+.04*Math.abs(m[9]))
     }
     const {head,tip}=fight.report()
     assert(head[1]<.25&&tip[1]>0&&tip[1]<.09)
   }
   rounds++
 }
}
boss.leave()
assert(!nativeHero.root.visible&&hero.root.visible)
assert.equal(scene.userData.combatants[0],hero.root)
fight.update(1.45,camera)
const restored=fight.report()
assert(v(...restored.speartips[0]).distanceTo(v(...restored.shield))<.001)
assert.deepEqual(strokes,new Set(Object.keys(allStrokes)))
console.log('Boss rig passed', {rounds,moves:strokes.size,count,maxErrorMillimeters:worst})
