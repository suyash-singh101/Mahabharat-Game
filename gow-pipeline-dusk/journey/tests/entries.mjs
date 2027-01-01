// Exercise the actual production wrappers. A dev server or a local copy
// of public/ can mask accidental requests for unpacked source models.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const base=process.env.URL||'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:[
  ...process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[],
  '--disable-background-networking','--disable-renderer-backgrounding'
]})
async function trialControls(page,vanguard){
 const state=()=>page.evaluate(()=>window.__GOW__.boss())
 const wait=fn=>page.waitForFunction(fn,null,{timeout:5000})
 const at=async action=>page.waitForFunction(key=>window.__GOW__.boss().action===key,action,{timeout:5000})
 const restart=async()=>{
   await page.keyboard.press('Escape')
   await page.locator('#restart').click()
   await page.locator('#challenge').click()
 }
 await page.locator('#challenge').click()
 await page.mouse.move(640,370)
 if(vanguard){
   await page.mouse.click(640,370,{button:'middle'})
   assert.equal((await state()).locked,true)
   const first=(await state()).enemy
   await page.keyboard.press('q')
   assert.notEqual((await state()).enemy,first)
   await page.mouse.click(640,370,{button:'middle'})
   assert.equal((await state()).locked,false)
 }
 await page.mouse.down({button:'right'})
 await at('guard')
 await wait(()=>{const s=window.__GOW__.boss();return (s.actionAge??s.age)>.19})
 assert.equal(await page.locator('[data-act=dodge] kbd').textContent(),'Space')
 for(const key of ['ShiftLeft','ShiftRight']){
   await page.keyboard.press(key)
   await page.evaluate(()=>window.__GOW__.waitFrames(3))
   assert.equal((await state()).action,'guard')
 }
 await page.keyboard.press('Space')
 await at('dodge')
 await page.mouse.up({button:'right'})
 await restart()
 await page.keyboard.press('ControlLeft')
 await at('cleave')
 await restart()
 await page.evaluate(dual=>{
   window.buttons=Array.from({length:17},()=>({pressed:false,value:0}))
   const pad={axes:[0,0,0,0],buttons:window.buttons,id:dual?'DualSense 054c':'Standard gamepad'}
   Object.defineProperty(navigator,'getGamepads',{value:()=>window.detached?[]:[pad]})
 },vanguard)
 const button=(i,on)=>page.evaluate(async([i,on])=>{
   window.buttons[i].pressed=on
   await window.__GOW__.waitFrames(2)
 },[i,on])
 await button(4,true)
 await at('guard')
 assert.equal(await page.locator('[data-act=guard] kbd').textContent(),vanguard?'L1':'LB')
 assert.equal(await page.locator('[data-act=dodge] kbd').textContent(),vanguard?'○':'B')
 await wait(()=>{const s=window.__GOW__.boss();return (s.actionAge??s.age)>.19})
 await button(1,true)
 await at('dodge')
 await button(1,false)
 await button(4,false)
 await page.evaluate(()=>{window.detached=true})
 await page.locator('#battle-pause').waitFor({state:'visible',timeout:4000})
 console.log('Guard, step, heavy, controller prompts and disconnect passed',vanguard?'with lock-on':'in the duel')
}
try{
 const context=await browser.newContext({viewport:{width:1360,height:765}})
 for(const [path,index] of [['/vanguard',3],['/bosses',0],['/battlefield',null],['/gow-pipeline-dusk/index.html?boss=4',3]]){
   const page=await context.newPage()
   const errors=[]
   let packed=false
   page.on('request',request=>{
     const name=new URL(request.url()).pathname
     if(name.startsWith('/media/')&&name.endsWith('.dat'))packed=true
     if(name.endsWith('.glb'))errors.push('Unpacked model '+name)
   })
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
   page.on('pageerror',e=>{console.error(path,e.message);errors.push(e.message)})
   page.on('console',m=>{
     if(m.type()==='error'||/GL_INVALID|INVALID_OPERATION|failed asset/.test(m.text()))errors.push(m.text())
   })
   await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded',timeout:120000})
   await page.waitForFunction(()=>window.__GOW__?.ready||/failed|error/i.test(document.querySelector('#loading-status')?.textContent||''),
     null,{timeout:160000})
   assert.deepEqual(errors,[],path+' startup')
   assert(packed,'Run against the production build')
   const result=await page.evaluate(async()=>{
     const game=window.__GOW__
     if(!game?.ready)throw Error(document.body.innerText.slice(-400))
     await game.waitFrames(120)
     return {preset:game.preset,index:game.boss()?.index??null}
   })
   if(path==='/vanguard'||path==='/bosses')await trialControls(page,index===3)
   assert.deepEqual(errors,[],path+' playback')
   assert.equal(result.index,index,path)
   if(index!==null)assert.equal(result.preset,'Boss',path)
   console.log(path,'loaded packed assets and advanced 120 frames',result)
   await page.close()
 }
}finally{await browser.close()}
