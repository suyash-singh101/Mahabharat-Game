// A film-lighting contact sheet. All columns in a row share a simulation
// sample. Reset exposure history between lenses to avoid cross-contamination.
import {test} from '../browser.mjs'
import {pilot,replayInputs} from '../native-rig/pilot.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const w=+(process.env.W||1440),h=+(process.env.H||Math.round(w*9/16))
const out='work/akash/'+(process.env.OUT||'slate'),samples=+(process.env.SAMPLES||14)
const columns=JSON.parse(process.env.LIGHTS||'{"Test":{}}')
const frames=(process.env.MARKS||'36,245').split(',').map(Number)
const hold=!!process.env.HOLD,seek=!!process.env.SEEK
const report={columns,frames,samples,hold}
mkdirSync(out,{recursive:true})
await test(async page=>{
 if(w*h>2048*1152)await page.keyboard.press('n')
 await page.evaluate(pilot,replayInputs)
 await page.evaluate(()=>window.cleanSlate={...__GOW__.toggles})
 let next=0
 for(const frame of frames){
  while(next<=frame){
   const n=Math.min(frame-next+1,55)
   await page.evaluate(({hold,n,skip})=>{
    const g=__GOW__
    for(const k in g.toggles)delete g.toggles[k]
    Object.assign(g.toggles,window.cleanSlate)
    g.toggles.skipDisplay=skip
    for(let i=0;i<n;i++)if(hold)g.bossFrame(.05);else window.fightStep()
   },{n,hold,skip:seek})
   next+=n
  }
  for(const [key,column] of Object.entries(columns)){
   const name=key+'-'+String(frame).padStart(3,'0')
   const result=await page.evaluate(({column,samples})=>{
    const g=__GOW__
    for(const k in g.toggles)delete g.toggles[k]
    Object.assign(g.toggles,window.cleanSlate,column)
    g.resetHistory()
    for(let i=0;i<samples;i++)g.bossFrame(0)
    return {camera:g.getCamera(),stats:g.getStats(),state:g.boss(),data:document.getElementById('viewport').toDataURL('image/jpeg',.985).split(',')[1]}
   },{column,samples})
   const {data,...info}=result
   writeFileSync(out+'/'+name+'.jpg',Buffer.from(data,'base64'))
   report[name]=info
   console.log(name)
  }
 }
 writeFileSync(out+'/slate.json',JSON.stringify(report,null,2)+'\n')
},{w,h})
