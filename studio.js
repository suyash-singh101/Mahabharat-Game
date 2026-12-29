import '@fontsource/cinzel/600.css'
import './studio.css'
import {roles,roundTwo,kingVoices,lead,finalLine,readings as takes} from './cast.mjs'
const readings=takes.filter(take=>take.id!=='plain')
const el=s=>document.querySelector(s)
let latest=true,shortlist=true
const callback=()=>shortlist&&role===roles[0]
const performanceKey='chakravyuha.mukul.reading'

const voices=()=>callback()?readings.map(()=>"mukul_hi_suspense"):shortlist?kingVoices:latest?roundTwo[roles.indexOf(role)]:role.voices
const readingKey=i=>i<2?performanceKey+'.neutral':performanceKey
function subtitle(i){
 el('p').textContent=i<2?lead:finalLine
 el('em').textContent=i<2?'Your Majesty, Arjuna was at the far end of the battlefield that day. That was when Drona formed the Chakravyuha.':'Your Majesty… Abhimanyu was trying to rise. But this time… he could not get up.'
}
const key='chakravyuha.cast.v1'
import selectedCast from './selected-cast.json'
const picks=JSON.parse(localStorage.getItem(key)||'null')??{...selectedCast}
let role=location.hash==='#king'?roles[1]:roles[0],tag='neutral',current,queue=false
function status(){
 el('footer').textContent=Object.keys(picks).length+' of 3 voices selected　·　Saved in this browser'
 el('#save').disabled=!Object.keys(picks).length
}
function select(){
 document.querySelectorAll('.pick').forEach((b,i)=>{
  const selected=picks[role.name]===voices()[i]&&(!callback()||localStorage.getItem(readingKey(i))===readings[i].id)
  b.textContent=selected?'★ Selected':'☆ Select'
  b.setAttribute('aria-pressed',selected)
 })
 document.querySelectorAll('nav button').forEach((b,i)=>b.textContent=roles[i].name+(picks[roles[i].name]?' ✓':''))
 status()
}
function stop(){
 queue=false
 if(current){current.audio.pause();current.button.textContent='▶'}
 current=null
 el('#all').textContent='▶　Play all'
}
function play(item,sequence=false){
 const pause=item===current
 stop()
 if(pause&&!sequence)return
 if(callback())subtitle(item.index)
 current=item
 queue=sequence
 if(queue){item.audio.currentTime=0;el('#all').textContent='Ⅱ　Stop'}
 item.button.textContent='Ⅱ'
 item.audio.play().catch(e=>{
  if(current===item&&e.name!=='AbortError'){stop();el('footer').textContent='Unable to play this recording.'}
 })
}
const decoder=new OfflineAudioContext(1,1,22050)
async function waveform(item,url){
 const data=await decoder.decodeAudioData(await (await fetch(url)).arrayBuffer())
 const samples=data.getChannelData(0),canvas=item.canvas,ctx=canvas.getContext('2d')
 const peaks=Array.from({length:165},(_,i)=>{
  let peak=0
  for(let j=Math.floor(i*samples.length/165);j<(i+1)*samples.length/165;j++)peak=Math.max(peak,Math.abs(samples[j]))
  return peak
 })
 const max=Math.max(...peaks,.001)
 item.draw=()=>{
  const t=item.audio.currentTime
  item.time.textContent=(t||data.duration).toFixed(1)+'s'
  ctx.clearRect(0,0,990,100)
  peaks.forEach((v,i)=>{
   const h=4+94*Math.sqrt(v/max)
   ctx.fillStyle=i/165<t/data.duration?'#ffe3a1':'#ae7951'
   ctx.fillRect(i*6,50-h/2,3,h)
  })
 }
 item.draw()
 canvas.onclick=e=>{item.audio.currentTime=data.duration*e.offsetX/canvas.clientWidth;item.draw()}
}
function render(){
 stop()
 document.querySelectorAll('#round button').forEach((b,i)=>{
  if(i===0)b.textContent=role===roles[1]?'Round 3':'Shortlist'
  b.hidden=i===0&&role===roles[2]
  b.setAttribute('aria-pressed',i===(shortlist?0:latest?1:2))
  b.onclick=()=>{shortlist=i===0;latest=i!==2;tag='neutral';render()}
 })
 el('nav').replaceChildren()
 roles.forEach(r=>{
  const b=document.createElement('button')
  b.setAttribute('aria-pressed',role===r)
  b.onclick=()=>{role=r;shortlist=r!==roles[2];latest=true;history.replaceState(null,'',r===roles[1]?'#king':location.pathname);tag='neutral';render()}
  el('nav').append(b)
 })
 el('#role').textContent=role.title+'　 ◆　 '+role.name
 if(callback())subtitle(0)
 else {el('p').textContent=role.line;el('em').textContent=role.english}
 el('#takes').hidden=callback()
 el('#takes').innerHTML='<button>Neutral</button><button>'+role.label+'</button>'
 document.querySelectorAll('#takes button').forEach((b,i)=>{
  const value=i?role.emotion:'neutral'
  b.setAttribute('aria-pressed',tag===value)
  b.onclick=()=>{tag=value;render()}
 })
 el('#list').replaceChildren()
 const items=voices().map((speaker,i)=>{
  if(callback()&&i%2===0){
   const heading=document.createElement('h3')
   heading.textContent=i===0?'Neutral narration':'Grief'
   el('#list').append(heading)
  }
  const row=document.createElement('article')
  const [name,style]=speaker.split('_hi_')
  row.innerHTML='<button class="play" aria-label="Play or pause '+name+'">▶</button><div>'+name+'<small>'+(callback()?readings[i].label:style.replaceAll('_',' '))+'</small></div><canvas width="990" height="100"></canvas><span></span><button class="pick"></button>'
  el('#list').append(row)
  const url='./auditions/'+speaker+'-'+(callback()?readings[i].id:shortlist?'king-'+tag:tag)+'.wav'
  const item={index:i,audio:new Audio(url),button:row.querySelector('.play'),canvas:row.querySelector('canvas'),time:row.querySelector('span')}
  item.button.onclick=()=>play(item)
  row.querySelector('.pick').onclick=()=>{
   const selected=row.querySelector('.pick').getAttribute('aria-pressed')==='true'
   if(callback()){
    if(selected)localStorage.removeItem(readingKey(i))
    else localStorage.setItem(readingKey(i),readings[i].id)
   }
   if(selected&&!(callback()&&localStorage.getItem(readingKey(i<2?2:0))))delete picks[role.name]
   else picks[role.name]=speaker
   localStorage.setItem(key,JSON.stringify(picks));select()
  }
  item.audio.ontimeupdate=()=>item.draw?.()
  item.audio.onended=()=>{
   if(current!==item)return
   item.audio.currentTime=0
   if(queue&&items[i+1])play(items[i+1],true)
   else stop()
  }
  waveform(item,url).catch(()=>item.time.textContent='—')
  return item
 })
 el('#all').onclick=()=>queue?stop():play(items[0],true)
 select()
}
el('#save').onclick=()=>{
 const a=document.createElement('a')
 a.download='chakravyuha-cast.json'
 const cast={...picks}
 if(picks.Sanjaya==='mukul_hi_suspense'){
  const neutral=localStorage.getItem(readingKey(0))
  const grief=localStorage.getItem(readingKey(2))
  if(neutral||grief)cast.performances={Sanjaya:{neutral,grief}}
 }
 a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(cast,null,2))
 a.click()
}
render()
