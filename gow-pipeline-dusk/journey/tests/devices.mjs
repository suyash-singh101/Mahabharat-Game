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
  await page.screenshot({type:'jpeg',quality:91,path:OUT+'/'+name+'.jpg'})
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

async function touch(){
  await see('road',3)
  const stick=await pos('.touch .stick'),draw=await pos('.touch button[data-press=heavy]',2)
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
  await see('boarding',1.79)
  await down();await up()
  await play(3.22)
  assert.equal((await read()).cue,'throw')
  await down();await play(.428);await shot('effort')
  assert((await read()).held>.387)
  await play(.97);await up()
  assert.deepEqual((await read()).taken,{bind:true,throw:true})
  await see('disarm',7.07)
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
  console.log('Title, touch, simultaneous steering and archery, mixed grip and boarding passed.')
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
          tap(s.charge>=100?'burst':s.stamina>19?'heavy':'light');next=s.time+.148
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

async function menuCheck(){
  await see('vanguard',1.03)
  await tap('#battle .pause')
  assert.equal((await read()).menu,'pause')
  await tap('#menus [data-do=settings]')
  await shot('settings')
  await tap('#menus [data-do=back]')
  await tap('#menus [data-do=controls]')
  assert.equal((await read()).menu,'controls')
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
  assert.equal((await read()).id,'vanguard')
  await control(()=>{window.pad.id='DualSense Wireless Controller (054c)'})
  await axis(1,.9);await axis(1,0)
  await see('boarding',1.79)
  assert.equal((await read()).device,'dual')
  await press(4);await play(3.14)
  await button(7,true,.527);await shot('right-trigger')
  await button(7,false,.073);await button(7,true,.603);await play(.48)
  await button(7,false)
  assert.deepEqual((await read()).taken,{bind:true,throw:true})
  await see('vanguard',1.7)
  await axis(0,.65);await axis(1,-.9)
  await button(4,true,.235)
  assert.equal((await read()).action,'guard')
  await button(4,false);await play(.28)
  await axis(0,0);await axis(1,0)
  await press(0);await play(.19)
  assert.equal((await read()).action,'dodge')
  await see('six',3.06)
  const get=()=>control(()=>s.rider.i)
  const first=await get()
  await axis(2,-.95)
  assert.notEqual(await get(),first)
  await axis(2,0);await axis(2,.95)
  assert.equal(await get(),first)
  await axis(2,0);await axis(0,.85)
  const pulses=await control(()=>window.pulses)
  assert(pulses.length>=3&&pulses.every(p=>p.strongMagnitude<=1&&p.weakMagnitude<=1))
  await control(()=>{window.unplug=true;advance(.012)})
  assert.equal((await read()).menu,'pause')
  assert.deepEqual((await read()).ax,[0,0])
  await shot('disconnected')
  console.log('Controller navigation, two layouts, triggers, aim, vibration events and disconnect passed.')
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
  await menuCheck()
  await controller()
  assert.deepEqual(errors,[])
}catch(error){
  console.error(error,await read().catch(()=>null),errors)
  process.exitCode=1
  await shot('problem').catch(()=>{})
}finally{
  await browser.close()
}
