import {test} from './browser.mjs'
import {pilot,replayInputs} from './native-rig/pilot.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
const path='work/Vanguard'
mkdirSync(path,{recursive:true})
await test(async page=>{
 await page.evaluate(pilot,replayInputs)
 let out=[],next=0
 for(let i=0;i<2400;i++){
  const r=await page.evaluate(()=>window.fightStep())
  if(!r)break
  const {events,s}=r
  const desc=events.filter(x=>!['step','glint'].includes(x.type))
  if(i%60===0||desc.length){
   console.log(i,s.state,s.time.toFixed(2),s.hp,s.life,s.action,s.range.toFixed(2),s.enemies.map(x=>x[1][0]).join(''),desc.map(x=>x.type+(x.enemy??'')+(x.phase!=null?'/'+x.phase:'')+(x.error!=null?' err'+x.error.toFixed(3):'')).join(' '))
   out.push({i,...r})
  }
  if(events.some(e=>['contact','hurt','parry','won'].includes(e.type)))next=i
  if(next===i||i%150===0||[111,137,183].includes(i)){
   await page.screenshot({path:path+'/at-'+String(i).padStart(4,'0')+'.jpg',quality:91})
  }
 }
 writeFileSync(path+'/check.json',JSON.stringify(out,null,1))
},{w:1024,h:576})

