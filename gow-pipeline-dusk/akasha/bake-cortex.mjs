// CC0 scanned surfaces, see rendering-credits.md. Use an undistorted
// 1:2 section for triplanar projection and blend rougher scars into it.
// R,G = tangent slope. B = luma with cavity. A = weathered patches.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const dir=process.env.BARK||'../.render/akash-fig'
const n=1536
const sat=x=>Math.min(1,Math.max(0,x))
const code=x=>Math.round(255*sat(x))
function load(src,width,height){
 const result={}
 for(const k of ['Diffuse','arm','nor_gl','Displacement']){
  const data=execFileSync('magick',[dir+'/'+src+'-'+k+'.jpg','-set','colorspace','sRGB','-resize',width+'x'+height+'!','-depth','8','rgb:-'],{maxBuffer:width*height*3+4096})
  if(data.length!==3*width*height)throw Error('Bad texture '+k)
  result[k]=data
 }
 return result
}
const fig=load('chinese_hackberry_bark',n,n*2),scar=load('bark_bluegum',n,n)
const rgba=Buffer.alloc(4*n*n*2)
for(let i=0;i<n*n*2;i++){
 const p=i*3,q=3*(i%(n*n))
 const light=fig.Diffuse[p+1]/255
 const edge=fig.Displacement[p]/255
 const cut=scar.Displacement[q]/255
 const erosion=sat(2.57*(.406-edge)+.74*(.56-cut)+.55-light)
 const amount=.104+.786*erosion*erosion
 const luminance=(light*(1.-amount)+scar.Diffuse[q+1]/255*amount)
 const occlusion=fig.arm[p]/255*(1-amount)+scar.arm[q]/255*amount
 const skin=sat((.62+1.42*(light-.31)+.62*(edge-.34))*(.83+.12*cut)-.56*amount)
 for(let j=0;j<2;j++){
  const a=fig.nor_gl[p+j]/255-.5,b=scar.nor_gl[q+j]/255-.5
  rgba[i*4+j]=code(.5+a*1.387*(1.-amount)+b*amount*.836)
 }
 rgba[i*4+2]=code(luminance*1.23*(.37+.63*occlusion))
 rgba[i*4+3]=code(skin)
}
execFileSync('magick',['-size',n+'x'+(2*n),'-depth','8','rgba:-','-strip','-define','png:color-type=6','assets/Akasha/Cortex.png'],{input:rgba})
