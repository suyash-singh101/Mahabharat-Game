// Read only the measured height in alpha. The samples in the fragment
// shader have flipY=false and REPEAT, with texel centres at (i+.5)/width.
import {MathUtils} from 'three'
import {yieldTask} from './loading.mjs'
const {smoothstep}=MathUtils

function pixels(image,w,h){
 if(image.data)return image.data
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 const bytes=ctx.getImageData(0,0,w,h).data
 canvas.width=canvas.height=1
 return bytes
}
function heightPlane(image){
 const {width:w,height:h}=image
 const bytes=pixels(image,w,h)
 const data=new Uint8Array(w*h)
 for(let i=0;i<data.length;i++)data[i]=bytes[i*4+3]
 function height(u,v){
  const x=w*(u-Math.floor(u))-.5,y=h*(v-Math.floor(v))-.5
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const m=(i+w)%w,n=(i+1)%w,p=w*((j+h)%h),q=w*((j+1)%h)
  return ((data[p+m]*(1-a)+data[p+n]*a)*(1-b)+(data[q+m]*(1-a)+data[q+n]*a)*b)/255
 }
 return height
}

// Standing water above the packed bed. Shared by ground shading and
// footprint spray, independent of the height field used for grounding.
export const rainLevel=.12
export async function clayBed(soil){
 const clay=heightPlane(soil.mass.image)
 await yieldTask()
 const dust=heightPlane(soil.loam.image)
 await yieldTask()
 function pore(x,z,a,b){
   const u=x/3.7,v=-z/3.7
   const macro=clay(.416*(.8*u+.6*v)+.28,.416*(.8*v-.6*u)+.28)
   const pan=1-smoothstep(Math.abs(macro-.39)+.12*a,.03,.24)
   const fill=.57*(.48-macro)-.36*b-.19*a+.056*pan
   const raw=clay(u*1.24+.038*a,v*1.24+.038*b)
   const top=dust(.542*(.6*u-.8*v)+.32,.542*(.8*u+.6*v)+.78)
   const water=fill+.64*(.38-raw)+.21*(.45-top)-.025
   return [raw,fill,water]
 }
 function form(x,z,a,b,c){
  const span=Math.max(Math.abs(x),Math.abs(z+1.6)*.66)
  if(span>11)return [0,.42]
  const [h,fill,water]=pore(x,z,a,b)
  const mask=(1-smoothstep(span,4.74,11))*(1-smoothstep(water,.105,.29))
  const bump=.0063+.052*(h-.414)+.0054*c+.0025*a-.0081*fill
  // Low areas collect fines. Let windrows dry and rise above the pool,
  // keeping a single continuous horizontal water table in the troughs.
  return [Math.max(-.004,bump)*mask,h]
 }
 return {form,pore}
}

// Upper bounds for the four corners of every triangle under a 12.5 cm
// square. The grid axes stay fixed, so only the maxima expire when a
// wheel or a sole changes the height. Clip to the same endpoints as the
// exact sampler and use the actual Float32 positions, including at seams.
export function contactCeiling(p,width){
 const data=p.array,side=256,offset=side/2
 function edges(n,step,base){
   const cells=new Uint32Array(side+1)
   for(let i=0,j=0;i<=side;i++){
     const edge=(i-offset)/8
     while(j<n-2&&data[(j+1)*step+base]<=edge)j++
     cells[i]=j
   }
   return cells
 }
 const xs=edges(width,3,0),zs=edges(p.count/width,width*3,2)
 const tiles=new Float32Array(side*side),stamp=new Uint32Array(side*side)
 function highest(key,x,z,version){
   const left=xs[x],right=xs[x+1]+1,end=zs[z+1]+1
   let y=-Infinity
   for(let j=zs[z];j<=end;j++){
     const row=j*width
     for(let i=left;i<=right;i++)y=Math.max(y,data[(row+i)*3+1])
   }
   stamp[key]=version
   tiles[key]=y
   return y
 }
 return (u,v,version)=>{
   const x=Math.floor(u*8)+offset,z=Math.floor(v*8)+offset
   if(x<0||x>=side||z<0||z>=side)return Infinity
   const key=x+z*side
   // A small positive margin protects the final barycentric rounding.
   return (stamp[key]===version&&version?tiles[key]:highest(key,x,z,version))+.000001
 }
}

// The renderer triangulates each cell across its A–D diagonal. The same
// barycentric lookup seats foliage, clasts, the combat rig and particles.
export function surfaceHeight(p,width){
 const rows=p.count/width
 const x=p.array
 const maxA=width-2,maxB=rows-2
 const rowStride=3*width
 // A falling soldier tests thousands of points against the same uneven
 // grid. Only y ever changes. Index each fixed axis by a uniform bin and
 // correct against the original float boundaries before interpolating.
 function cells(n,step,offset){
   const start=x[offset],span=x[(n-1)*step+offset]-start
   let pitch=span
   for(let i=1;i<n;i++){
     const at=offset+i*step
     pitch=Math.min(pitch,x[at]-x[at-step])
   }
   const bins=Math.min(65536,Math.ceil(span/pitch))
   const base=new Uint32Array(bins),scale=bins/span
   for(let i=0,k=0;i<bins;i++){
     const left=start+i/scale
     while(k<n-2&&x[(k+1)*step+offset]<=left)k++
     base[i]=k
   }
   return {start,scale,base}
 }
 const cols=cells(width,3,0),lines=cells(rows,rowStride,2)
 return (u,v)=>{
  const i=(u-cols.start)*cols.scale,j=(v-lines.start)*lines.scale
  let a=i<0?0:i>=cols.base.length?maxA:cols.base[i|0]
  let b=j<0?0:j>=lines.base.length?maxB:lines.base[j|0]
  while(a<maxA&&u>=x[3*a+3])a++
  while(b<maxB&&v>=x[(b+1)*rowStride+2])b++
  while(a>0&&u<x[3*a])a--
  while(b>0&&v<x[b*rowStride+2])b--
  const s=3*(a+width*b),t=s+rowStride
  let f=(u-x[s])/(x[s+3]-x[s])
  if(f<0)f=0;else if(f>1)f=1
  let g=(v-x[s+2])/(x[t+2]-x[s+2])
  if(g<0)g=0;else if(g>1)g=1
  return x[s+1]*(1-(f>g?f:g))+x[t+4]*(f<g?f:g)+x[f>g?s+4:t+1]*(f>g?f-g:g-f)
 }
}
