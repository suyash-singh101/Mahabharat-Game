import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const tool=(name,args)=>execFileSync(name,['-v','error',...args],{maxBuffer:64<<20})
const result={clips:[],split:[]}
for(const name of ['Dusk','First-Ring','Before-After']){
 const path='captures/'+name+'.mp4'
 const streams=JSON.parse(tool('ffprobe',['-of','json','-show_streams',path])).streams
 const [{width,height,nb_frames,avg_frame_rate,codec_name,duration},sound]=streams
 assert.deepEqual([width,height,nb_frames,avg_frame_rate,codec_name,+duration],[1920,1080,'990','60/1','h264',16.5])
 assert.equal(sound.codec_name,'aac')
 assert(Math.abs(+sound.duration-16.5)<1/60)
 tool('ffmpeg',['-xerror','-i',path,'-f','null','-'])
 result.clips.push({name,width,height,nb_frames,avg_frame_rate,duration,codec_name,sound:sound.codec_name,audioDuration:sound.duration})
}
const pixel=(p,t)=>tool('ffmpeg',['-ss',String(t),'-i',p+'/First-Ring.mp4','-frames:v','1','-vf','extractplanes=y','-f','rawvideo','pipe:1'])
for(const t of [.4,3.2,6.9,8.57,11.82,15.3]){
 const before=pixel('sources/combat',t)
 const after=pixel('captures',t)
 const shown=tool('ffmpeg',['-ss',String(t),'-i','captures/Before-After.mp4','-frames:v','1','-vf','extractplanes=y','-f','rawvideo','pipe:1'])
 const errors=[]
 for(const right of [false,true]){
  let eb=0,ea=0,n=0
  for(let y=110;y<1080;y+=2)for(let x=10;x<947;x+=2){
   const k=y*1920+(right?960:0)+x
   eb+=Math.abs(before[k]-shown[k]);ea+=Math.abs(after[k]-shown[k]);n++
  }
  const reveal=t===3.2||t===8.57||t===15.3||(t===6.9&&right)
  assert(reveal?ea<eb:eb<ea)
  assert(Math.min(ea,eb)/n<6)
  errors.push({side:right?'right':'left',match:reveal?'Dusk':'Combat',errorY:Math.min(eb,ea)/n})
 }
 result.split.push({t,errors})
}
writeFileSync('captures/video-check.json',JSON.stringify(result,null,2))
console.log('All 3 films decoded. The 12 half-frame checks agree with the expected comparison views.')

