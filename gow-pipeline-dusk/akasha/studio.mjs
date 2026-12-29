// Use the production photo lens on a live, input-driven checkpoint. The
// browser must repaint before each readback because its backbuffer is transient.
import {test} from '../browser.mjs'
import {pilot,replayInputs} from '../native-rig/pilot.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const width=+(process.env.W||1600),height=+(process.env.H||Math.round(width*9/16))
const out='work/akash/'+(process.env.OUT||'portraits')
const list=JSON.parse(process.env.SHOTS||'{"36":["Abhimanyu","Opponent","Talwar","Field"]}')
mkdirSync(out,{recursive:true})
await test(async page=>{
 if(width*height>2048*1152)await page.keyboard.press('n')
 await page.evaluate(pilot,replayInputs)
 let i=0
 const result={}
 await page.evaluate(filter=>{
  window.__GOW__.studyRoot().traverse(o=>{
   if(!o.isMesh||!filter.length)return
   if(filter.includes(o.userData.portraitPiece)||filter.includes(o.name))o.visible=false
  })
 },(process.env.HIDE||'').split(',').filter(Boolean))
 for(const [mark,shots] of Object.entries(list)){
  while(i<=+mark){
   const count=Math.min(+mark-i+1,48)
   await page.evaluate(n=>{while(n--)window.fightStep()},count)
   i+=count
  }
  for(const shot of shots){
   const [key,options={},name=key]=Array.isArray(shot)?shot:[shot]
   const id=name+'-'+mark
   const length=+(process.env.SAMPLES||67)
   let left=length
   while(left){
    const n=Math.min(18,left)
    const plate=await page.evaluate(({key,options,n,last})=>{
     const g=window.__GOW__
     if(options.joint){
       const root=g.studyRoot().getObjectByName('Abhimanyu • combat')
       const j=root.getObjectByName(options.joint)
       const coord=array=>j.localToWorld(j.position.clone().fromArray(array)).toArray()
       options.pos=coord(options.pos);options.target=coord(options.target)
     }
     const lens=g.photoPlate(key,options,n)
     if(last)return {lens,battle:g.boss(),camera:g.getCamera(),data:document.getElementById('viewport').toDataURL('image/jpeg',.982).split(',')[1]}
    },{n,key:left===length?key:null,options,last:n===left})
    left-=n
    if(!left){
      const {data,...info}=plate
      result[id]=info
      writeFileSync(out+'/'+id+'.jpg',Buffer.from(data,'base64'))
      console.log(id,info.lens.pass)
    }
   }
  }
  await page.evaluate(()=>__GOW__.photoPlate('close'))
 }
 writeFileSync(out+'/angles.json',JSON.stringify(result,null,2)+'\n')
},{w:width,h:height})
