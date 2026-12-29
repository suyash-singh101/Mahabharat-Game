import {test} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
const dir='work/trial'
mkdirSync(dir,{recursive:true})
const list=(process.env.TIMES||'0.36,1.47,1.9,2.5,2.99,3.33,4.05,4.50,4.83,5.55,5.98,6.82,7.58,8.11,8.78,9.87,10.9,11.48,12.53,13,13.62,14.24,14.76,15.97,16.44').split(',').map(Number)
const w=+(process.env.W||960),hud=!!process.env.HUD,mode=process.env.MODE||'Film'
await test(async page=>{
 const data=await page.evaluate(async({list,mode})=>{
  const g=window.__GOW__;g.setPaused(true);g.setPreset(mode)
  const poses=[]
  for(const t of list){
    g.setTime(t);g.resetHistory()
    await g.waitFrames(8)
    poses.push({t,...g.report(),stats:g.getStats(),image:document.querySelector('canvas').toDataURL('image/jpeg',.947).split(',')[1]})
  }
  return poses
 },{list,mode})
 for(const pose of data){
   writeFileSync(dir+'/'+mode+pose.t+'.jpg',Buffer.from(pose.image,'base64'));delete pose.image
 }
 if(hud)await page.screenshot({path:dir+'/HUD.jpg',quality:94})
 writeFileSync(dir+'/'+mode+'.json',JSON.stringify(data,null,2))
 console.log(data[0].stats, data[0].contacts)
},{w,h:w*9/16,hud})
