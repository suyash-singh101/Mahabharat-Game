// Lose the actual GPU cache between two draws of a warmed-up close-up.
// An upload from a freed atlas, stale index or stale GL resource must fail.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const url=new URL(process.env.URL||'http://127.0.0.1:5177/')
url.searchParams.set('capture','')
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:[
  ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
  '--ignore-gpu-blocklist','--disable-background-networking',
]})
try{
  const page=await browser.newPage({viewport:{width:1200,height:675}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,350))
  })
  if(url.protocol==='file:')await page.context().setOffline(true)
  const wait=predicate=>page.waitForFunction(predicate,null,{timeout:120000})
  await page.goto(url.href)
  await wait(()=>window.__CHAKRA__)
  const prepare=()=>page.evaluate(()=>{
    const a=window.__CHAKRA__
    if(!a.ready)throw Error(a.error)
    a.scene('vanguard')
    for(let i=0;i<12;i++)a.advance(1/60)
    const gl=a.world.renderer.getContext()
    if(!gl.getExtension('WEBGL_lose_context'))throw Error('WEBGL_lose_context unavailable')
  })
  const sample=()=>page.evaluate(()=>{
    const a=window.__CHAKRA__
    const gl=a.world.renderer.getContext()
    a.advance(0)
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const pixels=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    let luma=0,energy=0
    for(let i=0;i<pixels.length;i+=4){
      const y=(pixels[i]+2*pixels[i+1]+pixels[i+2])*.25
      luma+=y;energy+=y*y
    }
    const mean=luma/(w*h)
    return {mean,deviation:Math.sqrt(energy/(w*h)-mean*mean),time:a.s.time,scene:a.s.id,
      hp:a.s.hp,error:gl.getError(),...a.recovery()}
  })
  await prepare()
  const before=await sample()
  const fetched=[]
  page.on('request',r=>{
    const path=new URL(r.url()).pathname
    if(path.startsWith('/media/'))fetched.push(path)
  })
  // Drop the network and HTTP cache, including any dynamically imported
  // worker. The open tab must have everything needed to restore graphics.
  await page.context().route('**/*',r=>r.continue())
  await page.context().setOffline(true)
  for(let round=1;round<=2;round++){
    await page.evaluate(()=>{
      window.loss=window.__CHAKRA__.world.renderer.getContext().getExtension('WEBGL_lose_context')
      window.loss.loseContext()
    })
    await wait(()=>window.__CHAKRA__.recovery().contextLost)
    await page.evaluate(()=>window.loss.restoreContext())
    await page.waitForFunction(n=>window.__CHAKRA__.recovery().restores>=n||document.querySelector('#recovery h2')?.textContent.includes('failed'),round,{timeout:120000})
    const after=await sample()
    console.log({before,after})
    assert.deepEqual(errors,[])
    assert.deepEqual(fetched,[],'Recovered GPU resources by downloading more game media')
    assert.equal(after.losses,round)
    assert.equal(after.restores,round)
    assert.equal(after.contextLost,false)
    for(const k of ['time','scene','hp'])assert.equal(before[k],after[k],k)
    for(const row of [before,after]){
      assert.equal(row.error,0)
      assert.ok(row.mean>2&&row.deviation>3,'empty or flat framebuffer')
    }
    assert.ok(Math.abs(before.mean-after.mean)<12,'restored image brightness changed')
  }
}finally{await browser.close()}
