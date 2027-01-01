import {nearbySpear} from './spears.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {rings,numerals} from './story.mjs'
import {sequence,icon,sun,knot} from './emblems.mjs'
import {glyphs} from '../combat-controls.mjs'
import {clamp,smooth} from './math.mjs'
const {abs,min,max,PI,hypot,atan2,sin}=Math
const key=(d,k)=>'<kbd>'+glyphs[d][k]+'</kbd>'
const dial=(r,c)=>`<circle cx="0" cy="0" r="${r}" fill="none" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90)" class="${c}"/>`
const meter=tag=>`<div class="gauge ${tag}"><i></i><b></b></div>`
const set=(o,text)=>{if(o.textContent!==text)o.textContent=text}
const on=(o,ok)=>{if(o.hidden===!!ok)o.hidden=!ok}
const level=(el,k)=>{el.style.transform='scaleX('+clamp(k).toFixed(4)+')'}
const round=(el,k)=>{el.style.strokeDashoffset=1-clamp(k)}
const place=(el,x,y)=>{el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'}
const soft=(el,x)=>{el.style.opacity=clamp(x).toFixed(3)}
const badges=()=>`<div class="foe" hidden>
  <div class="nametag"><span></span>${meter('life')}${meter('shield')}</div>
  <svg class="arrowhead" viewBox="-16 -16 32 32" fill="none">
    <path d="M-13 -11 L0 -4 13 -11 0 2Z" fill="currentColor"/>
    <path d="M-10 -4 L0 6 10 -4" stroke="currentColor" stroke-width="1.4"/>
  </svg>
 </div>`
function bar(root,name){
  const t=root.querySelector('.'+name),fill=t.querySelector('b'),lag=t.querySelector('i')
  let last,old=0,stamp=0
  return (v,now,id)=>{
    if(v>last||last===undefined||root.dataset.tag!==id){old=v;stamp=now}
    else if(v<last){old=max(old,last);stamp=now}
    last=v
    const ease=1-smooth(now-stamp,.162,.615)
    const ghost=v+(old-v)*ease
    level(fill,v);level(lag,ghost)
    if(!ease)old=v
  }
}

function teaching(s,device){
  if(device==='touch')return ''
  const k=a=>key(device,a)
  const pad=device==='pad'||device==='dual'
  const dir=pad?'LS':'A D'
  const back=pad?'LS ↓':'S'
  // A geometric glyph can trigger a platform font search on the first hint.
  // Use the same CSS diamond on every device.
  const text=(a,b)=>a+'<i aria-hidden="true"></i>'+b
  const t=s.age
  if(s.scene.kind==='fight'&&!s.scene.wardOnly&&s.counter<=s.time&&s.stamina<21&&s.danger&&!s.danger.red)
    return text(k('guard')+' Parry to recover',k('light')+' Counter')
  switch(s.scene.teach){
    case 'arrows':return s.danger?.kind==='arrow'?text(k('guard')+' Split the arrow',k('light')+' Counter'):
      t<5.32?text(k('light')+' Shoot or hold to draw', k('dodge')+' Dodge') :
      t<10.31?text('<kbd>'+dir+'</kbd> Steer',k('target')+' Aim at another rider'):t<16?'Release '+k('light')+' at the gold flash for a perfect shot':''
    case 'switch':return t<6?text(k('target')+' Switch targets', k('guard')+' Deflect gold shots'):''
    case 'focus':return t<6?'Hold <kbd>'+back+'</kbd> to slow time and draw':''
    case 'salvo':return t<6?text(k('guard')+' Deflect gold shots',k('dodge')+' Dodge red volleys'):''
    case 'blade':return t<5?text(k('light')+' Cut',k('heavy')+' Break guard'):t<10.7?text('Hold '+k('guard')+' to block','Tap just before impact to parry'):''
    case 'tusks':return t<5.35?'Lure the guards into the charge':''
    case 'rain':return t<5.49?'Get clear of the red ground':''
    case 'wheel':return 'Hold '+k('guard')+' to block the volleys'
    case 'mace':return t<6&&s.cart?.hp?text(k('target')+' Select the chariot',k('heavy')+' Shatter the axle'):''
    case 'duel':return t<5.17?text(k('guard')+' Parry the shaft',k('dodge')+' Evade the slam'):''
    default:return ''
  }
}
export function battleHUD(parent,game,cast,flags,dispatch){
 const {s}=game
 const root=document.createElement('section')
 root.id='battle'
 root.hidden=true
 root.innerHTML=`
   <div class="hurt"></div><div class="shade"></div>
   <button class="pause" data-do="pause" aria-label="Pause" title="Pause · Esc">${icon('pause')}</button>
   <div class="objective"><div></div><div><b></b><p></p></div></div>
   <aside class="vitals">
    <div class="reserve">${sun}
     <svg class="track" viewBox="-50 -50 100 100">
      <circle r="38" stroke="#ad7d4177" fill="none" stroke-width="3"/>
      ${dial(38,'charge')}
     </svg><div class="implement"></div>
     <span class="invoke"></span>
    </div>
    <div class="bars">${meter('hp')}${meter('stamina')}
     <div class="reeds"><i></i><i></i><i></i></div>
     <div class="chain"></div>
    </div>
   </aside>
   <div class="boss"><span></span><div>${knot}${meter('balance')}${knot}</div><small>Balance</small></div>
   <div class="targets">${badges().repeat(6)}</div>
   <div class="sight"><svg viewBox="-20 -20 40 40">
    <path d="M-13 0H-7 M7 0H13 M0 -13V-7 M0 7V13"/>
    <circle r="1.2" fill="currentColor" stroke="none"/>
    ${dial(14,'draw')}
   </svg></div>
   <div class="warning">
     <svg viewBox="-23 -23 46 46">
       <circle r="17" fill="#100d0eef" stroke="#0e0807" stroke-width="4"/>
       <circle r="17" fill="none" stroke="#ffffff64" stroke-width="2"/>
       ${dial(17,'countdown')}
       <path d="M-14 -15 -19 -9 M14 -15 19 -9 M-14 15 -19 9 M14 15 19 9" fill="none" stroke="currentColor" stroke-width="1.3"/>
     </svg>
     <b></b><span></span><i></i>
   </div>
   <div class="guidance"></div>
   <div class="report"></div>
   <div class="caption"></div>
   <div class="counter"></div>
   <div class="closing"></div>`
 parent.append(root)
 const find=k=>root.querySelector('.'+k)
 const aim=find('sight'),draw=find('draw'),vitals=find('vitals'),hp=bar(root,'hp'),stamina=bar(root,'stamina')
 const dialOfSun=find('charge'),implement=find('implement'),reserve=find('reserve'),invoke=find('invoke')
 const chain=find('chain'),reeds=find('reeds')
 const boss=find('boss'),balance=bar(boss,'balance')
 const objective=find('objective'),guide=find('guidance'),caption=find('caption'),feedback=find('report'),counter=find('counter')
 const warning=find('warning'),clock=find('countdown'),hurt=find('hurt')
 const stations=Array.from(root.querySelectorAll('.foe')).map(el=>({
   el,title:el.querySelector('span'),life:bar(el,'life'),guard:bar(el,'shield'),pointer:el.querySelector('.arrowhead')
 }))
 let width=0,height=0,weapon='',id='',advice='',target=null,targets=[],dev='',report='',page=0,first=0
 const point=vec()
 const shot=cast.world.camera
 const pointAt=p=>{
   point.copy(p).project(shot)
   return {x:(point.x+1)*.5*width,y:(1-point.y)*.5*height,behind:point.z>1||point.z< -1}
 }
 const inside=q=>q&&!q.behind&&q.x>4&&q.x<width-4&&q.y>4&&q.y<height-4
 const onScreen=(p,head=false)=>{
   let a
   if(s.mounted)a=head?p.crown:p.socket
   else if(p.cart)a=(head?p.label:p.focus)??point.set(p.x,cast.world.soil(p.x,p.z)+(head?2.13:1.12),p.z)
   else a=cast.guards[p.i]?.points[head?0:1]
   return a&&pointAt(a)
 }
 function aimAt(x,y,slop=.11){
   if(root.hidden||s.mode!=='play'||s.scene.kind==='scene')return
   const nearest=targets.reduce((a,t)=>{
     const d=hypot(t.x-x,(t.y-y)*.74)
     return d<(a?.d??min(width,height)*slop)?{d,i:t.i}:a
   },null)
   if(nearest&&nearest.i!==target?.i)game.target(nearest.i,1.97)
 }
 // A flick follows visible targets across the frame. At the edges,
 // allow the ordinary roster cycle to reach an off-screen attacker.
 function select(side){
   if(root.hidden||s.clearAt||s.challenge||s.scene.kind==='scene'||s.mode!=='play')return false
   const current=targets.find(o=>o.i===target?.i)
   if(!current)return false
   let best=null,nearest=Infinity
   for(const p of targets){
     const dx=(p.x-current.x)*side
     if(dx<=1)continue
     const score=dx+.14*abs(p.y-current.y)
     if(score<nearest){best=p;nearest=score}
   }
   if(!best)return false
   game.target(best.i)
   return true
 }
 function health(t){
   if(weapon!==s.weapon){
     weapon=s.weapon
     implement.innerHTML=icon(weapon)
   }
   hp(s.hp*.01,t,id);stamina(s.stamina*.01,t,id)
   root.dataset.tag=id
   vitals.classList.toggle('weak',s.hp<28)
   vitals.classList.toggle('tired',s.stamina<21||!!s.action?.rushed)
   round(dialOfSun,s.charge*.01)
   const sunReady=(s.weapon==='sword'||s.weapon==='mace')&&s.charge>=100
   reserve.classList.toggle('full',sunReady)
   const ready=sunReady&&dev!=='touch'
   on(invoke,ready)
   if(ready)set(invoke,glyphs[dev].burst)
   const count=s.chain
   on(chain,count>=3&&!s.mounted&&!s.scene.wardOnly)
   if(count>=3)set(chain,count+'  ×')
   on(reeds,s.weapon==='wheel')
   if(s.weapon==='wheel')for(let i=0;i<3;i++)reeds.children[i].style.opacity=i<s.stored?1:.25
   const final=s.scene.final&&s.foe
   on(boss,final)
   if(final){
     balance(s.foe.balance*.01,t,id)
     boss.classList.toggle('exposed',s.foe.openUntil>s.time)
     boss.classList.toggle('buckled',s.time-s.foe.buckled<.658)
     boss.dataset.tag=id
     set(boss.querySelector('span'),s.foe.name)
   }
 }
 function names(){
   const list=s.mounted?s.riders:[...s.men,s.cart]
   const placed=[]
   targets=[]
   const w=min(max(62,height*.149),width*.15)
   for(let i=0;i<stations.length;i++){
     const p=list[i],{el,title,life,guard,pointer}=stations[i]
     if(!p||!p.hp||s.mounted&&!p.active||s.action?.pair&&s.time<s.action.pair.release+.13){on(el,false);continue}
     const appearance=p.entering?smooth(p.travel,.436,1.426):1
     soft(el,appearance)
     const tag=onScreen(p,true),body=onScreen(p)
     if(inside(body))targets.push({...body,i:p.i})
     if(!inside(tag)||s.scene.final){on(el,false);continue}
     const primary=target===p
     el.classList.toggle('chosen',primary)
     el.classList.toggle('locked',primary&&s.locked)
     const name=primary?p.name:''
     on(title,primary)
     set(title,name)
     life(p.hp/p.max,s.elapsed,id+p.i)
     guard(p.guard>0?(s.mounted?clamp((p.guard-s.time)/2.34):p.guard/p.maxGuard):0,s.elapsed,id+p.i)
     el.dataset.tag=id+p.i
     el.classList.toggle('armoured',s.mounted?p.guard>s.time:p.guard>0)
     const x=clamp(tag.x,w*.64,width-w*.64)
     let y=max(tag.y-max(13,height*(s.mounted?.041:.092)),height*.114)
     for(const q of placed)if(abs(x-q.x)<w*.91&&abs(y-q.y)<height*.046)y=q.y-max(19,height*.052)
     placed.push({x,y})
     on(el,y>12)
     place(el,x,y)
     pointer.style.display=primary?'':'none'
   }
   const aimAt=target?.hp?onScreen(target):null
   const focus=s.mounted&&inside(aimAt)
   on(aim,focus)
   if(focus){
     place(aim,aimAt.x,aimAt.y)
     const heavy=s.action?.id==='pierce'&&!s.action.released
     const age=heavy?s.time-s.action.start:0
     round(draw,age/.64)
     aim.classList.toggle('sweet',age>=.624&&age<=.859)
     aim.style.setProperty('--scale',1-.26*smooth(age,.065,.65))
   }
 }
 function warnings(){
   const d=s.danger
   const dt=d?.at-s.time
   const protectedStrike=!s.mounted&&(s.action?.id==='burst'||s.action?.id==='finish')
   const live=d&&!d.done&&dt>-.034&&!s.clearAt&&!protectedStrike
   on(warning,live)
   if(!live)return
   const catches=s.weapon==='wheel'&&['bolt','rain'].includes(d.kind)
   const red=d.red&&!catches,action=red?'dodge':'guard'
   const p=s.mounted?s.riders[d.from]:s.men.find(p=>p.i===d.from)
   const focus=p&&onScreen(p)
   let x=.527*width,y=.654*height
   const high=dev==='touch'?height*.599:height*.684
   const radius=clamp(height*.078,32,72)
   const outside=!inside(focus)&&!!p
   const side=warning.querySelector('i')
   on(side,outside)
   if(outside){
     const v=s.mounted?p.offset-s.lane:Math.sin(s.cameraYaw-atan2(p.x-s.hero.x,p.z-s.hero.z))
     x=v>0?width-radius:radius;y=.46*height
     side.style.transform='rotate('+(v>0?90:-90)+'deg)'
   }else if(focus){
     x=clamp(focus.x+(focus.x<width*.47?-1:1)*radius,radius,width-radius)
     y=clamp(focus.y+radius*.28,height*.227,high)
   }else if(s.mounted&&d.mark!=null){
     x=clamp(width*(.49+(d.mark-s.lane)*.072),radius,width-radius)
     y=.639*height
   }
   place(warning,x,y)
   const letter=dev==='touch'?'':glyphs[dev][action]
   const badge=warning.querySelector('b')
   if(letter){set(badge,letter);delete badge.dataset.button}
   else if(badge.dataset.button!==action){
     badge.innerHTML=icon(action)
     badge.dataset.button=action
   }
   warning.classList.toggle('wide',letter.length>2)
   warning.classList.toggle('red',red)
   warning.classList.toggle('flash',dt<=(red?.367:.228))
   round(clock,1-dt/d.wind)
   set(warning.querySelector('span'),flags.hints?(red?'Evade':catches?'Catch':s.mounted?'Deflect':'Parry'):'')
 }
 function update(staging=false){
   const visible=(s.mode==='play'||staging)&&!flags.hideUI
   on(root,visible)
   if(!visible)return
   dev=flags.device
   if(root.dataset.input!==dev)root.dataset.input=dev
   width=innerWidth;height=innerHeight
   const active=s.scene.kind!=='scene'&&!s.challenge&&!s.stand?.ending
   if(root.dataset.play!==(active?'yes':'no'))root.dataset.play=active?'yes':'no'
   if(id!==s.id||s.elapsed<first){
     id=s.id;first=s.elapsed;advice=report=''
     root.dataset.scene=id
     root.dataset.mounted=s.mounted?'yes':'no'
     objective.firstElementChild.innerHTML=sequence(s.ring)
     set(objective.querySelector('b'),numerals[s.ring-1]+'   ·   '+rings[s.ring-1])
   }
   const danger=1-smooth(s.time-s.hurtAt,.052,.725)
   const low=s.hp<24?.19+.073*sin(s.elapsed*5.1):0
   soft(hurt,max(danger,low)*(1-smooth(s.stand?.ending?.age??0,0,.68)))
   const text=flags.subtitles?s.line?.text:null
   on(caption,text&&!s.prompt)
   if(text)set(caption,text)
   if(!active)return
   const t=s.elapsed
   target=s.mounted?s.rider:s.foe
   const objectiveText=s.objective||(s.id==='prince'&&s.riders[1]?.active?'Defeat Lakshmana':
     s.cart&&!s.cart.hp?'Overcome the rear guard':s.scene.objective)
   const old=objective.querySelector('p')
   if(old.textContent!==objectiveText){set(old,objectiveText);page=t}
   const off=s.clearAt?1-smooth(s.time-s.cleared,0,.415):1
   soft(objective,off*(1-smooth(t-page,4.85,5.47)))
   names();health(t);warnings()
   const casting=!s.mounted&&s.action?.id==='burst'&&s.time<s.action.start+s.action.link-.184
   const hint=flags.hints&&!text&&!s.clearAt&&!s.action?.pair&&!casting?teaching(s,dev):''
   if(hint!==advice||!hint&&guide.innerHTML){
     guide.innerHTML=hint
     advice=hint
   }
   on(guide,hint)
   const fin=!s.stand&&target?.hp&&s.canFinish&&!s.clearAt&&!s.mounted&&!casting
   const spear=flags.hints&&dev!=='touch'&&!s.clearAt&&!casting&&!s.action&&nearbySpear(s)
   const cue=fin?(dev==='touch'?'Finish':key(dev,'finish')+' Finish'):
     spear?key(dev,'spear')+' Throw spear':
     !s.scene.wardOnly&&s.counter>s.time&&!s.action?.stroke&&flags.hints&&!s.clearAt&&dev!=='touch'?key(dev,'light')+' Counter':''
   if(cue!==report||!cue&&counter.innerHTML){
     counter.innerHTML=cue
     report=cue
   }
   on(counter,cue)
   on(feedback,s.message)
   if(s.message){
     set(feedback,s.message.text)
     soft(feedback,smooth(s.message.until-s.time,0,.189))
   }
 }
 function hide(){root.hidden=true}
 root.querySelector('.pause').onclick=()=>dispatch('pause')
 return {root,update,hide,aimAt,select,get targets(){return targets}}
}
