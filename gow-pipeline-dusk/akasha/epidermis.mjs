// Run from project root. Keep only expression deltas, with no facial
// pigmentation or rest normals from the wrinkle study. Use the game's own
// painted albedo, bind shape, tilak, joint motion and all eleven morphs.
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const library=resolve(process.env.ATMOS_LIBRARY||'../GoWR_Extracted_Assets')
const output=fileURLToPath(new URL('../assets/Akasha/',import.meta.url))
const combat='Tier2_Combat_And_Battlefield/'
const grain=combat+'11_Einherjar_Soldier_Models/textures/png/'
const detail=combat+'13_Skeletons_And_Skin_Weights/rigged_models_glb/textures/'
const expression='Tier4_Presentation_And_Polish/29_WebGL_Optimized_Variants/textures_1k_png/TX_atreus00_wrinklemap_normal_'
const read=(key,w)=>{
 const b=execFileSync('magick',[resolve(library,key+'.png'),'-set','colorspace','sRGB','-depth','8','rgb:-'],{maxBuffer:w*w*3+4096})
 if(b.length!==w*w*3)throw Error(key+' has unexpected size')
 return b
}
const write=(name,b,w)=>execFileSync('magick',['-size',w+'x'+w,'-depth','8','rgba:-','-strip',
  '-define','png:color-type=6',output+name+'.png'],{input:b})
const byte=x=>Math.min(254,Math.max(1,Math.round(x)))
function expressions(){
 const [frown,still,jaw]=['1_1E0756191A880FB6','2_3EF6897E10F71A18','3_51DD773664BBD57B'].map(k=>read(expression+k,1024))
 const fold=Buffer.alloc(4*1024**2)
 for(let i=0,j=0;j<frown.length;i+=4,j+=3){
   // Positive y is downwards on this UV sheet.
   fold[i]=byte(128+2.47*(frown[j]-still[j]))
   fold[i+1]=byte(128+2.47*(frown[j+1]-still[j+1]))
   fold[i+2]=byte(128+2.47*(jaw[j]-still[j]))
   fold[i+3]=byte(128+2.47*(jaw[j+1]-still[j+1]))
 }
 write('Folds',fold,1024)
}

function layer(key,n){
 const src=read(key,n)
 const center=[0,0]
 for(let i=0;i<src.length;i+=3){center[0]+=src[i];center[1]+=src[i+1]}
 center[0]/=n*n;center[1]/=n*n
 return (u,v,c)=>{
   u=u*n+8192;v=v*n+8192
   const i=(u|0)&(n-1),j=(v|0)&(n-1)
   const a=u-(u|0),b=v-(v|0),s=(i+1)&(n-1),t=(j+1)&(n-1)
   const x=src[3*(j*n+i)+c]*(1-a)+src[3*(j*n+s)+c]*a
   const y=src[3*(t*n+i)+c]*(1-a)+src[3*(t*n+s)+c]*a
   return (x*(1-b)+y*b-center[c])/127.5
 }
}
let state=1713
const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296
function field(n){
 const a=Float64Array.from({length:n*n},()=>2*rand()-1)
 return (u,v)=>{
   u=u*n+4096;v=v*n+4096
   const i=(u|0)&(n-1),j=(v|0)&(n-1)
   let p=u-(u|0),q=v-(v|0)
   const r=(i+1)&(n-1),s=(j+1)&(n-1)
   p*=p*(3-2*p);q*=q*(3-2*q)
   return (a[j*n+i]*(1-p)+a[j*n+r]*p)*(1-q)+(a[s*n+i]*(1-p)+a[s*n+r]*p)*q
 }
}

function surface(){
 const n=1536,output=Buffer.alloc(n*n*4)
 const pores=layer(grain+'TX_skin02_0E9681D29A66ACEA',256)
 const creases=layer(grain+'TX_skin04_v02_7ED4E57E84ABCD49',512)
 const ripple=layer(detail+'TX_kratos_porealpha_n_89AF981537053EAC',256)
 const [wide,round,cell,small,cap,grainNoise]=[4,9,23,56,131,382].map(field)
 // RG tangent slope on 72mm of skin. B folds and local pigment,
 // A combines the oil field and vignetting inside the pores.
 for(let j=0,i=0;j<n;j++)for(let k=0;k<n;k++,i+=4){
   const u=(k+.5)/n,v=(j+.5)/n
   const a=wide(u,v),b=round(v,u),c=cell(u,v),d=small(v,u)
   const x=u+.013*a+.0042*c+.002*d,y=v+.018*b+.0041*cell(v,u)
   const e=cap(x,y),f=grainNoise(y,x)
   const px=pores(5*x+y,5*y-x,0),py=pores(5*x+y,5*y-x,1)
   const amount=.47+.14*c+.13*e
   const dx=px*amount+.61*creases(x*2+y,y*2-x,0)+.81*ripple(x*4,y*4,0)
   const dy=py*amount+.61*creases(x*2+y,y*2-x,1)+.81*ripple(x*4,y*4,1)
   const pigment=.33*a+.38*b+.48*c+.58*d+.36*e+.22*f
   const oil=.274*wide(v,u)+.35*round(x,y)+.39*cell(v,u)+.32*d+.38*f+.31*e
   output[i]=byte(128+dx*144)
   output[i+1]=byte(128+dy*144)
   output[i+2]=byte(132+61*pigment-32*(px*px+py*py))
   output[i+3]=byte(134+72*oil-71*(dx*dx+dy*dy))
 }
 write('Dermis',output,n)
}
expressions()
surface()
