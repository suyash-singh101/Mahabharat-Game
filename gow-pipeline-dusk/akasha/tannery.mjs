// Two scales of grain on a single continuously tiled 21 cm patch.
// RG slopes in texture space, B pigment and A wear/crazing.
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(process.env.HIDE_ROOT||'../GoWR_Extracted_Assets/Tier2_Combat_And_Battlefield/11_Einherjar_Soldier_Models')
const size=1536
function map(key,w){
 const a=execFileSync('magick',[resolve(root,key+'.png'),'-set','colorspace','sRGB','-depth','8','rgb:-'])
 if(a.length!==3*w*w)throw Error('Check leather texture dimensions')
 return (x,y,k)=>{
  const X=(x*w/size-.5)%w+w,Y=(y*w/size-.5)%w+w
  const u=X-Math.floor(X),v=Y-Math.floor(Y)
  const i=(X|0)%w,j=(Y|0)%w,r=(i+1)%w,t=(j+1)%w
  return ((a[3*(j*w+i)+k]*(1-u)+a[3*(j*w+r)+k]*u)*(1-v)+
    (a[3*(t*w+i)+k]*(1-u)+a[3*(t*w+r)+k]*u)*v)/255
 }
}
const n=map('textures/png/TX_leather04_n_2492DDA4E88EC178',256)
const d=map('textures/png/TX_leather04_d_52004A01CC725034',256)
const a=map('textures/png/TX_leather04_ao_0EAC78D0BE413501',256)
const m=map('Einherjar_Female_Warriors/fbx/textures/TX_leather01_gen_0n_28F5FE627512B5E7',512)
const out=Buffer.alloc(size*size*4)
const byte=x=>Math.max(0,Math.min(255,Math.round(255*x)))
for(let y=.5;y<size;y++)for(let x=.5;x<size;x++){
 const i=4*((x|0)+(y|0)*size)
 const u=x*3+91,v=y*3+42
 const X=m(u,v,0)-.497,Y=m(u,v,1)-.511
 const ax=n(x,y,0)-.4978,ay=n(x,y,1)-.501
 const ox=Math.sin(x*Math.PI*2/size),oy=Math.cos(y*Math.PI*2/size)
 const wear=d(x,y,0)-.315
 const general=d(3*x-y,3*y+x,1)-.314
 const crease=1-a(x,y,0),cut=1-a(3*x-y,3*y+x,0)
 out[i]=byte(.5-1.15*ax-.93*X)
 out[i+1]=byte(.5+1.15*ay+.93*Y)
 out[i+2]=byte(.531+.89*wear+.46*general-.14*crease+.094*ox*oy)
 out[i+3]=byte(.533+.42*general-.29*crease-.30*cut+1.51*(m(u,v,2)-.947))
}
execFileSync('magick',['-size',size+'x'+size,'-depth','8','rgba:-','-strip','-define','png:color-type=6',
 fileURLToPath(new URL('../assets/Akasha/Hide.png',import.meta.url))],{input:out})
