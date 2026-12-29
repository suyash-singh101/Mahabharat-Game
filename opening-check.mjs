import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try {
 const p=await b.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/prologue.m4a',route=>route.abort())
 await p.goto('http://localhost:5173/')
 await p.click('#start')
 assert.equal(await p.locator('video').count(),0)
 await p.getByText('Sanjaya… why are you silent?').waitFor({timeout:8000})
 await p.keyboard.press('Enter')
 await p.waitForSelector('#name')
 assert.deepEqual(errors,[])
} finally {await b.close()}
