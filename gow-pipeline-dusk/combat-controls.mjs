// Physical keys keep movement in the same place on different layouts.
// Older fight replays supply only KeyboardEvent.key.
const keys={
 KeyW:'forward',KeyA:'left',KeyS:'back',KeyD:'right',
 ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',
 KeyJ:'light',KeyK:'guard',KeyL:'heavy',ControlLeft:'heavy',ControlRight:'heavy',
 ShiftLeft:'run',ShiftRight:'run',Space:'dodge',AltLeft:'walk',
 KeyE:'finish',KeyQ:'target',KeyF:'spear',KeyU:'burst'
}
export function keyAction(e){
 const k=e.key
 const code=e.code||(k===' '?'Space':k==='Shift'?'ShiftLeft':k?.length===1?'Key'+k.toUpperCase():k)
 return keys[code]
}
export const mouseButtons=['light','lock','guard']
export const padButtons={0:'dodge',1:'dodge',2:'finish',3:'burst',4:'guard',5:'light',6:'spear',7:'heavy',11:'lock'}
const desktop={spear:'F',dodge:'Space',burst:'U',finish:'E',target:'Q',lock:'MMB'}
export const glyphs={
 keys:{...desktop,light:'J',heavy:'L',guard:'K'},
 mouse:{...desktop,light:'LMB',heavy:'Ctrl',guard:'RMB',target:'Wheel'},
 dual:{spear:'L2',light:'R1',heavy:'R2',guard:'L1',dodge:'○',burst:'△',finish:'□',target:'RS ↔',lock:'R3'},
 pad:{spear:'LT',light:'RB',heavy:'RT',guard:'LB',dodge:'B',burst:'Y',finish:'X',target:'RS ↔',lock:'RS'},
 touch:{spear:'Tap',light:'Tap',heavy:'Hold',guard:'Tap',dodge:'Tap',burst:'Tap',finish:'Tap'}
}
export const padType=g=>/054c|dualshock|dualsense|playstation|sony interactive/i.test(g.id)?'dual':'pad'
export function connectedPad(){
 try{
  const pads=navigator.getGamepads?.()
  if(pads)for(let i=0;i<pads.length;i++)if(pads[i])return pads[i]
 }catch{}
 return null
}

// Resolve only at the down edge. Release the resolved action even if the
// opening closes, the guard drops or the meter empties before button-up.
export function combatAction(action,held,s){
 if(action!=='light')return action
 if(s.state!=='fighting'||s.mounted||s.prompt||s.clinch||s.scene?.wardOnly)return action
 if(s.canFinish&&!s.scene?.final)return 'finish'
 if(s.charge>=100&&s.action?.id==='guard'){
  for(const key of held.values())if(key==='guard')return 'burst'
 }
 return action
}

// Shift runs directly. Touch and gamepad players can still hold the
// dodge button to run after the evade hands movement back.
export function footSpeed(held,normal){
 if(held.has('walk'))return normal*.47
 return held.has('run')||held.has('dodge')?normal*1.32:normal
}

// Pointer Events send further button changes on pointermove until the last
// button is released. Track each source so a chord can't drop a held guard.
export function combatMouse(canvas,active,press,aim){
 let pointer=null
 const masks=[1,4,2]
 canvas.addEventListener('pointerdown',e=>{
   if(!active()||e.pointerType!=='mouse'||!mouseButtons[e.button])return
   e.preventDefault()
   pointer=e.pointerId
   canvas.setPointerCapture(pointer)
   aim?.(e)
   press('mouse'+e.button,mouseButtons[e.button],true)
 })
 canvas.addEventListener('pointermove',e=>{
   if(pointer!==e.pointerId||e.pointerType!=='mouse')return
   for(let i=0;i<masks.length;i++)press('mouse'+i,mouseButtons[i],!!(e.buttons&masks[i]))
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
   if(pointer!==e.pointerId)return
   pointer=null
   for(let i=0;i<mouseButtons.length;i++)press('mouse'+i,mouseButtons[i],false,type!=='pointerup')
 })
 for(const type of ['contextmenu','auxclick'])canvas.addEventListener(type,e=>{if(active())e.preventDefault()})
 return ()=>{pointer=null}
}
