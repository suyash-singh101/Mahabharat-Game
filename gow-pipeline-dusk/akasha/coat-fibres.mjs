// The existing white horse swatch in charge-ultra is continuous fur,
// independent of the unfinished colour and metal maps in the horse GLBs.
// Pack two slopes, root shade and fibre height into one linear texture.
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const w=1024,data=Buffer.alloc(w*w*4)
const read=async key=>{
 const img=await loadImage(readFileSync('../public/charge-ultra/tex/horse_'+key+'.png'))
 const ctx=createCanvas(w,w).getContext('2d')
 ctx.drawImage(img,0,0)
 return ctx.getImageData(0,0,w,w).data
}
const [n,c,h]=await Promise.all(['normal','albedo','height'].map(read))
for(let i=0;i<data.length;i+=4){
 data[i]=n[i]
 data[i+1]=n[i+1]
 data[i+2]=Math.max(0,Math.min(255,128+2*(c[i+1]-202)))
 data[i+3]=h[i]
}
execFileSync('magick',['-size',w+'x'+w,'-depth','8','rgba:-','-strip','-define','png:color-type=6','assets/Akasha/Pile.png'],{input:data})
