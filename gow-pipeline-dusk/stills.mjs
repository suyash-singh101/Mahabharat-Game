import {test} from './browser.mjs'
import {frames} from './survey.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
const original=!!process.env.OLD
// Only a fresh render of the historical "Before" shots needs the saved viewer.
const viewer=original?(process.env.BEFORE_VIEWER||'../../Archives/Mahabharat-Game/2026-12-28/gow-pipeline-combat/offline/Preview.html'):undefined
const dir=process.env.OUT||'work/'+(original?'Before':'After')
const w=+(process.env.W||1280),h=w*9/16
const list=process.env.TOUR?[0,.98,1.6,2.15,2.26,3,3.72,3.74,4.41,5.19,5.21,6,6.59,6.64,7.51,8.26,8.61,8.64,9.28,10.57,10.6,11.53,12.71,13.45,13.48,14.67,15.49,16.45].map((t,i)=>[String(i),t,'Vista']):frames.filter(([k])=>!process.env.PICKS||process.env.PICKS.split(',').includes(k))
mkdirSync(dir,{recursive:true})
await test(async page=>{
 const poses={}
 for(const f of list){
  const {data,...stats}=await page.evaluate(async([name,t,eye,at])=>{
    const g=window.__GOW__;g.setPaused(true);g.setTime(t)
    if(typeof eye==='string')g.setPreset(eye);else g.setCamera(eye,at)
    g.resetHistory()
    await g.waitFrames(19)
    const c=document.querySelector('#viewport')
    return {t,camera:g.getCamera(),stats:g.getStats(),data:c.toDataURL('image/jpeg',.978).split(',')[1]}
  },f)
  poses[f[0]]=stats
  writeFileSync(dir+'/'+f[0]+'.jpg',Buffer.from(data,'base64'))
 }
 writeFileSync(dir+'/frames.json',JSON.stringify(poses,null,2))
 console.log(w,h,'Rendered',list.length,'frames in',dir)
},{viewer,w,h})

