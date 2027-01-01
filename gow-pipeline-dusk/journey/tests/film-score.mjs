// Exercise real media clocks and live Web Audio across every campaign cut.
// FULL=1 plays the entire films. The default seeks just before each handoff.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=new URL(process.env.URL||'http://127.0.0.1:5177/')
for(const k of ['capture','ui','sound'])url.searchParams.set(k,'')
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:[
 ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
 '--disable-background-networking','--disable-renderer-backgrounding'
]})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
  page.on('console',m=>{
    if(m.type()==='log'&&m.text().startsWith('Checked '))console.log(m.text())
    if(m.type()==='error'||/Cinematic (interrupted|unavailable)|INVALID_OPERATION/.test(m.text()))errors.push(m.text())
  })
  if(url.protocol==='file:')await page.context().setOffline(true)
  await page.goto(url.href,{timeout:90000})
  await page.waitForFunction(()=>window.__CHAKRA__?.ready,null,{timeout:150000})
  await page.mouse.click(3,2)
  await page.evaluate(async full=>{
    const a=window.__CHAKRA__,{s,films,sound}=a
    await sound.ready
    const raf=()=>new Promise(requestAnimationFrame)
    const need=(ok,why)=>{if(!ok)throw Error(why)}
    async function waitFor(test,why,timeout=20000){
      const end=performance.now()+timeout
      while(!test()){
        need(performance.now()<end,why)
        await raf()
      }
    }
    function start(from){
      a.begin(null,from,!from)
      if(from){
        a.advance(1/60)
        s.clearAt=s.time+.002
        a.advance(.01)
      }
    }
    async function ready(id){
      const c=films.active
      need(c?.film.id===id,'Expected '+id+', got '+c?.film.id+' in '+s.mode)
      await waitFor(()=>!c.pending&&(c.card||c.failed||c.sound?.readyState>=2),id+' media')
      need(!c.card&&!c.failed&&c.mod,id+' fell back')
      need(Math.abs(c.duration-c.sound.duration)<.05,id+' length '+c.duration+' vs '+c.sound.duration)
      return c
    }
    async function seek(c,time){
      c.sound.currentTime=time
      await waitFor(()=>!c.sound.seeking,'seek '+c.film.id)
      a.advance(1/60)
      a.advance(1/60)
    }
    let starts=0
    const original=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      // Both score loops last over 30s. All the ambience loops are shorter.
      if(this.loop&&this.buffer.duration>30)starts++
      return original.apply(this,args)
    }
    try{
      for(const [from,list,destination,theme] of [
        [null,['opening'],'charge','charge'],
        ['pursuit',['gate'],'crossfire','battle'],
        ['prince',['order'],'six','battle'],
        ['six',['counsel','wreck'],'vanguard','charge'],
        ['rain',['disarm'],'disarm','battle'],
        ['kalikeya',['silence'],'duel','battle'],
        ['duel',['stand','lament'],null,'last']
      ]){
        start(from)
        starts=0
        for(const id of list){
          const c=await ready(id)
          const age=s.age,clock=s.time
          const cue=c.mod.battleStart
          if(!full)await seek(c,Math.min(c.duration-2,(cue??(c.duration-4.9))-.55))
          need(sound.theme==='',id+' scored before cue')
          const limit=performance.now()+(full?c.duration*1000:0)+30000
          let heard=false
          while(films.active===c){
            await raf()
            a.advance(1/60)
            need(!c.failed&&!c.card&&performance.now()<limit,id+' playback at '+c.at)
            need(s.age===age&&s.time===clock,id+' advanced combat')
            if(films.active===c&&sound.theme){
              need(cue!=null&&c.at>=cue&&sound.theme===theme,id+' wrong cue at '+c.at)
              if(!heard&&id==='gate'){
                films.pause(true)
                await waitFor(()=>sound.ctx.state==='suspended','suspend')
                const pos=c.sound.currentTime
                for(let j=0;j<6;j++){await raf();a.advance(1/60)}
                need(c.sound.paused&&Math.abs(c.sound.currentTime-pos)<.01,'film clock ran during pause')
                films.pause(false)
                await waitFor(()=>sound.ctx.state==='running','resume')
              }
              heard=true
            }
          }
          need(heard===(cue!=null),id+' missing or unexpected musical lead')
          console.log('Checked '+id+' → '+(films.active?.film.id??destination??s.mode))
        }
        if(destination){
          need(s.mode==='play'&&s.id===destination,destination+' controls')
          a.advance(1/60)
          need(starts===1,destination+' had '+starts+' score starts')
        }else need(s.mode==='end'&&starts===0,'ending')
        need(sound.theme===theme,'Expected '+theme+' after '+list.at(-1)+', got '+sound.theme)
      }
      start('pursuit')
      const gate=await ready('gate')
      await seek(gate,52)
      films.pause(true)
      await waitFor(()=>sound.ctx.state==='suspended','pause before skip')
      films.finish()
      await waitFor(()=>sound.ctx.state==='running','resume after skip')
      need(s.mode==='play'&&s.id==='crossfire'&&sound.theme==='battle','skip during pause')
      start('six')
      films.finish()
      need(films.active?.film.id==='wreck','skip to second half')
      films.finish()
      need(s.mode==='play'&&s.id==='vanguard'&&sound.theme==='charge','skip before cue')
    }finally{AudioBufferSourceNode.prototype.start=original}
  },process.env.FULL==='1')
  assert.deepEqual(errors,[])
  console.log('Campaign music, transitions, pause, resume and skip passed.')
}finally{await browser.close()}
