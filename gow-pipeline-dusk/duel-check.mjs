import {test,work} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
await test(async page=>{
 const get=()=>page.evaluate(()=>__GOW__.drill())
 await page.click('#duel')
 const events=[]
 const wait=async s=>{await page.waitForFunction(k=>__GOW__.drill().stage===k,s,{timeout:11000});events.push(await get())}
 await wait('aim')
 await page.screenshot({path:work+'/Duel.jpg',quality:94})
 await wait('answer')
 assert.equal((await get()).hp,2)
 for(let i=0;i<3;i++){
   await wait('aim')
   await page.waitForTimeout(152)
   if(i===0)await page.click('#parry');else await page.keyboard.press('a')
   await wait('answer')
   await page.waitForTimeout(178)
   if(i===0)await page.click('#counter');else await page.keyboard.press('j')
   await wait('impact')
   assert.equal((await get()).enemy,2-i)
 }
 await wait('won')
 await page.click('#try')
 assert.equal((await get()).hp,3)
 await wait('lost')
 assert.equal((await get()).hp,0)
 await page.keyboard.press('r')
 assert.equal((await get()).hp,3)
 await page.click('#leave')
 assert.equal((await get()).active,false)
 await page.evaluate(()=>__GOW__.waitFrames(3))
 assert.equal(await page.evaluate(()=>__GOW__.preset),'Vista')
 writeFileSync(work+'/duel-check.json',JSON.stringify(events,null,2))
 console.log(events.map(e=>[e.stage,e.hp,e.enemy]))
},{w:1440,h:810,hud:true})

