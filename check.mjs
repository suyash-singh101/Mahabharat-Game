import {chromium} from 'playwright'
let b=await chromium.launch({channel:'chrome'}),p=await b.newPage()
p.on('pageerror',console.error)
await p.goto('http://localhost:5173/ring-trials.html');await p.waitForTimeout(1300)
await p.screenshot({path:'/tmp/title.png'})
await p.click('#start');await p.waitForTimeout(500);await p.screenshot({path:'/tmp/story.png'});await p.click('#skip');await p.waitForTimeout(2200);await p.mouse.click(550,400);await p.waitForTimeout(400)
await p.screenshot({path:'/tmp/fight.png'})
console.log(await p.locator('#life').evaluate(e=>e.value));await b.close()
