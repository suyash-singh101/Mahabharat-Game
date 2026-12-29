// Run from the project root. Only the moving surface is shipped. Track a
// marker while it is airborne and keep a one-sample margin at each end so
// interpolation through the water table has no temporal gaps.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,openSync,closeSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const root='work/akash/'
mkdirSync(root,{recursive:true})
const binary=root+'splash'
execFileSync('clang++',['-O3','-ffast-math','-std=c++17','akasha/splash.cpp','-o',binary])
const output=[]
function take(name,settings){
 const path=root+name
 const file=openSync(path+'.raw','w'),log=openSync(path+'.log','w')
 try{execFileSync(binary,settings.map(String),{stdio:['ignore',file,log]})}
 finally{closeSync(file);closeSync(log)}
 const stream=readFileSync(path+'.raw')
 const n=stream.readUInt32LE(),stride=n*6+4
 const view=Array.from({length:settings[4]},(_,j)=>new Int16Array(stream.buffer,stream.byteOffset+4+stride*j,n*3))
 const tracks=[],counts=new Uint32Array(view.length-1)
 for(let i=0;i<3*n;i+=3){
   let start=-1
   const high=f=>f<view.length&&view[f][i+2]>17
   for(let j=0;j<view.length;j++){
     if(j+1<view.length&&(high(j)||high(j+1))&&view[j+1][i+2]>-28000){
       if(start<0)start=j
     }else if(start>=0){
       tracks.push([start,j,i])
       for(let t=start;t<j;t++)counts[t]++
       start=-1
     }
   }
 }
 const bytes=Buffer.alloc(8+4*counts.length+8*tracks.length+3*counts.reduce((a,b)=>a+b,0))
 let at=0
 at=bytes.writeUInt32LE(counts.length,at)
 at=bytes.writeUInt32LE(tracks.length,at)
 for(const c of counts)at=bytes.writeUInt32LE(c,at)
 const position=[0,0,0]
 for(const [a,b,i] of tracks){
   at=bytes.writeUInt8(a,at)
   at=bytes.writeUInt8(b,at)
   for(let k=0;k<3;k++)at=bytes.writeInt16LE(position[k]=view[a][i+k],at)
   for(let j=a+1;j<=b;j++)for(let k=0;k<3;k++){
     // Encode increments against the decoded position, bounding the error
     // independently of a marker's lifetime. One unit is 0.366 mm.
     const d=Math.round((view[j][i+k]-position[k])/12)
     if(Math.abs(d)>127)throw Error('Excessive velocity in '+name+' marker '+i+' frame '+j+' delta '+d)
     position[k]+=d*12
     at=bytes.writeInt8(d,at)
   }
 }
 console.log(name,tracks.length,'tracks',Math.max(...counts),'peak',at,'bytes')
 if(at!==bytes.length)throw Error('Track length mismatch')
 output.push(bytes)
}
take('stride',[1.16,.43,0,.937,58,.644,.144,.28])
take('retreat',[1.31,-.36,0,.92,58,.874,-.13,.53])
take('weight',[1.024,.17,1,.889,62,.58,-.038,.174])
const cache=gzipSync(Buffer.concat(output),{level:9})
writeFileSync('assets/Akasha/Rain.bin',cache)
console.log(cache.length,'compressed bytes')
