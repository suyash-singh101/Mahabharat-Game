import {gameModel} from './delivery/client.mjs'
import {yieldTask} from './akasha/loading.mjs'
import {flankBull} from './akasha/deployment.mjs'
import {createDrill} from './drill.mjs'
import {finish} from './fighter-finish.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {material} from './enemy-line.mjs'
import motion from './motion/hero.json' with {type:'json'}
import {createEffects} from './effects.mjs'
import {dressEnemy} from './champions.mjs'
import {buildEquipment} from './native-rig/formation.mjs'
import {encounters} from './native-rig/encounters.mjs'
import {createWeaponRig,fitSoldier} from './grip.mjs'
import {createBossStage} from './boss-stage.mjs'
export const duration=16.5
export const chapters=[[0,'First rank'],[2.02,'The counter'],[4.98,'Arrow flight'],[6.6,'War elephant'],[8.98,'Second rank'],[11.95,'The opening'],[13.63,'Last volley']]
const {sin,cos,PI,abs,min,max,exp,atan2}=Math
const V=(...v)=>new T.Vector3(...v),Y=V(0,1,0)
const {clamp,lerp,smoothstep:ease}=T.MathUtils
const pulse=(t,c,w)=>exp(-(((t-c)/w)**2))
const h=PI*.5
const hits=[1.45,2.98,4.48,5.95,9.85,11.45,12.96,14.74]
// Slow the bodies as the weapons meet, then recover to the original clock.
export function fightTime(time){
 for(const hit of hits)if(abs(time-hit)<.38)return time-.84*(time-hit)*pulse(time,hit,.135)
 return time
}
const beats=[[0,.93,'Approach'],[.95,1.95,'Block'],[1.95,2.43,'Approach'],[2.43,3.63,'Slash'],[3.73,5.23,'Heavy'],[5.45,6.45,'Block'],[7.03,8.03,motion.clips.Evade?'Evade':'Dodge'],[9.35,10.35,'Block'],[10.35,10.90,'Approach'],[10.90,12.10,'Slash'],[12.21,13.71,'Heavy'],[14.24,15.24,'Block']]
function sampleHero(t) {
 let prev=0
 for(const [a,b,name] of beats){
  if(t<a)return ['Guard',(t-prev)/(a-prev)*2]
  if(t<=b)return [name,(t-a)/(b-a)*motion.clips[name].duration]
  prev=b
 }
 return ['Guard',(t-prev)/(duration-prev)*2]
}
const shots=[{i:2,origin:[-3.07,-7.2],release:5.59,hit:5.95},{i:3,origin:[4.38,-6.4],release:14.30,hit:14.74}]
function path(t){
 const walk=clamp(t/.93,0,1)
 const first=clamp((t-1.95)/.48,0,1)
 const dive=ease(t,7.03,8.03)
 const second=clamp((t-10.35)/.55,0,1)
 const x=-1.75+.88*walk+.88*first+.092*ease(t,3.89,4.42)-2.36*dive-.88*second-.092*ease(t,12.31,12.91)
 const z=.03
 const yaw=h+(PI+.429-h)*ease(t,4.94,5.47)-.429*ease(t,6.32,6.99)+h*ease(t,8.04,8.85)-(h+.867)*ease(t,13.45,14.20)-.32*ease(t,15.23,16.48)
 return [x,z,yaw]
}
function place(root,soil,x,z,yaw) {
 root.position.set(x,soil(x,z)-(root.name==='Abhimanyu'?.019:.009),z)
 root.rotation.y=yaw
}
function clipPlayer(model,animations){
 const mixer=new T.AnimationMixer(model)
 const actions=Object.fromEntries(animations.map(c=>{
  const a=mixer.clipAction(c).setLoop(T.LoopOnce,1).play()
  a.paused=a.clampWhenFinished=true
  a.weight=0
  return [c.name,a]
 }))
 let previous=null
 return (key,t)=>{
  const a=actions[key]
  if(!a)throw Error('Unbound action '+key)
  if(previous&&previous!==a)previous.weight=0
  a.time=clamp(t,0,a.getClip().duration-1e-6)
  a.weight=1
  previous=a
  mixer.update(0)
 }
}
export async function soldier(name,root,loader,rank=-1,portraits=false){
 const group=new T.Group()
 group.name=name
 // Retain the scene for node lookup, without keeping the loader's
 // binary chunk, parse caches and original materials on every soldier.
 const {scene:model,animations,parser:{associations}}=await gameModel(loader,'/gow-pipeline-dusk/assets/Enemies/'+name+'.glb')
 await yieldTask()
 const detail=finish(material('fighters',{value:0}),name,model,rank,portraits)
 model.traverse(o=>{
   const index=associations.get(o)?.nodes
   if(index!=null)o.userData.castIndex=index
   if(!o.isMesh)return
   o.castShadow=o.receiveShadow=true
   if(o.isSkinnedMesh)o.frustumCulled=false
   if(o.geometry.attributes.color)o.material=detail
 })
 const gear=dressEnemy(name,model,rank)
 group.add(model);root.add(group)
 const node=key=>model.getObjectByName(key)
 if(rank>=0)return {group,gear,node}
 // The mixer can skip writes when consecutive times are identical. Restore
 // the authored sample before evaluating a procedural override or paused frame.
 const bones=[]
 if(!name.startsWith('Elephant'))model.traverse(j=>{
   if(j.isBone||j.name==='LanceGrip')bones.push([j,j.position.clone(),j.quaternion.clone()])
 })
 const sample=clipPlayer(model,animations)
 function play(key,t,layer,clock=t){
   for(const [j,p,q] of bones){j.position.copy(p);j.quaternion.copy(q)}
   sample(key,t)
   for(const [j,p,q] of bones){p.copy(j.position);q.copy(j.quaternion)}
   layer?.()
   gear.update(clock)
 }
 const saveJoint=j=>bones.push([j,j.position.clone(),j.quaternion.clone()])
 return {group,gear,play,saveJoint,animations,node}
}
function cue(foe,t,events,offset=0){
 let prev=0
 for(const [start,key,d] of events){
  if(t<start){
   const len=start-prev,loops=max(1,Math.round(len/2))
   return foe.play('Guard',(((t-prev)/len)*loops%1)*2)
  }
  if(t<start+d)return foe.play(key,t-start)
  prev=start+d
 }
 foe.play('Guard',(t-prev+offset)%2)
}
export async function createCombat({hero,nativeHero,root,scene,soil,loader=new GLTFLoader(),portraits=false}){
 const names=['Spearman-A','Spearman-B','Archer-A','Archer-B','Elephant-A','Elephant-B']
 const [foes,clothing,library]=await Promise.all([
   Promise.all(names.map(name=>soldier(name,root,loader,-1,portraits))),
   nativeHero?Promise.all(['Spearman-A','Spearman-B','Spearman-A'].map((name,i)=>soldier(name,root,loader,i,portraits))):[],
   nativeHero?gameModel(loader,'/gow-pipeline-dusk/assets/Enemies/Vanguard-Einherjar.glb'):null
 ])
 // Avoid capturing the full source GLB in the combat controller scope.
 const unit=[]
 for(let i=0;i<clothing.length;i++){
   await yieldTask()
   unit.push(await buildEquipment(clothing[i],library,i))
 }
 await yieldTask()
 for(const f of unit){
   f.group.visible=false
   f.group.traverse(o=>{if(o.isMesh&&!o.material?.transparent)o.renderOrder=-3})
 }
 // The campaign drives its own attacks. It never seeks the standalone
 // 16-second duel, samples its legacy rig or plays its baked contacts.
 if(!hero){
   for(const foe of foes.slice(0,4)){
     const grip=fitSoldier(foe),sample=foe.play
     foe.play=(name,t,layer,clock)=>{
       sample(name,t,layer,clock)
       grip?.fit(name,t)
     }
   }
   let effects
   return {hero:nativeHero,unit,foes,soil,get effects(){return effects},
     addEffects(){effects=createEffects(root,{soil})}}
 }
 const rig=createWeaponRig({hero,foes})
 foes.slice(0,4).forEach((foe,index)=>{
   const sample=foe.play
   foe.play=(name,t,layer,clock)=>{
     sample(name,t,layer,clock)
     rig.poseFoe(index,name,t)
   }
 })
 scene.userData.combatants=[hero.root,...foes.map(f=>f.group)]
 const skeleton=Object.entries(motion.clips.Guard.rotations).map(([name])=>{
   const o=hero.model.getObjectByName(name.replaceAll('.',''))
   if(!o)throw Error('Missing hero joint '+name)
   return [name,o]
 })
 const hips=hero.model.getObjectByName('Hips'),Q=new T.Quaternion(),v=V()
 const blade=hero.model.getObjectByName('Abhimanyu_Talwar')
 const shield=hero.model.getObjectByName('Abhimanyu_LotusShield')
 const tip=()=>blade.localToWorld(V(.28746042,.9298748,.00602594))
 const disc=()=>shield.localToWorld(V(0,0,.024))
 const world=(node)=>node.getWorldPosition(V())
 function poseHero(name,t,face=t,camera=null,layer=null){
  rig.restoreHero()
  const clip=motion.clips[name],f=clamp(t*motion.fps,0,clip.hips.length-1),i=Math.floor(f),j=min(i+1,clip.hips.length-1)
  hips.position.fromArray(clip.hips[i]).lerp(v.fromArray(clip.hips[j]),f-i)
  for(const [key,joint] of skeleton){
   const r=clip.rotations[key]
   joint.quaternion.fromArray(r[i]).slerp(Q.fromArray(r[j]),f-i).normalize()
  }
  layer?.()
  rig.poseHero(name,t)
  hero.features.update(face,camera,{})
 }
 function setHero(t,camera){
   place(hero.root,soil,...path(t))
   poseHero(...sampleHero(t),t+.265,camera)
 }
 const contacts=[],arrows=[]
 // Precompute all ballistic endpoints from the animated rig. Seeking backwards
 // yields exactly the same release and impact positions as sequential playback.
 for(const [i,t] of hits.entries()){
   setHero(t)
   const block=i%4===0||i%4===3
   const point=block?disc():blade.localToWorld(V(...motion.clips[sampleHero(t)[0]].edge))
   contacts.push({t,point,block,arrow:i%4===3})
 }
 for(const shot of shots){
   const foe=foes[shot.i], [x,z]=shot.origin
   const target=contacts.find(c=>c.t===shot.hit).point
   const yaw=atan2(target.x-x,target.z-z)+.059/Math.hypot(target.x-x,target.z-z)
   place(foe.group,soil,x,z,yaw)
   foe.play('Attack',.6)
   arrows.push({...shot,from:world(foe.node('ArrowTip')),to:target})
 }
 const spears=[]
 for(const i of [0,1]){
   const s=i?-1:1
   const c=contacts[i*4].point
   const [x,z]=[c.x+s*1.96,c.z]
   place(foes[i].group,soil,x,z,-s*h)
   // The authored tip is just below shield centre. Resolve the remaining
   // horizontal reach at the same grip height instead of extending the shaft.
   const f=foes[i]
   f.play('Attack',.6)
   const grip=world(f.node('HandR')),length=grip.distanceTo(world(f.node('SpearTip')))
   const dx=Math.sqrt(length**2-(grip.z-c.z)**2-(grip.y-c.y)**2)
   f.group.position.x+=c.x+s*dx-grip.x
   spears.push({x:f.group.position.x,z})
 }
 const first=[[.85,'Attack',1.35],[2.77,'Block',.9],[4.48,'Fall',100]]
 const second=[[9.25,'Attack',1.35],[11.45,'Hit',.9],[12.96,'Fall',100]]
 const elephantZ=t=>3.12*(t-8.78)
 const ribbon=[]
 for(const c of contacts)if(!c.block){
   const keyframes=[]
   for(let j=-30;j<=48;j++){
    const t=c.t+j/120
    setHero(t)
    keyframes.push([world(blade),tip()])
   }
   ribbon.push({t:c.t,keyframes})
 }
 let fx,drill,boss
 function update(time,camera,dt=0){
   if(boss?.active)return boss.render(camera)
   if(drill?.active)return drill.tick(dt,camera)
   const t=fightTime(time)
   setHero(t,camera)
   for(const i of [0,1]){
     const f=foes[i],fall=i?12.96:4.48
     cue(f,t,i?second:first)
     f.group.userData.fallen=ease(t,fall+.11,fall+1.09)
     // Trim the final fraction of a degree at the grip against the round shield.
     const delta=t-(i?9.85:1.45)
     if(abs(delta)<.12){
       const grip=f.node('HandR'),end=world(f.node('SpearTip')),pivot=world(grip)
       const target=contacts[4*i].point
       const aim=new T.Quaternion().setFromUnitVectors(end.sub(pivot).normalize(),target.clone().sub(pivot).normalize())
       const q=grip.parent.getWorldQuaternion(new T.Quaternion())
       const local=q.clone().invert().multiply(aim).multiply(q)
       grip.quaternion.premultiply(new T.Quaternion().slerp(local,pulse(delta,0,.031)))
     }
   }
   for(const shot of shots)cue(foes[shot.i],t,[[shot.release-.6,'Attack',1.35]])
   const bull=foes[4]
   // Hoof travel and gait use a linear clock independently of hit pause.
   const z=elephantZ(time)
   place(bull.group,soil,.12,z,0)
   bull.group.visible=z<11
   bull.play('Charge',time%1)
   place(foes[5].group,soil,...flankBull)
   if(time>5&&time<7)foes[5].play('Sweep',time-5)
   else foes[5].play('Guard',(time+3-(time>=7?2:0))%4)
   fx?.(t,time,camera)
 }
 function record(t,camera){
   update(t,camera)
   const actors=scene.userData.combatants.map(group=>{
     const keys=[[-1,'translation',group.position.toArray()],[-1,'rotation',group.quaternion.toArray()]]
     group.traverse(o=>{
       const i=o.userData.castIndex
       if(i==null)return
       if(o.isBone||o.userData.portraitPiece==='eye'||/LotusShield|Talwar|Quiver/.test(o.name)){
        keys.push([i,'rotation',o.quaternion.toArray()],[i,'translation',o.position.toArray()])
        if(o.name==='Arrow')keys.push([i,'scale',o.scale.toArray()])
       }
       if(o.morphTargetInfluences?.length)keys.push([i,'weights',[...o.morphTargetInfluences]])
     })
     return keys
   })
   return {actors,arrows:arrows.map(a=>a.mesh.visible?[a.mesh.position.toArray(),a.mesh.quaternion.toArray()]:null)}
 }
 function report(){
   const active=boss?.active?boss.heroReport?.():null
   const grips=rig.report()
   if(active) return {...active,grips:{...grips,...active.grips},contacts}
   return {grips,contacts,arrows:arrows.map(({from,to})=>[from,to]),spears,tip:tip().toArray(),shield:disc().toArray(),player:hero.root.position.toArray(),
    speartips:foes.slice(0,2).map(f=>world(f.node('SpearTip')).toArray()),
    chest:foes.slice(0,2).map(f=>world(f.node('Chest')).toArray()),head:world(hero.model.getObjectByName('Head')).toArray()}
 }
 return {hero,foes,unit,poseHero,record,report,update,contacts,soil,get effects(){return fx},
   get drill(){return drill??=createDrill({hero,foes,poseHero,contacts,place,soil,fx})},get boss(){return boss},
   addEffects({campaignOnly=false}={}){
     fx=createEffects(root,{contacts,ribbon,arrows,soil,elephantZ})
     // Journey owns its fighter, collision samples, cloth fit and effects
     // cues. The standalone stages need their own controllers, but keeping
     // both sets alive in the campaign also retains every sampled edge.
     if(campaignOnly)return
     boss=createBossStage({root,hero,foes,poseHero,place,soil,fx,blade,tip,disc,shield,skeleton})
     if(nativeHero){
       boss.setNative?.(nativeHero)
       boss=encounters({boss,hero,nativeHero,unit,scene,root,soil,fx})
     }
   }
 }
}


