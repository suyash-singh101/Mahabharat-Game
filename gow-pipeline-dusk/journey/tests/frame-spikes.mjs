// Replay the opening spear, paired finisher, Crossfire dodge and volley,
// Bull, the last duel and two simultaneous falls in the charge lane.
// Check causes of stalls independently of machine speed.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {frameStats} from './frame-stats.mjs'
// A high average can hide bursts of late frames. Measure each sliding
// 45-frame stretch as well as individual action peaks, using actual rAF
// intervals and including all frames presented during the replay.
const rates=[]
function report(label,result){
 const {intervals,...summary}=result
 assert.ok(intervals.length>=45)
 const {mean,floor,late}=frameStats(intervals)
 rates.push([label,floor,Math.max(...intervals)])
 console.log(label,{...summary,observed:intervals.length,meanFps:+mean.toFixed(2),
    lowest45FrameFps:+floor.toFixed(2),lateFrames:late,worstMs:Math.max(...intervals)})
}
const url=new URL(process.env.URL||'http://127.0.0.1:5177/')
for(const k of ['capture','ui','sound'])url.searchParams.set(k,'')
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:[
 ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
 '--disable-background-networking','--disable-renderer-backgrounding'
]})
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',msg=>{
   if(msg.type()==='error'||/CONTEXT_LOST_WEBGL|GL_INVALID_|INVALID_OPERATION|Feedback loop formed/.test(msg.text()))errors.push(msg.text())
 })
 if(url.protocol==='file:')await page.context().setOffline(true)
 await page.goto(url.href)
 await page.waitForFunction(()=>window.__CHAKRA__?.ready,null,{timeout:120000})
 await page.mouse.click(3,2)
 const sample=await page.evaluate(async()=>{
   const a=window.__CHAKRA__,w=a.world,gl=w.renderer.getContext()
   const hero=a.facial.faces.actors[0]
   // The guard lifts after the return. The shield counter creates the
   // opening for a paired finish, so include its full follow-through.
   const input=[[12,'spear'],[126,'burst'],[220,'heavy'],[288,'light'],[332,'light'],[368,'light'],
     [416,'guard'],[480,'light'],[610,'finish']]
   const original=gl.bufferData,uploads=[],actions=new Set(),times=[],reveals=[]
   const indices=new Set(),unshielded=new Set()
   w.scene.traverse(o=>{
     if(o.isSkinnedMesh&&o.geometry.index)indices.add(o.geometry.index.array)
     const alt=o.geometry?.userData.unshieldedIndex
     if(alt)unshielded.add(alt.array)
   })
   let spearUploads=0,shieldUploads=0,volumeUploads=0
   const storage=gl.texStorage3D
   gl.texStorage3D=function(target,levels,format,width,height,depth){
     if(target===gl.TEXTURE_3D&&width*height*depth>=1024*1024)volumeUploads++
     return storage.apply(this,arguments)
   }
   const clips=w.scene.userData.spray.clips
   const buffers=new Set(clips.flatMap(c=>[c.position.array,c.velocity.array,c.tag.array]))
   gl.bufferData=function(target,data,...rest){
     if(buffers.has(data))uploads.push(data.byteLength)
     if(a.s.action?.id==='spear'&&indices.has(data))spearUploads+=data.byteLength
     if(unshielded.has(data))shieldUploads+=data.byteLength
     return original.call(this,target,data,...rest)
   }
   const one=()=>new Promise(requestAnimationFrame)
   a.begin({version:1,id:'vanguard',time:69.21736071537367,meters:834.9,lane:.621,charge:100,hp:100,
     hero:{x:-.64,z:2.06,yaw:2.840367},elapsed:81.0166666667,heading:2.840367,stored:0,advantage:false})
   for(let i=0;i<4;i++){await one();a.draw(0)}
   const peaks={},byAction={}
   let prev=await one(),active=false
   for(let tick=0;tick<844;tick+=2){
     const start=performance.now()
     for(const [at,key] of input){
       if(tick===at)a.game.press(key)
       if(tick===at+2)a.game.press(key,false)
     }
     const model=hero.rig.solver.model,frames=model.chrono.frames
     a.advance(1/60)
     if(a.s.action)actions.add(a.s.action.id)
     const visible=!!a.facial.faces.level
     if(visible&&!active)reveals.push({tick,continued:model.chrono.frames>frames})
     active=visible
     const main=performance.now()-start
     const end=await one(),interval=+(end-prev).toFixed(2)
     times.push(interval)
     // The original guard window includes the follow-up and its camera
     // change. Keep that comparison, and time each actual move as well.
     const move=a.s.action?.id
     if(move)byAction[move]=Math.max(byAction[move]??0,interval)
     const phase=tick>=416&&tick<556?'guard':tick>=12&&tick<132?'spear':'other'
     if(!peaks[phase]||interval>peaks[phase].interval){
       peaks[phase]={tick,action:a.s.action?.id,interval,main:+main.toFixed(2),visible}
     }
     prev=end
   }
   gl.bufferData=original
   gl.texStorage3D=storage
   const fps=1000*times.length/times.reduce((sum,t)=>sum+t,0)
   const guardMax=Math.max(...times.slice(208,278))
   const spearMax=Math.max(...times.slice(6,66))
   const intervals=times.slice()
   times.sort((a,b)=>a-b)
   return {intervals,actions:[...actions],reveals,tracked:buffers.size,uploads,gl:gl.getError(),fps:+fps.toFixed(1),
     p99:times[Math.floor(.99*times.length)],max:times.at(-1),guardMax,spearMax,spearUploads,
     shieldVariants:unshielded.size,shieldUploads,volumeUploads,peaks,byAction}
 })
 report('Vanguard',sample)
 assert.deepEqual(errors,[])
 assert.equal(sample.gl,0)
 assert(sample.actions.includes('spear')&&sample.actions.includes('guard')&&sample.actions.includes('finish'))
 for(const move of ['spear','guard','riposte','finish'])assert(sample.byAction[move]>0)
 assert.equal(sample.spearUploads,0,'A full character index buffer was uploaded during the spear throw')
 assert.equal(sample.volumeUploads,0,'A large volume texture was first allocated during Vanguard')
 assert(sample.shieldVariants>0&&sample.shieldUploads===0,'Unshielded armour was not prepared before combat')
 assert(sample.reveals.filter(r=>r.tick>=416).length>=2,'Missed a guard or finisher close-up')
 assert.equal(sample.tracked,9,'Expected position, velocity and tag buffers for three splash tracks')
 assert.deepEqual(sample.uploads,[],'Water tracks should already be on the GPU')
 assert(sample.reveals.every(r=>r.continued),'The live face solver restarted during a camera turn')
 const ride=await page.evaluate(async()=>{
   const a=window.__CHAKRA__,w=a.world,r=w.renderer,gl=r.getContext()
   const horses=[],attributes=new Set()
   w.scene.traverse(o=>{
     if(o.name!=='WarhorseMesh'||!o.geometry.userData.equine)return
     horses.push(o)
     for(const k of ['position','normal'])attributes.add(o.geometry.attributes[k].array)
   })
   const original=gl.bufferSubData
   let writes=0
   gl.bufferSubData=function(target,offset,data,...rest){
     if(attributes.has(data))writes++
     return original.call(this,target,offset,data,...rest)
   }
   const one=()=>new Promise(requestAnimationFrame)
   const taps=new Map([[5,'light'],[26,'light'],[53,'light'],[72,'guard'],[87,'light'],
     [122,'light'],[147,'light'],[174,'light'],[200,'light'],[212,'dodge'],[228,'light'],
     [250,'dodge'],[272,'light'],[304,'light'],[325,'light']])
   a.begin({version:1,id:'crossfire',time:26.81469,meters:324.462,lane:0,charge:100,hp:100,
     hero:{x:0,z:0,yaw:Math.PI},elapsed:29.575,heading:Math.PI,stored:0,advantage:false})
   const arrows=w.scene.getObjectByName('Reeds in flight')
   const programs=r.info.programs.length
   const intervals=[]
   let dodgeFrames=0,dodgeMax=0
   let prior=await one(),inFlight=0,peak=0,frames=0,sum=0,swapped=false
   for(let i=0;i<390&&a.s.age<5.1;i++){
     const key=taps.get(i)
     if(key){a.game.press(key);a.game.press(key,false)}
     a.advance(1/60)
     if(arrows.visible&&arrows.count)inFlight++
     for(const horse of horses){
       const {position,normal}=horse.geometry.attributes
       if(!attributes.has(position.array)||!attributes.has(normal.array))swapped=true
     }
     const end=await one()
     intervals.push(+(end-prior).toFixed(2))
     // Measure the approach separately. A late dodge can finish before
     // the volley window, even though its work delays the next refresh.
     if(a.s.age>=2.95&&a.s.age<3.8){
       if(a.s.action?.id==='dodge')dodgeFrames++
       dodgeMax=Math.max(dodgeMax,end-prior)
     }
     if(a.s.age>=3.8){peak=Math.max(peak,end-prior);sum+=end-prior;frames++}
     prior=end
   }
   gl.bufferSubData=original
   return {intervals,horses:horses.length,writes,swapped,inFlight,dodgeFrames,dodgeMax:+dodgeMax.toFixed(2),
     frames,newPrograms:r.info.programs.length-programs,
     fps:+(1000*frames/sum).toFixed(1),crossfireMax:+peak.toFixed(2),gl:gl.getError()}
 })
 report('Crossfire',ride)
 assert.deepEqual(errors,[])
 assert.equal(ride.gl,0)
 assert(ride.dodgeFrames>0,'Missed the approach dodge before the Crossfire volley')
 assert(ride.horses>=2&&ride.inFlight>0&&ride.frames>=70,'Missed the Crossfire volley')
 assert.equal(ride.newPrograms,0,'A shader was first compiled during Crossfire')
 assert(!ride.swapped&&ride.writes===0,'Horse geometry streamed again during the ride')
 const bull=await page.evaluate(async()=>{
   const a=window.__CHAKRA__,{s,game,world}=a
   if(s.id!=='crossfire')throw Error('Expected the approach to Bull')
   // End the wave through its normal exit. Preserve the riding cast and
   // measure the first Bull draw as well as the frames it leaves queued.
   s.clearAt=s.time+.002
   const refresh=()=>new Promise(requestAnimationFrame)
   const programs=world.renderer.info.programs.length
   const intervals=[]
   let prior=await refresh(),peak=0,opening=0,frames=0,visible=false,slowest
   for(let i=0;i<300;i++){
     const start=performance.now()
     if(s.prompt?.key==='dodge'){game.press('dodge');game.press('dodge',false)}
     a.advance(1/60)
     const main=performance.now()-start
     const end=await refresh()
     if(s.id==='bull'){
       intervals.push(+(end-prior).toFixed(2))
       frames++
       if(s.age<.5)opening=Math.max(opening,end-prior)
       if(end-prior>peak){
         peak=end-prior
         slowest={age:+s.age.toFixed(3),main:+main.toFixed(2),visible:!!a.facial.faces.level}
       }
       if(a.facial.faces.level)visible=true
       if(s.age>=3.5)break
     }
     prior=end
   }
   return {intervals,frames,visible,swerved:s.taken.swerve?.good,openingMax:+opening.toFixed(2),bullMax:+peak.toFixed(2),
     programs:world.renderer.info.programs.length-programs,gl:world.renderer.getContext().getError(),slowest}
 })
 report('Bull',bull)
 assert.equal(bull.gl,0)
 assert(bull.frames>=200&&bull.swerved&&bull.visible,'Missed the Bull entrance, swerve or close-up')
 assert.equal(bull.programs,0,'An unprepared shader was used during Bull')
 // A warm replay alone misses the GPU queue at the end of a film. Test
 // cancellation and a delayed first fence without changing the live game.
 for(const next of ['crossfire','vanguard','duel'])for(const skip of [true,false]){
   const result=await page.evaluate(async({next,skip})=>{
     const a=window.__CHAKRA__,{s,films,world,game}=a
     const refresh=()=>new Promise(requestAnimationFrame)
     const state=()=>JSON.stringify([s.id,s.elapsed,s.time,s.age,s.hp,s.charge,s.hero.x,s.hero.z,
       s.stats.shots,s.stats.hits,s.action?.id,s.weapon,s.spears,s.shots.length,game.checkpoint,
       s.phase,s.clinch,s.stand,s.contested,s.foe?.hp])
     a.begin(null,next==='duel'?'kalikeya':next==='vanguard'?'six':'pursuit')
     a.advance(1/60)
     if(next==='duel'){
       // Keep the outgoing rig alive and a real frozen copy ready for
       // re-use. The cut must dispose the copy on both return paths.
       const p=s.men[0]
       a.cast.fallen.record(p,a.cast.unit[p.i].group)
       if(!a.cast.fallen.root.children.length)throw Error('Missing outgoing guard')
     }
     s.clearAt=s.time+.002
     a.advance(.01)
     if(s.film?.id==='counsel')films.finish()
     const cut=films.active
     for(let j=0;j<600&&cut.pending;j++)await refresh()
     if(cut.pending||cut.card||s.id!==next)throw Error('Missing film before '+next)
     const before=state()
     const gl=world.renderer.getContext(),wait=gl.clientWaitSync,render=world.render,prime=world.primeBull
     let primed=0,locks=0
     world.primeBull=()=>{primed++;prime()}
     const {silk}=world.stage,tick=silk.tick
     let clothRound
     silk.tick=function(dt,time,round){
       clothRound=round
       return tick.call(this,dt,time,round)
     }
     let polls=0,draws=0,queued=false,waiting=false,heldUntil=0,lastPollDraw=0
     gl.clientWaitSync=function(...args){
       // Hold the first Crossfire preview beyond the entire old timeout.
       // The playable view must still have an independent GPU check.
       if(++polls===1&&next==='crossfire')heldUntil=performance.now()+1700
       const status=polls<=2||performance.now()<heldUntil?gl.TIMEOUT_EXPIRED:wait.apply(this,args)
       lastPollDraw=draws
       waiting=status===gl.TIMEOUT_EXPIRED
       return status
     }
     world.render=function(...args){
       if(args[1]?.clinch){
         if(args[1]===s)throw Error('Used the real duel in a preview')
         locks++
       }
       if(++draws>1&&(polls<3||waiting))queued=true
       return render.apply(this,args)
     }
     try{
       cut.sound?.pause()
       cut.failed=true
       if(next==='crossfire'){
         const {battleStart,battleRise,cueAt}=cut.mod
         if(!(battleStart<battleRise&&battleRise<cut.duration)||
            cueAt(51.4)?.role!=='Sumitra'||cueAt(54.9)?.role!=='Abhimanyu')
           throw Error('Expected the campaign warning and reply before Crossfire')
         await a.sound.ready
         cut.at=battleStart-.1
         a.sound.update(s,[],cut)
         if(a.sound.theme)throw Error('Battle music during Bhima’s memory')
         cut.at=battleStart+.1
         a.sound.update(s,[],cut)
         if(a.sound.theme!=='battle')throw Error('Missing Crossfire music before the cut')
       }
       cut.at=cut.duration-.004
       films.update(.01)
       if(!cut.returning||!cut.released)throw Error('Missing return preview')
       await refresh()
       if(skip)films.finish()
       else{
         films.pause(true)
         for(let j=0;j<250&&!cut.prepared;j++)await refresh()
         if(!cut.prepared||queued||waiting||lastPollDraw!==draws)throw Error('GPU preview frames were not paced')
         films.update(1/60)
         if(s.mode!=='film')throw Error('Advanced while paused')
         films.pause(false)
         films.update(1/60)
       }
     }finally{
       silk.tick=tick
       gl.clientWaitSync=wait
       world.render=render
       world.primeBull=prime
     }
     if(!skip&&clothRound!==s)throw Error('First live frame would restart cloth')
     if(!skip&&next==='duel'&&!locks)throw Error('Missing weapon lock preview')
     if(next==='duel'&&a.cast.fallen.root.children.length)throw Error('Carried bodies through Silence')
     if(primed!==(next==='crossfire'?1:0))throw Error('Unexpected Bull map preparation')
     if(s.mode!=='play'||films.active)throw Error('Did not return control')
     if(next==='crossfire'&&a.sound.theme!=='battle')throw Error('Music lost on return to Crossfire')
     for(let i=0;i<5;i++)await refresh()
     if(before!==state())throw Error('Preview changed the live campaign')
     const tex=world.terrain.trailTexture,version=tex.version
     const key=next==='vanguard'?'spear':'light'
     game.press(key);game.press(key,false)
     a.advance(1/60)
     return {action:s.action?.id,writes:tex.version-version,error:gl.getError()}
   },{next,skip})
   assert.equal(result.action,next==='duel'?'cut':next==='vanguard'?'spear':'loose')
   assert.equal(result.error,0)
   if(!skip)assert.equal(result.writes,0,'Rebuilt the terrain on the first live frame')
 }
 assert.deepEqual(errors,[])
 console.log('Film return, delayed GPU, pause, skip and first attack passed')

 // Continue from the first live light attack after Silence. Enter the
 // struggle by playing the actual exchange, then hold against the mace.
 const duel=await page.evaluate(async()=>{
   const a=window.__CHAKRA__,{s,game,world}=a
   const r=world.renderer,programs=r.info.programs.length
   const inputs={24:'light',52:'heavy',69:'guard',99:'light',127:'light'}
   const refresh=()=>new Promise(requestAnimationFrame)
   const intervals=[]
   let prev=await refresh(),holding=false,locks=0,resisted=false,lockMax=0,peak
   for(let i=1;i<=374;i++){
     if(inputs[i]){game.press(inputs[i]);game.press(inputs[i],false)}
     if(s.prompt?.effect==='resist'&&!holding){game.press('guard');holding=true}
     if(holding&&s.taken.resist){game.press('guard',false);holding=false}
     a.advance(1/60)
     const end=await refresh(),dt=+(end-prev).toFixed(2)
     prev=end
     intervals.push(dt)
     if(s.clinch){
       locks++
       if(dt>lockMax){lockMax=dt;peak=+s.clinch.clock.toFixed(4)}
       if(s.taken.resist?.good)resisted=true
     }
   }
   return {intervals,locks,resisted,lockMax,peak,newPrograms:r.info.programs.length-programs,gl:r.getContext().getError()}
 })
 report('Last duel',duel)
 assert.equal(duel.gl,0)
 assert.equal(duel.newPrograms,0,'A shader was first compiled during the weapon lock')
 assert.ok(duel.locks>=100&&duel.resisted,'Missed the interactive weapon lock')

 // Drive the Tusker guard and Pikeman into the same charge, then dodge
 // past them. Both bodies settle while the third guard is still fighting.
 const lane=await page.evaluate(async()=>{
   const a=window.__CHAKRA__,{world:w,s,game}=a
   const raf=()=>new Promise(requestAnimationFrame)
   a.begin({version:1,id:'chargeLane',time:81.97270972176266,meters:928.67322,lane:.621,charge:61,hp:100,
     hero:{x:3.27899453,z:2.3443784,yaw:1.19027},elapsed:95.6916666667,weapon:'sword',heading:1.19027,stored:0,advantage:false})
   for(let i=0;i<4;i++){await raf();a.draw(0)}
   const inputs={7:'spear',104:'heavy',145:'heavy',198:'burst',268:'dodge',292:'light'}
   const programs=w.renderer.info.programs.length
   let prev=await raf(),paired=0,fallMax=0,peak=0,dash=0
   const intervals=[]
   for(let i=0;i<360;i++){
     const key=inputs[i]
     if(key){game.press(key);game.press(key,false)}
     a.advance(1/60)
     const now=await raf(),ms=+(now-prev).toFixed(2)
     intervals.push(ms);prev=now
     let falling=0
     for(const p of s.men)if(!p.hp&&s.time-p.at<=2.62)falling++
     if(falling>=2){
       paired++
       if(s.action?.id==='dash')dash++
       if(ms>fallMax){fallMax=ms;peak=+s.age.toFixed(3)}
     }
   }
   return {intervals,paired,fallMax,peak,dash,bodies:a.cast.fallen.root.children.length,programs:w.renderer.info.programs.length-programs,
     gl:w.renderer.getContext().getError()}
 })
 report('Charge lane',lane)
 assert.equal(lane.gl,0)
 assert.equal(lane.programs,0,'A shader was first compiled as the guards fell')
 assert(lane.paired>=90&&lane.dash>=30&&lane.bodies>=2,'Missed the overlapping falls and dash')
 assert.deepEqual(errors,[])
 if(process.env.MIN_FPS){
   const target=Number(process.env.MIN_FPS)
   assert(Number.isFinite(target)&&target>0,'MIN_FPS must be positive')
   const slow=rates.filter(([,fps])=>fps<target)
   assert.deepEqual(slow,[],'Slow 45-frame windows '+JSON.stringify(slow))
 }
 if(process.env.MAX_MS){
   const limit=Number(process.env.MAX_MS)
   assert(Number.isFinite(limit)&&limit>0,'MAX_MS must be a positive frame interval in ms')
   const missed=Object.entries({...sample,...ride,...bull,...duel,...lane})
     .filter(([key,value])=>key.endsWith('Max')&&value>limit)
   for(const [label,,peak] of rates)if(peak>limit)missed.push([label,peak])
   assert.deepEqual(missed,[],'Over '+limit+' ms in '+missed.map(([k,v])=>k+' ('+v+' ms)').join(', '))
 }
}finally{await browser.close()}
