// Match timestamps, lens and world-space eye/target before composing any review output.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const poses=side=>JSON.parse(readFileSync('work/'+side+'/frames.json','utf8'))
const left=poses('Before'),right=poses('After')
const scenes={Riverbed:'First parry',Right:'Burning cart',Ground:'Footwork',Valley:'Sunlit avenue',Left:'Spear line',Elephant:'Elephant charge',Tree:'Outer grove',Wide:'Battle lines',Rearline:'Embers',Captain:'Armour and hair',Rear:'Arrow flight',Opposed:'Reverse light',Sun:'Eastern flank',Plain:'Field',Flanks:'Overhead',Hills:'Ridges',Marsh:'Low angle',Cut:'Counter',Ranks:'Guard',Close:'Pikes'}
const frames=[]
assert.equal(Object.keys(left).length,20)
assert.equal(Object.keys(right).length,20)
for(const [key,label] of Object.entries(scenes)){
 const a=left[key],b=right[key]
 assert.deepEqual(a.camera,b.camera)
 assert.equal(a.t,b.t)
 for(const f of [a,b]){assert.equal(f.stats.width,1920);assert.equal(f.stats.height,1080);assert.equal(f.stats.mode,a.stats.mode);assert.equal(f.stats.frameIndex,a.stats.frameIndex)}
 frames.push({key,label,t:a.t,camera:a.camera})
}
const html=readFileSync('review-template.html','utf8').replace('/*MATCHED*/[]',JSON.stringify(frames))
writeFileSync('captures/Compare.html',html)
console.log(frames.length,'matched pairs')
const w=1120,h=630,margin=14,gap=9,title=79
const rows=['Riverbed','Right','Ground']
const board=createCanvas(w*2+margin*2+gap,title+rows.length*h+(rows.length-1)*gap+margin)
const p=board.getContext('2d')
p.imageSmoothingQuality='high'
p.fillStyle='#131315';p.fillRect(0,0,board.width,board.height)
function tracking(ctx,s,x,y,step){for(const c of s){ctx.fillText(c,x,y);x+=ctx.measureText(c).width+step}return x}
for(let k=0;k<2;k++){
 const x=margin+k*(w+gap),side=k?'After':'Before'
 p.fillStyle=k?'#ffd08e':'#cec4b9'
 p.font='600 27px "Avenir Next", sans-serif'
 tracking(p,side.toUpperCase(),x+13,49,4)
 p.fillStyle='#b5aea4'
 p.textAlign='right';p.font='400 27px "Baskerville", Georgia, serif'
 p.fillText(k?'Kurukshetra at dusk':'Original battlefield',x+w-14,49)
 p.textAlign='left'
 for(const [i,key] of rows.entries()){
  const frame=await loadImage('work/'+side+'/'+key+'.jpg')
  p.drawImage(frame,x,title+i*(gap+h),w,h)
 }
}
writeFileSync('captures/Comparison.jpg',board.toBuffer('image/jpeg',95))

