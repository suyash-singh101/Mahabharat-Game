// Read only the measured height in alpha. The samples in the fragment
// shader have flipY=false and REPEAT, with texel centres at (i+.5)/width.
import {MathUtils} from 'three'
const {smoothstep}=MathUtils

function heightPlane(image){
 const {width:w,height:h}=image
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 const bytes=ctx.getImageData(0,0,w,h).data
 const data=new Uint8Array(w*h)
 for(let i=0;i<data.length;i++)data[i]=bytes[i*4+3]
 canvas.width=canvas.height=1
 function height(u,v){
  const x=w*(u-Math.floor(u))-.5,y=h*(v-Math.floor(v))-.5
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const m=(i+w)%w,n=(i+1)%w,p=w*((j+h)%h),q=w*((j+1)%h)
  return ((data[p+m]*(1-a)+data[p+n]*a)*(1-b)+(data[q+m]*(1-a)+data[q+n]*a)*b)/255
 }
 return height
}

export function clayBed(soil){
 const clay=heightPlane(soil.mass.image)
 const dust=heightPlane(soil.loam.image)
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

// The renderer triangulates each cell across its A–D diagonal. The same
// barycentric lookup seats foliage, clasts, the combat rig and particles.
export function surfaceHeight(p,width){
 const rows=p.count/width
 const x=p.array
 const maxA=width-2,maxB=rows-2
 const rowStride=3*width
 function lower(value,n,step,offset){
   let i=0,j=n-1
   while(j-i>1){
    const k=(i+j)>>1
    if(value<x[step*k+offset])j=k
    else i=k
   }
   return i
 }
 let lastA=0,lastB=0
 return (u,v)=>{
  let a=lastA
  const ax=a*3
  if(!(u>=x[ax]&&u<x[ax+3])){
    if(a<maxA&&u>=x[ax+3]&&u<x[ax+6])a++
    else if(a>0&&u>=x[ax-3]&&u<x[ax])a--
    else a=lower(u,width,3,0)
    lastA=a
  }
  let b=lastB
  const bz=b*rowStride+2
  if(!(v>=x[bz]&&v<x[bz+rowStride])){
    if(b<maxB&&v>=x[bz+rowStride]&&v<x[bz+2*rowStride])b++
    else if(b>0&&v>=x[bz-rowStride]&&v<x[bz])b--
    else b=lower(v,rows,rowStride,2)
    lastB=b
  }
  const s=3*(a+width*b),t=s+rowStride
  let f=(u-x[s])/(x[s+3]-x[s])
  if(f<0)f=0;else if(f>1)f=1
  let g=(v-x[s+2])/(x[t+2]-x[s+2])
  if(g<0)g=0;else if(g>1)g=1
  return x[s+1]*(1-(f>g?f:g))+x[t+4]*(f<g?f:g)+x[f>g?s+4:t+1]*(f>g?f-g:g-f)
 }
}
