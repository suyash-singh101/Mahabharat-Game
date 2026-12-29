import {WebGLRenderer} from 'three'
import {asset} from './assets.mjs'
import {library as story,campaign} from './sequence.mjs'
const $=s=>document.querySelector(s),id=s=>$('#'+s)
const main=$('main'),canvas=$('canvas'),deck=id('cover'),dialog=$('dialog'),seek=id('seek'),status=id('status')
const player=new Audio()
let library=story,menu=story
let index=0,sequence,current,renderer,at=0,target=0,raf=0,hideTimer,serial=0,pending=false,playing=false,all=true,cc=true,continueAfterDialog=false
const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const icon=d=>'<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const imageURL=f=>'url("'+asset(f+'.webp')+'")'
id('art').style.backgroundImage=imageURL('abhimanyu')
id('meta').textContent=fmt(library.reduce((s,m)=>s+m.duration,0))+'   ·   Hindi audio   ·   English subtitles'
const thumbs=[['hastinapura'],['road',0],['bhima2'],['pair',0],['sons',2],['bow',0],['wheel',2],['dust',3],['earth'],['home1']]
function showChapters(list){
 menu=list
 id('movie').setAttribute('aria-pressed',list===story)
 id('campaign').setAttribute('aria-pressed',list===campaign)
 id('tiles').replaceChildren()
 for(const [i,film] of menu.entries()){
 const btn=document.createElement('button'),[file,cell]=thumbs[story.findIndex(x=>x.id===film.id)]
 btn.className='tile'
 btn.innerHTML='<span class="thumb"></span><span><small>'+film.ring+' &nbsp; · &nbsp; '+fmt(film.duration)+'</small><b>'+film.name+'</b></span>'
 const img=btn.firstChild
 img.style.backgroundImage=imageURL(file);img.style.backgroundSize=cell===undefined?'cover':'200% 200%'
 img.style.backgroundPosition=cell===undefined?'center':(cell%2)*100+'% '+Math.floor(cell/2)*100+'%'
 btn.classList.toggle('current',deck.hidden&&current?.id===film.id&&list===library)
 btn.onclick=()=>{continueAfterDialog=false;dialog.close();library=menu;load(i,true,false)}
 id('tiles').append(btn)
}
}
id('movie').onclick=()=>showChapters(story)
id('campaign').onclick=()=>showChapters(campaign)
function update(){
 id('play').innerHTML=icon(playing?'M8 5v14M16 5v14':'M6 4l13 8-13 8z')
 id('auto').setAttribute('aria-pressed',all)
 id('cc').setAttribute('aria-pressed',cc)
 id('sound').innerHTML=icon(player.muted?'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5l-5 5':'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12')
}
function wake(){
 main.classList.remove('dim');clearTimeout(hideTimer)
 if(playing)hideTimer=setTimeout(()=>{if(playing&&!dialog.open)main.classList.add('dim')},1750)
}
function draw(t){
 if(!sequence)return
 at=Math.max(0,Math.min(current.duration,t))
 sequence.pose(at)
 renderer.render(sequence.scene,sequence.camera)
 canvas.style.opacity=current.fade?.(at)??1
 id('title').style.opacity=current.title?.(at)??0
 const words=cc?current.cueAt(at)?.line??'':''
 if($('#caption span').textContent!==words)$('#caption span').textContent=words
 id('clock').textContent=fmt(at)+' / '+fmt(current.duration)
 seek.value=at
}
function resize(){
 if(!renderer)return
 const w=Math.min(2560,Math.max(8,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio))))
 renderer.setSize(w,Math.round(w*9/16),false)
 draw(at)
}
new ResizeObserver(resize).observe(canvas)
function stop(quiet=false){
 cancelAnimationFrame(raf);player.pause();playing=false;if(!quiet)wake();update()
}
function done(){
 if(!playing||pending)return
 draw(current.duration)
 if(all&&index+1<library.length){load(index+1,true,true,0,true);return}
 stop()
 if(all){if(library===story)id('start').lastChild.textContent='Watch again';home()}
 else{draw(Math.max(.01,current.duration-.63));target=current.duration;openMenu()}
}
function loop(){
 if(!playing)return
 if(player.ended||player.currentTime>=current.duration-.005){done();return}
 draw(player.currentTime)
 raf=requestAnimationFrame(loop)
}
async function resume(quiet=false){
 if(pending||!sequence)return
 const token=serial
 if(target>=current.duration-.01||at>=current.duration-.01){target=0;player.currentTime=0;draw(0)}
 playing=true;update();if(!quiet)wake()
 try{await player.play();if(token!==serial||!playing)return;cancelAnimationFrame(raf);loop()}
 catch(error){if(token===serial&&error.name!=='AbortError'){stop();if(error.name!=='NotAllowedError')fail(error)}}
}
function fail(error){
 console.error(error);status.textContent='Playback unavailable. '+error.message;status.hidden=false
}
async function load(i,autoplay=true,continuous=all,time=0,quiet=false){
 const token=++serial
 stop(quiet);sequence?.dispose();sequence=null;pending=true
 index=i;all=continuous;current=library[index]
 deck.hidden=true;id('ui').hidden=false;status.hidden=true
 const wait=setTimeout(()=>{if(token===serial&&pending){status.textContent='Preparing the scene…';status.hidden=false}},650)
 id('chapter').textContent=current.ring+'  ·  '+current.name
 seek.max=current.duration
 id('tiles').childNodes.forEach((node,k)=>node.classList.toggle('current',k===index))
 at=target=Math.min(Math.max(0,time),current.duration)
 player.src=current.mixFor()
 player.preload='auto'
 try{
  if(!renderer){renderer=new WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:location.search.includes('review')});resize()}
  const seq=await current.createSequence()
  if(token!==serial){seq.dispose();return}
  sequence=seq;pending=false;clearTimeout(wait);status.hidden=true
  player.currentTime=at;draw(at);update()
  if(autoplay&&!dialog.open)await resume(quiet)
 }catch(error){if(token===serial){clearTimeout(wait);pending=false;fail(error)}}
}
function go(t){
 if(!sequence)return
 target=Math.max(0,Math.min(current.duration,t))
 player.currentTime=target;draw(target);wake()
}
function toggle(){if(playing)stop();else resume()}
function home(){
 ++serial;stop();pending=false;library=story;player.removeAttribute('src');player.load()
 sequence?.dispose();sequence=null;deck.hidden=false;id('ui').hidden=true;status.hidden=true
}
function openMenu(){
 continueAfterDialog=playing;stop();showChapters(library);dialog.showModal()
}
dialog.onclose=()=>{if(continueAfterDialog)resume()}
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
id('close').onclick=()=>dialog.close()
id('start').onclick=()=>{library=story;load(0,true,true)}
id('select').onclick=id('list').onclick=openMenu
id('back').onclick=home
id('play').onclick=canvas.onclick=toggle
id('next').onclick=()=>index+1<library.length?load(index+1):home()
id('previous').onclick=()=>load(Math.max(0,index-1))
id('sound').onclick=()=>{player.muted=!player.muted;update()}
id('cc').onclick=()=>{cc=!cc;update();draw(at)}
id('auto').onclick=()=>{all=!all;update()}
id('full').hidden=!document.fullscreenEnabled
id('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():main.requestFullscreen()
seek.oninput=()=>go(+seek.value)
main.onpointermove=main.onpointerdown=wake
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
document.addEventListener('keydown',e=>{
 if(dialog.open||!deck.hidden)return
 const k=e.key.toLowerCase()
 if(k===' '||k==='k'){e.preventDefault();if(!e.repeat)toggle()}
 if(k==='arrowleft'||k==='arrowright'){e.preventDefault();go(at+(k==='arrowleft'?-1:1)*(e.shiftKey?1/24:5))}
 if(k==='escape'&&!document.fullscreenElement)home()
 if(k==='m')id('sound').click()
 if(k==='c')id('cc').click()
 if(k==='f')id('full').click()
 wake()
})
const params=new URLSearchParams(location.search)
if(params.has('review'))window.review={get library(){return library},load,draw,go,stop,play:resume,player,get at(){return at},get i(){return index},get ready(){return !!sequence&&!pending},get mem(){return renderer.info.memory}}
if(params.has('campaign'))library=campaign
const which=library.findIndex(m=>m.id===params.get('scene'))
if(which>=0)load(which,false,false,Number(params.get('t'))||0)
