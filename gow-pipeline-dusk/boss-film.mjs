// Deterministic keyboard replay of all three encounters. Record the DOM
// HUD and WebGL canvas together, including the actual timing prompts.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,appendFileSync,unlinkSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {test,work} from './browser.mjs'
import {foley} from './boss-foley.mjs'
import {offsets,soundNames,fileFor} from '../combat-sounds.mjs'

const fps=60,w=1920,h=1080,sampleRate=48000
const folder=work+'/Bosses',output=work+'/Bosses.mp4'
mkdirSync(folder,{recursive:true})
mkdirSync('work/Bosses',{recursive:true})
const scratch='work/Bosses/reel-'+process.pid
const video=scratch+'.mp4',audio=scratch+'.f32'
const frames=[],cues=[]
// Bookmark events, not absolute frame numbers. Approach lengths depend on
// the native source stride, counter distance and interruption timing.
const stills=new Map(),bookmarked=new Set()
function bookmark(frame,name) {
  if(bookmarked.has(name))return
  bookmarked.add(name)
  stills.set(frame,name)
}
function record(i,events,s){
  for(const e of events){
    if(e.type==='start')cues.push({at:i/fps,name:'ranks',pitch:1,gain:1})
    foley((name,pitch=1,gain=1,delay=0)=>{
      cues.push({at:i/fps+delay,name,pitch,gain})
    },e)
    if(e.type!=='step')frames.push({frame:i,boss:s.index+1,...e,
      ...(['contact','parry','guardHit','evade'].includes(e.type)?{pose:s.pose}:{})})
    if(s.index===0){
      if(e.type==='break')bookmark(i+3,'Break')
      if(e.type==='parry')bookmark(i+2,'Deflect')
      if(e.type==='contact'&&e.id==='burst')bookmark(i+1,'Arc')
    }else if(s.index===1){
      if(e.type==='slam')bookmark(i+4,'Thunder')
      if(e.type==='evade'&&e.id==='elephant')bookmark(i+3,'Charge')
    }else if(s.index===2){
      if(e.type==='loose'&&e.id==='shot')bookmark(i+6,'Bodkin')
      if(e.type==='parry')bookmark(i+1,'Intercept')
      if(e.type==='loose'&&e.id==='volley'&&s.phase===2)bookmark(i+34,'Rain')
      if(e.type==='loose'&&e.id==='fan')bookmark(i+8,'Split')
      if(e.type==='won')bookmark(i+3,'Last-stroke')
    }
  }
}

function pilot(){
 const g=window.__GOW__
 const press=key=>{
    for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}))
 }
 const sequence=['j','j','l','j','l','l','j','l','j']
 let step=0,next=0,n=0,end=-1,index=0
 press('b')
 g.bossFrame(0)
 window.fightStep=()=>{
    const s=g.boss()
    if(s.index!==index){index=s.index;step=0;next=0;n=0;end=-1}
    if(s.state==='won'){
      if(end===-1)end=n
      if(n>=end+126){
        if(index===2)return null
        press('Enter')
      }
    }
    if(s.state==='ready' && n>=66)press('Enter')
    if(s.state==='fighting'){
      if(s.until>0&&s.until<.183&&s.action!=='dodge'&&s.action!=='guard')press(s.red?' ':'k')
      else if(s.canFinish)press('e')
      else if(!(s.until>0&&s.until<.53) && s.time>=next &&
        (s.until<0||s.index!==2&&s.time<1.2||['Shattered guard','Staggered','The charge'].includes(s.cue))){
        if(!s.action||s.link&&s.age>=s.link-.07||s.reply){
          press(s.charge===100?'u':sequence[step++%sequence.length])
          next=s.time+.19
        }
      }
    }
    const events=g.bossFrame()
    n++
    return {s:g.boss(),events}
 }
}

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
  await page.evaluate(pilot)
  const encode=spawn('ffmpeg',[
    '-v','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0',
    '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:v','libx264','-threads','6','-crf','15','-preset','fast',video,
  ],{stdio:['pipe','inherit','inherit']})
  const done=once(encode,'close')
  try{
    for(;count<5400;count++){
      const row=await page.evaluate(()=>window.fightStep())
      if(!row)break
      record(count,row.events,row.s)
      const b=await page.screenshot({type:'jpeg',quality:96})
      if(stills.has(count))writeFileSync(folder+'/'+stills.get(count)+'.jpg',b)
      if(!encode.stdin.write(b))await once(encode.stdin,'drain')
      if(count%240===0)console.log(count,'frames,',row.s.index+1,row.s.state,row.s.life)
    }
  }finally{encode.stdin.end()}
  assert.equal((await done)[0],0)
  assert.equal(frames.filter(e=>e.type==='won').length,3)
  assert.equal(stills.size,10)
  for(const boss of [1,2,3]){
    const attacks=frames.filter(e=>e.boss===boss&&e.type==='contact')
    assert.equal(attacks.at(-1).pose.id,'0035')
    assert(attacks.some(e=>e.pose.id==='0018'))
  }
  assert(frames.some(e=>e.type==='loose'&&e.id==='volley'))
  assert(frames.some(e=>e.id==='elephant')&&frames.some(e=>e.type==='parry'))
  await renderSound(page,Math.round(count*sampleRate/fps))
},{w,h})
execFileSync('ffmpeg',[
  '-v','error','-y','-i',video,'-f','f32le','-ar',String(sampleRate),'-ac','2','-i',audio,
  '-c:v','copy','-af','volume=1.48,alimiter=limit=0.91:level=false:latency=true',
  '-c:a','aac','-b:a','192k','-movflags','+faststart',output,
])
function verify(path,width,height){
  const [picture,sound]=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',path])).streams
  assert.deepEqual([picture.width,picture.height,+picture.nb_frames,picture.avg_frame_rate],[width,height,count,'60/1'])
  assert.equal(sound.codec_name,'aac')
  assert(Math.abs(+sound.duration-count/fps)<1/fps)
  execFileSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','null','-'])
}
verify(output,w,h)
const small=work+'/Bosses-720p.mp4'
execFileSync('ffmpeg',[
  '-v','error','-y','-i',output,'-vf','scale=-2:720:flags=lanczos','-c:v','libx264','-preset','medium',
  '-crf','22','-threads','6','-c:a','aac','-b:a','128k','-movflags','+faststart',small,
])
verify(small,1280,720)
writeFileSync(folder+'/replay.json',JSON.stringify({count,fps,w,h,sampleRate,cues:cues.length,frames},null,2)+'\n')
unlinkSync(video)
unlinkSync(audio)
console.log(output,count,'frames',count/fps,'seconds',cues.length,'sound cues')
