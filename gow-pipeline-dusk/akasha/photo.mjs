import {expose,samples} from './aperture.mjs'
import {composition,presets} from './composition.mjs'
import panel from './photo.html?raw'
import './photo.css'

const $=id=>document.getElementById(id)
const stops=[1.4,2,2.8,3.2,4,5,5.6,8,11,16,0]
export function photoMode({camera,canvas,controls,stage,composer,paused,pause,size,draw,toggles}){
 document.body.insertAdjacentHTML('beforeend',panel)
 const holder=$('darkroom'),bar=holder.querySelector('.photo-views')
 const enter=document.createElement('button')
 enter.title='Photo mode (O)';enter.id='photo-enter'
 enter.setAttribute('aria-label','Photo mode')
 enter.innerHTML='<svg viewBox="0 0 20 20"><path d="M2 5.5H6L7.6 3H12.4L14 5.5H18A1 1 0 0 1 19 6.5V16A1 1 0 0 1 18 17H2A1 1 0 0 1 1 16V6.5A1 1 0 0 1 2 5.5Z"/><circle cx="10" cy="11" r="3.6"/></svg>'
 $('tools').insertBefore(enter,$('sound'))
 let original=null,selected='',angle=0,fstop=5.6,ev=0,focusBias=0,saving=false,pass=0,dirty=false,lastChange=0,waiting=false
 const labels=['focal','distance','iris','ev']
 function focus(){return Math.max(.075,controls.getDistance()*2**focusBias)}
 function read(){
  const units=[camera.getFocalLength().toFixed(1)+' mm',focus().toFixed(2)+' m',fstop?'ƒ/'+fstop:'Deep',(ev>0?'+':'')+ev.toFixed(2)+' EV']
  labels.forEach((id,i)=>{$(id).previousElementSibling.value=units[i]})
 }
 function info(){
  $('integrating').value=(pass<samples?'Developing '+Math.round(pass/samples*100)+'%':'Ready')+'  ·  '+size.x+' × '+size.y
 }
 function reset(){
  if(!original)return
  pass=0;dirty=true;lastChange=performance.now()
  read();info()
 }
 function setView(key,opts={}){
  const pick=composition(stage(),key,original)
  const {pos,target,fov}=pick
  selected=key
  camera.position.copy(pos)
  controls.target.copy(target)
  if(opts.pos)camera.position.fromArray(opts.pos)
  if(opts.target)controls.target.fromArray(opts.target)
  camera.fov=opts.fov??fov
  angle=camera.fov
  fstop=opts.fstop??pick.fstop
  ev=opts.exposure??pick.exposure
  controls.update()
  camera.updateProjectionMatrix()
  focusBias=opts.focus?Math.log2(opts.focus/controls.getDistance()):0
  toggles.exposure=original.exposure*2**ev
  $('focal').value=camera.getFocalLength()
  $('iris').value=stops.indexOf(fstop)
  $('distance').value=focusBias
  $('ev').value=ev
  for(const b of bar.children)b.setAttribute('aria-pressed',String(b.textContent===key))
  reset()
 }
 function open(){
  if(!stage()||original)return
  original={pos:camera.position.clone(),target:controls.target.clone(),rot:camera.quaternion.clone(),
   fov:camera.fov,near:camera.near,paused:paused(),enabled:controls.enabled,exposure:toggles.exposure,
   min:controls.minDistance,max:controls.maxDistance,polar:controls.maxPolarAngle,focus:document.activeElement}
  pause(true,'photo')
  controls.enabled=true;controls.minDistance=.16;controls.maxDistance=740;controls.maxPolarAngle=Math.PI*.91
  camera.near=.037
  document.body.classList.add('photographing')
  holder.hidden=false
  setView('Original')
  $('photo-close').focus({preventScroll:true})
 }
 function close(){
  if(!original)return
  const o=original;original=null;saving=false;waiting=false
  holder.hidden=true;$('photo-show').hidden=true
  $('photo-save').disabled=false
  document.body.classList.remove('photographing')
  camera.position.copy(o.pos);camera.quaternion.copy(o.rot)
  controls.target.copy(o.target);controls.enabled=o.enabled
  controls.minDistance=o.min;controls.maxDistance=o.max;controls.maxPolarAngle=o.polar
  camera.fov=o.fov;camera.near=o.near;camera.updateProjectionMatrix();camera.updateMatrixWorld()
  toggles.exposure=o.exposure
  composer().releaseStill();composer().resetHistory()
  pause(o.paused,'photo')
  if(o.focus&&o.focus!==document.body)o.focus.focus({preventScroll:true})
  else document.activeElement?.blur()
 }
 function hide(){
  holder.hidden=!holder.hidden
  $('photo-show').hidden=!holder.hidden
 }
 function toggle(){if(original)close();else open()}
 function key(e){
  const k=e.key.toLowerCase()
  if(k==='o'||(original&&['escape','h'].includes(k))){
   e.preventDefault()
   if(!e.repeat)(k==='h'?hide:toggle)()
   return true
  }
  return !!original
 }
 function snap(){
  if(waiting)return
  waiting=true
  canvas.toBlob(blob=>{
   if(!original||!waiting)return
   if(blob){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='Chakravyuha-'+selected+'-'+Date.now()+'.png'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
   }else $('integrating').value='Could not save image'
   saving=false;waiting=false
   $('photo-save').disabled=false
  },'image/png')
 }
 // Mouse / pinch navigation gets a single live frame. Stationary shots
 // accumulate automatically, then stop using the GPU until the next edit.
 function render(immediate=false){
  if(!original)return
  controls.update()
  if(dirty){
   dirty=false
   composer().resetHistory()
   if(!immediate){draw();return}
  }
  if(!immediate&&!pass&&performance.now()-lastChange<72)return
  if(pass<samples){
   expose(camera,size,{index:pass,focus:focus(),fstop},draw)
   pass++;info()
  }else if(saving&&!waiting){
   // Repaint the converged frame for browsers with a discardable backbuffer.
   expose(camera,size,{index:samples,focus:focus(),fstop},draw)
  }
  if(pass>=samples&&saving&&!waiting)snap()
 }
 $('focal').oninput=e=>{camera.setFocalLength(+e.target.value);angle=camera.fov;reset()}
 $('ev').oninput=e=>{ev=+e.target.value;toggles.exposure=original.exposure*2**ev;reset()}
 $('distance').oninput=e=>{focusBias=+e.target.value;reset()}
 $('iris').oninput=e=>{fstop=stops[+e.target.value];reset()}
 $('photo-hide').onclick=$('photo-show').onclick=hide
 $('photo-close').onclick=close
 $('photo-save').onclick=()=>{saving=true;$('photo-save').disabled=true}
 enter.onclick=open
 for(const name of presets){
  const b=document.createElement('button')
  b.textContent=name;b.onclick=()=>setView(name);bar.append(b)
 }
 controls.addEventListener('change',reset)
 function resize(){
  if(!original)return
  camera.fov=angle;camera.updateProjectionMatrix()
  $('focal').value=camera.getFocalLength()
  reset()
 }
 return {get active(){return !!original},open,close,setView,render,resize,key,
  status:()=>({active:!!original,pass,selected,samples,focus:focus(),fstop,ev})}
}
