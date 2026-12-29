import {test,work} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const w=1920,h=1080,fps=60
const preset=process.env.MODE||'Film'
const photos=preset==='Vista'?{46:'Fanfare',175:'Sand',292:'Army',358:'Barricade',468:'Tusk',573:'Melee',711:'Clash-2',945:'Plain'}:{34:'Abhimanyu',94:'Parry',186:'Clash',274:'Counter',332:'Bow',365:'Deflection',449:'Charge',485:'Escape',600:'Second',682:'Strike',782:'Finish',851:'Archer',890:'Arrow',967:'Resolve'}
await test(async page=>{
 const encode=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','pipe:0','-i','assets/Foley.m4a','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','fast','-threads','7','-crf','15','-c:a','copy','-movflags','+faststart',work+(preset==='Vista'?'/Dusk.mp4':'/First-Ring.mp4')],{stdio:['pipe','inherit','inherit']})
 const done=once(encode,'close')
 let i=0
 await page.exposeFunction('saveBatch',async(first,frames)=>{
   assert.equal(first,i)
   for(const data of frames){
    const b=Buffer.from(data,'base64')
    if(photos[i])writeFileSync(work+'/'+photos[i]+'.jpg',b)
    if(!encode.stdin.write(b))await once(encode.stdin,'drain')
    if(++i%150===0)console.log(i,'frames captured')
   }
 })
 try{
  await page.evaluate(async mode=>{
    const g=window.__GOW__,canvas=document.getElementById('viewport')
    g.setPaused(true);g.setPreset(mode);g.setTime(0);g.resetHistory()
    await g.waitFrames(14)
    if(canvas.width!==1920||canvas.height!==1080)throw Error('Unexpected output size')
    let batch=[],pending
    for(let frame=0;frame<990;frame++){
      g.setTime(frame/60)
      await g.waitFrames(1)
      batch.push(canvas.toDataURL('image/jpeg',.969).split(',')[1])
      if(batch.length===5){
        if(pending)await pending
        pending=window.saveBatch(frame+1-batch.length,batch)
        batch=[]
      }
    }
    await pending
  },preset)
 }finally{encode.stdin.end()}
 assert.equal((await done)[0],0)
 assert.equal(i,990)
},{w,h})

