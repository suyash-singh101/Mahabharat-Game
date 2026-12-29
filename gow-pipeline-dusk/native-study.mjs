import {test} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const stills={0:'Sword',3:'Shield',6:'Grip-Heavy'}
for(const dir of ['work','captures/Vanguard'])mkdirSync(dir,{recursive:true})
await test(async(page)=>{
 const poses=[
 {view:[.09,.065,.42]},{view:[.15,.14,-.37]},{view:[.41,-.024,.10]},
 {side:'Left',view:[-.27,.11,.33]},{side:'Left',view:[-.38,.1,-.27]},
 {time:.3,id:0,view:[.16,.01,.64]},{time:.535,id:1,view:[.24,.19,.67]},
 {id:3,time:1,side:'Left',view:[.095,.05,.55]}]
 for(const [i,p]of poses.entries()){
  const data=await page.evaluate(p=>{__GOW__.handStudy(p);return document.querySelector('canvas').toDataURL('image/jpeg',.96)},p)
  const frame=Buffer.from(data.split(',')[1],'base64')
  writeFileSync('work/grip'+i+'.jpg',frame)
  if(stills[i])writeFileSync('captures/Vanguard/'+stills[i]+'.jpg',frame)
 }
},{w:1120,h:750})

