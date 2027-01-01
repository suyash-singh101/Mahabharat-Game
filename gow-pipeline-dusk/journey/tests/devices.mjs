// Chrome delivers the pointer events and finger IDs. The controller is
// simulated at the Gamepad API so these checks can also run without USB.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {atlas} from '../sound.mjs'

const {URL:base='http://127.0.0.1:5177/',OUT,CHANNEL='chrome'}=process.env
const url=new URL(base)
for(const key of ['capture','ui'])url.searchParams.set(key,'')
const browser=await chromium.launch({channel:CHANNEL,args:[
  ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
  '--ignore-gpu-blocklist','--disable-background-networking','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,272))})
const driver=await page.context().newCDPSession(page)
const control=(fn,arg)=>page.evaluate(([fn,arg])=>Function('a','v','const {s,game,menu,flags,scene,draw,advance}=a;return ('+fn+')(v)')(window.__CHAKRA__,arg),[fn.toString(),arg])
const read=()=>control(()=>({
  mode:s.mode,id:s.id,action:s.action?.id,menu:menu.screen,device:flags.device,
  ax:game.axes(),cue:s.prompt?.effect,held:s.prompt?.holdTime,armed:s.prompt?.armed,
  taken:Object.fromEntries(Object.entries(s.taken||{}).map(([k,q])=>[k,q.good])),
  selected:document.querySelector('#menus .selected')?.dataset.do,
}))
const play=t=>control(t=>{advance(t)},t)
const see=(id,age=0)=>control(([id,age])=>{scene(id,age);flags.assist=false;draw(0)},[id,age])
const finger=(type,touchPoints=[])=>driver.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
const pos=async(selector,id=1)=>{
  const b=await page.locator(selector).boundingBox()
  assert(b,'Missing '+selector)
  return {x:b.x+b.width/2,y:b.y+b.height/2,id}
}
const tap=selector=>page.locator(selector).tap()
const shot=async name=>{
  if(!OUT)return
  mkdirSync(OUT,{recursive:true})
  await page.screenshot({animations:'disabled',type:'jpeg',quality:91,path:OUT+'/'+name+'.jpg'})
}
const cue=(id=1)=>pos('.cue',id)
const down=async()=>finger('Start',[await cue()])
const up=()=>finger('End')
const key=k=>page.keyboard.press(k)

async function title(){
  assert.equal((await read()).device,'touch')
  await shot('front')
  await key('r')
  assert.equal((await read()).menu,'title')
  await tap('button[data-do="settings"]')
  await key('r')
  assert.equal((await read()).menu,'settings')
  await tap('#menus [data-do="back"]')
  await tap('button[data-do="start"]')
  await page.waitForFunction(()=>window.__CHAKRA__.s.mode==='film'&&window.__CHAKRA__.films.active&&!window.__CHAKRA__.films.active.pending,null,{timeout:20000})
  assert.equal((await read()).mode,'film')
  await tap('#film [data-skip]')
  await page.waitForFunction(()=>window.__CHAKRA__.s.mode==='play',null,{timeout:10000})
  await play(3.85)
  assert.equal((await read()).cue,'pennant')
  await down()
  await play(.075)
  await up()
  assert.equal((await read()).taken.pennant,true)
  await play(4.29)
  assert.equal((await read()).cue,'swerve')
  await shot('swerve')
  await down();await up()
  await play(.44)
  assert.equal((await read()).taken.swerve,true)
}

async function checkDiamond(selector){
  const diamond=page.locator(selector)
  assert.equal(await diamond.count(),1,selector)
  assert.equal(await diamond.textContent(),'','Avoid a font lookup when showing the first hint')
  assert.equal(await diamond.getAttribute('aria-hidden'),'true')
  assert((await diamond.boundingBox())?.width>4,selector)
}
async function touch(){
  await see('road',3)
  await checkDiamond('.touch .stick span')
  const stick=await pos('.touch .stick'),draw=await pos('.touch button[data-press=light]',2)
  stick.x+=23;stick.y+=15
  await finger('Start',[stick]);await play(.12)
  await finger('Start',[stick,draw]);await play(.49)
  const now=await read()
  assert.equal(now.action,'pierce')
  assert(now.ax[0]>.36&&now.ax[1]<-.21)
  await shot('bow')
  await finger('End',[stick]);await play(.071)
  await up()
  assert.deepEqual((await read()).ax,[0,0])
  assert.equal(await page.locator('.touch button[data-press=heavy]').isVisible(),false)
  await see('rain')
  await shot('spear')
  await tap('.touch button[data-press=spear]');await play(.38)
  assert.equal((await read()).action,'spear')
  await see('wheel')
  const guard=await pos('.touch button[data-press=guard]')
  await finger('Start',[guard]);await play(2)
  assert.equal(await control(()=>s.stored),1)
  await up()
  await see('disarm',1.69)
  await control(()=>{
    for(let j=0;j<3*60&&!s.prompt;j++)game.advance(1/60)
    draw(0)
  })
  assert.equal((await read()).cue,'lift')
  await down();await play(.309)
  await page.keyboard.down('e')
  await up();await play(.462)
  assert.equal((await read()).taken.lift,true,'Releasing a finger dropped the key')
  await page.keyboard.up('e')
  console.log('Title, touch, simultaneous steering and archery, mixed grip and wheel defence passed.')
}

async function release(){
  // Play through the escort under the live solver. The pass is rendered
  // again when the first timed defence appears.
  await see('prince')
  await control(()=>{
    let next=0,last
    const tap=k=>{game.press(k);game.press(k,false)}
    for(let j=0;j<48*60&&!s.prompt;j++){
      const d=s.danger,dt=d?.at-s.time
      if(!s.challenge){
        if(d&&d!==last&&dt>0&&dt<.18){tap(d.red?'dodge':'guard');last=d}
        else if(s.time>=next&&!s.freeze&&s.rider?.hp){
          tap('light');next=s.time+.148
        }
      }
      game.advance(1/60)
    }
    draw(0)
  })
  assert.equal((await read()).cue,'split')
  await down();await up()
  await control(()=>{
    for(let j=0;j<5*60&&!s.prompt;j++)game.advance(1/60)
    draw(0)
  })
  assert.equal((await read()).cue,'broadhead')
  await down();await play(.721)
  assert((await read()).armed)
  await finger('Cancel')
  await play(.218)
  assert.equal((await read()).cue,'broadhead','Cancellation fired')
  assert(!(await read()).armed)
  const a=await cue(),b=await cue(2)
  b.x+=8
  await finger('Start',[a]);await finger('Start',[a,b])
  await play(.688)
  assert((await read()).armed)
  await finger('End',[a])
  await play(.032)
  assert((await read()).armed,'Only the last finger releases')
  await shot('release')
  await up();await play(.05)
  assert.equal((await read()).taken.broadhead,true)
  console.log('Cancelling and resuming a draw and releasing two fingers passed.')
}

async function mouse(){
  // The seal can be clicked directly. A mouse click on it must not
  // impersonate a different button or a keyboard-only dodge.
  await see('charge')
  await play(3.96)
  const shot=await cue()
  await page.mouse.click(shot.x,shot.y,{button:'right'});await play(.05)
  assert.equal((await read()).cue,'pennant')
  await page.mouse.click(shot.x,shot.y)
  await control(()=>{
    for(let j=0;j<6*60&&!s.prompt;j++)game.advance(1/60)
    draw(0)
  })
  assert.equal((await read()).taken.pennant,true)
  const dodge=await cue()
  await page.mouse.click(dodge.x,dodge.y);await play(.05)
  assert.equal((await read()).cue,'swerve')
  assert.equal(await page.locator('.cue .letter').textContent(),'Space')
  await key('ShiftLeft');await play(.05)
  assert.equal((await read()).cue,'swerve')
  await key('Space');await play(.05)
  assert.equal((await read()).taken.swerve,true)
  await see('road')
  await page.mouse.click(440,180,{button:'middle'});await play(.06)
  assert.equal((await read()).action,undefined)
  await page.mouse.down({button:'left'});await play(.55)
  assert.equal((await read()).action,'pierce')
  await page.mouse.up({button:'left'});await play(.21)
  assert.equal(await control(()=>s.stats.shots),1)
  await page.mouse.down({button:'right'});await play(.15)
  assert.equal((await read()).action,'guard')
  await key('ShiftRight');await play(.05)
  assert.equal((await read()).action,'guard')
  await key('Space');await play(.09)
  assert.equal((await read()).action,'dodge')
  assert.equal((await read()).device,'mouse')
  await page.mouse.up({button:'right'})
  await see('wheel')
  await page.mouse.click(412,174);await play(.18)
  assert.equal((await read()).action,undefined)
  await page.mouse.down({button:'right'});await play(1.85)
  assert.equal(await control(()=>s.stored),1)
  await page.mouse.up({button:'right'})
  await see('vanguard')
  await page.mouse.click(410,171,{button:'middle'});await play(.07)
  const first=await control(()=>s.foe.i)
  assert.equal(await control(()=>s.locked&&!s.action),true)
  await page.mouse.wheel(0,120)
  await page.waitForFunction(i=>window.__CHAKRA__.s.foe.i!==i,first,{timeout:3000})
  assert.equal(await control(()=>s.locked),true)
  await page.mouse.click(410,171,{button:'middle'});await play(.04)
  assert.equal(await control(()=>s.locked),false)
  await key('ControlLeft');await play(.065)
  assert.equal(await control(()=>s.action?.heavy),true)
  await see('vanguard')
  await page.keyboard.down('AltLeft')
  await page.keyboard.down('d');await play(.22)
  const speed=()=>control(()=>Math.hypot(s.hero.vx,s.hero.vz))
  const walk=await speed()
  await page.keyboard.up('AltLeft');await play(.22)
  const normal=await speed()
  await page.keyboard.down('ShiftLeft');await play(.22)
  assert.equal((await read()).action,undefined,'Shift should only run')
  const running=await speed()
  assert(walk>0&&walk<normal*.65&&running>normal*1.15,JSON.stringify({walk,normal,running}))
  await page.keyboard.up('ShiftLeft')
  await page.keyboard.down('Space');await play(.09)
  assert.equal((await read()).action,'dodge')
  await play(.82)
  assert.notEqual((await read()).action,'dodge','Holding Space repeated the dodge')
  assert(await speed()<normal*1.1,'Holding Space started a sprint')
  await page.keyboard.up('Space')
  await page.keyboard.up('d')
  assert.deepEqual((await read()).ax,[0,0])
  await see('vanguard')
  await control(()=>{s.charge=100})
  await page.mouse.move(95,135)
  await page.mouse.down({button:'right'});await play(.2)
  await page.mouse.down({button:'left'});await play(.035)
  assert.equal((await read()).action,'burst')
  await page.mouse.up({button:'left'})
  await page.mouse.up({button:'right'})
  await see('vanguard')
  await control(()=>{s.charge=100})
  await page.keyboard.down('k');await play(.2)
  await key('j');await play(.035)
  assert.equal((await read()).action,'burst')
  await page.keyboard.up('k')
  await see('vanguard')
  await control(()=>{s.foe.hp=12;s.foe.guard=0})
  await play(.052)
  assert(await control(()=>s.canFinish))
  await page.mouse.click(95,135);await play(.041)
  assert.equal((await read()).action,'finish')
  await see('rain')
  await key('f');await play(.48)
  assert.equal((await read()).action,'spear')
  console.log('Bow, guard, Space dodge, Shift sprint, walk, lock-on, finish, Solar Arc, wheel block and spear passed.')
}

async function menuCheck(){
  await see('vanguard',1.03)
  await tap('#battle .pause')
  assert.equal((await read()).menu,'pause')
  await tap('#menus [data-do=settings]')
  await shot('settings')
  await tap('#menus [data-do=back]')
  await tap('#menus [data-do=controls]')
  assert.equal((await read()).menu,'controls')
  assert.equal((await read()).device,'touch')
  assert.match(await page.locator('.guide dl').textContent(),/Left pad/)
  await shot('controls')
  await tap('#menus [data-do=back]')
  await tap('#menus [data-do=resume]')
  assert.equal((await read()).menu,'')
}

async function controller(){
  await page.setViewportSize({width:1142,height:642})
  await control(()=>{
    a.title();window.pulses=[]
    window.pad={index:0,id:'Standard controller',connected:true,
      buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],
      vibrationActuator:{playEffect(id,q){window.pulses.push(q);return Promise.resolve('complete')},
        reset(){return Promise.resolve('complete')}}}
    Object.defineProperty(navigator,'getGamepads',{value:()=>window.unplug?[]:[window.pad]})
  })
  const button=(k,on,t=.033)=>control(([k,on,t])=>{
    window.pad.buttons[k]={pressed:on,value:+on};advance(t)
  },[k,on,t])
  const press=async k=>{await button(k,true);await button(k,false)}
  const axis=(k,x)=>control(([k,x])=>{window.pad.axes[k]=x;advance(.03)},[k,x])
  await press(13)
  assert.equal((await read()).selected,'start')
  await axis(1,-.9);await axis(1,0)
  assert.equal((await read()).selected,'continue')
  await press(0)
  await page.waitForFunction(()=>!window.__CHAKRA__.resuming(),null,{timeout:10000})
  assert.equal((await read()).id,'vanguard')
  await control(()=>{window.pad.id='DualSense Wireless Controller (054c)'})
  await axis(1,.9);await axis(1,0)
  await see('road')
  assert.equal((await read()).device,'dual')
  await checkDiamond('#battle .guidance i')
  await press(7)
  assert.equal((await read()).action,undefined)
  await button(5,true,.56)
  assert.equal((await read()).action,'pierce')
  await button(5,false);await play(.2)
  assert.equal(await control(()=>s.stats.shots),1)
  await see('rain')
  await press(6);await play(.28)
  assert.equal((await read()).action,'spear')
  await see('vanguard',1.7)
  await axis(0,.65);await axis(1,-.9)
  await button(4,true,.235)
  assert.equal((await read()).action,'guard')
  await button(4,false);await play(.28)
  await axis(0,0);await axis(1,0)
  await press(1);await play(.19)
  assert.equal((await read()).action,'dodge')
  await see('disarm',1.69)
  await play(.17)
  assert.equal((await read()).cue,'lift')
  assert.equal(await page.locator('.cue .letter').textContent(),'□')
  await button(2,true,.79);await button(2,false)
  assert.equal((await read()).taken.lift,true)
  await see('vanguard')
  await control(()=>{s.charge=100})
  await button(4,true,.21);await press(5)
  assert.equal((await read()).action,'burst')
  await button(4,false)
  await see('six',3.06)
  await press(11)
  assert.equal(await control(()=>s.locked),true)
  const get=()=>control(()=>s.rider.i)
  const first=await get()
  await axis(2,-.95)
  assert.notEqual(await get(),first)
  await axis(2,0);await axis(2,.95)
  assert.equal(await get(),first)
  await axis(2,0)
  await press(11)
  assert.equal(await control(()=>s.locked),false)
  await axis(0,.85)
  const pulses=await control(()=>window.pulses)
  assert(pulses.length>=3&&pulses.every(p=>p.strongMagnitude<=1&&p.weakMagnitude<=1))
  await control(()=>{window.unplug=true;advance(.012)})
  assert.equal((await read()).menu,'pause')
  assert.deepEqual((await read()).ax,[0,0])
  await shot('disconnected')
  console.log('Controller navigation, two layouts, triggers, aim, vibration events and disconnect passed.')
}

async function checkpoint(){
  const results=await page.evaluate(async()=>{
    const a=window.__CHAKRA__,{s,menu}=a
    a.account.record({version:1,id:'crossfire',time:26.81469,meters:324.462,lane:0,charge:100,hp:72,
      hero:{x:0,z:0,yaw:Math.PI},elapsed:29.575,heading:Math.PI,stored:0,advantage:false})
    a.title()
    const results=[]
    for(const cmd of ['continue','retry']){
      if(cmd==='retry')menu.dispatch('pause')
      const at=performance.now()
      let completed=false,ticks=0
      const old=a.world.drawCheckpoint
      a.world.drawCheckpoint=async(...args)=>{
        const result=await old(...args)
        completed=true
        return result
      }
      try{
        menu.dispatch(cmd)
        // Keep feeding browser frames until the renderer has the new
        // view. The first input after the handoff must advance normally.
        while(performance.now()-at<10000){
          a.advance(1/60)
          ticks++
          if(s.age>0)break
          await new Promise(requestAnimationFrame)
        }
        results.push({completed,ticks,id:s.id,age:s.age,hp:s.hp,retries:s.stats.retries})
      }finally{a.world.drawCheckpoint=old}
    }
    return results
  })
  for(const [i,r] of results.entries()){
    assert.ok(r.completed&&r.ticks>1)
    assert.equal(r.id,'crossfire')
    assert.equal(r.retries,i)
    assert.equal(r.hp,i===0?72:90)
    assert.ok(Math.abs(r.age-1/60)<1e-6,'Battle advanced while restoring a checkpoint')
  }
  console.log('Continue and Retry held the battle clock until the checkpoint rendered')
}
async function recordLayout(){
  await page.evaluate(()=>window.__CHAKRA__.menu.show('end'))
  for(const [width,height] of [[1920,1300],[2560,1440],[390,844],[844,390]]){
    await page.setViewportSize({width,height})
    const fit=await page.locator('.result header h1').evaluate(async title=>{
      await document.fonts.ready
      const range=document.createRange()
      range.selectNodeContents(title)
      const text=range.getBoundingClientRect(),box=title.getBoundingClientRect()
      // The gradient only paints inside the heading's own rectangle.
      return title.textContent==='Abhimanyu'&&text.left>=box.left-1&&text.right<=box.right+1
    })
    assert.ok(fit,'Battle record crops Abhimanyu at '+width+' × '+height)
  }
}

try{
  if(url.protocol==='file:')await page.context().setOffline(true)
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:96000})
  await page.waitForFunction(()=>!!window.__CHAKRA__,null,{timeout:180000})
  await page.evaluate(async list=>{
    const a=window.__CHAKRA__
    if(!a.ready)throw Error(a.error)
    await a.sound.ready
    for(const id of list)if(!a.sound.clips.includes(id))throw Error('Missing sound '+id)
  },[...Object.keys(atlas),'conch'])
  await title()
  await touch()
  await release()
  await mouse()
  await menuCheck()
  await controller()
  await checkpoint()
  await recordLayout()
  assert.deepEqual(errors,[])
}catch(error){
  console.error(error,await read().catch(()=>null),errors)
  process.exitCode=1
  await shot('problem').catch(()=>{})
}finally{
  await browser.close()
}
