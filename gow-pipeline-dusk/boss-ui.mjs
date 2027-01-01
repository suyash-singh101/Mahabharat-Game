import {combatAction,combatMouse,connectedPad,padButtons,padType,glyphs,keyAction} from './combat-controls.mjs'
import {passage} from './akasha/passage.mjs'
import panel from './boss-panel.html?raw'
import './boss.css'
import {captains} from './boss-roster.mjs'
import {foley} from './boss-foley.mjs'
import {createCombatAudio} from '../combat-audio.js'

const $=id=>document.getElementById(id)
const set=(el,word)=>{if(el.textContent!==word)el.textContent=word}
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
  const fight=()=>stage()?.boss
  const bout=()=>fight()?.bout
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
    resetMouse()
    held.clear()
    flash.clear()
    players.forEach(b=>b.classList.remove('held','tapped'))
  }
  const shortcuts=document.querySelectorAll('#battle [data-bind]')
  let device=touch.matches?'touch':'mouse'
  function guideLabels(){
    const key=glyphs[device]
    const pad=device==='pad'||device==='dual'
    for(const el of shortcuts){
      const {bind,touch:label}=el.dataset
      const combo=bind.includes(' ')
      const keys=bind.split(' ').map(k=>key[k]??k).join(' ')
      set(el,device==='touch'?label:combo?keys:keys+'  '+label)
    }
    for(const b of players){
      const el=b.querySelector('kbd')
      if(el)set(el,key[b.dataset.act])
    }
    set($('move-list').querySelector('kbd'),pad?'LS':'WASD')
    set($('pause-moves').querySelector('kbd'),pad?device==='dual'?'Options':'Menu':'P')
    const hints=pad?'Move with the left stick. Hold '+key.dodge+' to run.':
      'WASD to move. Hold Shift to run or Alt to walk. Left click or J to strike, Ctrl or L for heavy, right click or K to guard.'
    const aim=bout()?.s.index===3?(pad?' Press '+key.lock+' to lock on. Flick the right stick to switch.':' Middle click to lock on. Scroll or press Q to switch.'):''
    set($('battle-pause').querySelector('.key-notes'),hints+aim)
  }
  function use(name){
    if(device===name)return
    device=name
    guideLabels()
  }
  touch.addEventListener('change',()=>use(touch.matches?'touch':'mouse'))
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
    guideLabels()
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
      action=combatAction(action,held,bout().s)
      held.set(source,action)
      if(isSound())audio.unlock()
    }else{
      action=held.get(source)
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
    const action=keyAction(e),source='key'+(e.code||k)
    if(!press){
      if(held.has(source))perform(held.get(source),false,source)
      return
    }
    if(e.metaKey)return
    if((e.altKey||e.ctrlKey)&&(isPaused()||!action||e.ctrlKey&&!e.code.startsWith('Control')))return
    if(['KeyJ','KeyK','KeyL','KeyQ'].includes(e.code))use('keys')
    else if(device!=='keys'||e.code.startsWith('Control'))use('mouse')
    if(k==='tab'){
      if(isPaused()){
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
      $({m:'sound',f:'full',n:'native'}[k]).click()
      return
    }
    if((k==='enter'||k===' ') && e.target?.tagName==='BUTTON' && e.target.matches(':focus-visible') &&
      (isPaused()||bout().s.state!=='fighting'))return
    e.preventDefault()
    if(k==='h'&&!isPaused()&&(passageView.active||bout().s.state==='fighting')){
      $('battle').classList.toggle('bare')
      return
    }
    if(k==='v'){survey();return}
    if(k==='escape'&&passageView.active&&!isPaused()){passageView.stop();return}
    if(k==='escape'||k==='p'){pause(!isPaused());return}
    if(k==='b'){leave();return}
    if(isPaused())return
    const s=bout().s
    if(k==='r' && s.state!=='fighting'){enter(s.index);return}
    if(/^[1-4]$/.test(k) && s.state==='ready'){enter(Number(k)-1);return}
    if(k==='enter'){primary();return}
    if(action&&action!=='spear'){
      perform(action,true,source)
      if(action==='dodge')perform(action,false,source)
    }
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
      if(!stage()?.boss.active||isPaused()||e.button!==0||!action&&e.pointerType==='mouse')return
      if(e.pointerType!=='mouse')use('touch')
      const id='pointer'+e.pointerId
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      perform(action??'light',true,id)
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
  const active=()=>stage()?.boss.active&&!isPaused()
  const resetMouse=combatMouse($('viewport'),active,(id,act,on)=>perform(act,on,id),()=>use('mouse'))
  let wheelAt=-Infinity
  function changeTarget(side){
    if(bout().s.index!==3||bout().s.state!=='fighting')return
    const action=side<0?'previous':'target'
    perform(action,true,'switch')
    perform(action,false,'switch')
  }
  $('viewport').addEventListener('wheel',e=>{
    if(!active()||!e.deltaY)return
    e.preventDefault()
    const now=performance.now()
    if(now-wheelAt<157)return
    wheelAt=now
    use('mouse');changeTarget(e.deltaY)
  },{passive:false})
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
    const key=glyphs[device],tap=device==='touch'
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
      else if(s.reply)message=tap?'Counter  ·  Light or heavy':'Counter  ·  '+key.light+' or '+key.heavy
    }
    if(message)message=message.replace('J to counter',tap?'Tap Light':key.light+' to counter')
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
      const choice=tap?'Light  Thrust   ·   Heavy  Ram':key.light+'  Thrust   ·   '+key.heavy+'  Ram'
      set(chain.querySelector('span'),s.action?.id==='return'&&s.action.connected&&s.time-s.lastHit<.37?choice:combo??'Chain')
      chain.style.setProperty('--time',max(0,1-(s.time-s.lastHit)/(index===3?2.19:1.25)).toFixed(3))
      chain.style.setProperty('--kick',(1+.23*max(0,1-(s.elapsed-lastContact)/.17)**2).toFixed(3))
    }
  }
  // Poll outside the simulation so Menu can also unpause a stopped bout.
  const was=[],directions=['left','right','forward','back']
  let connected=false,tilt=false,nav=0
  function pad(){
    const g=connectedPad()
    if(!g){
      if(connected){
        connected=false;was.length=0;tilt=false;nav=0
        const using=device==='pad'||device==='dual'
        for(const [id,action] of held)if(id.startsWith('pad'))perform(action,false,id)
        if(using){
          use(touch.matches?'touch':'mouse')
          if(bout().s.state==='fighting'&&!isPaused())pause(true)
        }
      }
      return
    }
    connected=true
    const type=padType(g),x=g.axes[0]||0,y=g.axes[1]||0,rs=g.axes[2]||0
    const menu=isPaused()||bout().s.state!=='fighting'
    const move=(g.buttons[12]?.pressed||g.buttons[14]?.pressed)?-1:
      (g.buttons[13]?.pressed||g.buttons[15]?.pressed)?1:Math.abs(x)>Math.abs(y)?x:y
    const next=Math.abs(move)>.57?Math.sign(move):0
    if(menu&&next&&next!==nav){
      use(type)
      const root=isPaused()?'battle-pause':'bout-buttons'
      const items=[...$(root).querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetWidth)
      const index=items.indexOf(document.activeElement)
      items[(index<0?0:(index+next+items.length)%items.length)]?.focus()
    }
    nav=next
    if(!menu){
      for(let i=0;i<4;i++){
        const heldAxis=(i<2?x:y)*(i%2?1:-1)>.33,id='padAxis'+i
        if(heldAxis!==held.has(id)){
          if(heldAxis)use(type)
          perform(directions[i],heldAxis,id)
        }
      }
      if(!tilt&&Math.abs(rs)>.71){tilt=true;use(type);changeTarget(rs)}
    }
    if(Math.abs(rs)<.33)tilt=false
    for(let i=0;i<g.buttons.length;i++){
      const b=g.buttons[i],on=b.pressed||b.value>.29,id='pad'+i
      if(on===!!was[i])continue
      was[i]=on
      if(!on){if(held.has(id))perform(held.get(id),false,id);continue}
      use(type)
      if(i===9){pause(!isPaused());continue}
      if(menu){
        if(i===1&&isPaused())pause(false)
        if(i===0){
          const focused=document.activeElement
          if(focused.matches('#battle-pause button, #bout-buttons button')&&focused.offsetWidth)focused.click()
          else if(isPaused())pause(false)
          else primary()
        }
      }else if(i===14||i===15)changeTarget(i===14?-1:1)
      else if(padButtons[i]&&padButtons[i]!=='spear')perform(padButtons[i],true,id)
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
  return {enter,exit,refresh,advance,key,pad,resetInput,survey,passage:passageView.state}
}
