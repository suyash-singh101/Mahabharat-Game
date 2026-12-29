// One real-time camera pass with live HUD, no GPU timer queries, and blocking readback at both endpoints.
import {test,work} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const n=+(process.env.FRAMES||990),preset=process.env.MODE||'Film'
const output={warmupFrames:150,method:'Real-time WebGL2 playback including controls and local Foley. The duel run uses A/J inputs to parry and counter. GPU completion reads at both endpoints. No capture or encoding during measurement.',runs:[]}
mkdirSync(work,{recursive:true})
for(const h of (process.env.SIZES||'1080').split(',').map(Number)){
 const w=16*h/9,scale=+(process.env.DPR||1),native=!!process.env.NATIVE
 await test(async(page,browser)=>{
  output.browser=browser.version()
  await page.click('#sound')
  await page.evaluate(m=>{__GOW__.setPreset(m==='Duel'?'Film':m);__GOW__.setTime(0)},preset)
  const data=await page.evaluate(async ({n,preset})=>{
   const g=__GOW__,gl=document.querySelector('#viewport').getContext('webgl2')
   const info=gl.getExtension('WEBGL_debug_renderer_info')
   const wait=()=>new Promise(requestAnimationFrame)
   function read(){
    const px=new Uint8Array(4)
    gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
    if(gl.getError()!==gl.NO_ERROR||!(px[0]+px[1]+px[2]))throw Error('Readback failed')
    return [...px]
   }
   g.setPaused(false)
   await g.waitFrames(150)
   g.setTime(0)
   if(preset==='Duel')document.getElementById('duel').click()
   let lastInput='',inputs=[]
   const checkpoints=[]
   const prev=g.getStats().renderedFrames
   let stamp=await wait(),stamps=[],queue=[],pending=[]
   const first=read(),start=performance.now()
   for(let i=0;i<n;i++){
    if(i%30===0)checkpoints.push({i,preset:g.preset,time:g.getTime(),camera:g.getCamera(),count:g.getStats().triangles,draws:g.getStats().calls})
    if(preset==='Duel'){
      const d=g.drill(),key={aim:'a',answer:'j',won:'r',lost:'r'}[d.stage]
      if(key&&d.age>.21&&key!==lastInput){
       lastInput=key
       inputs.push({i,stage:d.stage,key,hp:d.hp,enemy:d.enemy})
       window.dispatchEvent(new KeyboardEvent('keydown',{key}))
      }
    }
    const t=await wait();stamps.push(t-stamp);stamp=t
    while(queue.length&&gl.getSyncParameter(queue[0],gl.SYNC_STATUS)===gl.SIGNALED)gl.deleteSync(queue.shift())
    pending.push(queue.length)
    queue.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0))
   }
   const last=read(),elapsed=performance.now()-start
   for(const sync of queue)gl.deleteSync(sync)
   const stats=g.getStats()
   const sorted=stamps.slice().sort((a,b)=>a-b)
   return {checkpoints,inputs,audio:stats.sound,calls:stats.calls,triangles:stats.triangles,width:stats.width,height:stats.height,renderer:gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    preset,frames:stats.renderedFrames-prev-1,toggles:g.toggles,elapsedMs:elapsed,wallFPS:n*1000/elapsed,
    rafFPS:n*1000/stamps.reduce((a,b)=>a+b,0),p99Ms:sorted[Math.ceil(.99*n)-1],p95Ms:sorted[Math.ceil(.95*n)-1],maxMs:sorted.at(-1),over20:stamps.filter(d=>d>20).length,
    slowFrames:stamps.map((ms,frame)=>({frame,ms:Math.round(ms*100)/100})).filter(x=>x.ms>20),
    maxPriorFencesPending:Math.max(...pending),lastPriorFencesPending:pending.at(-1),first,last}
  },{n,preset})
  console.log(h,preset,data.wallFPS,data.p95Ms,data.maxMs,data.over20)
  assert.equal(data.frames,n);data.viewport=[w/scale,h/scale]
  data.deviceScaleFactor=scale;data.nativeRequested=native
  const factor=native?1:Math.min(1,1152/h)
  assert(Math.abs(data.width-w*factor)<=1);assert(Math.abs(data.height-h*factor)<=1)
  assert(data.audio);assert(data.checkpoints.every(c=>c.preset===preset))
  if(preset==='Duel'&&n>=990)assert(data.inputs.some(i=>i.stage==='won'))
  output.runs.push(data)
  writeFileSync(process.env.OUT||work+'/sustained.json',JSON.stringify(output,null,2)+'\n')
 },{w:w/scale,h:h/scale,hud:true,scale,native})
}




