// Each side uses one source frame per output frame with matching key presses.
// Keep --timing available to reproduce the earlier hitstop review.
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
import {examples as inputExamples,heavyExamples} from './native-rig/presses.mjs'
const formation=process.argv.includes('--formation')
const timing=process.argv.includes('--timing')
const heavy=process.argv.includes('--heavy')
const examples=heavy?heavyExamples:inputExamples
const folder=formation?'captures/Vanguard-Formation/':timing?'captures/Vanguard-Timing/':heavy?'captures/Vanguard-Heavy/':'captures/Vanguard-Inputs/'
const scratch=formation?'work/Vanguard/formation/':timing?'work/Vanguard/timing/':heavy?'work/Vanguard/cleave/':'work/Vanguard/inputs/'
mkdirSync(scratch,{recursive:true})
GlobalFonts.registerFromPath('../node_modules/@fontsource/cinzel/files/cinzel-latin-600-normal.woff2','Cinzel')
const json=file=>JSON.parse(readFileSync(file,'utf8'))
let data,cuts
if(formation){
 const paths=[folder+'Before/','captures/']
 data=paths.map(d=>json(d+'Vanguard/replay.json'))
 assert.deepEqual(data[0].inputs,data[1].inputs)
 for(const d of data){
  assert.equal(d.fps,60)
  assert.equal(d.frames.filter(e=>e.type==='parry').length,2)
  assert.equal(d.frames.at(-1).type,'won')
 }
 const length=Math.min(...data.map(d=>d.count))
 cuts=[{name:'The Vanguard',media:paths.map(d=>d+'Vanguard.mp4'),length,start:[0,0]}]
}else if(timing){
const before=json(folder+'Before/timing.json'),after=json('captures/Vanguard-Inputs/Before/Vanguard/simulation.json').timing
data=[before,after]
for(const d of data)assert.equal(d.tickRate,120)
const follow=['Before','After'].map(name=>json(folder+name+'/follow.json'))
const solo=[json(folder+'Before/replay.json'),json('captures/Vanguard-Inputs/Before/Vanguard/replay.json')]
const mediaF=['Before','After'].map(name=>folder+name+'/Follow.mp4')
const mediaS=[folder+'Before/Vanguard.mp4','captures/Vanguard-Inputs/Before/Vanguard.mp4']
const at=(take,where)=>take.frames.find(where).frame-(take.startFrame||0)
const third=e=>e.type==='contact'&&e.phase===2
const sweep=e=>e.type==='contact'&&e.phase===1&&e.enemy===1
for(const take of [...follow,...solo])assert.equal(take.fps,60)
for(const take of follow){
 assert.equal(take.inputs.at(-1)[0]-take.frames.find(third).frame,18)
 assert.equal(take.inputs.at(-1)[1],'j')
}
assert.deepEqual(follow[0].inputs.slice(0,-1),follow[1].inputs.slice(0,-1))
cuts=[
 {name:'Sword impact',media:mediaF,length:180,event:93,start:follow.map(t=>at(t,sweep)-93)},
 {name:'Recovery',media:mediaS,length:180,event:34,start:solo.map(t=>at(t,third)-34)},
 {name:'Follow-up',media:mediaF,length:198,event:40,start:follow.map(t=>at(t,third)-40)}
]
}else{
 const sides=['Before','After']
 data=sides.map(name=>json(folder+name+'/inputs.json'))
 const media=sides.map(name=>folder+name+'/Inputs.mp4')
 assert.deepEqual(data[0].inputs,data[1].inputs)
 for(const d of data)assert.equal(d.fps,60)
 let frame=0
 cuts=examples.map(({name,frames,presses})=>{
  const shot={name,media,length:frames,presses,start:[frame,frame],
    events:data.map(t=>t.frames.filter(e=>e.frame>=frame&&e.frame<frame+frames).map(e=>({...e,frame:e.frame-frame})))}
  for(const side of data)assert.deepEqual(side.inputs.filter(([i])=>i>=frame&&i<frame+frames),presses.map(([i,k])=>[frame+i,k]))
  assert.equal(shot.events[1].filter(e=>e.type==='swing').length,presses.length)
  frame+=frames
  return shot
 })
 assert(data.every(d=>d.count===frame))
}
const width=1920,head=144,foot=224,videoHeight=1080-head-foot
const canvas=createCanvas(width,head+foot),ctx=canvas.getContext('2d')
const gold='#ebbf74',ivory='#fff4de',dim='#c6b9a5',bronze='#866239'
const clean='Avenir Next',title='Cinzel'
function label(s,x,y,px,colour,font=clean,weight=600,spacing=0){
 ctx.font=weight+' '+px+'px "'+font+'"'
 ctx.textAlign='center'
 ctx.fillStyle=colour
 ctx.textBaseline='middle'
 ctx.letterSpacing=spacing+'px'
 ctx.fillText(s,x,y)
}
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function diamond(x,y,r,c){
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI*.25);rect(-r/2,-r/2,r,r,c);ctx.restore()
}
const ground=ctx.createLinearGradient(0,0,0,head+foot)
ground.addColorStop(0,'#201914')
ground.addColorStop(.38,'#100e0d')
ground.addColorStop(.39,'#211910')
ground.addColorStop(1,'#100f0e')
function inputPanel(k,n,side,x,accent){
 const {events,presses}=cuts[k]
 const seen=events[side].filter(e=>e.frame<=n)
 const swings=seen.filter(e=>e.type==='swing').length
 const hits=seen.filter(e=>e.type==='contact').length
 for(const [j,[at,key]] of presses.entries()){
  const cx=x+108*(j-(presses.length-1)/2)
  const active=n>=at&&n<at+12,issued=n>=at
  if(j)rect(cx-68,head+68,28,2,issued?accent:'#574532')
  ctx.beginPath();ctx.roundRect(cx-36,head+32,72,72,10)
  ctx.fillStyle=active?accent:issued?'#3c2e1e':'#181511'
  ctx.fill()
  ctx.lineWidth=2;ctx.strokeStyle=issued?accent:'#695642';ctx.stroke()
  label(key.toUpperCase(),cx,head+68,40,active?'#1a130e':issued?ivory:'#a49379')
 }
 if(heavy){
  const start=events[side].find(e=>e.type==='swing').at
  const contacts=events[side].filter(e=>e.type==='contact')
  assert.equal(contacts.length,presses.length)
  const seconds=(contacts.at(-1).at-start).toFixed(2)
  label(seconds+' s to '+(k?'second impact':'impact'),x,head+149,35,ivory)
  label(k?'CLEAVE    /    OVERHEAD':'SINGLE CLEAVE',x,head+195,19,accent,clean,600,3)
  return
 }
 let caption
 if(k===0)caption=side?'One tap, one cut':'One tap, three swings'
 if(k===1)caption=side?'Heavy cleave connects':'Cleave misses at close range'
 if(k===2)caption=side?'Cut  ·  Return  ·  Thrust':'Automatic sequence'
 if(k===3)caption=side?'Cut  ·  Return  ·  Shield ram':'Heavy interrupts the first cut'
 label(caption,x,head+149,35,ivory)
 const line=swings+' '+(swings===1?'SWING':'SWINGS')+'    /    '+hits+' '+(hits===1?'HIT':'HITS')
 label(line,x,head+195,19,accent,clean,600,3)
}
function panel(k,n){
 const shot=cuts[k],dt=n-shot.event
 rect(0,0,width,head+foot,ground)
 rect(0,head-3,width,2,bronze);rect(0,head,width,2,bronze)
 rect(959,head+36,2,foot-72,'#51402d')
 label(shot.name.toUpperCase(),960,54,27,ivory,clean,600,4)
 label(formation?'60 FPS   /   SAME INPUTS':'60 FPS   /   REAL TIME',960,96,19,gold,clean,600,3)
 for(const side of [0,1]){
  const x=480+side*960,accent=side?gold:dim
  label(side?'After':'Before',x,77,57,side?gold:ivory,title,600,3)
  const rx=side?1143:652
  rect(rx,71,125,1,bronze);diamond(rx+(side?125:0),71,8,gold)
  if(formation){
   label(side?'Einherjar rig':'Original rig',x,head+63,44,ivory)
   label(side?'1,200 JOINTS':'16 JOINTS',x,head+119,21,accent,clean,600,3)
   const bar=x-292,span=584,f=bar+span*n/shot.length
   rect(bar,head+176,span,2,'#554430')
   rect(bar,head+176,f-bar,2,accent)
   for(const [at,key] of data[side].inputs){
    const dx=bar+span*at/shot.length
    diamond(dx,head+177,key==='k'||key===' '?12:8,n>=at?accent:'#6e5c48')
   }
   diamond(f,head+177,10,ivory)
   continue
  }
  if(!timing){inputPanel(k,n,side,x,accent);continue}
  const stats=data[side].solo
  if(k===0){
   label(stats.heavyStops===2?'Two pauses':'One pause',x,head+63,44,ivory)
   const fr=stats.heavyTicks/2
   const held=Math.max(0,Math.min(dt,fr))
   for(let j=0;j<12;j++){
    const left=x-216+36*j
    rect(left,head+107,28,13,j>=fr?'#372d23':j<held?accent:'#685640')
   }
   label(Math.round(stats.heavyTicks*1000/120)+' ms of hitstop',x,head+164,31,accent)
  }else if(k===1){
   const total=stats.releaseTicks
   const duration=(total/120).toFixed(2)
   const progress=Math.min(1,Math.max(0,dt*2/total))
   label(duration+' s to ready',x,head+63,44,ivory)
   const l=x-260
   rect(l,head+110,520,5,'#574832')
   rect(l,head+110,520*progress,5,accent)
   diamond(l+520*progress,head+112,12,accent)
   label(dt<0?'Final cut':progress<1?'Recovering':'Ready',x,head+164,31,accent)
  }else{
   const tapped=dt>=18,pressed=tapped&&dt<31
   const by=side?'Next cut queued':'Tap ignored'
   const started=data[side].linked.nextAttackTicks
   label(!tapped?'Tap after the hit':started!==null&&dt*2>=started?'Combo continues':by,x,head+62,44,ivory)
   const key=x-228
   ctx.beginPath();ctx.roundRect(key,head+116,58,56,8)
   ctx.fillStyle=pressed?gold:'#362a1e';ctx.fill()
   ctx.lineWidth=2;ctx.strokeStyle=tapped?gold:bronze;ctx.stroke()
   label('J',key+29,head+144,32,pressed?'#18120a':ivory)
   label('0.30 s after contact',x+42,head+145,30,tapped?ivory:dim)
  }
 }
 return canvas.data()
}

const path=folder+'Before-After-60.mp4',preview=folder+'Before-After-720p60.mp4'
const run=args=>execFileSync('ffmpeg',['-hide_banner','-v','error','-y',...args])
const codec=['-c:v','libx264','-threads','6','-preset','fast','-crf','16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-pix_fmt','yuv420p']
const pieces=[]
for(const [k,shot] of cuts.entries()){
 const part=scratch+'timing-'+k+'.mov'
 const duration=shot.length/60
 const files=shot.media.flatMap((media,i)=>['-ss',(shot.start[i]/60).toFixed(6),'-i',media])
 const views=[0,1].map(i=>'['+i+':v]trim=end_frame='+shot.length+',setpts=PTS-STARTPTS,crop=1154:856:404:106,scale=960:'+videoHeight+':flags=lanczos,setsar=1[v'+i+']')
 const layout=[
   ...views,
   '[v0][v1]hstack=inputs=2:shortest=1,drawbox=x=958:y=0:w=4:h=ih:color=0x1a1511:t=fill[duel]',
   '[2:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,split[part1][part2]',
   '[part1]crop=1920:'+head+':0:0[head]',
   '[part2]crop=1920:'+foot+':0:'+head+'[foot]',
   '[head][duel][foot]vstack=inputs=3:shortest=1[out]',
   '[1:a]atrim=end_sample='+(shot.length*800)+',asetpts=PTS-STARTPTS,afade=in:d=0.035,afade=out:st='+(duration-.06)+':d=0.06[sound]'
 ].join(';')
 const ff=spawn('ffmpeg',['-v','error','-y',...files,'-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+(head+foot),'-framerate','60','-i','pipe:0','-filter_complex',layout,'-map','[out]','-map','[sound]',...codec,'-c:a','pcm_s16le',part],{stdio:['pipe','inherit','inherit']})
 const done=once(ff,'close')
 try{
  for(let n=0;n<shot.length;n++){
   if(!ff.stdin.write(Buffer.from(panel(k,n))))await once(ff.stdin,'drain')
  }
 }finally{ff.stdin.end()}
 assert.equal((await done)[0],0)
 pieces.push(part)
 console.log('Verified render',shot.name,shot.length)
}
const list=scratch+'shots.txt'
writeFileSync(list,pieces.map((_,i)=>"file 'timing-"+i+".mov'").join('\n')+'\n')
run(['-f','concat','-safe','0','-i',list,'-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',path])
run(['-i',path,'-vf','scale=1280:720:flags=lanczos',...codec,'-crf','21','-c:a','copy','-movflags','+faststart',preview])
for(const [file,w] of [[path,1920],[preview,1280]]){
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file]))
 const [v,a]=probe.streams
 const count=cuts.reduce((sum,c)=>sum+c.length,0)
 assert.deepEqual([v.width,v.height,v.avg_frame_rate,+v.nb_frames],[w,w*9/16,'60/1',count])
 assert(Math.abs(+a.duration-count/60)<1/60)
 run(['-xerror','-i',file,'-f','null','-'])
 console.log(file,count,'frames',count/60,'seconds')
}
for(const p of pieces)unlinkSync(p)
unlinkSync(list)
