// Deterministic keyboard replay of the live Vanguard encounter. Record the DOM
// HUD and WebGL canvas together, including the actual timing prompts.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,appendFileSync,unlinkSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {test,work} from './browser.mjs'
import {foley} from './boss-foley.mjs'
import {offsets,soundNames,fileFor} from '../combat-sounds.mjs'

const fps=60,w=1920,h=1080,sampleRate=48000
import {examples as inputExamples,heavyExamples,compareInputs} from './native-rig/presses.mjs'
const heavy=process.env.HEAVY_TAKE
const examples=heavy?heavyExamples:inputExamples
const side=heavy||process.env.INPUT_TAKE
if(side)assert(['Before','After'].includes(side))
const folder=side?work+(heavy?'/Vanguard-Heavy/':'/Vanguard-Inputs/')+side:work+'/Vanguard'
const output=side?folder+'/Inputs.mp4':work+'/Vanguard.mp4'
const startFrame=0
mkdirSync(folder,{recursive:true})
mkdirSync('work/Vanguard',{recursive:true})
const scratch='work/Vanguard/reel-'+process.pid
const video=scratch+'.mp4',audio=scratch+'.f32'
const frames=[],cues=[],inputs=[]
function record(i,events){
  for(const e of events){
    if(e.type==='start')cues.push({at:i/fps,name:'ranks',pitch:1,gain:1})
    foley((name,pitch=1,gain=1,delay=0)=>{
      cues.push({at:i/fps+delay,name,pitch,gain})
    },e)
    if(e.type!=='step')frames.push({...e,sourceFrame:e.frame,frame:i})
  }
}

import {pilot,replayInputs} from './native-rig/pilot.mjs'

// Use the local sound effects and offsets directly. Real-time output during
// capture depends on encoder load, so reschedule the cues on the video clock.
async function renderSound(page,length){
  const files=Object.fromEntries(soundNames.map(n=>[n,'/combat/'+fileFor(n)]))
  writeFileSync(audio,Buffer.alloc(0))
  await page.exposeFunction('sendPCM',data=>appendFileSync(audio,Buffer.from(data,'base64')))
  await page.evaluate(async ({files,offsets,cues,length,sampleRate})=>{
    const ctx=new OfflineAudioContext(2,length,sampleRate),buffers={}
    await Promise.all(Object.entries(files).map(async ([name,url])=>{
      const res=await fetch(window.castMedia?.get(url)??url)
      if(!res.ok)throw Error('Sound unavailable '+name)
      buffers[name]=await ctx.decodeAudioData(await res.arrayBuffer())
    }))
    const end=length/sampleRate
    const starts=cues.filter(c=>c.name==='ranks')
    for(const cue of cues){
      const {at,name,pitch,gain}=cue
      const node=ctx.createBufferSource(),vol=ctx.createGain()
      node.buffer=buffers[name]
      node.playbackRate.value=pitch
      node.connect(vol).connect(ctx.destination)
      vol.gain.value=.83*gain
      if(name==='ranks'){
        const until=(starts.find(c=>c.at>at)?.at??end)-.14
        node.loop=true
        vol.gain.setValueAtTime(0,at)
        vol.gain.linearRampToValueAtTime(.83,at+.09)
        vol.gain.setValueAtTime(.83,until-.39)
        vol.gain.linearRampToValueAtTime(0,until)
        node.start(at)
        node.stop(until)
      }else node.start(at,offsets[name])
    }
    const mix=await ctx.startRendering(),l=mix.getChannelData(0),r=mix.getChannelData(1)
    for(let i=0;i<length;i+=32768){
      const chunk=new Float32Array(Math.min(length-i,32768)*2)
      for(let j=0;j<chunk.length/2;j++){chunk[2*j]=l[i+j];chunk[2*j+1]=r[i+j]}
      const bytes=new Uint8Array(chunk.buffer)
      let s=''
      for(let k=0;k<bytes.length;k+=8192)s+=String.fromCharCode(...bytes.subarray(k,k+8192))
      await window.sendPCM(btoa(s))
    }
  },{files,offsets,cues,length,sampleRate})
}

let count=0
await test(async page=>{
  if(side)await page.evaluate(compareInputs,examples)
  else await page.evaluate(pilot,replayInputs)
  const encode=spawn('ffmpeg',[
    '-v','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0',
    '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:v','libx264','-threads','6','-crf','15','-preset','fast',video,
  ],{stdio:['pipe','inherit','inherit']})
  const done=once(encode,'close')
  const stills=new Map([[36,'Ready']])
  function mark(events){
    for(const e of events){
      if(e.type==='break'){
        stills.set(count+1,'Break')
        stills.set(count+8,'Shards')
      }
      if(e.type==='parry')stills.set(count+1,e.enemy===1?'Deflect':'Last-parry')
      if(e.type==='swing'&&e.id==='cleave')stills.set(count+8,'Approach')
      if(e.type==='won')stills.set(count+91,'Won')
      if(e.type!=='contact')continue
      const name={cut:'Cut',return:'Rising',ram:'Ram',riposte:'Reply',thrust:'Third',punish:'Heavy',cleave:'Final'}[e.id]
      if(name&&!(e.id==='return'&&e.enemy!==0))stills.set(count+1,name)
    }
  }
  try{
    for(;count<2500;count++){
      const row=await page.evaluate(()=>window.fightStep())
      if(!row)break
      record(count,row.events)
      if(!side)mark(row.events)
      if(row.input)inputs.push([count,row.input])
      if(count<startFrame)continue
      const b=await page.screenshot({type:'jpeg',quality:96})
      if(!side&&stills.has(count))writeFileSync(folder+'/'+stills.get(count)+'.jpg',b)
      if(!encode.stdin.write(b))await once(encode.stdin,'drain')
      if(count%240===0)console.log(count,'frames,',row.s.index+1,row.s.state,row.s.life)
    }
  }finally{encode.stdin.end()}
  assert.equal((await done)[0],0)
  if(side){
    let offset=0
    const expected=examples.flatMap(({frames,presses})=>{
      const list=presses.map(([frame,key])=>[frame+offset,key])
      offset+=frames
      return list
    })
    assert.deepEqual(inputs,expected)
    assert.equal(count,offset)
    assert.equal(frames.filter(e=>e.type==='start').length,examples.length)
    if(side==='After')assert.equal(frames.filter(e=>e.type==='swing').length,expected.length)
  }else{
    assert.deepEqual(inputs,replayInputs)
    assert.deepEqual(frames.filter(e=>e.type==='swing').map(e=>e.id),
      ['cut','return','ram','riposte','return','thrust','punish','pursue','cleave'])
    assert.equal(frames.filter(e=>e.type==='won').length,1)
    assert.equal(new Set(frames.filter(e=>e.type==='contact').map(e=>e.enemy)).size,3)
    assert(frames.some(e=>e.type==='break')&&frames.some(e=>e.type==='parry'))
    assert(frames.filter(e=>e.type==='parry').every(e=>e.error<.001))
  }
  await renderSound(page,Math.round(count*sampleRate/fps))
},{w,h})
execFileSync('ffmpeg',[
  '-v','error','-y','-i',video,'-ss',String(startFrame/fps),'-f','f32le','-ar',String(sampleRate),'-ac','2','-i',audio,
  '-c:v','copy','-af','volume=1.48,alimiter=limit=0.91:level=false:latency=true',
  '-c:a','aac','-b:a','192k','-movflags','+faststart',output,
])
function verify(path,width,height){
  const [picture,sound]=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',path])).streams
  assert.deepEqual([picture.width,picture.height,+picture.nb_frames,picture.avg_frame_rate],[width,height,count-startFrame,'60/1'])
  assert.equal(sound.codec_name,'aac')
  assert(Math.abs(+sound.duration-(count-startFrame)/fps)<1/fps)
  execFileSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','null','-'])
}
verify(output,w,h)
if(!side){
const small=work+'/Vanguard-720p.mp4'
execFileSync('ffmpeg',[
  '-v','error','-y','-i',output,'-vf','scale=-2:720:flags=lanczos','-c:v','libx264','-preset','medium',
  '-crf','22','-threads','6','-c:a','aac','-b:a','128k','-movflags','+faststart',small,
])
verify(small,1280,720)
}
writeFileSync(folder+(side?'/inputs.json':'/replay.json'),JSON.stringify({count:count-startFrame,startFrame,fps,w,h,sampleRate,cues:cues.length,inputs,frames},null,2)+'\n')
unlinkSync(video)
unlinkSync(audio)
console.log(output,count-startFrame,'frames',(count-startFrame)/fps,'seconds',cues.length,'sound cues')
