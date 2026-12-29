import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://localhost:5173/studio.html')
 await page.waitForFunction(()=>document.querySelectorAll("article").length===4&&document.querySelector("article span").innerText.endsWith("s"))
 await page.locator(".pick").nth(1).click()
 assert.equal(await page.locator(".pick[aria-pressed=true]").count(),1)
 await page.locator("nav button").nth(1).click()
 assert.equal(await page.locator("article").count(),4)
 for(const i of [0,1]){
  await page.locator('#takes button').nth(i).click()
  await page.waitForFunction(()=>[...document.querySelectorAll('article span')].every(x=>x.innerText.endsWith('s')))
 }

 for(const round of ["Round 1","Round 2"]){
 await page.getByText(round,{exact:true}).click()
 for(let i=0;i<3;i++){
  await page.locator('nav button').nth(i).click()
  await page.getByText(round,{exact:true}).click()
  for(let j=0;j<2;j++){
   await page.locator('#takes button').nth(j).click()
   await page.waitForFunction(()=>[...document.querySelectorAll('article span')].every(x=>x.innerText.endsWith('s')))
   if(!i&&!j)await page.screenshot({path:'/tmp/voices.png'})
   await page.click('#all')
   await page.waitForFunction(()=>parseFloat(document.querySelector('article span').innerText)<2)
   await page.click('#all')
  }
  await page.locator('.pick').nth(i).click()
 }
 }
 await page.reload()
 assert.equal(await page.locator('nav button').filter({hasText:'✓'}).count(),3)
 const d=page.waitForEvent('download')
 await page.click('#save')
 const picks=JSON.parse(await readFile(await (await d).path(),'utf8'))
 assert.equal(Object.keys(picks).length,3)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
