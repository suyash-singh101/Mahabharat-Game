// A moving divider between two native, synchronized 60 Hz captures.
// Both films use the same lens program, 990 ticks and local effects track.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const inputs=['sources/combat/First-Ring.mp4','captures/First-Ring.mp4']
for(const movie of inputs){
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',movie]))
 const stream=info.streams.find(v=>v.codec_type==='video')
 assert.deepEqual([stream.width,stream.height,stream.nb_frames,stream.avg_frame_rate],[1920,1080,'990','60/1'])
}
for(const [i,name] of ['BEFORE','AFTER'].entries()){
 const label=createCanvas(188,56),p=label.getContext('2d')
 p.fillStyle='#1c1611cc';p.fillRect(0,0,188,56)
 p.font='600 25px "Avenir Next", sans-serif'
 p.fillStyle=i?'#ffd693':'#fff3e3'
 const widths=[...name].map(c=>p.measureText(c).width)
 let x=(188-widths.reduce((a,b)=>a+b)-4*(name.length-1))/2
 for(const [j,c] of [...name].entries()){p.fillText(c,x,37);x+=widths[j]+4}
 writeFileSync('work/'+name+'.png',label.toBuffer('image/png'))
}
const mask=Buffer.alloc(990*1920),line=Buffer.alloc(990*1920*4)
const moves=[[.63,1],[2.16,0],[3.42,0],[4.67,1],[5.64,1],[6.4,.5],[7.15,.5],[8.10,0],[9.78,0],[11.17,1],[11.93,1],[13.5,0],[16.5,0]]
for(let i=0;i<990;i++){
 const t=i/60,j=moves.findIndex(([b])=>b>=t),[end,y]=moves[j],[start,x]=moves[j-1]||[0,1],u=(t-start)/(end-start)
 const split=Math.round((x+(y-x)*u*u*(3-2*u))*960)*2
 mask.fill(255,1920*i+split,1920*(i+1))
 if(split>=2&&split<1920)for(let x=split-2;x<split+2;x++)line.writeUInt32BE(0xffe0abd9,(1920*i+x)*4)
}
writeFileSync('work/mask.gray',mask)
writeFileSync('work/divider.rgba',line)
const scan=(file,fmt)=>['-f','rawvideo','-pixel_format',fmt,'-video_size','1920x1','-framerate','60','-i','work/'+file]
const filter=['[0:v][2:v]overlay=x=42:y=38[old]','[1:v][3:v]overlay=x=1690:y=38[new]',
 '[4:v]scale=1920:1080:flags=neighbor,format=gray[mask]',
 '[5:v]scale=1920:1080:flags=neighbor,format=rgba[rule]',
 '[new][mask]alphamerge[newAlpha]','[old][newAlpha]overlay=shortest=1[mix]','[mix][rule]overlay=shortest=1,format=yuv420p[film]'].join(';')
execFileSync('ffmpeg',['-loglevel','error','-y',...inputs.flatMap(s=>['-i',s]),'-i','work/BEFORE.png','-i','work/AFTER.png',...scan('mask.gray','gray'),...scan('divider.rgba','rgba'),
 '-filter_complex',filter,'-map','[film]','-map','1:a:0','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','fast','-threads','7','-crf','15','-c:a','copy','-movflags','+faststart','captures/Before-After.mp4'],{stdio:'inherit'})

