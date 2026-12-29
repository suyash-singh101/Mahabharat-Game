import {passage} from './akasha/passage.mjs'
import panel from './boss-panel.html?raw'
import './boss.css'
import {captains} from './boss-roster.mjs'
import {foley} from './boss-foley.mjs'
import {createCombatAudio} from '../combat-audio.js'

const $=id=>document.getElementById(id)
const set=(el,word)=>{if(el.textContent!==word)el.textContent=word}
const map={j:'light',l:'heavy',k:'guard',' ':'dodge',u:'burst',e:'finish',
  w:'forward',a:'left',s:'back',d:'right',arrowup:'forward',arrowdown:'back',arrowleft:'left',arrowright:'right'}
const {max,min}=Math

function bar(id,value,total){
  const el=$(id),fraction=max(0,min(1,value/total))
  el.style.setProperty('--fill',fraction.toFixed(4))
  el.setAttribute('aria-valuenow',Math.round(fraction*100))
}

export function createBossControls({stage,leave,pause,isPaused,isSound,history,now,edgeQuality}){
  document.body.insertAdjacentHTML('beforeend',panel)
  const audio=createCombatAudio(file=>{
    const path='/combat/'+file
    return window.castMedia?.get(path)??path
  })
  const players=document.querySelectorAll('#battle [data-act]')
  const held=new Map()
  const flash=new Map()
  const touch=matchMedia('(pointer:coarse), (max-width:720px)')
  let steady=matchMedia('(prefers-reduced-motion: reduce)').matches, current='',lastRead='',lastHp=100
  let elapsedFlash=-9
  const fight=()=>stage().boss
  const bout=()=>fight().bout
  const passageView=passage({now,history,soil:(x,z)=>stage().soil(x,z),show(active){
    if(!active)$('battle').classList.remove('bare')
    $('battle').classList.toggle('overflight',active)
    $('array-controls').hidden=!active
  }})
  function survey(){
    const s=bout()?.s
    if(!fight()?.active||isPaused()||s?.index!==3||s.state!=='ready')return
    if(passageView.active)passageView.stop()
    else passageView.start()
  }
  $('see-array').onclick=$('array-end').onclick=survey
  $('array-enter').onclick=primary
  function resetInput(keepQueue=false){
    // A paused photograph may span key-up. Clear held directions without
    // withdrawing an already accepted follow-up during a weapon recovery.
    if(keepQueue){
      for(const action of new Set(held.values()))bout()?.input(action,false)
    }else bout()?.clearInput()
    held.clear()
    flash.clear()
    players.forEach(b=>b.classList.remove('held','tapped'))
  }
  const shortcuts=Array.from(document.querySelectorAll('#battle [data-touch]'),el=>[el,el.textContent])
  function guideLabels(){
    for(const [el,keyboard] of shortcuts)set(el,touch.matches?el.dataset.touch:keyboard)
  }
  guideLabels()
  touch.addEventListener('change',guideLabels)
  const edge=$('coverage')
  function syncEdges(){
    const option=edgeQuality?.()
    edge.hidden=option==null
    if(!edge.hidden){
      edge.setAttribute('aria-pressed',String(option))
      edge.textContent=option?'Fine edges on':'Fine edges off'
    }
  }
  edge.onclick=()=>{edgeQuality?.(!edgeQuality());syncEdges()}
  function refresh(source){
    const paused=isPaused()
    $('battle-pause').hidden=!paused
    $('battle').classList.toggle('paused',paused)
    $('steady').setAttribute('aria-pressed',String(steady))
    $('steady').textContent=steady?'Steady camera on':'Steady camera off'
    if(paused){
      if(source!=='photo'&&!$('battle-pause').contains(document.activeElement)){
        $('battle-pause').scrollTop=0
        $('battle-resume').focus({preventScroll:true})
      }
      resetInput(source==='photo')
      syncEdges()
    }
    audio.mute(!isSound())
    audio.pause(paused)
    if(isSound()&&!paused&&navigator.userActivation?.hasBeenActive)audio.unlock()
  }
  function enter(index=0){
    passageView.stop()
    resetInput()
    current=lastRead='';lastHp=100;elapsedFlash=-9
    fight().enter(index)
    document.body.classList.add('battling')
    $('battle').hidden=false
    $('battle').classList.add('new-round')
    audio.leave()
    refresh()
    history()
    draw()
  }
  function exit(){
    passageView.stop()
    resetInput()
    fight().leave()
    audio.leave()
    document.body.classList.remove('battling')
    $('battle').hidden=true
  }
  function perform(action,press,source){
    if(!fight()?.active||isPaused())return
    if(press){
      if(held.has(source))return
      held.set(source,action)
      if(isSound())audio.unlock()
    }else{
      if(!held.delete(source)||[...held.values()].includes(action))return
    }
    bout().input(action,press)
    for(const b of players)if(b.dataset.act===action){
      b.classList.toggle('held',press)
      if(press){flash.set(b,bout().s.elapsed+.11);b.classList.add('tapped')}
    }
  }
  function primary(){
    passageView.stop()
    const s=bout().s
    if(s.state==='ready'){
      if(isSound())audio.unlock()
      bout().start()
    }else if(s.state==='won'||s.state==='lost'){
      if(s.time-s.ended<1)return
      enter(s.state==='won'?(s.index===3?0:(s.index+1)%captains.length):s.index)
    }
    draw()
  }
  function key(e,press){
    const k=e.key.toLowerCase()
    if(e.metaKey||e.altKey||e.ctrlKey)return
    if(k==='tab'){
      if(isPaused()&&press){
        const menu=$('battle-pause')
        const buttons=menu.querySelectorAll('button:not([hidden])')
        if(!menu.contains(e.target)||e.target===buttons[e.shiftKey?0:buttons.length-1]){
          e.preventDefault()
          buttons[e.shiftKey?buttons.length-1:0].focus()
        }
      }
      return
    }
    if(e.repeat){e.preventDefault();return}
    if(['m','f','n'].includes(k)){
      if(press)$({m:'sound',f:'full',n:'native'}[k]).click()
      return
    }
    if((k==='enter'||k===' ') && e.target?.tagName==='BUTTON' && e.target.matches(':focus-visible') &&
      (isPaused()||bout().s.state!=='fighting'))return
    e.preventDefault()
    if(k==='h'&&press&&!isPaused()&&(passageView.active||bout().s.state==='fighting')){
      $('battle').classList.toggle('bare')
      return
    }
    if(k==='v'){if(press)survey();return}
    if(k==='escape'&&passageView.active&&!isPaused()){if(press)passageView.stop();return}
    if(k==='escape'||k==='p'){if(press)pause(!isPaused());return}
    if(k==='b'){if(press)leave();return}
    if(isPaused())return
    const s=bout().s
    if(k==='r' && press && s.state!=='fighting'){enter(s.index);return}
    if(/^[1-4]$/.test(k) && press && s.state==='ready'){enter(Number(k)-1);return}
    if(k==='enter'){if(press)primary();return}
    if(map[k])perform(map[k],press,'key'+k)
  }
  $('boss-pause').onclick=$('pause-moves').onclick=$('technique').onclick=$('move-list').onclick=()=>pause(true)
  $('battle-resume').onclick=()=>pause(false)
  $('steady').onclick=()=>{steady=!steady;refresh()}
  $('boss-exit').onclick=$('quit-boss').onclick=leave
  $('challenge').onclick=primary
  $('switch-enemy').onclick=()=>enter(bout().s.index===3?0:(bout().s.index+1)%captains.length)
  $('join-vanguard').onclick=()=>enter(3)
  $('restart').onclick=()=>{pause(false);enter(bout().s.index)}
  function bind(el,action){
    el.addEventListener('pointerdown',e=>{
      if(!stage()?.boss.active||isPaused()||e.button!==0&&e.button!==2)return
      const id='pointer'+e.pointerId
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      perform(action??(e.button===2?'heavy':'light'),true,id)
    })
    const release=e=>{
      const id='pointer'+e.pointerId
      if(held.has(id))perform(held.get(id),false,id)
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,release)
    if(action)el.addEventListener('click',e=>{
      if(e.detail===0){perform(action,true,'assist');perform(action,false,'assist')}
    })
  }
  bind($('viewport'))
  $('viewport').addEventListener('contextmenu',e=>{if(stage()?.boss.active)e.preventDefault()})
  for(const b of players)bind(b,b.dataset.act)
  function draw(){
    const s=bout().s
    const {boss,state,index}=s
    for(const [button,end] of flash)if(s.elapsed>=end){
      flash.delete(button)
      button.classList.remove('tapped')
    }
    const shown=state==='ready'||(state!=='fighting' && s.time-s.ended>1.12)
    const signature=state+'-'+index+'-'+shown
    const ui=$('battle')
    if(current!==signature){
      current=signature
      ui.dataset.state=state
      ui.classList.toggle('curtain',shown)
      if(shown)ui.classList.remove('bare')
      ui.classList.toggle('vanguard',index===3)
      $('see-array').hidden=index!==3||state!=='ready'
      $('join-vanguard').hidden=index===3||state!=='ready'
      $('posture-bar').setAttribute('aria-label',index===3?'Spearmen remaining':'Enemy guard')
      $('bout-title').hidden=!shown
      $('combat-keys').hidden=state!=='fighting'
      $('boss-name').textContent=boss.name
      $('boss-number').textContent=['I','II','III','IV'][index]
      $('bout-title-overline').textContent=state==='ready'?boss.title:boss.name
      $('bout-label').textContent=state==='ready'?boss.name:state==='won'?['Guard defeated','The line is broken','The bow falls silent','The vanguard falls'][index]:'Abhimanyu has fallen'
      $('bout-note').textContent=state==='ready'?(index===3?
          'Break the line of three spearmen. Deflect on gold and dodge on red.':boss.opening):
        'Best chain  '+s.best+'   ·   Deflects  '+s.defended+'   ·   Dodges  '+s.evaded
      const next=index===3?0:(index+1)%captains.length
      $('challenge').textContent=state==='ready'?'Begin fight':state==='won'?(next||index===3?'Face '+captains[next].name:'Fight again'):'Retry fight'
      $('switch-enemy').textContent='Face '+captains[next].name
      $('switch-enemy').hidden=state==='won'
      if(state==='fighting')ui.classList.remove('new-round')
    }
    bar('player-bar',s.hp,100)
    bar('breath-bar',s.stamina,100)
    bar('enemy-bar',s.life,boss.life)
    bar('posture-bar',s.guard,boss.guard)
    set($('phase-label'),index===3?s.guard+' left':s.phase===2?boss.phase:'')
    $('posture-bar').classList.toggle('broken',s.broken)
    ui.classList.toggle('charged',s.charge>=100)
    $('sun-charge').setAttribute('stroke-dashoffset',100-s.charge)
    $('solar').setAttribute('aria-valuenow',Math.round(s.charge))
    $('burst').disabled=s.charge<100
    $('finisher').hidden=!s.canFinish
    if(lastHp!==s.hp){lastHp=s.hp;elapsedFlash=s.elapsed}
    ui.style.setProperty('--wound',max(0,1-3.4*(s.elapsed-elapsedFlash)).toFixed(2))
    const a=s.intent, read=$('read'),chain=$('chain')
    let message='',tone='',power=0,signal=''
    if(state==='fighting'){
      if(a&&!a.resolved){
        const left=a.at-s.time, red=a.spec.red
        message=a.spec.label
        if(red && left<=.40){message+='  ·  Dodge';signal='dodge'}
        else if(left<=.255){message+='  ·  Deflect';signal='guard'}
        power=max(0,min(1,left/a.wind))
        tone=red?'red':left<=.255?'gold':'wind'
      }else if(s.cueUntil>s.time)message=s.cue
      else if(s.canFinish)message='Opening  ·  Finish'
      else if(s.reply)message=touch.matches?'Counter  ·  Light or heavy':'Counter  ·  J or L'
    }
    if(touch.matches)message=message.replace('J to counter','Tap Light')
    if(message+tone!==lastRead){
      set($('read-text'),message)
      read.dataset.tone=tone
      lastRead=message+tone
    }
    read.hidden=!message
    if(ui.dataset.signal!==signal)ui.dataset.signal=signal
    read.querySelector('i').style.transform='scaleX('+power+')'
    chain.hidden=state!=='fighting'||!s.chain
    if(s.chain){
      set(chain.querySelector('b'),s.chain+'×')
      const combo=s.action?.stroke?.label
      const choice=touch.matches?'Light  Thrust   ·   Heavy  Ram':'J  Thrust   ·   L  Ram'
      set(chain.querySelector('span'),s.action?.id==='return'&&s.action.connected&&s.time-s.lastHit<.37?choice:combo??'Chain')
      chain.style.setProperty('--time',max(0,1-(s.time-s.lastHit)/(index===3?2.19:1.25)).toFixed(3))
      chain.style.setProperty('--kick',(1+.23*max(0,1-(s.elapsed-lastContact)/.17)**2).toFixed(3))
    }
  }
  let lastContact=-1
  function advance(dt,camera,target){
    const events=fight().advance(dt,camera,target,steady)
    passageView.advance(dt,camera,target,bout().s)
    for(const e of events){
      if(e.type==='contact')lastContact=e.at
      if(e.type==='start')audio.enter()
      else foley(audio.play,e)
    }
    draw()
    return events
  }
  return {enter,exit,refresh,advance,key,resetInput,survey,passage:passageView.state}
}
