import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:890}})
 const errors=[]
 p.on('pageerror',e=>errors.push(''+e))
 p.on('request',r=>{if(r.url().startsWith('http'))errors.push(r.url())})
 await p.context().setOffline(true)
 await p.goto(new URL('captures/Compare.html',import.meta.url).href)
 const checks=[]
 for(let i=0;i<20;i++){
  if(i)await p.locator('#next').click()
  await p.waitForFunction(i=>Number(document.querySelector('#counter').textContent.split(' / ')[0])===i+1,i,{timeout:3000})
  const imgs=await p.locator('img').evaluateAll(images=>images.map(m=>[m.naturalWidth,m.naturalHeight]))
  assert.deepEqual(imgs,[[1920,1080],[1920,1080]])
  checks.push({name:await p.locator('select option:checked').textContent(),imgs})
 }
 await p.selectOption('select','1')
 await p.waitForFunction(()=>document.querySelector('#counter').textContent.startsWith('02'))
 const box=await p.locator('figure').boundingBox()
 await p.mouse.move(box.x+box.width*.5,box.y+box.height*.5)
 await p.mouse.down()
 await p.mouse.move(box.x+box.width*.38,box.y+box.height*.5)
 await p.mouse.up()
 const split=()=>p.locator('figure').getAttribute('aria-valuenow')
 assert.equal(await split(),'38')
 await p.screenshot({path:'work/Compare.jpg',quality:92})
 await p.keyboard.press('ArrowLeft');assert.equal(await split(),'35')
 await p.locator('#reset').click();assert.equal(await split(),'50')
 for(const [width,height] of [[390,844],[320,640],[844,390],[1280,720]]){
  await p.setViewportSize({width,height})
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),'Overflow at '+width+'px')
 }
 assert.deepEqual(errors,[])
 writeFileSync('captures/comparison-check.json',JSON.stringify({checks,errors},null,2))
 console.log(checks.length,'matched views passed')
}finally{await browser.close()}

