import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {scenes} from '../story.mjs'

// Run against the local server. The study flag exposes the live state
// and leaves the frame loop stopped until run(). No scene selection,
// simulated time, automatic prompts or actor state edits are used here.
const {URL:base='http://127.0.0.1:5177/',OUT,CHANNEL='chrome',WIDTH=1280}=process.env
const url=new URL(base)
for(const key of ['capture','ui','save','sound'])url.searchParams.set(key,'')
const offline=url.protocol==='file:'
const width=Number(WIDTH)
const browser=await chromium.launch({channel:CHANNEL,args:[
  ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
  '--ignore-gpu-blocklist','--disable-background-networking','--disable-renderer-backgrounding'
]})
const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)},deviceScaleFactor:1})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
page.on('console',msg=>{
 if(msg.type()==='error'||msg.text().includes('CONTEXT_LOST_WEBGL')){
   errors.push(msg.text());console.error(msg.text().slice(0,550))
 }
})
if(OUT)mkdirSync(OUT,{recursive:true})
const shot=async name=>{
 if(OUT)await page.screenshot({type:'jpeg',quality:92,path:OUT+'/'+name+'.jpg'})
}
const key=page.keyboard
const enter=()=>key.press('Enter')
const wait=(predicate,timeout=40000)=>page.waitForFunction(predicate,null,{timeout})

function instrument(){
 const a=window.__CHAKRA__
 if(!a.ready)throw Error(a.error)
 const {s,game,flags}=a
 if(flags.assist||flags.difficulty!=='warrior'||!flags.ui)throw Error('Unexpected settings')
 const markers=new Set(['start','scene','return','film','save','loss','end','beat','beatContact','strike',
   'burst','releaseSun','contact','parry','blocked','hurt','evaded','shatter','cleared','miss','lockHit','prise','pierced','swing'])
 // Record the exact frame deltas, calls at the input boundary and saves.
 // A problem frame can then be replayed without estimating key timing.
 const log=window.campaignLog={events:[],frames:[],calls:[],saves:[],shots:[]}
 const {advance,press,finishFilm,start,retry}=game
 for(const [name,method] of Object.entries({press,finishFilm,start,retry})){
   game[name]=(...args)=>{
     log.calls.push([name,...args])
     return method(...args)
   }
 }
 game.advance=(dt,viewYaw)=>{
   log.calls.push(viewYaw==null?dt:['advance',dt,viewYaw])
   const batch=advance(dt,viewYaw)
   for(const e of batch){
     if(e.type==='save')log.saves.push([log.calls.length-1,e.save])
     if(!markers.has(e.type))continue
     const {time,at,type,id,effect,good,action,i,kind,damage,primary,wave,source}=e
     log.events.push({time,at,type,id,effect,good,action,i,kind,damage,primary,wave,source,film:e.film?.id,hp:s.hp,phase:s.phase})
   }
   return batch
 }
 const cam=a.world.camera
 let old=cam.quaternion.clone(),prev=0,tag
 function count(ms){
   const dt=ms-prev
   const omega=old.angleTo(cam.quaternion)*57295.78/Math.max(1,dt)
   prev=ms
   old.copy(cam.quaternion)
   const state=s.mode==='play'?s.id:s.mode
   if(s.mode==='play'&&state===tag){
     const p=cam.position
     const h=a.cast.hero.position
     const f=a.cast.face().project(cam)
     const d=s.mounted?0:Math.hypot(s.hero.x-s.foe?.x,s.hero.z-s.foe?.z)
     const r=n=>Math.round(n*10000)/10000
     if(s.scene.kind==='fight'){
       const event=s.hazards[0]
       log.shots.push([log.calls.length-1,state,r(s.age),r(s.time),r(s.cameraYaw),...h.toArray().map(r),
         ...p.toArray().map(r),r(cam.fov),...a.lens.subject.toArray().map(r),s.foe?.i,s.action?.id,
         event?.kind,event?r(event.at-s.time):null,s.clearAt>0,Math.round(omega)])
     }
     log.frames.push([state,+s.age.toFixed(4),Math.round(dt*100)/100,Math.round(omega),s.action?.id,
       s.hp,+f.x.toFixed(3),+f.y.toFixed(3),+p.distanceTo(h).toFixed(2),+d.toFixed(2),s.prompt?.effect])
   }
   tag=state
   if(s.mode!=='end')requestAnimationFrame(count)
 }
 a.run();requestAnimationFrame(count)
}

function reader({id,seen,last,held,at,next,presses,retries}){
 const {s}=window.__CHAKRA__
 const p=s.prompt
 if(held&&(!p||p.armed&&s.elapsed-at>1.04))return {release:held}
 if(s.mode==='end')return {end:true}
 if(s.mode==='loss')return window.__CHAKRA__.menu.screen==='loss'&&{retry:retries+1,scene:s.id}
 if(s.mode==='film'){
   if(s.film.token!==seen)return {film:s.film.id,token:s.film.token}
   return false
 }
 if(s.mode!=='play')return false
 if(id!==s.id)return {id:s.id,hp:s.hp,age:s.age,time:s.elapsed,charge:s.charge}
 if(p){
   if(held||p.limit-p.left<.342)return false
   return {beat:p.effect,key:p.key,hold:p.hold,at:s.elapsed}
 }
 if(s.challenge||s.scene.kind==='scene'||s.clearAt||s.freeze>0)return false
 const a=s.action,d=s.danger,dt=d?.at-s.time,pa=s.foe
 const wheel=s.weapon==='wheel'
 if(d&&dt>0&&dt<.193&&d.at!==last&&a?.id!=='finish'){
   const guard=!d.red||wheel&&['bolt','rain'].includes(d.kind)
   return {defence:d.at,key:guard?'guard':'dodge'}
 }
 if(d&&dt>0&&dt<.283)return false
 if(s.time<next||s.mounted&&!s.rider?.hp||a?.id==='finish')return false
 if(!s.mounted&&pa?.entering&&Math.hypot(pa.x-s.hero.x,pa.z-s.hero.z)>4.176)return false
 if(a&&s.time-a.start<(a.link??a.span)-.105&&a.id!=='guard')return false
 const power=s.mounted?s.rider.guard>s.time||presses%3===0:pa?.cart||pa?.guard||s.scene.final&&s.counter>s.time||presses%4===2
 const wish=!s.mounted&&s.canFinish?'finish':s.charge>=100?'burst':power&&s.stamina>=19?'heavy':'light'
 return {key:wish,next:s.time+.146}
}
const buttons={light:'j',heavy:'l',guard:'k',dodge:'Space',target:'q',burst:'u',finish:'e'}
async function play(){
 const ctl={id:'',seen:-1,last:-1,at:-2,next:-1,presses:0,retries:0}
 const visits=[],films=[]
 const start=Date.now()
 while(Date.now()-start<960000){
   const next=await page.waitForFunction(reader,ctl,{timeout:90000,polling:'raf'})
   const r=await next.jsonValue()
   await next.dispose()
   if(r.end)return {visits,films,wall:(Date.now()-start)/1000}
   if(r.release){await key.up(buttons[r.release]);ctl.held=null;continue}
   if(r.retry){
     console.log('Fallen at',r.scene)
     if(r.retry>5)throw Error('Repeated loss')
     ctl.retries=r.retry;ctl.id=''
     await key.press('r');continue
   }
   if(r.film){
     console.log('Handoff',r.film)
     films.push(r.film);ctl.seen=r.token
     await wait(()=>window.__CHAKRA__.films.active&&!window.__CHAKRA__.films.active.pending,20000)
     const fallbackCard=await page.evaluate(()=>!!window.__CHAKRA__.films.active?.card)
     assert.equal(fallbackCard,false,'Expected real 2.5D cinematic for '+r.film)
     if(['opening','order','silence'].includes(r.film))await enter()
     continue
   }
   if(r.id){
     visits.push(r.id)
     console.log(r.id,Math.round(r.time*10)/10+'s',r.hp+' HP')
     Object.assign(ctl,{id:r.id,last:-1,next:-1,presses:0})
     continue
   }
   if(r.beat){
     if(r.hold){
       ctl.held=r.key
       ctl.at=r.at
       await key.down(buttons[r.key])
     }else await key.press(buttons[r.key])
     continue
   }
   if(r.defence)ctl.last=r.defence
   if(r.next){ctl.next=r.next;ctl.presses++}
   await key.press(buttons[r.key])
 }
 throw Error('Exceeded 14 minutes of real-time play')
}
function inspect(log){
 const totals=[]
 for(const id of new Set(log.frames.map(e=>e[0]))){
   const rows=log.frames.filter(e=>e[0]===id)
   const dt=rows.map(e=>e[2]).sort((a,b)=>a-b)
   const fps=1000*dt.length/dt.reduce((a,b)=>a+b)
   totals.push([id,rows.length,+fps.toFixed(1),dt[Math.floor(.95*dt.length)],Math.max(...rows.map(e=>e[3]))])
 }
 console.log('Scene, frames, fps, p95 frame time (ms), peak camera speed (degrees/s)',totals)
}
try{
 if(offline)await page.context().setOffline(true)
 await page.goto(url.href,{waitUntil:'domcontentloaded'})
 await wait(()=>!!window.__CHAKRA__,180000)
 await page.evaluate(instrument)
 await enter()
 await wait(()=>window.__CHAKRA__.s.mode==='film'||window.__CHAKRA__.s.mode==='play')
 const result=await play()
 await wait(()=>!!document.querySelector('.result'))
 await page.waitForTimeout(860)
 await shot('record')
 const record=await page.evaluate(()=>{
   const {s,account}=window.__CHAKRA__
   return {stats:s.stats,elapsed:s.elapsed,saved:account.progress?.finished,storage:account.available}
 })
 console.log(result.wall+'s',record)
 const log=await page.evaluate(()=>window.campaignLog)
 inspect(log)
 assert.deepEqual(result.films,['opening','gate','order','counsel','silence','lament'])
 assert.deepEqual([...new Set(result.visits)],scenes.map(o=>o.id))
 assert(record.stats.hits>0&&record.stats.beats>=12)
 assert(record.storage)
 assert.deepEqual(record.saved?.stats,record.stats)
 assert.equal(errors.length,0,errors.join(' '))
 console.log('Full campaign passed with automated keyboard input in Chrome.')
}catch(error){
 console.error(error)
 process.exitCode=1
 await shot('problem').catch(()=>{})
}finally{
 if(OUT){
   const log=await page.evaluate(()=>window.campaignLog).catch(()=>undefined)
   writeFileSync(OUT+'/trace.json',JSON.stringify({errors,...log}))
 }
 await browser.close()
}
