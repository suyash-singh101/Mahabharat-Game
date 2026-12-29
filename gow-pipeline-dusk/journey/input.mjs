import {feedback} from './feedback.mjs'
import {clamp} from './math.mjs'

const keys={
 KeyW:'forward',KeyA:'left',KeyS:'back',KeyD:'right',ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',
 KeyJ:'light',KeyK:'guard',KeyL:'heavy',Space:'dodge',KeyU:'burst',KeyE:'finish',KeyQ:'target',
 ShiftRight:'guard',ShiftLeft:'guard',KeyF:'finish'
}
const buttons=['light','heavy','guard']
const xbox={0:'dodge',1:'finish',2:'light',3:'burst',4:'guard',5:'light',6:'guard',7:'heavy',11:'target'}
export function controls(canvas,game,options,ui){
 const {s}=game
 const down=new Map(),rumble=feedback()
 const device=name=>{
   if(options.device===name)return
   options.device=name
   ui.device?.()
 }
 const select=side=>{
   if(!ui.select?.(side))game.cycle(side)
 }
 let pointer=null,padMoving=false
 const emit=action=>ui.dispatch(action)
 const inFilm=()=>s.mode==='film'||!!ui.inFilm?.()
 const set=(id,action,on,cancelled=false)=>{
   if(!on){
     const held=down.get(id)
     if(held){
       down.delete(id)
       if(!Array.from(down.values()).includes(held))game.press(held,false,cancelled)
     }
   }else if(!ui.open()&&!down.has(id)&&action){
     down.set(id,action);game.press(action,true)
   }
 }
 function input(e){
   if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return
   const {code}=e,active=e.type==='keydown'
   if(active)device('keys')
   if(active&&inFilm()&&['Space','Enter','Escape'].includes(code)){
     e.preventDefault();emit(code==='Escape'?'exit':'skip');return
   }
   if(active&&['Escape','KeyP'].includes(code))return emit('pause')
   if(active&&code==='KeyM')return emit('mute')
   if(ui.open()){
     if(!active)set(code,null,false)
     if(!active||document.activeElement?.matches('input,select,textarea'))return
     if(code==='Enter'||code==='Space'){
       e.preventDefault()
       if(!document.activeElement?.matches('button:focus-visible'))emit('confirm')
       else document.activeElement.click()
     }else if(code==='KeyR')emit('retry')
     else if(['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(code)){
       e.preventDefault();emit(code==='KeyA'||code==='ArrowLeft'?'decrease':'increase')
     }
     else if(code==='ArrowDown'||code==='ArrowUp'||code==='KeyW'||code==='KeyS'){
       e.preventDefault();emit(code==='ArrowUp'||code==='KeyW'?'prev':'next')
     }
     return
   }
   if(!keys[code])return
   e.preventDefault()
   set(code,keys[code],active)
 }
 for(const name of ['keydown','keyup'])addEventListener(name,input)
 addEventListener('contextmenu',e=>{if(!ui.open())e.preventDefault()})
 canvas.addEventListener('pointerdown',e=>{
   if(ui.open())return
   e.preventDefault()
   if(e.pointerType!=='mouse'){device('touch');ui.aim?.(e.clientX,e.clientY);return}
   device('mouse')
   if(e.button!==2)ui.aim?.(e.clientX,e.clientY)
   pointer=e.pointerId
   canvas.setPointerCapture(pointer)
   set('mouse'+e.button,buttons[e.button],true)
 })
 canvas.addEventListener('wheel',e=>{
   if(ui.open()||!e.deltaY)return
   e.preventDefault()
   if((ui.scrollAt??-1000)>performance.now()-157)return
   ui.scrollAt=performance.now()
   device('mouse');select(Math.sign(e.deltaY))
 },{passive:false})
 // Chorded buttons arrive as pointermove, and the last release can be
 // a cancellation with button -1. Release every source on that pointer.
 canvas.addEventListener('pointermove',e=>{
   if(pointer!==e.pointerId||e.pointerType!=='mouse')return
   for(const [i,mask] of [1,4,2].entries())set('mouse'+i,buttons[i],!!(e.buttons&mask))
 })
 for(const k of ['pointerup','pointercancel','lostpointercapture'])addEventListener(k,e=>{
   if(pointer!==e.pointerId)return
   pointer=null
   for(let i=0;i<buttons.length;i++)set('mouse'+i,null,false,e.type!=='pointerup')
 })
 function clear(){rumble.clear();down.clear();pointer=null;padMoving=false;game.clearInput();ui.resetTouch?.()}
 addEventListener('blur',()=>{clear();if((s.mode==='play'||inFilm())&&!options.study)emit('blur')})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if((!ui.open()||inFilm())&&!options.study)emit('blur')}})
 const was=[]
 let had=false,tilt=false,nav=null,repeat=0,current=null
 const dead=n=>Math.sign(n)*clamp((Math.abs(n)-.187)/.813)
 const usingPad=()=>options.device==='pad'||options.device==='dual'
 function menuAxis(x,z){
   const now=performance.now(),w=Math.abs(x),h=Math.abs(z)
   if(Math.max(w,h)<.31){nav=null;return}
   if(Math.max(w,h)<.58)return
   const key=w>h?(x>0?'increase':'decrease'):(z>0?'prev':'next')
   if(key===nav&&now<repeat)return
   repeat=now+(nav===key?153:416)
   nav=key
   emit(key)
 }
 function pad(){
   let g
   try{g=Array.from(navigator.getGamepads?.()??[]).find(Boolean)}catch{}
   if(!g){
     if(had){
       had=false;was.length=0;tilt=false;nav=null;current=null
       if(usingPad()||padMoving){
         clear();device('keys');emit('blur')
       }else{
         for(const id of down.keys())if(id.startsWith('pad'))set(id,null,false,true)
         rumble.clear()
       }
     }
     return
   }
   const x=dead(g.axes[0]||0),z=-dead(g.axes[1]||0)
   const type=/054c|dualshock|dualsense|playstation|sony interactive/i.test(g.id)?'dual':'pad'
   had=true;current=g
   if(x||z)device(type)
   if(ui.open()){
     if(usingPad())menuAxis(x,z)
   }else{
     nav=null
     if(usingPad()||padMoving&&options.device!=='touch')game.stick(x,z)
   }
   padMoving=!!(x||z)
   const stick=g.axes[2]||0
   if(Math.abs(stick)<.33)tilt=false
   else if(!tilt&&Math.abs(stick)>.71&&!ui.open()){
     device(type);tilt=true
     select(Math.sign(stick))
   }
   for(let i=0;i<g.buttons.length;i++){
     const on=g.buttons[i].pressed||g.buttons[i].value>.29
     if(!on===!was[i])continue
     was[i]=on
     if(on)device(type)
     if(on&&i===9){emit('pause');continue}
     if(on&&ui.open()){
       if(i===0)emit(inFilm()?'skip':'confirm')
       if(i===1)emit(inFilm()?'exit':'pause')
       if(i===14||i===15)emit(i===14?'decrease':'increase')
       if(i===12||i===13)emit(i===12?'prev':'next')
       continue
     }
     if(on&&(i===14||i===15)){select(i===14?-1:1);continue}
     set('pad'+i,xbox[i],on)
   }
 }
 function vibrate(events){
   rumble.update(usingPad()&&options.vibration?current:null,s,events)
 }
 return {pad,set,clear,vibrate}
}
