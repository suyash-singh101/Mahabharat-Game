import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {opening} from './opening.mjs'
import tracks from './opening-tracks.json' with {type:'json'}
const hz=24000
const pcm=new Float32Array(hz*85)
const cues=[]
let start=1.55
for(const [i,[shot,role,,line]] of opening.entries()){
 const speed=role==='Dhritarashtra'?1.1664:role==='Sanjaya'?1.08:1
 const data=execFileSync('ffmpeg',['-v','error','-i','public/opening/'+tracks[i],'-af','atempo='+speed,'-ar','24000','-ac','1','-f','f32le','-'])
 const voice=new Float32Array(data.buffer,data.byteOffset,data.length/4)
 const offset=Math.round(start*hz)
 const rms=Math.sqrt(voice.reduce((a,v)=>a+v*v,0)/voice.length)
 const gain=Math.min(2,.107/rms)
 for(let j=0;j<voice.length;j++)pcm[offset+j]=voice[j]*gain
 const end=start+voice.length/hz
 cues.push({shot,role,line,start,end})
 start=end+[.6,.85,.48,.45,.8,1.02,.7,.4,1.03,.73,.5,.8][i]
}
const duration=start+3.5
writeFileSync('opening-cues.json',JSON.stringify({duration,cues},null,2))
console.table(cues.map(({shot,start,end})=>({shot,start:start.toFixed(2),end:end.toFixed(2)})))
writeFileSync('.render/voice.raw',new Uint8Array(pcm.buffer,0,Math.round(duration*hz)*4))
// Wind, distant hooves and shield impacts, synthesized from filtered noise
let seed=21,wind=0,air=0,rumble=0
const random=()=>2*(seed=seed*16807%2147483647)/2147483647-1
const hits=[[3,.28],[3.8,.13],[4.52,.17],[4.86,.16],[5.2,.24],[5.7,.21],[6,.13],[6.3,.18],[6.6,.12]].map(([t,v])=>[t+cues[3].start,v])
hits.push([cues[10].start+1.64,.15],[start,.38])
for(let j=0;j<duration*hz;j++){
 const t=j/hz,n=random()
 wind=.978*wind+.022*n;air=.65*air+.35*n;rumble=.994*rumble+.006*n
 const outside=t>cues[3].start-.6&&t<cues[5].start||t>cues[6].start
 let sound=(.1*wind+.23*rumble+.006*air)*(outside?1.15:.38)*(.85+.25*Math.sin(t*1.7))
 if(t>cues[11].start-1&&t<start){const h=(t+.03*Math.sin(27*t))%.24;sound+=(rumble*2.1+wind*.25)*Math.exp(-h*25)}
 for(const [at,volume] of hits){
  const d=t-at
  if(d>0&&d<1.5)sound+=volume*(Math.sin(300*d-6*Math.exp(-25*d))*Math.exp(-d*10)+rumble*6*Math.exp(-d*3)+air*.5*Math.exp(-d*25))
 }
 pcm[j]=Math.tanh(pcm[j]+sound*Math.min(1,t,duration-t))
}
writeFileSync('.render/mix.raw',new Uint8Array(pcm.buffer,0,Math.round(duration*hz)*4))
