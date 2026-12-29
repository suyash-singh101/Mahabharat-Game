import {test,work} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const w=1440,h=810
await test(async(page,chrome)=>{
 const res=await page.evaluate(async()=>{
   const g=window.__GOW__, btn=s=>document.querySelector(s)
   const samples=[]
   g.setPaused(true)
   for(const t of [1.45,2.98,4.48,5.59,5.95,7.53,9.85,11.45,12.96,14.30,14.74]){
    g.setTime(t);await g.waitFrames(3)
    const r=g.report(),j=t<8?0:1
    const distance=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]))*1000
    samples.push({t,position:r.player,tip:r.tip,head:r.head,shield:r.shield,spear:r.speartips[j],chest:r.chest[j],
     clashErrorMm:t===1.45||t===9.85?distance(r.shield,r.speartips[j]):null})
   }
   const cams=[]
   for(const b of document.querySelectorAll('[data-view]')){
    b.click();await g.waitFrames(3);cams.push({mode:b.dataset.view,...g.getStats()})
   }
   btn('[data-view="Film"]').click()
   btn('#seek').value='3.2';btn('#seek').dispatchEvent(new Event('input'))
   const scrub=g.getTime()
   btn('#speed').click();const speed=g.getStats().rate
   btn('#speed').click();btn('#speed').click()
   btn('#hide').click();const hidden=document.body.classList.contains('clean');btn('#reveal').click()
   return {url:location.href,samples,cams,scrub,speed,hidden,resources:performance.getEntriesByType('resource').map(o=>o.name).filter(n=>n.startsWith('http')),arrows:g.report().arrows}
 })
 
 assert(res.hidden&&res.speed===.5&&Math.abs(res.scrub-3.2)<.0011)
 assert(res.samples.filter(s=>s.clashErrorMm!==null).every(s=>s.clashErrorMm<1))
 assert.deepEqual(res.cams.map(c=>c.mode),['Film','Field','Tactical','Orbit','Vista'])
 if(process.env.OFFLINE)assert.deepEqual(res.resources,[])
 await page.click('#sound')
 await page.click('#replay')
 await page.evaluate(()=>__GOW__.waitFrames(46))
 const ok=await page.evaluate(()=>({stats:__GOW__.getStats(),time:__GOW__.getTime()}))
 assert(ok.stats.sound&&ok.time>.2&&!ok.stats.paused)
 await page.click('#play')
 await page.keyboard.press('ArrowRight')
 await page.evaluate(()=>{__GOW__.setTime(1.56)})
 await page.evaluate(()=>__GOW__.waitFrames(18))
 await page.screenshot({path:work+'/Viewer.jpg',quality:96})
 await page.keyboard.press('5')
 await page.evaluate(()=>__GOW__.waitFrames(22))
 assert.equal(await page.evaluate(()=>__GOW__.preset),'Vista')
 await page.screenshot({path:work+'/Vista.jpg',quality:96})
 await page.setViewportSize({width:390,height:844})
 await page.evaluate(()=>__GOW__.waitFrames(15))
 await page.screenshot({path:work+'/Portrait.jpg',quality:90})
 for(const screenWidth of [330,390,690,820,1200,1440]){
  await page.setViewportSize({width:screenWidth,height:844})
  await page.evaluate(()=>__GOW__.waitFrames(3))
  const layout=await page.evaluate(()=>{
   const boxes=Array.from(document.querySelectorAll('.left, #beat, nav')).map(o=>o.getBoundingClientRect()).filter(b=>b.width>0)
   return boxes.every((b,i)=>b.left>=0&&b.right<=innerWidth+1&&(i===0||b.left>=boxes[i-1].right-.5))
  })
  assert(layout,'Camera controls overlap at '+screenWidth+'px')
 }
 await page.setViewportSize({width:w,height:h})
 res.browser=chrome.version();res.soundAndReplay=ok
 writeFileSync(work+'/viewer-check.json',JSON.stringify(res,null,2))
 console.log('Duel verification',res.samples.filter(x=>x.clashErrorMm!=null).map(s=>s.clashErrorMm),'mm',res.cams.length,'cameras, audio',ok.stats.sound,'network',res.resources.length)
},{w,h,hud:true})

