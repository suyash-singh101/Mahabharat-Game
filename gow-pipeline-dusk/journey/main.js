import {scenes} from './story.mjs'
import {filmPlayer} from './films.mjs'
import './hud.css'
import './touch.css'
import {menuLayer} from './menus.mjs'
import {controls} from './input.mjs'
import {profile} from './profile.mjs'
import {battleSound} from './sound.mjs'
import {sun} from './emblems.mjs'
import './film.css'
import {frameClock} from '../akasha/pacing.mjs'

const params=new URLSearchParams(location.search)
const account=profile(params),{flags}=account
// Input and menus keep this same state object through the first checkpoint.
// The simulation imports the actor motion banks, which the title never needs.
const s={mode:'title'}
const session={s,game:null}
async function loadCampaign(){
  const {campaign}=await import('./game.mjs')
  return session.game??=campaign(flags,s)
}
const sound=flags.sound?battleSound(flags):{}
const screen=document.getElementById('screen')
const canvas=document.getElementById('field')
const loader=document.getElementById('loader')
const status=loader.querySelector('[role=status]')
loader.querySelector('.wait').insertAdjacentHTML('afterbegin',sun)
const bar=loader.querySelector('progress')

let field,player,starting=false,queuedCut,frameId,previous=0
const eager=flags.study||location.protocol==='file:'
const films=filmPlayer(document.body,flags,(...args)=>{
  if(field)field.finishFilm(...args)
  else{
    // A skip (or a short connection stall at the end of the film) can
    // beat the field. Keep the original token and freeze the input clock.
    queuedCut=args
    loader.hidden=false
  }
},cut=>field?.stageReturn(cut)??Promise.resolve(),on=>sound.pause?.(on||field?.recovery().contextLost))

function message(amount,text){
  bar.value=amount
  if(status.textContent!==text)status.textContent=text
}
function fail(error){
  cancelAnimationFrame(frameId)
  films.clear()
  sound.hush?.()
  loader.hidden=false
  if(!loader.isConnected)document.body.append(loader)
  const reason=error?.message||'A game file could not be loaded. Please try again.'
  status.textContent='Unable to take the field. '+reason
  bar.hidden=true
  const button=loader.querySelector('button')
  button.hidden=false
  button.onclick=()=>location.reload()
  console.error(error?.stack??error,error?.cause??'')
  if(flags.study)window.__CHAKRA__={error:reason}
}

const actions={
  films,clear(){player?.clear()},
  pause(on){
    field?.resetClock()
    if(on&&field)field.cues.root.hidden=true
    sound.pause?.(on&&s.mode!=='title')
  },
  preference(name){
    films.volume();sound.settings?.()
    field?.preference(name)
  },
  theatre(id,continuous){
    if(!flags.study||flags.sound){sound.unlock?.();films.unlock()}
    sound.hush?.()
    player.clear()
    if(field){field.cues.root.hidden=true;field.hud?.hide()}
    films.playTheatre(id,continuous,()=>{
      menu.show('theatre')
      field?.resetClock()
    }).catch(fail)
  },
  tick(){sound.tick?.()},
  title(){films.clear();session.game?.title();field?.reset()},
  retry(){field.resumeCheckpoint(null,true).catch(fail)},
  begin(save,preview,opening){
    if(field&&save)return field.resumeCheckpoint(save).catch(fail)
    if(field)return field.begin(save,preview,opening)
    if(starting)return
    starting=true
    sound.unlock?.()
    films.unlock()
    player.clear()
    enter(save,opening).catch(fail)
  }
}
async function enter(save,opening){
  loader.hidden=false
  if(!opening)return prepare({save})
  message(.01,'The thirteenth day')
  const game=await loadCampaign()
  loader.hidden=true
  game.start(null,null,true)
  const events=game.advance(0)
  sound.update?.(s,events)
  // Give the prologue's art and dialogue first use of the connection.
  const movie=films.play(s.film)
  await Promise.race([movie,new Promise(resolve=>setTimeout(resolve,1800))])
  return prepare({events})
}
const menu=menuLayer(screen,session,account,actions)
player=controls(canvas,session,flags,{
   device(){menu.device();films.syncDevice()},select:side=>field?.hud?.select(side),aim:(x,y)=>field?.hud?.aimAt(x,y),
   resetTouch(){field?.touch?.clear();field?.cues.clear()},
   inFilm:()=>s.mode==='film'||films.inTheatre,
   open:()=>s.mode!=='play'||field?.resuming()||menu.open()||films.inTheatre,
   dispatch(cmd){
     if(field?.resuming()&&cmd!=='blur')return
     sound.unlock?.()
     if(flags.ui)menu.dispatch(cmd)
     else if(s.mode==='film'||films.inTheatre){
       if(cmd==='exit')films.inTheatre?films.exitTheatre():films.finish()
       if(cmd==='confirm'||cmd==='skip')films.finish()
       if(cmd==='pause')films.pause()
       if(cmd==='blur')films.pause(true)
     }else if(cmd==='confirm')s.mode==='loss'?actions.retry():actions.begin()
   }})

// Navigation and cinematics use the same controls and audio element
// throughout. Hand the animation loop to the field exactly once.
const delta=frameClock()
function frontFrame(ms){
  const dt=delta(Math.min(.1,Math.max(0,ms-previous)*.001))
  previous=ms
  player.pad()
  if(films.active){
    if(s.mode==='film')sound.update?.(s,[],films.active)
    films.update(dt)
  }
  frameId=requestAnimationFrame(frontFrame)
}
async function prepare(launch){
  const audio=sound.load?.()
  const [{startField},game]=await Promise.all([import('./prepare-field.mjs'),loadCampaign()])
  const ready=await startField({game,account,sound,canvas,screen,menu,films,player,message})
  await audio
  cancelAnimationFrame(frameId)
  field=ready
  document.body.classList.remove('at-title')
  if(!launch)menu.show('title')
  else if(launch.events){
    // Only replace a checkpoint after successful preparation. A failed
    // load leaves the previous battle resumable.
    for(const e of launch.events)if(e.type==='save')account.record(e.save)
    if(queuedCut)field.finishFilm(...queuedCut)
  }else if(launch.save)await field.resumeCheckpoint(launch.save)
  else field.begin(launch.save)
  message(1,'Ready')
  if(launch||flags.study||loader.hidden)loader.remove()
  else{
    loader.classList.add('finished')
    setTimeout(()=>loader.remove(),300)
  }
  if(flags.study){
    const {begin,advance}=field
    window.__CHAKRA__={...field,game,s,flags,account,films,menu,sound,player,
     scene(id,age=0){
       const q=scenes.find(o=>o.id===id)
       flags.assist=true
       begin(q.checkpoint&&id!=='charge'?{version:1,id,hero:{x:-.65,z:1.13,yaw:2.86},hp:100,time:2,elapsed:2,charge:58,lane:0,meters:230}:null,id)
       if(age)advance(age)
     },
     title(){actions.title();menu.show('title')},ready:true}
  }else field.run()
}
if(eager)prepare().catch(fail)
else{
  document.body.classList.add('at-title')
  loader.hidden=true
  menu.show('title')
  frameId=requestAnimationFrame(frontFrame)
}
