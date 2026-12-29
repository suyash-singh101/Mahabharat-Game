// Scene-linear data packing. See ../rendering.md for the CC0 source list.
// Usage from project root: node gow-pipeline-dusk/akasha/pack.mjs
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {FloatType} from 'three'
import {mkdirSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const output=fileURLToPath(new URL('../assets/Akasha/',import.meta.url))
const cache=resolve(process.env.CACHE||'.render')
mkdirSync(output,{recursive:true})
const U=(x)=>Math.min(255,Math.max(0,Math.round(x)))
function write(name,w,h,channels,pixels){
  execFileSync('magick',['-size',w+'x'+h,'-depth','8',channels+':-','-strip','-define','png:compression-level=8',
      '-define','png:color-type='+(channels==='rgb'?2:6),output+name+'.png'],{input:pixels})
}
function atmosphere(){
  const src=readFileSync(cache+'/akash-sky/cedar8.hdr')
  const {width:w,height:h,data}=new HDRLoader().setDataType(FloatType).parse(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength))
  if(w!==8192||h!==4096)throw new Error('Use the 8k HDR panorama')
  // Keep a single winding in longitude and sample only above the skyline.
  // The measured solar azimuth is moved to the central meridian. Direct
  // sunlight and its narrow halo are evaluated separately at runtime.
  const W=6144,H=1536,tex=Buffer.alloc(W*H*3)
  const xSun=4913.5
  for(let j=0;j<H;j++){
    const angle=(H-j-.5)/H*90
    for(let i=0;i<W;i++){
      const phi=((i+.5)/W-.5)
      const alt=Math.max(angle,Math.min(1,Math.abs(phi)*10)**2*6.8+3.1)
      const y=h*(.5-alt/180)-.5,x=(phi*w+xSun+w)%w
      const y0=Math.max(0,Math.floor(y)),x0=Math.floor(x)
      const a=4*(y0*w+x0),b=4*(y0*w+(x0+1)%w)
      const dx=x-x0,dy=Math.max(0,y-y0)
      for(let k=0;k<3;k++){
        const l=(1-dx)*data[a+k]+dx*data[b+k]
        const m=(1-dx)*data[a+4*w+k]+dx*data[b+4*w+k]
        const radiance=l+(m-l)*dy
        // 10 stops in 8 bits, with sub-texel dither to preserve gradients.
        const noise=((Math.imul((j*W+i)^0x748a281,0x9e3779b1)>>>16)&65535)/65536-.5
        tex[(j*W+i)*3+k]=U((Math.log2(Math.max(1/32,radiance))+5)*25.5+.8*noise)
      }
    }
  }
  write('Monsoon',W,H,'rgb',tex)
}
function alluvium(){
  const W=2048,side=W+'x'+W
  const channel=tag=>execFileSync('magick',[cache+'/akash-soil/dry_mud_field_001_'+tag+'_4k.jpg',
    '-filter','Lanczos','-resize',side,'-flip','-depth','8','rgb:-'],{maxBuffer:W*W*3+1024})
  const [c,h,n,m]=['diff','disp','nor_gl','arm'].map(channel)
  const soil=Buffer.alloc(W*W*4), grain=Buffer.alloc(W*W*4)
  for(let i=0,j=0;i<c.length;i+=3,j+=4){
    soil[j]=c[i];soil[j+1]=c[i+1];soil[j+2]=c[i+2];soil[j+3]=h[i]
    grain[j]=n[i];grain[j+1]=n[i+1];grain[j+2]=m[i+1];grain[j+3]=m[i]
  }
  write('Loess',W,W,'rgba',soil)
  write('Loess-NRA',W,W,'rgba',grain)
}
if(!process.env.SOIL_ONLY)atmosphere()
if(!process.env.SKY_ONLY)alluvium()
