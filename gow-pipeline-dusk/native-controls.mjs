import assert from 'node:assert/strict'
import {test} from './browser.mjs'
import {writeFileSync} from 'node:fs'
const result={rounds:[]}
await test(async page=>{
 const ready=()=>page.evaluate(()=>__GOW__.boss())
 const frames=n=>page.evaluate(n=>__GOW__.waitFrames(n),n)
 const menu=await ready()
 assert.equal(menu.index,0)
 await page.click('#join-vanguard')
 await frames(10)
 assert.equal((await ready()).index,3)
 const action=name=>page.locator('#battle [data-act='+name+']')
 assert.match(await action('light').textContent(),/Light$/)
 assert.match(await action('heavy').textContent(),/Heavy$/)
 await page.click('#challenge')
 await page.keyboard.down('j')
 await page.waitForFunction(()=>__GOW__.boss().time>.91)
 await page.keyboard.up('j')
 assert.equal((await ready()).total,1)
 assert.equal((await ready()).action,null)
 result.heldLight=true
 await page.keyboard.press('p')
 await page.screenshot({path:'captures/Vanguard/Controls.jpg',quality:92})
 const paused=await ready()
 await frames(7)
 assert.deepEqual(await ready(),paused)
 result.pause=true
 await page.click('#restart')
 assert.equal((await ready()).hp,100)
 await page.click('#challenge')
 for(const [button,stroke] of [['left','cut'],['right','cleave']]){
  await page.mouse.click(640,350,{button})
  await page.waitForFunction(id=>__GOW__.boss().action===id,stroke,{timeout:2000})
  await page.waitForFunction(()=>__GOW__.boss().total===1,null,{timeout:2000})
  await page.keyboard.press('p')
  await page.click('#restart')
  await page.click('#challenge')
 }
 result.mouse=['cut','cleave']
 await page.waitForFunction(()=>__GOW__.boss().state==='lost',null,{timeout:18500})
 assert.equal((await ready()).hp,0)
 await page.keyboard.press('r')
 assert.equal((await ready()).state,'ready')
 result.retry=true
 for(const i of [1,2,3,4]){
  await page.keyboard.press(String(i))
  await frames(8)
  assert.equal((await ready()).index,i-1)
  const info=await page.evaluate(()=>__GOW__.report())
  assert.equal(info.grips.sword.wrist,'JORightWrist1')
  assert.equal(info.grips.shield.wrist,'JOLeftWrist1')
  // The procedural sword guard names the same base idle "Talwar / Watch".
  // Check the sampled take and the actual input response across all fights.
  assert.equal(info.pose.id,'0569')
  await page.keyboard.press('j')
  await frames(13)
  const hit=await page.evaluate(()=>__GOW__.report())
  result.rounds.push({menu:i,ready:info.pose.clip,attack:hit.pose.clip,sword:hit.grips.sword.wrist,shield:hit.grips.shield.wrist})
  assert.equal((await ready()).action,'cut')
  assert.notEqual(hit.pose.id,info.pose.id)
  await page.keyboard.press('p');await page.click('#restart')
 }
 await page.keyboard.press('b')
 await frames(4)
 assert.equal((await ready()).active,false)
 result.backToFilm=true
 console.log(result)
},{w:1320,h:760,boss:true})
await test(async page=>{
 const index=await page.evaluate(()=>__GOW__.boss().index)
 assert.equal(index,3)
 await page.screenshot({path:'work/Vanguard/mobile.jpg',quality:94})
 await page.tap('#challenge')
 for(const [action,id] of [['light','cut'],['heavy','cleave']]){
  await page.tap('[data-act='+action+']')
  await page.waitForFunction(id=>__GOW__.boss().action===id,id,{timeout:2000})
  await page.waitForFunction(()=>__GOW__.boss().total===1,null,{timeout:2000})
  if(id==='cleave')await page.screenshot({path:'captures/Vanguard/Touch.jpg',quality:92})
  await page.tap('#boss-pause')
  if(id==='cut')await page.screenshot({path:'work/Vanguard/inputs/mobile-guide.jpg',quality:92})
  await page.tap('#restart')
  await page.tap('#challenge')
 }
 result.touch=['cut','cleave']
},{w:412,h:854,touch:true,boss:4})
writeFileSync('captures/Vanguard/controls.json',JSON.stringify(result,null,2))

