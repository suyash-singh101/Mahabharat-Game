// Test the ordinary entry. By default we skip before field preparation
// finishes. FULL=1 also exercises the normal film-to-charge handoff.
// Sample wall time inside rAF so time waiting for the main thread counts.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const url=new URL(process.env.URL||'http://127.0.0.1:5177/')
const eager=url.protocol==='file:'||url.searchParams.has('capture')
const full=!eager&&process.env.FULL==='1'
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:[
  ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
  '--disable-background-networking','--disable-renderer-backgrounding'
]})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],requests=[]
  if(process.env.INTERRUPT_MEDIA==='1'){
    await page.addInitScript(()=>{
      const real=window.fetch,failed=window.interruptedFiles={}
      window.fetch=async function(url,options){
        if(typeof url==='string'){
          const path=new URL(url,location.href).pathname
          const kind=path.endsWith('/basis_transcoder.wasm')?'decoder':
            path.endsWith('/shield_albedo.ktx2')?'texture':
            path.includes('/assets/sky-veil-')?'sky':
            path.startsWith('/media/')&&options?.priority==='low'?'queued':null
          if(kind&&!failed[kind]){
            failed[kind]=path
            if(kind==='decoder'||kind==='queued')throw new TypeError('Transfer interrupted')
            return new Response(null,{status:503})
          }
        }
        return real.apply(this,arguments)
      }
    })
  }
  if(process.env.BLOCK_MEDIA_WORKER==='1'){
    await page.addInitScript(()=>{
      window.workerFailures=0
      // Make the worker fail asynchronously, after accepting transfers.
      // Keep Three's own texture loaders and other workers operational.
      window.Worker=class extends Worker {
        constructor(url,options){
          if(options?.name!=='Dusk media'){super(url,options);return}
          window.workerFailures++
          const blocked=URL.createObjectURL(new Blob(["throw Error('Media worker blocked')"],{type:'text/javascript'}))
          super(blocked,options)
          URL.revokeObjectURL(blocked)
        }
      }
    })
  }
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>requests.push(new URL(r.url()).pathname))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_OPERATION|CONTEXT_LOST_WEBGL|Cinematic (interrupted|unavailable)|Enhanced facial runtime unavailable/.test(m.text()))errors.push(m.text())
  })
  if(url.protocol==='file:')await page.context().setOffline(true)
  await page.addInitScript(full=>{
    performance.setResourceTimingBufferSize(2000)
    const stages=new Set()
    let opening,ended
    let last=0,worst=0,where='',blocking=0,label='',sizeShown=false,menu
    const observe=new PerformanceObserver(list=>{
      for(const task of list.getEntries())blocking+=Math.max(0,task.duration-50)
    })
    observe.observe({type:'longtask',buffered:true})
    const bytes=()=>performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.encodedBodySize,0)
    function check(){
      const now=performance.now()
      if(last&&now-last>worst){worst=Math.round(now-last);where=label}
      last=now
      const loader=document.getElementById('loader')
      label=loader?.querySelector('[role=status]')?.textContent||''
      if(label)stages.add(label)
      if(loader&&(/\b(?:MiB|MB)\b/i.test(loader.textContent)||loader.querySelector('.loading-meter')))sizeShown=true
      if(!menu&&document.querySelector('#menus[data-page=title] [data-do=start]')){
        menu=window.menuSample={readyMs:Math.round(now),blockingMs:Math.round(blocking),longestGapMs:worst}
      }
      if(full&&menu){
        const film=document.querySelector('#film:not([hidden])')
        if(!opening&&film?.querySelector('.cut-stage:not([hidden]) canvas'))opening=now
        if(opening&&!film&&!ended)ended=now
        // The two timed exchanges are playable. The touch stick only
        // appears in the following free-aim section, several seconds later.
        if(ended&&document.querySelector('#battle[data-scene=charge]:not([hidden])')){
          window.firstCharge??={openingMs:Math.round(opening),endMs:Math.round(ended),
            chargeMs:Math.round(now),gapMs:Math.round(now-ended)}
        }
      }
      if(!window.loadingSample&&((!loader&&stages.size)||loader?.querySelector('button:not([hidden])'))){
        observe.disconnect()
        window.loadingSample={readyMs:Math.round(now),resourceBytes:bytes(),blockingMs:Math.round(blocking),
          longestGapMs:worst,during:where,stages:stages.size,error:loader?label:null,sizeShown}
      }
      if(!window.loadingSample||(full&&!window.firstCharge&&!window.loadingSample.error))requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  },full)
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
  const wait={timeout:180000}
  if(!eager){
    await page.waitForFunction(()=>window.menuSample||window.loadingSample?.error,null,wait)
    await page.waitForLoadState('load')
    const menu=await page.evaluate(()=>({...window.menuSample,error:window.loadingSample?.error,
      resourceBytes:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.encodedBodySize,0)}))
    console.log('Menu',menu)
    assert.ok(!menu.error,menu.error)
    assert.deepEqual(requests.filter(p=>/\.(glb|ktx2|dat|m4a|wasm|f32|bin)$/i.test(p)),[],
      'Combat or audio assets downloaded before Play')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#film canvas:visible',wait)
    if(!full)await page.keyboard.press('Enter')
  }
  await page.waitForFunction(()=>window.loadingSample,null,wait)
  const sample=await page.evaluate(()=>window.loadingSample)
  console.log('Field',sample)
  assert.equal(sample.error,null)
  assert.equal(sample.sizeShown,false,'Progress exposed a download size')
  if(full){
    await page.waitForFunction(()=>window.firstCharge,null,wait)
    const charge=await page.evaluate(()=>window.firstCharge)
    const lead=charge.endMs-sample.readyMs
    console.log('Opening',{...charge,fieldLeadMs:lead})
    // Play past the 58.12 s music cue. A slower connection can still
    // legitimately leave the loader up after the film's last frame.
    assert(charge.endMs-charge.openingMs>=58120,'Opening cut short')
    assert(charge.gapMs<=Math.max(0,-lead)+500,'Delayed first charge after field and film were ready')
  }else if(!eager)await page.waitForSelector('#battle:not([hidden])',wait)
  assert.deepEqual(requests.filter(p=>/\/Abhimanyu\.glb|\/tex\/(?:(?:horse|cloth)_|\w+_height\.ktx2)/.test(p)),[])
  assert.deepEqual(errors,[])
  assert.ok(sample.stages>=8,'Startup did not paint intermediate stages')
  if(process.env.INTERRUPT_MEDIA==='1'){
    const missed=await page.evaluate(()=>window.interruptedFiles)
    assert.deepEqual(Object.keys(missed).sort(),['decoder','queued','sky','texture'])
    for(const path of Object.values(missed))assert(requests.includes(path),'No recovery for '+path)
  }
  if(process.env.BLOCK_MEDIA_WORKER!=='1'){
    const parts=requests.filter(path=>path.startsWith('/media/'))
    assert.equal(new Set(parts).size,parts.length,'Repeated media request during startup')
  }
  if(process.env.BLOCK_MEDIA_WORKER==='1'){
    assert.equal(await page.evaluate(()=>window.workerFailures),1,'Expected one failed worker launch')
    assert.ok(requests.some(p=>/\/assets\/assemble-/.test(p)),'Main-thread decoder not loaded')
  }
  if(process.env.MAX_FIELD_BYTES){
    const budget=Number(process.env.MAX_FIELD_BYTES)
    assert.ok(budget>0&&Number.isSafeInteger(budget))
    assert.ok(sample.resourceBytes>0&&sample.resourceBytes<=budget,
      'Resources fetched through field readiness totalled '+sample.resourceBytes+' bytes')
  }
  // Hardware and browser scheduling vary. Pin a budget on a reference machine.
  if(process.env.MAX_LOAD_GAP_MS){
    const limit=Number(process.env.MAX_LOAD_GAP_MS)
    assert.ok(limit>0&&Number.isFinite(limit))
    assert.ok(sample.longestGapMs<=limit,'Startup exceeded '+limit+' ms during '+sample.during)
  }
}finally{await browser.close()}
