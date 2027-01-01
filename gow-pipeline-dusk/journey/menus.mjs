import {icon,point,finial,divide} from './emblems.mjs'
import {rings,numerals,sceneById} from './story.mjs'
import {glyphs} from '../combat-controls.mjs'

const capital=word=>word.charAt(0).toUpperCase()+word.slice(1)
const ringName=ring=>numerals[ring-1]+'　·　'+rings[ring-1]
const timeLabel=time=>Math.floor(time/60)+'m '+String(Math.floor(time)%60).padStart(2,'0')+'s'
const item=(key,label,small='')=>`<button data-do="${key}" type="button" class="choice">${point}<span>${label}${small?'<small>'+small+'</small>':''}</span></button>`
const choices=items=>`<nav>${items.join('')}</nav>`
const switcher=(key,tag,mode)=>`<button type="button" data-do="${key}" aria-label="${tag}" title="${tag}">${icon(mode)}</button>`
const shortcut=(key,tag)=>`<span><kbd>${key}</kbd> ${tag}</span>`
const title=(kicker,name)=>`<header><span>${kicker}</span><h1>${name}</h1>${divide}</header>`
const chapters=[
  ['opening','Prologue','The thirteenth day','1:01'],
  ['passage','Ring I','Clear the way','0:50'],
  ['gate','Ring II','The last answer','0:58'],
  ['princes','Ring III','A hundred princes','0:40'],
  ['order','Ring IV','Watch me','0:19'],
  ['counsel','Ring V','The teacher','0:41'],
  ['rim','Ring VI','The wheel','0:51'],
  ['silence','Ring VII','The last duel','0:18'],
  ['stand','Ring VII','Who rises first','0:19'],
  ['lament','Ring VII','The way home','0:48'],
]

export function menuLayer(root,game,profile,actions){
  const {flags}=profile,{s}=game
  const panel=document.createElement('section')
  panel.id='menus';panel.hidden=true
  panel.setAttribute('aria-label','Battle menu')
  root.appendChild(panel)
  const home=()=>s.mode==='play'?'pause':s.mode
  let screen='',last='',focus=0,source=''
  const list=()=>Array.from(panel.querySelectorAll('button.choice,button.pref'))
  const active=()=>list()[focus]
  const pad=()=>flags.device==='pad'||flags.device==='dual'
  const prior=()=>profile.progress
  const cursor=(idx,scroll=true)=>{
    const buttons=list(),len=buttons.length
    if(!len)return
    focus=(idx+len)%len
    for(let i=0;i<len;i++){
      buttons[i].classList.toggle('selected',focus===i)
      buttons[i].tabIndex=i===focus?0:-1
    }
    if(scroll)buttons[focus].scrollIntoView({block:'nearest'})
  }
  function doors(){
    const priorSave=prior()
    const cont=priorSave&&!priorSave.finished
    const label=cont||priorSave?.finished?'New battle':'Enter the formation'
    const items=[]
    if(cont){
      const scene=sceneById[priorSave.save.id]
      items.push(item('continue','Continue',ringName(scene.ring)))
    }
    items.push(item('start',label),item('theatre','Story theatre'))
    if(location.protocol!=='file:')items.push(item('vanguard','The Vanguard','Solo boss trial'))
    if(priorSave?.finished)items.push(item('record','Last battle'))
    items.push(item('controls','Controls'),item('settings','Settings'))
    return `<div class="doors">
      ${finial}
      <h1>Chakravyuha</h1>
      <div class="subtitle"><i></i>The thirteenth day<i></i></div>
      ${choices(items)}</div>`
  }
  const playButtons=()=>{
    const sound=switcher('mute',(flags.muted?'Unmute':'Mute')+' sound · M',flags.muted?'mute':'volume')
    const zoom=document.fullscreenEnabled?switcher('fullscreen','Fullscreen','full'):''
    return `<div class="tools">${sound}${zoom}</div>`
  }
  function breakMenu(){
    const main=s.mode==='loss'?'Fallen':s.mode==='play'?'Paused':'Chakravyuha'
    const loss=s.mode==='loss'
    return `<div class="rest">
      ${title(ringName(s.ring),main)}
      ${loss?'':(s.scene.objective?'<p class="directive">'+s.scene.objective+'</p>':'')}
      ${choices([loss?'':item('resume','Resume'),item('retry','Restart checkpoint'),item('controls','Controls'),
        item('settings','Settings'),item('home','Return to title')])}
      ${!profile.available?'<p>Saving is unavailable in this window.</p>':''}</div>`
  }
  function result(){
    const {elapsed,stats}=screen==='record'?prior().finished:s
    const rows=[['Battle time',timeLabel(elapsed)],['Longest chain',stats.best],['Deflections',stats.parries],
      ['Evasions',stats.dodges],['Perfect draws',stats.perfect],
      stats.stand!=null?['Last stand',timeLabel(stats.stand)]:['Second chances',stats.retries]]
    return `<div class="rest result">
      ${finial}${title('Seven rings  ·  Battle record','Abhimanyu')}
      <dl>${rows.map(([name,n])=>'<div><dt>'+name+'</dt><dd>'+n+'</dd></div>').join('')}</dl>
      ${choices(screen==='record'?[item('home','Back')]:[item('home','Return to title'),item('start','Play again')])}
      </div>`
  }
  const prefs={
    difficulty:['Difficulty',['story','warrior','heroic'],'Adjust incoming damage, enemy pressure and the length of timing windows.'],
    assist:['Timed actions',[false,true],'Complete the button prompts during interactive sequences automatically.'],
    hints:['Combat hints',[false,true],'Show timing tips and reminders about new moves.'],
    vibration:['Controller vibration',[false,true],'Feel impacts and resistance on a compatible controller.'],
    subtitles:['Subtitles',[false,true],'Show English captions for the Hindi dialogue.'],
    steady:['Reduce camera motion',[false,true],'Dampen movement, remove impact shake and turn off motion blur.'],
    quality:['Graphics',['fast','balanced','ultra'],'Adjust internal resolution, shadows and reflection quality.'],
    brightness:['Brightness',[.7,.8,.9,1,1.1,1.2,1.3],'Adjust the exposure of the battlefield.'],
    volume:['Main volume',[0,.1,.2,.3,.4,.5,.6,.7,.8,.85,.9,1],'Set the overall listening level.'],
    music:['Score',[0,.1,.2,.3,.4,.5,.6,.7,.72,.8,.9,1],'Set the music level in combat.'],
    effects:['Battle sounds',[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1],'Set weapon sounds, movement and the armies around you.'],
  }
  function value(key){
    const v=flags[key]
    if(key==='assist')return v?'Automatic':'Manual'
    if(typeof v==='boolean')return v?'On':'Off'
    if(typeof v==='number')return Math.round(v*100)+'%'
    return capital(v)
  }
  function settings(){
    const entries=Object.entries(prefs).map(([key,[label]])=>`
      <button type="button" class="pref" data-do="${key}"><span>${label}</span><output><i data-shift="-1">‹</i><b>${value(key)}</b><i data-shift="1">›</i></output></button>`)
    return `<div class="page preferences">${title('Options','Settings')}
      <div class="rows">${entries.join('')}</div>
      <p class="advice"></p>${item('back','Back')}</div>`
  }
  function guide(){
    const device=pad()?flags.device:flags.device==='touch'?'touch':'keys'
    const d=pad(),t=device==='touch',key=glyphs[device]
    const mark=(a,m,k)=>t?m:d?a:k
    const hold=mark('LS ↓','Pull back','S')
    const desktop=(action)=>[...new Set([glyphs.mouse[action],glyphs.keys[action]])].join(' / ')
    const bind=(action,label)=>mark(key[action],label,desktop(action))
    const step=mark('Left stick','Left pad','W A S D')
    const moves=[
      [step,'Move on foot or steer the chariot. Push forward to surge.'+(d||t?'':' Hold Shift to run or Alt to walk.')],
      [bind('light','Shoot / Strike'),'Strike on foot. On the chariot, tap to shoot or hold to draw and pierce shields.'],
      [bind('guard','Deflect / Guard'),'Tap just before a gold attack to deflect it. Hold to guard or raise the wheel.'],
      [bind('dodge','Dodge'),'Dodge red attacks.'+(d||t?' Hold to run on foot.':'')],
      [bind('heavy','Heavy'),'Break a guard with a heavy strike. Watch your stamina.'],
      [bind('finish','Finish'),'Finish a staggered foe or hold to lift a weapon. '+mark(key.light,'Strike','Left click or J')+' also finishes.'],
      ...(t?[]:[[d?key.lock:'Middle click','Lock onto an enemy. Press again for automatic targeting.']]),
      [bind('target','Target'),t?'Tap an enemy to select them.':d?'Flick the right stick to switch targets.':'Switch targets. Click an enemy to aim and attack.'],
      [bind('spear','Throw'),'Throw a nearby planted spear at the selected foe.'],
      [bind('burst','Sun'),'Use a full sun meter for Solar Arc. You can also hold '+mark(key.guard,'Guard','RMB')+' and tap '+mark(key.light,'Strike','LMB')+'.'],
      [hold,'Slow time on the chariot while stamina lasts.'],
    ]
    const cards=moves.map(([k,m])=>`<div><dt>${k}</dt><dd>${m}</dd></div>`)
    return `<div class="page guide">${title('Art of combat','Controls')}
      <dl>${cards.join('')}</dl>${item('back','Back')}</div>`
  }
  function theatre(){
    const list=chapters.map(([id,ring,name,len])=>`<button type="button" class="choice chapter" data-do="chapter:${id}"><span>${name}<small>${ring} · ${len}</small></span></button>`)
    return `<div class="page theatre">${title('Ten chapters · 6m 44s','Story theatre')}
      ${item('watch-all','Watch full story','Play all ten chapters in sequence')}
      <div class="chapters">${list.join('')}</div>
      ${item('home','Back')}</div>`
  }
  function warning(){
    return `<div class="rest confirm">${title('A new journey','Start over?')}
     <p class="directive">Starting a new battle replaces your checkpoint in ${rings[sceneById[prior().save.id].ring-1].toLowerCase()}.</p>
     ${choices([item('back','Keep checkpoint'),item('accept','Start over')])}</div>`
  }
  function hint(){
    if(screen!=='settings')return
    panel.querySelector('.advice').textContent=prefs[active()?.dataset.do]?.[2]??''
  }
  function move(n,scroll=true){cursor(n,scroll);hint()}
  function footer(){
    const touch=flags.device==='touch'
    if(touch)return ''
    return `<div class="legend">${shortcut(pad()?'↑ ↓':'W S','Move')}${shortcut(pad()?flags.device==='dual'?'×':'A':'Enter','Choose')}${screen==='title'?'':shortcut(pad()?flags.device==='dual'?'○':'B':'Esc','Back')}</div>`
  }
  function device(){
    if(!flags.ui||!screen)return
    if(screen==='controls'){show(screen,focus);return}
    panel.querySelector('.legend')?.remove()
    panel.insertAdjacentHTML('beforeend',footer())
  }
  function show(which,idx=0){
    if(!flags.ui)return
    const change=screen!==which
    if(change){
      actions.clear()
      last=screen
      screen=which
      if(which)actions.pause(true)
      else actions.pause(false)
    }
    panel.hidden=!screen
    document.documentElement.classList.toggle('menu',!!screen)
    if(!screen){panel.replaceChildren();return}
    const views={title:doors,pause:breakMenu,loss:breakMenu,settings,controls:guide,theatre,end:result,record:result,warning}
    panel.dataset.page=screen
    panel.innerHTML=`<div class="veil"></div>${views[screen]()}${footer()}${playButtons()}`
    move(idx,false)
    panel.scrollTop=0
  }
  function adjust(name,step){
    const list=prefs[name][1]
    const i=list.indexOf(flags[name])
    let choice=(i+step+list.length)%list.length
    if(typeof list[0]==='number')choice=Math.min(list.length-1,Math.max(0,i+step))
    flags[name]=list[choice]
    if(name==='volume')flags.muted=false
    profile.update()
    actions.preference(name)
    panel.querySelector('[data-do="'+name+'"] b').textContent=value(name)
    panel.querySelector('.tools').outerHTML=playButtons()
  }
  function dispatch(cmd,step=1){
    if(!flags.ui)return
    if(cmd==='mute'){
      flags.muted=!flags.muted
      profile.update()
      actions.preference('muted')
      if(screen)panel.querySelector('.tools').outerHTML=playButtons()
      return
    }
    if(cmd==='fullscreen'){
      const p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      p?.catch(()=>{})
      return
    }
    if(s.mode==='film'||actions.films.inTheatre){
      if(cmd==='exit'){actions.films.inTheatre?actions.films.exitTheatre():actions.films.finish();return}
      if(cmd==='skip'||cmd==='confirm')actions.films.finish()
      if(cmd==='pause'||cmd==='blur')actions.films.pause(cmd==='blur'?true:undefined)
      return
    }
    if(cmd==='blur'&&s.mode==='play'&&!screen){show('pause');return}
    if(cmd==='pause'||cmd==='back'){
      if(!screen&&s.mode==='play')show('pause')
      else if(screen==='pause')show('')
      else if(screen==='settings'||screen==='controls'||screen==='warning')show(last||home())
      else if(screen==='record'||screen==='theatre')show('title')
      return
    }
    if(screen==='controls'&&(cmd==='next'||cmd==='prev')){
      panel.scrollBy(0,panel.clientHeight*(cmd==='next'?.62:-.62))
      return
    }
    if(cmd==='next'||cmd==='prev'){move(focus+(cmd==='next'?1:-1));actions.tick();return}
    if(cmd==='confirm')cmd=active()?.dataset.do
    if(cmd==='decrease'||cmd==='increase'){
      if(screen!=='settings'||!prefs[active()?.dataset.do])return
      step=cmd==='increase'?1:-1
      cmd=active().dataset.do
    }
    if(!cmd||!screen)return
    // Only a checkpoint menu owns R. Closing a fresh title or settings
    // page with no active save leaves the player behind a hidden menu.
    if(cmd==='retry'&&screen!=='loss'&&screen!=='pause')return
    actions.tick()
    if(prefs[cmd])return adjust(cmd,step)
    if(['controls','settings','record','theatre'].includes(cmd)){show(cmd);return}
    if(cmd==='watch-all'){show('');actions.theatre?.('opening',true);return}
    if(cmd.startsWith('chapter:')){show('');actions.theatre?.(cmd.slice(8),false);return}
    if(cmd==='vanguard'){location.href=new URL('./vanguard.html',document.baseURI).href;return}
    if(cmd==='resume'){show('');return}
    if(cmd==='home'){actions.title();show('title');return}
    if((cmd==='start'||cmd==='opening')&&prior()&&!prior().finished){
      source=cmd
      show('warning');return
    }
    if(cmd==='accept')cmd=source
    if(cmd==='start'||cmd==='opening'||cmd==='continue'||cmd==='retry'){
      const save=cmd==='continue'?prior()?.save:null
      show('')
      if(cmd==='retry')actions.retry()
      else actions.begin(save,null,cmd!=='continue')
    }
  }
  panel.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return
    const index=list().indexOf(e.target.closest('button'))
    if(index<0||index===focus)return
    move(index,false)
    actions.tick()
  })
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(button)dispatch(button.dataset.do,Number(e.target.dataset.shift)||1)
  })
  panel.addEventListener('focusin',e=>{
    const idx=list().indexOf(e.target)
    if(idx>=0)move(idx)
  })
  function update(){
    if(!flags.ui)return
    if(s.mode==='loss'&&s.over>.81&&!screen)show('loss')
    else if(s.mode==='end'&&!screen)show('end')
  }
  return {show,dispatch,device,update,open:()=>!!screen,get screen(){return screen},blocked:()=>!!screen&&s.mode!=='title'}
}
