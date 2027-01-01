import {interludes} from './story.mjs'
import {smooth} from './math.mjs'
import {asset} from '../work/story-cinematics/src/assets.mjs'

// This side of the cut owns playback and the return to the game. Each
// optional module owns its sequence and audio. See CINEMATICS.md.
const sources=import.meta.glob('../../cinema/journey/*.{js,mjs}')
const library={opening:()=>import('../work/story-cinematics/src/sequence.mjs').then(m=>({
  ...m.sequence('opening',true),battleStart:58.12,battleRise:58.88
}))}
for(const [file,load] of Object.entries(sources))library[file.split('/').pop().split('.')[0]]=load

let theatrePromise=null
export function loadTheatre(){
  return theatrePromise??=import('../work/story-cinematics/src/sequence.mjs').then(m=>m.library)
}

async function chapter(id){
  return (await loadTheatre()).find(f=>f.id===id)
}
// These edits keep the picture and lip sync of The Wheel. Each has its
// own sound mix starting at zero so a cut never clips a word or a note.
async function wheelExcerpt(id,from,end,battleStart,battleRise){
  const m=await chapter('rim')
  return {...m,id,pictureOffset:from,duration:end-from,battleStart,battleRise,
    mixFor:()=>asset(id+'Game.m4a'),
    fade:t=>smooth(t,from,from+.16)*(1-smooth(t,end-.26,end))}
}
library.wreck=()=>wheelExcerpt('wreck',0,20.02,17.58,18.37)
library.disarm=()=>wheelExcerpt('disarm',20.02,28.92,3.14,7.46)
library.stand=()=>chapter('stand')
// The stand already shows the attempt to rise. Use the continuous edit.
library.lament=()=>chapter('lament')

export function filmPlayer(parent,options,finished,stageReturn,pauseScore){
  const el=document.createElement('section')
  el.id='film'
  el.hidden=true
  el.setAttribute('aria-label','Cinematic')
  el.innerHTML=`<div class="cut-stage"><canvas></canvas><div class="cut-film-title"></div>
    <div class="cut-caption"></div></div>
    <div class="cut-card"><span></span><b></b><p></p></div>
    <div class="cut-chapter" hidden></div>
    <footer><button type="button" data-play>Pause</button><button type="button" data-skip>Skip <kbd>↵</kbd></button><button type="button" data-exit hidden>Exit <kbd>Esc</kbd></button></footer>`
  parent.append(el)

  // Brief dark curtain across the 2.5D -> 3D handoff so gameplay never pops in cold.
  const curtain=document.createElement('div')
  curtain.id='film-curtain'
  curtain.hidden=true
  parent.append(curtain)

  const get=selector=>el.querySelector(selector)
  const canvas=get('canvas'),pauseButton=get('[data-play]'),skipButton=get('[data-skip]'),exitButton=get('[data-exit]')
  const stage=get('.cut-stage'),card=get('.cut-card'),chapterTag=get('.cut-chapter')
  const title=get('.cut-film-title'),line=get('.cut-caption')

  let current=null,sharedRenderer=null,curtainTimer=0,idleTimer=0,theatreDone=null,unlockToken=0
  const sharedAudio=new Audio()
  sharedAudio.preload='auto'
  let audioUnlocked=false
  const SILENT_WAV='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
  function unlock(){
    if(audioUnlocked||current?.sound)return
    audioUnlocked=true
    const tok=++unlockToken
    sharedAudio.muted=true
    sharedAudio.src=SILENT_WAV
    sharedAudio.play().then(()=>{
      if(tok!==unlockToken||current?.sound)return
      sharedAudio.pause();sharedAudio.currentTime=0;sharedAudio.muted=false
    }).catch(()=>{
      if(tok!==unlockToken)return
      sharedAudio.muted=false;audioUnlocked=false
    })
  }

  let WebGLRenderer
  function getRenderer(){
    if(sharedRenderer&&!sharedRenderer.getContext()?.isContextLost?.())return sharedRenderer
    sharedRenderer?.dispose()
    sharedRenderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'default'})
    return sharedRenderer
  }
  function updateSkipLabel(){
    const dev=options.device
    const glyph=dev==='dual'?'○':dev==='pad'?'B':dev==='touch'?'':'↵'
    const hasNext=!!current?.theatre?.queue?.length
    const label=hasNext?'Next':'Skip'
    skipButton.innerHTML=glyph?`${label} <kbd>${glyph}</kbd>`:label
    exitButton.hidden=!current?.theatre
    const exitGlyph=dev==='dual'?'○':dev==='pad'?'B':dev==='touch'?'':'Esc'
    exitButton.innerHTML=exitGlyph?`Exit <kbd>${exitGlyph}</kbd>`:'Exit'
  }
  function wakeControls(){
    el.classList.remove('quiet')
    clearTimeout(idleTimer)
    if(current&&!current.paused&&!current.card){
      idleTimer=setTimeout(()=>{if(current&&!current.paused)el.classList.add('quiet')},2800)
    }
  }
  el.addEventListener('pointermove',wakeControls,{passive:true})
  el.addEventListener('pointerdown',wakeControls,{passive:true})

  function release(c){
    if(c.released)return
    c.released=true
    // A paired chapter may still be decoding when the player exits.
    c.following?.then(item=>item?.shot.dispose?.())
    clearTimeout(idleTimer)
    if(c.sound){
      c.sound.pause()
      if(c.onError)c.sound.removeEventListener('error',c.onError)
      c.sound.removeAttribute('src')
      c.sound.load()
    }
    c.shot?.dispose?.()
    if(sharedRenderer){
      sharedRenderer.renderLists.dispose()
      try{sharedRenderer.setSize(1,1,false)}catch{}
    }
    c.shot=c.sound=c.onError=null
  }
  function revealBattlefield(){
    clearTimeout(curtainTimer)
    if(options.study||options.steady||matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
      curtain.hidden=true;curtain.classList.remove('lift')
      return
    }
    // A hidden element starts its animation on display. Never force
    // layout of the whole HUD on the first playable frame.
    curtain.hidden=false
    curtain.classList.add('lift')
    curtainTimer=setTimeout(()=>{curtain.hidden=true;curtain.classList.remove('lift')},460)
  }
  function clear(){
    if(current?.paused&&current.mod?.battleStart!=null)pauseScore?.(false)
    if(current)release(current)
    current=null;el.hidden=true;el.classList.remove('quiet','paused')
    chapterTag.hidden=true
  }
  function finish(skipped=true){
    if(!current)return
    const c=current
    if(c.theatre){
      const next=c.theatre.queue.shift()
      if(next&&(!skipped||c.theatre.skipSteps)){
        startModule(next,{...c.theatre,queue:c.theatre.queue})
        return
      }
      const done=theatreDone
      theatreDone=null
      clear()
      revealBattlefield()
      done?.(skipped)
      return
    }
    const {token}=c.film
    const following=c.following
    c.following=null
    clear()
    finished(token,skipped,following)
    if(!current)revealBattlefield()
  }
  function volume(){
    if(current?.sound)current.sound.volume=options.muted?0:(options.volume??1)
  }
  function resume(c){
    if(!c.sound||c.paused||c.failed)return
    c.sound.play().catch(e=>{
      if(current!==c||c.paused||e.name==='AbortError')return
      if(e.name==='NotAllowedError')pause(true)
      else c.failed=true
    })
  }
  function pause(force){
    if(!current)return
    const c=current
    c.paused=force??!c.paused
    if(c.mod?.battleStart!=null)pauseScore?.(c.paused)
    el.classList.toggle('paused',c.paused)
    pauseButton.textContent=c.paused?'Resume':'Pause'
    if(c.paused){
      el.classList.remove('quiet')
      clearTimeout(idleTimer)
      c.sound?.pause()
    }else{
      wakeControls()
      resume(c)
    }
  }
  function fallback(c){
    release(c)
    c.pending=false;c.card=true;c.at=0
    c.duration=c.film?.id==='lament'?2.65:1.84
    stage.hidden=true;card.hidden=false
    card.style.opacity=0
  }
  function draw(c){
    const {shot,mod,at}=c
    const renderer=getRenderer()
    const w=Math.min(2160,Math.max(2,Math.round(canvas.clientWidth*devicePixelRatio)))
    if(canvas.width!==w)renderer.setSize(w,Math.round(w*9/16),false)
    const time=at+(mod.pictureOffset??mod.offset??0)
    shot.pose(time)
    renderer.render(shot.scene,shot.camera)
    canvas.style.opacity=mod.fade?.(time)??1
    title.style.opacity=mod.title?.(time)??0
    const words=options.subtitles!==false?mod.cueAt?.(time)?.line:''
    line.hidden=!words
    line.textContent=words??''
  }
  async function startModule(mod,theatre=null){
    clear()
    const id=mod.id??'story'
    const c=current={film:{id,token:-1},theatre,at:0,wait:0,stall:0,pending:true,paused:false}
    el.hidden=false
    el.dataset.id=id
    pauseButton.textContent='Pause'
    el.classList.remove('paused','quiet')
    stage.hidden=card.hidden=true
    chapterTag.hidden=!theatre
    if(theatre){
      chapterTag.textContent=(mod.ring?mod.ring+'  ·  ':'')+(mod.name||'')
    }
    updateSkipLabel()
    try{
      const shot=await (mod.createSequence??mod.createOpening)()
      if(c!==current||!c.pending){shot.dispose?.();return}
      c.shot=shot;c.mod=mod;c.duration=mod.duration
      if(!Number.isFinite(c.duration)||c.duration<=0)throw Error('Missing film duration')
      WebGLRenderer??=(await import('three')).WebGLRenderer
      if(current!==c||!c.pending)return
      getRenderer()
      const src=mod.mixFor?.()??mod.audio
      if(src){
        ++unlockToken
        sharedAudio.muted=false
        sharedAudio.src=src
        sharedAudio.currentTime=c.mod.offset??0
        c.sound=sharedAudio
        c.onError=()=>{c.failed=true}
        c.sound.addEventListener('error',c.onError,{once:true})
        volume()
      }
      title.textContent=mod.titleText??'Chakravyuha'
      stage.hidden=false
      draw(c)
      c.pending=false
      wakeControls()
      resume(c)
    }catch(err){
      if(current!==c)return
      console.warn('Theatre cinematic unavailable',id,err)
      finish(true)
    }
  }
  function exitTheatre(){
    if(!current?.theatre)return
    const done=theatreDone
    theatreDone=null
    clear()
    revealBattlefield()
    done?.(true)
  }
  async function playTheatre(startId='opening',continuous=true,onDone=null){
    const list=await loadTheatre()
    const idx=Math.max(0,list.findIndex(item=>item.id===startId))
    const queue=continuous?list.slice(idx):[list[idx]]
    const first=queue.shift()
    if(!first){onDone?.(true);return}
    theatreDone=onDone
    await startModule(first,{queue,skipSteps:true})
  }
  async function prepareChapter(id){
    const mod=await library[id]()
    return {mod,shot:await (mod.createSequence??mod.createOpening)()}
  }
  async function play(film,following){
    clear()
    theatreDone=null
    const c=current={film,at:0,wait:0,stall:0,pending:true,paused:false}
    el.hidden=false
    el.dataset.id=film.id
    pauseButton.textContent='Pause'
    el.classList.remove('paused','quiet')
    stage.hidden=card.hidden=true
    chapterTag.hidden=true
    updateSkipLabel()
    const info=interludes[film.id]||{title:film.id}
    get('.cut-card b').textContent=info.title
    get('.cut-card p').textContent=info.caption??''
    const load=library[film.id]
    if(!load){fallback(c);return}
    try{
      const {mod:m,shot}=(following&&await following) || await prepareChapter(film.id)
      if(c!==current||!c.pending){shot.dispose?.();return}
      c.shot=shot;c.mod=m;c.duration=m.duration
      if(!Number.isFinite(c.duration)||c.duration<=0)throw Error('Missing film duration')
      WebGLRenderer??=(await import('three')).WebGLRenderer
      if(current!==c||!c.pending)return
      getRenderer()
      const src=m.mixFor?.()??m.audio
      if(src){
        ++unlockToken
        sharedAudio.muted=false
        sharedAudio.src=src
        sharedAudio.currentTime=c.mod.offset??0
        c.sound=sharedAudio
        c.onError=()=>{c.failed=true}
        c.sound.addEventListener('error',c.onError,{once:true})
        volume()
      }
      title.textContent=m.titleText??'Chakravyuha'
      stage.hidden=false
      draw(c)
      c.pending=false
      wakeControls()
      resume(c)
    }catch(err){
      if(current!==c)return
      console.warn('Cinematic unavailable',film.id,err)
      fallback(c)
    }
  }
  function update(dt){
    const c=current
    if(!c||c.paused||c.returning)return
    if(c.prepared){finish(false);return}
    if(c.pending){
      if((c.wait+=dt)>15)c.theatre?finish(true):fallback(c)
      return
    }
    if(c.card){
      c.at+=dt
      card.style.opacity=smooth(c.at,.036,.314)*(1-smooth(c.at,c.duration-.326,c.duration))
    }else{
      if(c.sound&&!c.failed){
        const t=Math.max(0,c.sound.currentTime-(c.mod.offset??0))
        c.stall=Math.abs(t-c.at)<.0001?c.stall+dt:0
        c.at=c.sound.ended?c.duration:t
        if(c.stall>4){c.sound.pause();c.failed=true}
      }else c.at+=dt
      try{draw(c)}
      catch(err){console.warn('Cinematic interrupted',err);c.theatre?finish(true):fallback(c);return}
      // Decode only the second half of a paired cut, during the quiet
      // close-up. Leave the shared canvas and audio on the current shot.
      const next=c.film.rest?.[0]
      if(next&&!c.following&&library[next]&&c.duration-c.at<5){
        c.following=prepareChapter(next).catch(()=>null)
      }
    }
    if(c.at>=c.duration){
      if(!stageReturn||c.theatre||!c.film.next||c.film.rest.length){finish(false);return}
      // Release the movie on its final black frame. Its texture disposal,
      // audio teardown and canvas resize can otherwise stall the first
      // playable frame, even when the field GPU fence has already passed.
      c.returning=true
      stage.hidden=card.hidden=true
      release(c)
      stageReturn(c.film).catch(err=>console.warn('Field preparation interrupted',err)).finally(()=>{
        if(current===c){c.returning=false;c.prepared=true}
      })
    }
  }
  function dispose(){
    clear()
    clearTimeout(curtainTimer)
    sharedRenderer?.dispose()
    sharedRenderer=null
    curtain.remove()
    el.remove()
  }
  pauseButton.onclick=()=>pause()
  skipButton.onclick=()=>finish(true)
  exitButton.onclick=()=>exitTheatre()
  return {play,playTheatre,exitTheatre,unlock,syncDevice:updateSkipLabel,update,clear,finish,pause,volume,dispose,
    get active(){return current},get inTheatre(){return !!current?.theatre}}
}
