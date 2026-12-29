import {chromium} from 'playwright'
import {fileURLToPath,pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
export const root=fileURLToPath(new URL('.',import.meta.url))
process.chdir(root)
export const url=process.env.BASE_URL||'http://127.0.0.1:5177'
export const work=process.env.REVIEW_DIR||'captures'
export async function test(fn,{w=1280,h=720,viewer,hud=false,scale=1,native=false,boss=false,touch=false,setup=null}={}){
 const browser=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=metal','--ignore-gpu-blocklist','--disable-background-networking']})
 try{
 const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:scale,hasTouch:touch})
 if(setup)await setup(page)
 const offline=!!(viewer||process.env.OFFLINE)
 if(offline)await page.context().setOffline(true)
 const errors=[]
 const issue=e=>{console.error(String(e).slice(0,1300));errors.push(String(e))}
 page.on('pageerror',issue)
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){const t=m.text();if(!t.includes('ReadPixels'))issue(t)}})
 page.on('response',r=>{if(r.status()>=400)issue(r.status()+' '+r.url())})
 if(!offline&&process.env.NO_HMR)await page.route('**/@vite/client',r=>r.fulfill({contentType:'text/javascript',body:'export function createHotContext(){return {accept(){},dispose(){},prune(){}}} const styles=new Map; export function updateStyle(key,css){let node=styles.get(key);if(!node){node=document.createElement("style");styles.set(key,node);document.head.appendChild(node)}node.textContent=css} export function removeStyle(key){styles.get(key)?.remove();styles.delete(key)};'}))
 const offlineFile=boss?'Bosses.html':'Preview.html'
 const entry=offline?pathToFileURL(viewer||'offline/'+offlineFile).href:url+(boss===4?'/vanguard.html':boss?'/bosses.html':'/battlefield.html')
 const options=boss?(offline?(boss===4?'#4':''):''):hud?(native?'?native':''):'?capture'
 await page.goto(entry+options,{waitUntil:'load'})
 await page.waitForFunction(()=>window.__GOW__?.ready||document.querySelector('#loading-status')?.textContent.includes('failed'),null,{timeout:90000})
 assert(await page.evaluate(()=>__GOW__?.ready),'Startup failed')
 await page.evaluate(()=>__GOW__.waitFrames(16))
 await fn(page,browser)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
}


