// Live rAF measurement only. No screenshots, frame stepping or movie encoder.
import {replayInputs} from './native-rig/pilot.mjs'
import {test,work} from './browser.mjs'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const sustained=!!process.env.SUSTAINED
const auto=sustained&&process.env.SUSTAINED==='auto'
const folder=work+'/Vanguard'
mkdirSync(folder,{recursive:true})
const file=folder+'/'+(auto?'sustained-auto':sustained?'sustained':'performance')+'.json'
const single=sustained||process.env.QHD_ONLY?[2560,1440,!auto]:process.env.AUTO_1080?[1920,1080,false]:null
const results=single&&!sustained&&existsSync(file)?JSON.parse(readFileSync(file)):[]
for(const [w,h,native] of (single?[single]:[[1920,1080,true],[2560,1440,false],[2560,1440,true]])){
 await test(async (page,browser)=>{
  if(sustained)assert.equal(await page.evaluate(()=>__GOW__.boss().index),3)
  else await page.click('#join-vanguard')
  if(native)await page.keyboard.press('n')
  await page.evaluate(()=>__GOW__.waitFrames(135))
  for(let round=0;round<(sustained?7:1);round++){
   if(round){
    await page.evaluate(()=>document.getElementById('restart').click())
    await page.evaluate(()=>__GOW__.waitFrames(3))
   }
   const result=await page.evaluate(async keys=>{
    const g=window.__GOW__,gl=document.querySelector('#viewport').getContext('webgl2')
    const set=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=set?gl.getParameter(set.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
    const read=()=>gl.readPixels(50,50,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    const raf=()=>new Promise(requestAnimationFrame)
    const press=key=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}))}
    const samples=[],clips=new Set(),actions=new Set(),before=g.getStats()
    let next=1,last=await raf()
    read()
    const started=performance.now(),count=g.getStats().renderedFrames
    const base=g.boss().elapsed
    press(keys[0][1])
    let lastState
    for(let i=0;i<1800;i++){
     const ts=await raf()
     samples.push(ts-last);last=ts
     const s=g.boss()
     lastState=s
     clips.add(s.clip)
     if(s.action)actions.add(s.action)
     if(s.state!=='fighting')break
     while(next<keys.length&&s.elapsed-base+1e-4>=(keys[next][0]-keys[0][0])/60)press(keys[next++][1])
    }
    read()
    const ms=performance.now()-started,after=g.getStats(),frames=after.renderedFrames-count
    const slowFrames=samples.map((ms,i)=>[i,+ms.toFixed(2)]).filter(([,ms])=>ms>20)
    samples.sort((a,b)=>a-b)
    const percentile=p=>+samples[Math.ceil(samples.length*p)-1].toFixed(2)
    return {inputs:next,renderer,width:after.width,height:after.height,native:after.native,live:true,
      frames,samples:samples.length,elapsedMs:ms,fps:frames*1000/ms,p50:percentile(.5),p95:percentile(.95),
      p99:percentile(.99),max:percentile(1),over20:samples.filter(n=>n>20).length,over35:samples.filter(n=>n>35).length,
      slowFrames,state:lastState.state,hp:lastState.hp,remaining:lastState.remaining,hits:lastState.total,
      parries:lastState.defended,evades:lastState.evaded,actions:[...actions],clips:[...clips],
      sound:before.sound,requests:performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).length}
   },replayInputs)
   console.log(result)
   // Persist the live sample even if it misses a historical frame budget.
   results.push({browser:browser.version(),viewport:[w,h],...result})
   writeFileSync(file,JSON.stringify(results,null,2))
   assert.equal(result.inputs,replayInputs.length)
   assert.equal(result.state,'won')
   if(process.env.OFFLINE)assert.equal(result.requests,0)
   if(sustained)assert.deepEqual([result.native,result.width,result.height,result.hits,result.parries,result.evades],[native,auto?2048:w,auto?1152:h,9,2,1])
   assert(result.frames>450&&result.frames===result.samples&&result.hits>=7)
  }
 },{w,h,boss:sustained?4:true})
}

