import {nearbySpear} from './spears.mjs'
import {clamp} from './math.mjs'
import {icon,sun} from './emblems.mjs'
const {min,max,hypot}=Math
export function touchPanel(hud,game,flags,player){
 const {s}=game
 const plate=document.createElement('div')
 plate.className='touch'
 const button=(key,tag,mark)=>`<button type="button" data-press="${key}" aria-label="${tag}">${mark}<span>${tag}</span></button>`
 plate.innerHTML=`<div class="stick"><div></div><div></div><span aria-hidden="true"></span><i></i></div>
 <div class="thumb">
   ${button('light','Strike',icon('sword'))}
   ${button('guard','Guard',icon('guard'))}
   ${button('dodge','Dodge',icon('dodge'))}
   ${button('heavy','Heavy',icon('heavy'))}
   ${button('spear','Throw',icon('spear'))}
   ${button('finish','Finish',icon('finish'))}
   ${button('target','Target',icon('target'))}
 </div>
 ${button('burst','Sun',sun)}`
 hud.root.append(plate)
 const stick=plate.querySelector('.stick'),knob=stick.querySelector('i')
 const select=k=>plate.querySelector('[data-press="'+k+'"]')
 const burst=select('burst'),finish=select('finish'),light=select('light')
 let held=null,prev='',base=null
 function move(e){
   if(held!==e.pointerId)return
   const x=(e.clientX-base.x)/base.r,y=(e.clientY-base.y)/base.r
   const d=max(1,hypot(x,y))
   knob.style.transform='translate('+((x/d)*base.r).toFixed(1)+'px,'+((y/d)*base.r).toFixed(1)+'px)'
   game.stick(x/d,-y/d)
 }
 function down(e){
   e.preventDefault();e.stopPropagation()
   if(game.s.mode!=='play')return
   flags.device='touch'
   const target=e.currentTarget
   target.setPointerCapture(e.pointerId)
   if(target===stick){
     if(held!==null)return
     held=e.pointerId
     const {width,x,y}=stick.getBoundingClientRect()
     base={x:x+width*.5,y:y+width*.5,r:width*.36}
     move(e)
   }else {
     player.set('finger'+e.pointerId,target.dataset.press,true)
     target.classList.add('pressed')
   }
 }
 function rest(){
   held=null
   knob.style.transform=''
   game.stick(0,0)
 }
 function up(e){
   if(e.pointerId===held)rest()
   e.currentTarget.classList.remove('pressed')
   player.set('finger'+e.pointerId,null,false,e.type!=='pointerup')
 }
 stick.addEventListener('pointermove',move)
 const controls=[stick,...plate.querySelectorAll('button')]
 for(const o of controls){
   o.addEventListener('pointerdown',down)
   for(const k of ['pointerup','pointercancel','lostpointercapture'])o.addEventListener(k,up)
 }
 function clear(){rest();for(const o of controls)o.classList.remove('pressed')}
 function update(){
   if(flags.device!=='touch')return
   if(prev!==s.weapon){
     prev=s.weapon
     light.querySelector('svg').outerHTML=icon(prev)
     const label=s.mounted?'Shoot':'Strike'
     light.querySelector('span').textContent=label
     light.setAttribute('aria-label',label)
     const guard=select('guard'),defence=s.mounted?'Deflect':s.scene.wardOnly?'Block':'Guard'
     guard.querySelector('span').textContent=defence
     guard.setAttribute('aria-label',defence)
   }
   light.hidden=select('target').hidden=!!s.scene.wardOnly
   select('heavy').hidden=s.mounted||!!s.scene.wardOnly
   burst.hidden=s.mounted||s.scene.wardOnly||s.charge<100
   select('spear').hidden=!!s.clearAt||!!s.action||!nearbySpear(s)
   finish.hidden=!s.canFinish||s.mounted
 }
 return {update,clear}
}
