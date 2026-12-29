import {execFileSync} from 'node:child_process'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {cuts,vertices} from './silk-cut.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const out=process.env.OUT||'work/akash/flag-bake'
const exe='work/akash/vayu'
const frames=180,rate=36,n=vertices
const packs=cuts.flat()
const i32=(...values)=>Buffer.from(Int32Array.from(values).buffer)
const f32=values=>Buffer.from(Float32Array.from(values).buffer)
mkdirSync('work/akash',{recursive:true})
if(!process.env.REUSE){
 execFileSync(process.env.CXX??'clang++',['-std=c++17','-O3','-ffast-math','-Wall','akasha/vayu.cpp','-o',exe])
 const input=Buffer.concat([i32(packs.length,frames,rate,n),...packs.flatMap(p=>[i32(p.id,p.nx,p.ny,p.strip,p.offset),f32(p.rest)])])
 const raw=execFileSync(exe,[],{input,maxBuffer:100<<20})
 writeFileSync(out+'.raw',raw)
}
const bytes=readFileSync(out+'.raw')
if(bytes.length!==12*n*frames)throw Error("Invalid frame series")
const data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
let score=[]
const {min,max,hypot,sqrt,abs,round}=Math
for(const p of packs){
 const {id,nx,ny,strip,offset:k,rest}=p,stride=nx+1
 const at=(f,i,j)=>(f*n+k+j*stride+i)*3
 const length=(v,a,b)=>hypot(v[a]-v[b],v[a+1]-v[b+1],v[a+2]-v[b+2])
 let count=0,stretch=0,sum=0,speed=0,hi=-Infinity,lo=Infinity,sag=0,xspan=0
 function edge(frame,i,j,d,e){
  const a=at(frame,i,j),b=at(frame,d,e),t=3*k+n*frame*3
  const r=length(data,a,b)/length(rest,a-t,b-t)-1
  stretch=max(stretch,abs(r));sum+=r*r;count++
 }
 for(let f=0;f<frames;f++){
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    if(i>0)edge(f,i,j,i-1,j)
    if(j>0)edge(f,i,j,i,j-1)
    const a=at(f,i,j)
    const dx=rate*length(data,a,at((f+frames-1)%frames,i,j))
    const dy=rate*length(data,a,at((f+1)%frames,i,j))
    speed=max(dx,dy,speed)
    if(i===nx){
     sag+=rest[3*(i+j*stride)+1]-data[a+1]
     xspan+=data[a]/rest[3*(i+j*stride)]
     lo=min(lo,data[a+2]);hi=max(hi,data[a+2])
    }
   }
 }
 sag/=(ny+1)*frames;xspan/=(ny+1)*frames
 const values={id,strip,sag,xspan,lo,hi,stretch,rms:sqrt(sum/count),speed}
 score.push(values)
 if(!strip||process.env.VERBOSE)console.log(id+'-'+strip,...Object.values(values).slice(2).map(x=>x.toFixed(3)))
}
writeFileSync(out+'.json',JSON.stringify(score,null,1))

// Predict the frame difference along each row. Keep signed eighths
// of a millimetre for the extremities. Lighting channels are regenerated
// from the restored triangles, they do not require a second archive.
const half=3*n*frames,bytesOut=Buffer.alloc(2*half),history=new Int16Array(n*3)
for(let f=0;f<frames;f++){
 const offset=f*3*n
 for(let c=0;c<3;c++){
  let left=0
  for(let i=0;i<n;i++){
   const j=i*3+c
   const k=offset+j
   const value=round(data[k]*8192)
   if(!Number.isFinite(value)||abs(value)>32766)throw Error('Range of motion exceeded')
   const d=value-history[j],u=d-left
   if(abs(u)>32767)throw Error('Delta outside range')
   const code=u<0?(-u*2)-1:u*2
   bytesOut[k]=code&255;bytesOut[k+half]=(code>>8)&255
   history[j]=value;left=d
  }
 }
}
const zipped=gzipSync(bytesOut,{level:8})
const path=process.env.OUT?out+'.bin':'assets/Akasha/Vayu.bin'
writeFileSync(path,zipped)
console.log(n,frames,zipped.length,path)
