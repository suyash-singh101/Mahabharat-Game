import {clamp,mix,smooth} from './math.mjs'
const {min,max,sin,cos,PI}=Math
export const glyphs={
  keys:{light:'J',heavy:'L',guard:'K',dodge:'Space',burst:'U',finish:'E',target:'Q'},
  mouse:{light:'LMB',heavy:'MMB',guard:'RMB',dodge:'Space',burst:'U',finish:'E',target:'Q'},
  dual:{light:'R1',heavy:'R2',guard:'L1',dodge:'×',burst:'△',finish:'○',target:'R3'},
  pad:{light:'RB',heavy:'RT',guard:'LB',dodge:'A',burst:'Y',finish:'B',target:'RS'},
  touch:{light:'Tap',heavy:'Hold',guard:'Tap',dodge:'Tap',burst:'Tap',finish:'Tap'}
}
export function promptUI(parent,game,flags,set){
 const root=document.createElement('div')
 root.className='exchange'
 root.hidden=true
 root.innerHTML=`<button type="button" class="cue" aria-live="polite" data-action="cue">
  <svg viewBox="-50 -50 100 100" aria-hidden="true" fill="none">
   <g class="seal" stroke="currentColor">${Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45})" d="M-7 -36L0 -46 7 -36 0 -38Z M-3 -40L0 -46 3 -40 0 -41Z"/>`).join('')}</g>
   <circle r="34" fill="#1e100ddd" stroke="#170d09" stroke-width="3"/>
   <circle r="34" stroke="#ffe3aa55" stroke-width="3.4"/>
   <circle class="clock" r="34" pathLength="1" transform="rotate(-90)" stroke="currentColor" stroke-width="3.1" stroke-dasharray="1"/>
   <circle class="sunrise" r="28" pathLength="1" transform="rotate(-90)" stroke="#fffce9" stroke-width="3.9" stroke-dasharray="1"/>
   <circle class="heart" r="23" fill="#fff1d0" stroke="#fff8e5"/>
   <path class="confirmed" d="M-10 0L-3 8 14 -10" stroke="#291a09" stroke-width="4"/>
   <path class="missed" d="M-10 -10L10 10 M-10 10L10 -10" stroke="#fff6de" stroke-width="4"/>
  </svg>
  <span class="letter"></span>
  <span class="cue-copy"></span></button>`
 parent.appendChild(root)
 const inside=k=>root.querySelector('.'+k)
 const cue=inside('cue'),keycap=inside('letter'),copy=inside('cue-copy')
 const timer=inside('clock'),fill=inside('sunrise')
 let last='',start=0
 const held=new Set()
 function clear(){
   for(const id of held)set(id,null,false,true)
   held.clear()
 }
 function update(s,cast,camera){
   const p=s.prompt
   const outcome=last&&s.taken[last]
   if(held.size&&(!p||last!==p.effect))clear()
   if((!p&&(!outcome||s.elapsed-outcome.at>.37))||s.mode!=='play'||flags.hideUI){
     root.hidden=true
     last=''
     return
   }
   root.hidden=false
   if(!p){
     const dt=s.elapsed-outcome.at
     root.dataset.outcome=outcome.good?'good':'bad'
     cue.style.setProperty('--k',(1+.281*smooth(dt,0,.117)).toFixed(4))
     root.style.opacity=1-smooth(dt,.077,.355)
     return
   }
   const input=flags.device??'keys'
   const tag=input==='touch'?(p.armed?'Lift':p.hold?'Hold':'Tap'):(glyphs[input]?.[p.key]??glyphs.keys[p.key])
   if(p.effect!==last||tag!==keycap.textContent){
     last=p.effect
     start=s.elapsed
     root.dataset.outcome=''
     root.dataset.effect=last
     root.dataset.hold=p.hold?'yes':'no'
     root.dataset.wide=tag.length>2?'yes':'no'
     keycap.textContent=tag
     copy.textContent=(p.hold&&input!=='touch'?'Hold  ·  ':'')+p.label
     cue.setAttribute('aria-label',(input==='touch'?tag:(p.hold?'Hold ':'Press ')+tag)+' to '+p.label.toLowerCase())
   }
   root.dataset.armed=p.armed?'yes':'no'
   if(p.release){
     const label=p.armed?'Release':input==='touch'?p.label:'Hold  ·  '+p.label
     if(copy.textContent!==label){
       copy.textContent=label
       cue.setAttribute('aria-label',p.armed?'Release '+tag+' to shoot':'Hold '+tag+' to draw')
     }
   }
   const press=p.hold?clamp(p.holdTime/p.hold):0
   const warm=1-smooth(s.elapsed-start,0,.139)
   const left=p.wait?1:clamp(p.left/p.limit)
   const beat=sin(s.elapsed*(left<.27?18.31:8.233))
   timer.style.strokeDashoffset=1-left
   fill.style.strokeDashoffset=1-press
   root.classList.toggle('urgent',left<.25)
   root.style.opacity=1
   cue.style.setProperty('--k',(.991+.39*warm+.052*press+.043*beat*(1-left)).toFixed(4))
   const loc={bind:[.498,.678],throw:[.489,.681],pennant:[.49,.651],mahout:[.539,.642],swerve:[.451,.707],
     leap:[.495,.644],cover:[.677,.633],brace:[.685,.583],lift:[.617,.642],take:[.301,.549],
     rise:[.317,.61],resist:[.507,.744],reverse:[.538,.712],split:[.512,.702],broadhead:[.594,.73]}[p.effect]??[.5,.625]
   cue.style.left=(innerWidth<540?50:loc[0]*100)+'%'
   cue.style.top=min(innerHeight-83,innerHeight*(innerWidth<innerHeight?.786:loc[1]))+'px'
 }
 cue.addEventListener('pointerdown',e=>{
   if(!game.s.prompt)return
   e.stopPropagation();e.preventDefault()
   flags.device=e.pointerType==='mouse'?'mouse':'touch'
   cue.setPointerCapture(e.pointerId)
   const id='cue'+e.pointerId
   held.add(id)
   set(id,game.s.prompt.key,true)
 })
 for(const event of ['pointerup','pointercancel','lostpointercapture'])cue.addEventListener(event,e=>{
   e.stopPropagation()
   const id='cue'+e.pointerId
   if(held.delete(id))set(id,null,false,e.type!=='pointerup')
 })
 return {update,root,clear}
}
