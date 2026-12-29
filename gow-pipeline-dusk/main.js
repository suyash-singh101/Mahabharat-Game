import '@fontsource/cinzel/latin-600.css'
import * as THREE from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {colourTransform} from './akasha/display.mjs'
import {fieldProbe} from './akasha/probe.mjs'
import {createGIBridge} from './gi-bridge.js'
import {createFroxelFog} from './froxel-fog.js'
import {createBattlefieldTerrain} from './terrain.js'
import {updateMaterialUniforms} from './materials.js'
import {createKurukshetraStage} from './calibration.js'
import {createGoWComposer} from './composer.js'
import {duration,chapters} from './combat.mjs'
import {shot} from './camera.mjs'
import {sunDetail} from './akasha/sun.mjs'
import {diffraction} from './akasha/glass.mjs'
import {photoMode} from './akasha/photo.mjs'
import {createBossControls} from './boss-ui.mjs'

import {hostShadows} from './akasha/horizon.mjs'
import {createStartup,yieldPaint} from './startup.mjs'
import {createRecovery} from './recovery.mjs'
import {initKTX2,releaseKTX2Workers} from './akasha/ktx2.mjs'

const FEATURE_KEYS = ['taa','froxelFog','skinSSS','specOcclusion','microDetail','anisoHair','groundTrails','gi3D','heroRim','filmGrade']
const params=new URLSearchParams(location.search),$=id=>document.getElementById(id)
const capture=params.has('capture')
let native=params.has('native')
const toggles={...Object.fromEntries(FEATURE_KEYS.map(k=>[k,true])),exposure:1,splitPos:.5}
function applyQualityProfile(fullQuality=native||capture){
 Object.assign(toggles,fullQuality?{
  renderScale:1,fastShadow:false,halfRateVoxel:false,voxels:1,fastFroxel:false,fastWater:false,objectMotion:true,motionLite:false,fastLens:false,lens:true,shutter:undefined,motionCrowd:true,mirror:true,waterReflection:true,sunDetail:true,contact:1,occlusion:1.29,
  pixelError:.676,bodyError:1,fieldError:1,shadowError:1.18,motionError:1.65,shadowMapSize:3072,
  retinueMainLod:false,grassError:.44,rankError:1,herdError:1,
 }:{
  renderScale:.75,fastShadow:true,halfRateVoxel:true,voxels:2,fastFroxel:true,fastWater:true,objectMotion:false,motionLite:true,fastLens:true,lens:false,shutter:0,motionCrowd:false,mirror:false,waterReflection:true,sunDetail:false,contact:.95,occlusion:-1,
  pixelError:1.25,bodyError:4.2,fieldError:2.2,shadowError:6,motionError:6,shadowMapSize:1536,
  retinueMainLod:true,grassError:1.5,rankError:2.6,herdError:2.6,
 })
}
applyQualityProfile()
const canvas=$('viewport')
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})
renderer.debug.checkShaderErrors=params.has('checkShaders')
initKTX2(renderer)
renderer.outputColorSpace=THREE.SRGBColorSpace
renderer.toneMapping=THREE.NoToneMapping
renderer.shadowMap.enabled=true
renderer.shadowMap.type=THREE.BasicShadowMap
const scene=new THREE.Scene()
const camera=new THREE.PerspectiveCamera(44,innerWidth/innerHeight,.12,2740)
const controls=new OrbitControls(camera,canvas)
controls.minDistance=.48;controls.maxDistance=364;controls.maxPolarAngle=Math.PI*.504
controls.enableDamping=false;controls.screenSpacePanning=true
const size=new THREE.Vector2()
let stage,composer,gi,terrain,fog,imprint,outer,frames=0,clock=0,prior=0,rate=1,cut='',paused=capture,mode='Film',sound=false
let waiters=[],lastStats=0,measure=0,fps=0
const track=new Audio(),foley='/gow-pipeline-dusk/assets/Foley.m4a'
track.preload='none';track.src=window.castMedia?.get(foley)??foley
track.volume=.85;track.loop=true
let backToFilm=null,beatEnd=0,soundChosen=false
const bossUI=createBossControls({
 stage:()=>stage?.fight, leave:toggleBoss, pause:setPaused, isPaused:()=>paused,
 isSound:()=>sound, now:()=>clock, history:()=>composer.resetHistory(),
 edgeQuality:value=>composer?.edgeQuality(value),
})
const photo=photoMode({camera,canvas,controls,size,stage:()=>stage,composer:()=>composer,
 paused:()=>paused,pause:setPaused,draw:()=>present(0),toggles})
function toggleBoss(index=0){
 if(!stage||mode==='Duel')return
 track.pause();beatEnd=0
 if(mode!=='Boss'){
   backToFilm={clock,mode,paused,rate,eye:camera.position.clone(),at:controls.target.clone(),fov:camera.fov,clean:document.body.classList.contains('clean')}
   clock=0;rate=1
   setPreset('Boss')
   if(!soundChosen)sound=true
   paused=false;prior=performance.now()
   document.body.classList.remove('clean')
   bossUI.enter(index)
   paint()
 }else{
   bossUI.exit()
   if(!soundChosen)sound=false
   clock=backToFilm.clock;rate=backToFilm.rate
   setPreset(backToFilm.mode)
   camera.position.copy(backToFilm.eye);controls.target.copy(backToFilm.at)
   camera.fov=backToFilm.fov;camera.updateProjectionMatrix()
   document.body.classList.toggle('clean',backToFilm.clean)
   setPaused(backToFilm.paused)
 }
 composer.resetHistory()
}
$('boss-enter').onclick=()=>toggleBoss()
function chime(at,len){
 if(!sound||paused)return
 track.currentTime=at
 track.play().catch(()=>{})
 beatEnd=performance.now()+len*1000
}
function toggleDrill(){
 if(!stage)return
 const d=stage.fight.drill
 track.pause()
 beatEnd=0
 if(!d.active){
   backToFilm={clock,mode,paused,rate,eye:camera.position.clone(),at:controls.target.clone(),fov:camera.fov}
   rate=1;track.playbackRate=rate;clock=0
   document.body.classList.remove('clean')
   d.enter(true,chime,toggleDrill)
   setPreset('Duel')
   setPaused(false)
 }else{
   d.enter(false)
   clock=backToFilm.clock;rate=backToFilm.rate;track.playbackRate=rate
   setPreset(backToFilm.mode)
   camera.position.copy(backToFilm.eye);controls.target.copy(backToFilm.at)
   camera.fov=backToFilm.fov;camera.updateProjectionMatrix()
   setPaused(backToFilm.paused)
 }
 composer.resetHistory()
}
$('duel').onclick=toggleDrill
$('resume').onclick=()=>setPaused(false)
function sync(force=false){
 if(mode==='Boss')return
 if(mode==='Duel'&&sound&&!paused)return
 if(!sound||paused){if(!track.paused)track.pause();return}
 if(force||Math.abs(track.currentTime-clock)>.076)track.currentTime=clock
 if(track.paused)track.play().catch(()=>{sound=false;paint()})
}
function resize(){
 const w=innerWidth,h=innerHeight
 renderer.setPixelRatio(native?devicePixelRatio:Math.min(devicePixelRatio,Math.sqrt(2048*1152/(w*h))))
 renderer.setSize(w,h,false)
 renderer.getDrawingBufferSize(size)
 camera.aspect=w/h;camera.updateProjectionMatrix()
 composer?.resize(size.x,size.y);photo.resize();cut=''
 $('native').textContent=native?'Native':'Auto'
 $('native').title=(native?'Use automatic resolution':'Use native resolution')+' · '+size.x+' × '+size.y
}
resize()
window.addEventListener('resize',resize)
const setTime=t=>{
 const next=THREE.MathUtils.clamp(t,0,duration-.0001)
 if(next<clock||Math.abs(next-clock)>.046)composer?.resetHistory()
 clock=next
 paint();sync()
}
function setPaused(value,source){
 if(!value&&recovery?.contextLost)return
 paused=value;$('resume').hidden=!paused;prior=performance.now()
 if(mode==='Boss')bossUI.refresh(source)
 paint();sync(true)
}
function setPreset(m){
 mode=m;controls.enabled=m==='Orbit';cut=''
 for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===mode))
}
function setCamera(eye,at){
 setPreset('Orbit')
 camera.position.fromArray(eye);controls.target.fromArray(at)
 camera.fov=43;camera.updateProjectionMatrix();controls.update();composer?.resetHistory()
}
function paint(){
 $('play').setAttribute('aria-label',paused?'Play':'Pause')
 $('play').title=paused?'Play (space)':'Pause (space)'
 $('play').classList.toggle('paused',paused)
 $('sound').setAttribute('aria-pressed',String(sound))
 $('sound').title=sound?'Mute (M)':'Sound on (M)'
 $('sound').setAttribute('aria-label',$('sound').title)
 $('speed').textContent=rate+'×'
 position()
}
function position(){
 if(mode==='Boss'||mode==='Duel'||document.body.classList.contains('clean'))return
 const label=chapters.findLast(x=>clock>=x[0])[1]
 if($('beat').textContent!==label)$('beat').textContent=label
 $('seek').value=clock
 $('seek').style.setProperty('--percent',(clock*100/duration).toFixed(2)+'%')
 $('time').textContent='0:'+String(Math.floor(clock)).padStart(2,'0')+' / 0:16'
}
const hud=()=>{document.body.classList.toggle('clean');paint()}
const replay=()=>{setTime(0);setPaused(false)}
const toggleSound=()=>{soundChosen=true;sound=!sound;if(mode==='Boss')bossUI.refresh();paint();sync(true)}
const nativeRes=()=>{native=!native;applyQualityProfile(native||capture||photo.active);resize()}
const speed=()=>{rate=rate===1?.5:rate===.5?.25:1;track.playbackRate=rate;paint();sync(true)}
const full=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{})}
for(const [id,handler] of Object.entries({play:()=>setPaused(!paused),sound:toggleSound,full,native:nativeRes,speed,replay,hide:hud,reveal:hud}))$(id).onclick=handler
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>setPreset(b.dataset.view)
$('seek').max=duration
$('seek').oninput=()=>{const requested=Number($('seek').value);setPaused(true);setTime(requested)}
for(const [t,label] of chapters.slice(1)){
 const m=document.createElement('span');m.title=label;m.style.left=(t/duration*100)+'%';$('ticks').append(m)
}
document.body.classList.toggle('clean',capture)
document.body.classList.toggle('capture',capture)
setPreset(capture?'Film':'Vista');paint()
window.addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey)return
 const key=e.key.toLowerCase()
 if(photo.key(e))return
 if(mode==='Boss'){bossUI.key(e,true);return}
 if(key==='b'&&!e.repeat){e.preventDefault();toggleBoss();return}
 if(key==='d'&&!e.repeat){e.preventDefault();toggleDrill();return}
 if(mode==='Duel'){
    e.preventDefault()
    if(e.repeat)return
    if(key==='escape')toggleDrill()
    if(key==='m')toggleSound()
    if(key==='p')setPaused(!paused)
    if(key==='r')stage.fight.drill.action('retry')
    if(key===' '||key==='a')stage.fight.drill.action('parry')
    if(key==='j'||key==='enter')stage.fight.drill.action('counter')
    return
 }
 const handler={' ':()=>setPaused(!paused),h:hud,m:toggleSound,f:full,r:replay,n:nativeRes,s:speed,
  arrowleft:()=>{setPaused(true);setTime(clock-1/60)},arrowright:()=>{setPaused(true);setTime(clock+1/60)}}[key]
 if(handler){e.preventDefault();handler()}
 if('12345'.includes(key)&&key.length===1)setPreset(['Film','Field','Tactical','Orbit','Vista'][Number(key)-1])
})
window.addEventListener('keyup',e=>{if(mode==='Boss'&&!photo.active)bossUI.key(e,false)})
window.addEventListener('blur',()=>{if(mode==='Boss'&&!photo.active)bossUI.resetInput()})
for(const event of ['pointerdown','wheel'])canvas.addEventListener(event,()=>{if(!photo.active&&mode!=='Orbit'&&mode!=='Duel'&&mode!=='Boss')setPreset('Orbit')},{capture:true,passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPaused(true)})
const api=window.__GOW__={
 ready:false,toggles,duration,setTime,setCamera,setPreset,setPaused,boss:()=>stage.fight.boss.status(),
 photo:photo.status,passage:bossUI.passage,drill:()=>stage.fight.drill.status(),get preset(){return mode},getTime:()=>clock,getCamera:()=>({pos:camera.position.toArray(),target:controls.target.toArray(),fov:camera.fov}),
 waitFrames:n=>new Promise(resolve=>waiters.push({at:frames+n,resolve})),
 resetHistory:()=>composer.resetHistory(),
 record:t=>{
   const {pos,target,fov}=shot(t,'Film',16/9)
   camera.position.copy(pos);camera.lookAt(target);camera.updateMatrixWorld()
   return {...stage.fight.record(t,camera),camera:[pos.toArray(),camera.quaternion.toArray(),fov]}
 },report:()=>stage.fight.report(),recordPerformance:(name,t)=>stage.recordPerformance(name,t),
 getStats:()=>({...composer?.getStats(),gamut:renderer.getContext().drawingBufferColorSpace,formation:stage?.army.formation.report,footfalls:terrain?.footfalls,fps,renderedFrames:frames,width:size.x,height:size.y,mode,native,paused,rate,sound})
}
// The offline renderer advances through the very same tick and draw path as
// the interactive game. Video encoding time must never change the next input.
import {handStudy} from './native-rig/study.mjs'
let recording=false,study
if(capture)api.studyRoot=()=>stage.root
if(capture)api.wetContacts=()=>scene.userData.spray.bursts.map(({start,x,z,pool,kind,power,serial,beads})=>({start,x,z,pool,kind,power,serial,beads:beads.length}))
if(capture)api.referenceBed=()=>terrain.reference()
if(capture)api.photoPlate=(key,opts={},steps=1)=>{
 if(key==='close'){photo.close();return}
 if(key){photo.open();photo.setView(key,opts)}
 for(let i=0;i<steps;i++)photo.render(true)
 return photo.status()
}
if(capture)api.handStudy=opts=>{
 if(!study)study=handStudy(stage,camera,present,composer)
 return study(opts)
}
if(capture)api.bossFrame=(dt=1/60,shot)=>{
 if(mode!=='Boss'||paused)throw Error('No active boss round')
 recording=true
 clock+=dt
 const events=bossUI.advance(dt,camera,controls.target)
 if(shot){
  camera.position.fromArray(shot.pos)
  controls.target.fromArray(shot.target)
  camera.fov=shot.fov
  camera.updateProjectionMatrix()
  camera.lookAt(controls.target)
 }
 present(dt)
 return events
}
let dtRing=[1/60,1/60,1/60,1/60,1/60],dtIdx=0,dtDrift=0
function smoothFrameDt(raw){
 if(capture||paused||raw<=0||raw>.065){dtDrift=0;return raw}
 dtRing[dtIdx]=raw;dtIdx=(dtIdx+1)%5
 const s=dtRing.slice().sort((a,b)=>a-b)
 const med=(s[1]+s[2]+s[3])/3
 const target=med+Math.max(-.004,Math.min(.004,dtDrift*.3))
 const out=Math.max(.004,Math.min(.065,target))
 dtDrift=Math.max(-.02,Math.min(.02,dtDrift+(raw-out)))
 return out
}
function frame(ts){
 if(study||recording && mode==='Boss')return
 recording=false
 const rawDt=paused||!prior?0:Math.min(.1,Math.max(0,(ts-prior)*.001))
 const dt=smoothFrameDt(rawDt)*rate
 prior=ts;clock+=dt
 if(clock>=duration&&mode!=='Boss'){clock%=duration;cut='';composer.resetHistory()}
 if(photo.active){
   photo.render()
 }else if(mode==='Boss'){
   bossUI.advance(dt,camera,controls.target)
 }else if(mode==='Duel'){
   if(beatEnd&&performance.now()>beatEnd){track.pause();beatEnd=0}
   const center=stage.hero.root.position.x*.42+.80
   controls.target.set(center,1.01,0)
   camera.position.set(-.35+.28*Math.sin(clock*.68),1.39,3.26)
   camera.position.sub(controls.target).multiplyScalar(Math.max(1,1.45/camera.aspect)).add(controls.target)
   if(camera.fov!==43){camera.fov=43;camera.updateProjectionMatrix()}
   camera.lookAt(controls.target)
 }else if(mode!=='Orbit'){
   const next=shot(clock,mode,camera.aspect)
   if(next.idx!==cut){composer.resetHistory();cut=next.idx}
   if(next.fov!==camera.fov){camera.fov=next.fov;camera.updateProjectionMatrix()}
   camera.position.copy(next.pos);controls.target.copy(next.target);camera.lookAt(controls.target)
 }else controls.update()
 if(!photo.active)present(dt)
 frames++
 if(lastStats && ts-lastStats>=570){
  fps=Math.round((frames-measure)*1000/(ts-lastStats));measure=frames;lastStats=ts
  $('fps').textContent=fps
  if(sound)sync()
 }
 if(frames%3===0)position()
 if(waiters.length)waiters=waiters.filter(w=>{if(frames<w.at)return true;w.resolve();return false})
}
let lastPhoto=false
function present(dt){
 if(photo.active!==lastPhoto){lastPhoto=photo.active;applyQualityProfile(native||capture||photo.active)}
 camera.userData.subject=camera.userData.aperture!=null?0:photo.active||mode==='Film'||mode==='Duel'||mode==='Boss'?camera.position.distanceTo(controls.target):0
 camera.updateMatrixWorld()
 gi.update(clock,toggles);terrain.update(dt,clock,toggles,mode==='Boss'?stage.fight.boss.bout?.s:null)
 if(!photo.active)stage.update(dt,clock,camera,toggles)
 updateMaterialUniforms(clock,camera,toggles,composer.getStats().frameIndex??frames)
 if(capture&&toggles.skipDisplay){terrain.sampleContacts();return}
 imprint.draw(camera,toggles)
 composer.render(clock,dt,toggles,capture?(toggles.debugView||'final'):'final')
}
let startup,recovery,booting=false
startup=createStartup({onAssetError:url=>recovery?.recordAssetError(url)})
recovery=createRecovery({
 canvas,renderer,scene,camera,
 isReady:()=>api.ready,isPaused:()=>paused,getMode:()=>mode,getClock:()=>clock,
 pauseForLoss(){
  track.pause();beatEnd=0
  setPaused(true,'context-loss')
 },
 restoreAfterLoss(saved){
  if(saved){
   setPaused(saved.wasPaused,'context-restore')
  }else setPaused(paused,'context-restore')
  prior=performance.now();lastStats=prior;measure=frames
 },
 async onRestoreGpu(){
  recovery.rebuildSkyAndField({gi,outer,imprint,fieldProbe,fog,stage,toggles,clock,resize,composer,present})
 },
 onTick:frame,
 onRetryInit:()=>{boot()},
 onStartupStatus:(status,detail)=>startup.renderUI(status,detail),
})
recovery.attach()
api.startup=()=>startup.report()
api.recovery=()=>recovery.status()
function disposePartial(){
 recovery.stopLoop()
 api.ready=false
 composer?.dispose();composer=null
 imprint?.dispose();imprint=null
 outer?.dispose();outer=null
 stage?.dispose();stage=null
 terrain?.dispose();terrain=null
 fog?.dispose();fog=null
 gi?.dispose();gi=null
 scene.userData.print?.dispose?.();scene.userData.print=null
 scene.clear()
}
async function prewarmCombatShaders(){
 const names=new Set(['Shattered sun dhal','Vanguard • spear glint','Carbon steel • cinders','Loess','Hot metal','Spear tell','Elephant lane','Spear slam','The closing ring'])
 const extraRoots=[stage?.nativeHero?.root,...(stage?.fight?.unit?.map(u=>u.group)||[]),...(stage?.fight?.foes?.map(o=>o.group)||[])]
 const savedVis=[],savedRanges=[],savedCounts=[],seen=new Set()
 const showChain=o=>{
  for(let p=o;p;p=p.parent){
   if(!p.visible&&!seen.has(p)){seen.add(p);savedVis.push(p);p.visible=true}
  }
 }
 for(const r of extraRoots)if(r){
  showChain(r)
  r.traverse(o=>{if(!o.visible&&!seen.has(o)){seen.add(o);savedVis.push(o);o.visible=true}})
 }
 scene.traverse(o=>{
  if(!names.has(o.name))return
  showChain(o)
  if(o.isMesh&&o.geometry){
   const g=o.geometry
   if(g.isInstancedBufferGeometry&&g.instanceCount===0){
    savedCounts.push([g,g.instanceCount]);g.instanceCount=1
   }else if(g.drawRange&&g.drawRange.count===0){
    savedRanges.push([g,g.drawRange.start,g.drawRange.count]);g.setDrawRange(0,3)
   }
  }
 })
 const tinyRT=new THREE.WebGLRenderTarget(8,8,{depthBuffer:true,stencilBuffer:false})
 const savedTarget=renderer.getRenderTarget()
 try{
  stage?.detail?.prewarm?.(6)
  if(typeof renderer.compileAsync==='function')await renderer.compileAsync(scene,camera)
  else renderer.compile(scene,camera)
  composer?.prewarm?.(camera)
  // Ensure Kavacha.depth shadow sampler is allocated before the 8x8 prewarm render.
  imprint?.draw?.(camera,toggles)
  // Trigger WebGLProgram.getUniforms() -> onFirstUse() at boot instead of mid-combat.
  renderer.setRenderTarget(tinyRT)
  renderer.render(scene,camera)
 }finally{
  renderer.setRenderTarget(savedTarget)
  tinyRT.dispose()
  for(const [g,c] of savedCounts)g.instanceCount=c
  for(const [g,s,c] of savedRanges)g.setDrawRange(s,c)
  for(const p of savedVis)p.visible=false
 }
}
async function init(){
 await recovery.waitIfContextLost()
 startup.beginStage('environmentAndTerrain','Preparing sky and terrain','Reading light probes and soil textures')
 await yieldPaint()
 ;[gi,scene.userData.print,scene.userData.psf]=await Promise.all([createGIBridge(renderer,scene),colourTransform(renderer,params),diffraction])
 fog=createFroxelFog(renderer,camera,gi.sunLight,toggles.fastFroxel)
 terrain=createBattlefieldTerrain(renderer,scene,gi)
 await terrain.ready
 startup.endStage('environmentAndTerrain')

 await recovery.waitIfContextLost()
 startup.beginStage('stageAndCast','Arming the front rank','Loading warriors, chariot, army and foliage')
 await yieldPaint()
 stage=await createKurukshetraStage(scene,gi,fog,terrain,{reserves:true})
 // Let the opaque foreground occlude the more expensive soil and haze.
 // Leave blended particles in their own back-to-front ordering.
 for(const actor of scene.userData.combatants)actor.traverse(o=>{
  if(o.isMesh&&!o.material?.transparent)o.renderOrder=-3
 })
 const ground=terrain.group.getObjectByName('Kurukshetra earth')
 if(ground)ground.renderOrder=5
 releaseKTX2Workers()
 startup.endStage('stageAndCast')

 if(startup.failedAssets.length){
  throw new Error('Missing asset: '+startup.shortAsset(startup.failedAssets[0]))
 }

 await recovery.waitIfContextLost()
 startup.beginStage('hostShadowBake','Baking distant host shadows','Building shadow maps and composer')
 await yieldPaint()
 const hostStart=performance.now()
 outer=hostShadows(scene,renderer,stage,terrain,gi.sunLight,fog)
 const hostBakeMs=+(performance.now()-hostStart).toFixed(1)
 imprint=sunDetail(scene,renderer,stage,gi.sunLight)
 composer=createGoWComposer(renderer,scene,camera,gi,fog,stage)
 resize()
 startup.endStage('hostShadowBake',{hostBakeMs})

 await recovery.waitIfContextLost()
 startup.beginStage('shaderCompile','Compiling battlefield shaders','Parallel shader pipeline warmup')
 await yieldPaint()
 const primeView=shot(9.3,'Vista',camera.aspect)
 camera.position.copy(primeView.pos);camera.lookAt(primeView.target)
 camera.fov=primeView.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
 gi.update(clock,toggles)
 terrain.update(0,clock,toggles,null)
 stage.update(0,clock,camera,toggles)
 updateMaterialUniforms(clock,camera,toggles,0)
 await prewarmCombatShaders()
 startup.endStage('shaderCompile')

 await recovery.waitIfContextLost()
 startup.beginStage('reflectionBake','Lighting the battlefield','Baking field reflections and priming views')
 await yieldPaint()
 // Make the reverse view and the eastern pyre visible once before playback.
 // This primes the GPU pipelines behind the loading screen at time zero.
 let firstPrime=true
 for(const t of [9.3,5.45]){
   const next=shot(t,'Vista',camera.aspect)
   camera.position.copy(next.pos);camera.lookAt(next.target)
   camera.fov=next.fov;camera.updateProjectionMatrix()
   if(firstPrime){composer.resetHistory();present(0);firstPrime=false}
   else present(1/60)
 }
 fieldProbe(renderer,scene,stage,gi)
 composer.resetHistory()
 startup.endStage('reflectionBake')

 await recovery.waitIfContextLost()
 startup.beginStage('firstPlayableFrame','Entering Kurukshetra','Preparing first playable frame')
 await yieldPaint()
 clock=0
 const startBoss=params.has('boss')||document.body.hasAttribute('data-boss')
 if(startBoss){
   toggleBoss(Math.max(0,['1','2','3','4'].indexOf(params.get('boss')||location.hash.slice(1)||document.body.dataset.boss||'')))
   bossUI.advance(0,camera,controls.target)
   stage.update(0,0,camera,toggles)
   await prewarmCombatShaders()
   composer.resetHistory();present(0)
   present(1/60)
   composer.resetHistory()
 }
 if(recovery.consumePostInitRestore()||renderer.getContext()?.isContextLost?.()){
   await recovery.waitIfContextLost()
   recovery.rebuildSkyAndField({gi,outer,imprint,fieldProbe,fog,stage,toggles,clock,resize,composer,present})
 }
 recovery.startLoop()
 await api.waitFrames(startBoss?2:3)
 if(!startBoss)clock=0
 if(mode==='Boss'&&params.has('formation'))bossUI.survey()
 if(startup.failedAssets.length){
  throw new Error('Missing asset: '+startup.shortAsset(startup.failedAssets[0]))
 }
 api.ready=true;prior=performance.now();lastStats=prior;measure=frames
 startup.endStage('firstPlayableFrame')
 startup.markReady()
 $('loading').hidden=true
}
async function boot(){
 if(booting)return
 booting=true
 startup.resetAttempt()
 recovery.noteInitAttempt()
 try{
  await init()
 }catch(err){
  disposePartial()
  recovery.noteInitError(err)
  console.error(err?.stack||err)
 }finally{
  booting=false
 }
}
boot()


