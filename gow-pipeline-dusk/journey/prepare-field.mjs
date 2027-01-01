import {prepareField,waitForGPU} from '../akasha/warmup.mjs'
import {yieldTask} from '../akasha/loading.mjs'
import {frameClock} from '../akasha/pacing.mjs'
import {battlefield} from './renderer.mjs'
import {company} from './company.mjs'
import {cinematography} from './camera.mjs'
import {prepareLens} from './sightlines.mjs'
import {cameraHeading} from '../movement.mjs'
import {campaign} from './game.mjs'
import {approachTime} from './ride.mjs'
import {fieldReadAhead} from './read-ahead.mjs'
import {battlefieldFX} from './battlefx.mjs'
import {prepareRoadScenes} from './raid.mjs'
import {promptUI} from './cue.mjs'
import {battleHUD} from './hud.mjs'
import {touchPanel} from './touch.mjs'
import {preloadFaceAssets,attachFacialSystem} from './faces.mjs'

// The menu, controls and film clock are already running when this module
// arrives. Only the private preview clock may move during field preparation.
export async function startField({game,account,sound,canvas,screen,menu,films,player,message}){
 const {s}=game,{flags}=account
 flags.managedRecovery=true
 await yieldTask()
 const facesReady=preloadFaceAssets()
 const world=await battlefield(canvas,flags,message)
 message(.80,'Arming the guard')
 await yieldTask()
 sound.prepare?.()
 await yieldTask()
 const cast=await company(world)
 await yieldTask()
 const lens=cinematography(world,cast,flags,await prepareLens(world))
 await yieldTask()
 cast.fx=battlefieldFX(cast)
 await yieldTask()
 cast.raid=await prepareRoadScenes(cast)
 game.connect(cast)
 message(.84,'Fitting the portraits')
 const facesOk=await facesReady
 const facial=facesOk?attachFacialSystem(world,cast,flags):null
 const readAhead=fieldReadAhead(world.scene,facial)
 let last=0,loop=0,running=false,contextLost=false,losses=0,restores=0,hud,touch
 const recoveryEl=document.createElement('section')
 recoveryEl.id='recovery';recoveryEl.hidden=true
 recoveryEl.innerHTML='<div class="box"><h2>Graphics context interrupted</h2><p>Waiting for WebGL to restore while preserving your battle…</p><button type="button">Reload</button></div>'
 recoveryEl.querySelector('button').onclick=()=>location.reload()
 document.body.append(recoveryEl)
 const cues=promptUI(screen,game,flags,(...args)=>player.set(...args))
 let preparedCut=null
 function finishFilm(token,skip,following){
   readAhead.stop()
   const staged=preparedCut===s.film&&!!preparedCut&&!skip
   if(!game.finishFilm(token,skip))return
   preparedCut=null
   player.clear()
   if(!staged){cast.reset();lens.reset();facial?.reset()}
   draw(0,game.advance(0),true,staged,following)
   last=performance.now()
 }
 // Run the actual motion, lighting and weapon passes on an isolated clock.
 // The first moving arrow uses a different program from the empty quiver.
 // The spear also needs the pickup pose and its changing camera and shadows.
 // No preview events go to controls, audio, saves or the live campaign.
 const preview=campaign({...flags,study:true,interludes:false})
 preview.connect(cast)
 const refresh=()=>new Promise(requestAnimationFrame)
 // During loading the previous rehearsal can still be compiling on the
 // driver even after rAF fires. Wait off the main thread for both clocks.
 const readyForShot=()=>Promise.all([refresh(),waitForGPU(world.renderer)])
 async function primeOpening(id,save=null,cancelled=()=>contextLost,next=readyForShot){
   cast.reset();lens.reset();facial?.reset()
   preview.start(save,id)
   if(id==='duel'){
     // The first lock reveals both faces together, at a closer shadow
     // and skin detail than the opening view. Exercise both sets of
     // buffers on the private clock under the outgoing film's fade.
     // The film cut clears the previous file before either duel view.
     preview.s.phase=2
     const events=preview.advance(1.25)
     if(!preview.s.clinch||cancelled())return
     drawField(preview.s,1/60,events,true)
     await next()
     if(!cancelled())drawField(preview.s,1/60,preview.advance(1/60),false)
     return
   }
   drawField(preview.s,0,preview.advance(0),true)
   await next()
   if(cancelled())return
   if(id==='charge'){
     // Cutting the standard introduces the splinter materials and two
     // programs that no other opening shot draws. Use the authored beat
     // so the arrow and debris are actually in the camera's frustum.
     const beat=preview.s.scene.beats.find(b=>b.effect==='pennant')
     if(!beat)return
     drawField(preview.s,1/60,preview.advance(beat.at+1/60),true)
     await next()
     if(cancelled())return
     preview.press(beat.key);preview.press(beat.key,false)
     drawField(preview.s,1/60,preview.advance(beat.contact+1/60),false)
     // Carry visible chips through the following shadow pass and finish
     // a whole four-frame lighting cycle before returning to the title.
     await next()
     if(!cancelled())drawField(preview.s,1/60,preview.advance(1/60),false)
     return
   }
   const key=id==='crossfire'?'light':id==='vanguard'?'spear':null
   if(key){preview.press(key);preview.press(key,false)}
   drawField(preview.s,1/60,preview.advance(1/60),false)
   if(!key)return
   await next()
   if(cancelled())return
   // Step the private simulation through release or pickup, then present
   // the result once. Both events are driven by the normal 120 Hz ticks.
   drawField(preview.s,1/60,preview.advance(id==='crossfire'?.22:.29),false)
   if(id==='vanguard'){
     // The pickup alone never draws the moving shaft, its ground contact
     // or the guard's fall. Follow the actual throw through impact. The
     // four samples complete one lighting cycle and share the same fence
     // budget as the pickup after a film.
     const throwAction=preview.s.action
     if(throwAction?.id!=='spear')return
     const {hit,span}=throwAction
     for(const age of [hit-.19,hit+1/60,hit+.18,span]){
       await next()
       if(cancelled())return
       const dt=throwAction.start+age-preview.s.time
       if(dt>0)drawField(preview.s,1/60,preview.advance(dt),false)
     }
   }
   if(save&&id==='crossfire'){
     // The reserve is absent from the opening shot. Sample the turn
     // once with both flanks close enough to use their near geometry.
     await next()
     if(cancelled())return
     const enter=preview.s.riders.at(-1).delay+approachTime
     const events=preview.advance(enter-preview.s.age)
     drawField(preview.s,1/60,events,true)
   }
 }
 // After a long film, the browser can have paged out the facial fields
 // and movement buffers. Bring them back before resuming the input clock.
 // The held view never advances simulation, consumes events or writes saves.
 async function stageReturn(cut){
   readAhead.stop()
   const cancelled=()=>contextLost||s.film!==cut
   // A dormant field can submit several cheap CPU frames while the
   // GPU is still paging in the first one. Limit the preview to one
   // outstanding frame. Never block the JS thread or delay a skip.
   const gl=world.renderer.getContext()
   // The first preview alone can take a second after a long film.
   // Give speculative shots a separate limit so they cannot consume
   // the time needed to settle the actual view. These are upper bounds,
   // not fixed delays. A responsive GPU returns on the next refresh.
   const previewBy=performance.now()+1650
   // The speculative budget controls which shots we submit. A submitted
   // shot must still retire before queuing another. Give a very slow driver
   // a separate watchdog, and keep checking skip and loss every refresh.
   const deadline=performance.now()+6000
   async function drain(){
     if(cancelled()||performance.now()>=deadline)return refresh()
     const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
     if(!fence)return refresh()
     gl.flush()
     try{
       let stamp
       do{
         stamp=await refresh()
       }while(!cancelled()&&performance.now()<deadline&&
         gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
       return stamp
     }finally{
       if(!contextLost)gl.deleteSync(fence)
     }
   }
   await refresh()
   if(cancelled())return
   if(s.id==='crossfire'||s.id==='vanguard'||s.id==='duel'){
     const stopPreview=()=>cancelled()||performance.now()>=previewBy
     // Bull follows Crossfire with no intervening cut. Sample just its
     // dormant maps in the same batch as the first private chariot draw.
     if(s.id==='crossfire')world.primeBull()
     await primeOpening(s.id,game.checkpoint,stopPreview,drain)
     if(!cancelled())await drain()
     if(cancelled())return
   }
   // Present play to the camera without changing the live clock. The
   // terrain and cloth solvers use the incoming round as a reset key.
   // A completed opening has already played the prince's line. Hold
   // the same expression as finishFilm, including its prologue flag.
   const held={...s,mode:'play',film:null,liveRound:s,prologue:cut.id==='opening'||s.prologue}
   cast.reset();lens.reset();facial?.reset()
   // A fitted face uses different vertex buffers from a distant one.
   // Submit them in the first held draw, before restoring the starting
   // pose. A CPU-only rehearsal leaves the uploads for the camera turn.
   const portraits=flags.quality!=='fast'&&(s.scene.kind==='fight'||s.id==='crossfire')?closeUps:null
   drawField(held,0,[],true,portraits)
   if(portraits)facial.reset()
   await drain()
   if(cancelled())return
   drawField(held,0,[],false)
   // Build the incoming objective, gauges and key labels behind the
   // opaque film. Let the browser lay them out before enabling input.
   hud?.update(true)
   // Only measure delivery once the cold GPU work has actually
   // finished. Check a short burst at normal cadence as well.
   let stamp=await drain(),steady=0
   const settleBy=Math.min(deadline,performance.now()+220)
   while(!cancelled()&&steady<3&&performance.now()<settleBy){
     drawField(held,0,[],false)
     const next=await refresh()
     steady=next-stamp<=1000/45?steady+1:0
     stamp=next
   }
   if(cancelled())return
   await drain()
   if(!cancelled())preparedCut=cut
 }
 function renderWorld(dt,state=s,portraits){
   try{
     facial?.applyBoarding(state)
     world.render(dt,state,portraits)
   }finally{
     facial?.restoreBoarding()
   }
 }
 function preference(name){
   if(name==='quality'){facial?.syncQuality();world.resize()}
   if(['quality','brightness','steady'].includes(name)&&s.mode==='play'){
     facial?.prepare([])
     renderWorld(0)
   }
 }
 if(flags.ui)hud=battleHUD(screen,game,cast,flags,cmd=>menu.dispatch(cmd))
 if(flags.ui)touch=touchPanel(hud,game,flags,player)
 function poseField(state,dt,events,immediate){
   facial?.prepare(events)
   cast.pose(state,dt,events)
   cast.fx.update(state,events)
   cast.raid.update(state,events)
   lens.update(state,dt,immediate)
   cast.look(state)
 }
 function drawField(state,dt,events,immediate,portraits){
   poseField(state,dt,events,immediate)
   renderWorld(dt,state,portraits)
 }
 function draw(dt,events=[],immediate=false,fieldReady=false,following=null){
   if(contextLost)return
   for(const e of events){
     if(e.type==='save')account.record(e.save)
     if(e.type==='end'&&game.checkpoint)account.record(game.checkpoint,{stats:{...s.stats},elapsed:s.elapsed})
   }
   sound.update?.(s,events,films.active)
   player.vibrate(events)
   if(films.inTheatre){
     films.update(dt)
     return
   }
   if(s.mode==='film'){
     if(films.active?.film!==s.film){
       player.clear();cues.root.hidden=true;hud?.hide()
       films.play(s.film,following)
     }
     readAhead.schedule(films.active)
     films.update(dt)
     return
   }
   if(s.mode!=='end'){
     if(!fieldReady)drawField(s,dt,events,immediate)
     cues.update(s,cast,world.camera)
   }
   hud?.update();touch?.update();menu.update()
 }
 function resetCast(){
   player.clear()
   cast.reset();lens.reset();facial?.reset()
   return game.advance(0)
 }
 function reset(){
   draw(0,resetCast(),true)
   last=performance.now()
 }
 function startRound(save,preview,opening=false){
   readAhead.stop()
   if(!flags.study||flags.sound){sound.unlock?.();films.unlock?.()}
   films.clear()
   if(menu.open())menu.show('')
   game.start(save,preview,opening)
 }
 function begin(save,preview,opening){
   startRound(save,preview,opening)
   reset()
 }
 // Continue and Retry can jump between unrelated cameras and cold
 // actor sets. Keep the battle at tick zero until the first complete
 // image is ready. The loader and other UI still get browser turns.
 let resuming=false
 async function resumeCheckpoint(save,retry=false){
   if(resuming||contextLost)return
   resuming=true
   const generation=losses
   const active=()=>!contextLost&&losses===generation
   try{
     if(retry)game.retry()
     else startRound(save)
     const events=resetCast()
     if(s.mode!=='play'){draw(0,events,true);return}
     await yieldTask()
     if(!active())return
     poseField(s,0,events,true)
     await yieldTask()
     if(!active())return
     try{
       facial?.applyBoarding(s)
       await world.drawCheckpoint(s,active)
     }finally{
       facial?.restoreBoarding()
     }
     if(!active())return
     draw(0,events,true,true)
     await waitForGPU(world.renderer)
   }finally{
     last=performance.now()
     resuming=false
   }
 }
 function advance(dt){
   if(resuming)return []
   player.pad()
   // A controller can activate Continue inside this very pad poll.
   if(resuming||contextLost)return []
   if(films.inTheatre){films.update(dt);return []}
   if(menu.blocked())return []
   const events=game.advance(dt,cameraHeading(world.camera))
   draw(dt,events)
   return events.map(o=>o.type)
 }
 const delta=frameClock()
 function frame(ms){
   loop=0
   if(!running||contextLost)return
   const raw=Math.min(.1,Math.max(0,ms-last)*.001)
   // A late frame still gets idle preparation for the next close-up,
   // with a smaller allowance to protect input and the compositor.
   if(facial)facial.faces.simulation.lateFrame=raw>1/45
   last=ms
   if(!resuming&&s.mode==='play'&&!menu.blocked()&&!films.inTheatre)world.pace(raw)
   advance(flags.study?raw:delta(raw))
   if(running&&!contextLost)loop=requestAnimationFrame(frame)
 }
 function run(){running=true;cancelAnimationFrame(loop);last=performance.now();if(!contextLost)loop=requestAnimationFrame(frame)}
 function stop(){running=false;cancelAnimationFrame(loop);loop=0}
 let wasRunningBeforeLoss=false
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   if(contextLost)return
   contextLost=true;losses++
   readAhead.stop()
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
     await world.restoreTextures?.()
     if(world.renderer.getContext().isContextLost())return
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
 // The opening may already be playing. Never advance it, write a save or
 // send input to the live campaign from a rehearsal.
 const show=async (amount,label)=>{
   message(amount,label)
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 }
 await show(.85,'Fitting the spear guard')
 const closeUps=await facial?.prewarm(preview.s,yieldTask)
 await show(.87,'Tracing the wheel tracks')
 await world.terrain.prepareTrails()
 await show(.88,'Drawing the formation')
 poseField(preview.s,0,[],true)
 await yieldTask()
 await world.primePose(preview.s)
 await show(.89,'Preparing the materials')
 await prepareField(world.renderer,world.scene,world.camera,
   amount=>message(.89+.018*amount,'Preparing the materials'))
 await show(.91,'Catching the light')
 await world.bake()
 await waitForGPU(world.renderer)
 await show(.92,'Compiling shaders')
 await world.prewarm(closeUps,amount=>message(.92+.02*amount,'Compiling shaders'))
 await show(.945,'Lighting the formation')
 drawField(preview.s,0,[],true)
 await waitForGPU(world.renderer)
 await show(.95,'Harnessing the chariots')
 await primeOpening('six')
 await show(.96,'Stringing the bows')
 await primeOpening('crossfire')
 await show(.97,'Lighting the arena')
 await primeOpening('vanguard')
 await show(.98,'Raising the standard')
 await primeOpening('charge')
 await show(.985,'Taking the reins')
 cast.reset();lens.reset();facial?.reset()
 preview.title()
 drawField(preview.s,0,[],true);await refresh();drawField(preview.s,0,[])

 return {begin,advance,draw,run,stop,hud,touch,cues,reset,preference,finishFilm,stageReturn,
   resumeCheckpoint,resuming:()=>resuming,
   world,cast,lens,facial,resetClock(){last=performance.now()},
   recovery:()=>({contextLost,losses,restores,running})}
}
