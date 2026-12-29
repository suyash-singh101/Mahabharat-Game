import {battlefield} from './renderer.mjs'
import {company} from './company.mjs'
import {cinematography} from './camera.mjs'
import {cameraHeading} from '../movement.mjs'
import {campaign} from './game.mjs'
import {scenes} from './story.mjs'
import {battlefieldFX} from './battlefx.mjs'
import {roadScenes} from './raid.mjs'
import {promptUI} from './cue.mjs'
import {filmPlayer} from './films.mjs'
import {battleHUD} from './hud.mjs'
import {touchPanel} from './touch.mjs'
import './hud.css'
import './touch.css'
import {menuLayer} from './menus.mjs'
import {controls} from './input.mjs'
import {profile} from './profile.mjs'
import {battleSound} from './sound.mjs'
import {sun} from './emblems.mjs'
import {preloadFaceAssets,attachFacialSystem} from './faces.mjs'
import './film.css'

const params=new URLSearchParams(location.search)
const account=profile(params),{flags}=account
const game=campaign(flags),s=game.s
const sound=flags.sound?battleSound(flags):{}
const screen=document.getElementById('screen')
const canvas=document.getElementById('field')
const loader=document.getElementById('loader')
const status=loader.querySelector('[role=status]')
loader.querySelector('.wait').insertAdjacentHTML('afterbegin',sun)
function message(amount,text){
  loader.querySelector('progress').value=amount
  status.textContent=text
}
async function start(){
 flags.managedRecovery=true
 const facesReady=preloadFaceAssets()
 const world=await battlefield(canvas,flags,message)
 message(.80,'Arming the guard')
 const cast=company(world),lens=cinematography(world,cast,flags)
 cast.fx=battlefieldFX(cast)
 cast.raid=roadScenes(cast)
 game.connect(cast)
 message(.84,'Fitting the portraits')
 const facesOk=await facesReady
 const facial=facesOk?attachFacialSystem(world,cast,flags):null
 let last=0,loop=0,running=false,contextLost=false,losses=0,restores=0,player,hud,touch
 const recoveryEl=document.createElement('section')
 recoveryEl.id='recovery';recoveryEl.hidden=true
 recoveryEl.innerHTML='<div class="box"><h2>Graphics context interrupted</h2><p>Waiting for WebGL to restore while preserving your battle…</p><button type="button">Reload</button></div>'
 recoveryEl.querySelector('button').onclick=()=>location.reload()
 document.body.append(recoveryEl)
 const cues=promptUI(screen,game,flags,(...args)=>player.set(...args))
 const films=filmPlayer(document.body,flags,(token,skip)=>{
   if(!game.finishFilm(token,skip))return
   player.clear();cast.reset(s.id==='duel'&&s.mode==='play');lens.reset();facial?.reset()
   draw(0,game.advance(0),true)
   last=performance.now()
 })
 function renderWorld(dt){
   try{
     facial?.applyBoarding(s)
     world.render(dt,s)
   }finally{
     facial?.restoreBoarding()
   }
 }
 const actions={
   films,clear(){player?.clear()},
   pause(on){
     last=performance.now()
     if(on)cues.root.hidden=true
     sound.pause?.(on&&s.mode!=='title')
   },
   preference(name){
     films.volume();sound.settings?.()
     if(name==='quality'){facial?.syncQuality();world.resize()}
     if(['quality','brightness','steady'].includes(name)&&s.mode==='play'){
       facial?.prepare([])
       renderWorld(0)
     }
   },
   theatre(startId,continuous){
     if(!flags.study||flags.sound){sound.unlock?.();films.unlock?.()}
     sound.hush?.()
     player.clear();cues.root.hidden=true;hud?.hide()
     films.playTheatre(startId,continuous,()=>{
       menu.show('theatre')
       last=performance.now()
     })
   },
   tick(){sound.tick?.()},
   title(){films.clear();game.title();reset()},
   retry(){game.retry();reset()},
   begin
 }
 const menu=menuLayer(screen,game,account,actions)
 if(flags.ui)hud=battleHUD(screen,game,cast,flags,cmd=>menu.dispatch(cmd))
 player=controls(canvas,game,flags,{
   device(){menu.device();films.syncDevice()},select:side=>hud?.select(side),aim:(x,y)=>hud?.aimAt(x,y),
   resetTouch(){touch?.clear();cues.clear()},
   inFilm:()=>s.mode==='film'||films.inTheatre,
   open:()=>s.mode!=='play'||menu.open()||films.inTheatre,
   dispatch(cmd){
     sound.unlock?.()
     if(flags.ui)menu.dispatch(cmd)
     else if(s.mode==='film'||films.inTheatre){
       if(cmd==='exit')films.inTheatre?films.exitTheatre():films.finish()
       if(cmd==='confirm'||cmd==='skip')films.finish()
       if(cmd==='pause')films.pause()
       if(cmd==='blur')films.pause(true)
     }else if(cmd==='confirm')s.mode==='loss'?actions.retry():begin()
   }})
 if(flags.ui)touch=touchPanel(hud,game,flags,player)
 function draw(dt,events=[],immediate=false){
   if(contextLost)return
   for(const e of events){
     if(e.type==='save')account.record(e.save)
     if(e.type==='end'&&game.checkpoint)account.record(game.checkpoint,{stats:{...s.stats},elapsed:s.elapsed})
   }
   sound.update?.(s,events,films.inTheatre)
   player.vibrate(events)
   if(films.inTheatre){
     films.update(dt)
     return
   }
   if(s.mode==='film'){
     if(films.active?.film!==s.film){
       player.clear();cues.root.hidden=true;hud?.hide()
       films.play(s.film)
     }
     films.update(dt)
     return
   }
   if(s.mode!=='end'){
     facial?.prepare(events)
     cast.pose(s,dt,events)
     cast.fx.update(s,events)
     cast.raid.update(s,events)
     lens.update(s,dt,immediate)
     cast.look(s)
     renderWorld(dt)
     cues.update(s,cast,world.camera)
   }
   hud?.update();touch?.update();menu.update()
 }
 function reset(){
   player.clear()
   cast.reset();lens.reset();facial?.reset()
   draw(0,game.advance(0),true)
   last=performance.now()
 }
 function begin(save,preview,opening=false){
   if(!flags.study||flags.sound){sound.unlock?.();films.unlock?.()}
   films.clear()
   if(menu.open())menu.show('')
   game.start(save,preview,opening)
   reset()
 }
 function advance(dt){
   player.pad()
   if(contextLost)return []
   if(films.inTheatre){films.update(dt);return []}
   if(menu.blocked())return []
   const events=game.advance(dt,cameraHeading(world.camera))
   draw(dt,events)
   return events.map(o=>o.type)
 }
 const dtRing=[1/60,1/60,1/60,1/60,1/60]
 let dtIdx=0,dtDrift=0
 function smoothDt(raw){
   if(flags.study||raw<=0||raw>.065){dtDrift=0;return raw}
   dtRing[dtIdx]=raw;dtIdx=(dtIdx+1)%5
   const sorted=dtRing.slice().sort((a,b)=>a-b)
   const med=(sorted[1]+sorted[2]+sorted[3])/3
   const out=Math.max(.004,Math.min(.065,med+Math.max(-.004,Math.min(.004,dtDrift*.3))))
   dtDrift=Math.max(-.02,Math.min(.02,dtDrift+(raw-out)))
   return out
 }
 function frame(ms){
   loop=0
   if(!running||contextLost)return
   const raw=Math.min(.1,Math.max(0,ms-last)*.001)
   last=ms
   advance(smoothDt(raw))
   if(running&&!contextLost)loop=requestAnimationFrame(frame)
 }
 function run(){running=true;cancelAnimationFrame(loop);last=performance.now();if(!contextLost)loop=requestAnimationFrame(frame)}
 function stop(){running=false;cancelAnimationFrame(loop);loop=0}
 let wasRunningBeforeLoss=false
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   if(contextLost)return
   contextLost=true;losses++
   wasRunningBeforeLoss=running
   cancelAnimationFrame(loop);loop=0
   player.clear()
   sound.pause?.(true)
   recoveryEl.querySelector('h2').textContent='Graphics context interrupted'
   recoveryEl.querySelector('p').textContent='Waiting for WebGL to restore while preserving your battle…'
   recoveryEl.hidden=false
 },false)
 canvas.addEventListener('webglcontextrestored',async()=>{
   await Promise.resolve()
   if(world.renderer.getContext()?.isContextLost?.())return
   recoveryEl.querySelector('h2').textContent='Restoring battlefield graphics'
   recoveryEl.querySelector('p').textContent='Rebuilding lighting, shadows and reflections…'
   try{
     world.rebuildGpu()
     facial?.onContextRestored()
     contextLost=false;restores++
     recoveryEl.hidden=true
     sound.pause?.(menu.open()&&s.mode!=='title')
     if(s.mode!=='film'&&s.mode!=='end'&&!films.inTheatre)draw(0,[],true)
     last=performance.now()
     if(wasRunningBeforeLoss)run()
   }catch(err){
     console.error('Context restore failed:',err)
     recoveryEl.querySelector('h2').textContent='Graphics restore failed'
     recoveryEl.querySelector('p').textContent=(err?.message||'WebGL restore error')+'. Reload to restart.'
     recoveryEl.hidden=false
   }
 },false)
 // Let the browser paint between the initial shader work and the field
 // probe. These are the only warm-up draws, all before the input clock.
 const show=async (amount,label)=>{
   message(amount,label)
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 }
 await show(.86,'Drawing the formation')
 draw(0,[],true)
 await show(.90,'Compiling shaders')
 await world.prewarm()
 await show(.94,'Catching the light')
 world.bake()
 await show(.975,'Taking the reins')
 draw(0);draw(0)
 menu.show('title')
 message(1,'Ready')
 if(flags.study)loader.remove()
 else{
   loader.classList.add('finished')
   setTimeout(()=>loader.remove(),530)
 }
 if(flags.study){
   window.__CHAKRA__={hud,touch,world,cast,lens,game,s,flags,account,films,menu,sound,player,facial,draw,begin,advance,
     recovery:()=>({contextLost,losses,restores,running}),
     scene(id,age=0){
       const q=scenes.find(o=>o.id===id)
       flags.assist=true
       begin(q.checkpoint&&id!=='charge'?{version:1,id,hero:{x:-.65,z:1.13,yaw:2.86},hp:100,time:2,elapsed:2,charge:58,lane:0,meters:230}:null,id)
       if(age)advance(age)
     },
     run,stop,title(){actions.title();menu.show('title')},ready:true}
 }else run()
}
start().catch(e=>{
 status.textContent='Unable to take the field. '+e.message
 loader.querySelector('progress').hidden=true
 const button=loader.querySelector('button')
 button.hidden=false;button.onclick=()=>location.reload()
 console.error(e.stack)
 if(flags.study)window.__CHAKRA__={error:e.message}
})
