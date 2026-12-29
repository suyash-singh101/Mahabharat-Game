// Run from the project root. The input is procedural, no scans required.
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const exe='work/akash/squall'
mkdirSync('work/akash',{recursive:true})
execFileSync(process.env.CXX??'clang++',['-std=c++17','-O3','-ffast-math','-Wall','akasha/squall.cpp','-o',exe])
const data=execFileSync(exe,[],{maxBuffer:192<<20})
const shape=new Uint32Array(data.buffer,data.byteOffset,4)
const [w,h,d]=shape
if(data.byteLength!==16+w*h*d*4)throw Error('Incomplete optical cache')
// Quantization after the irradiance integral, before spatial interpolation.
// Store each row as four delta planes to preserve the long runs of air.
const bytes=Buffer.alloc(data.length)
data.copy(bytes,0,0,16)
const plane=w*h*d
for(let channel=0;channel<4;channel++){
 let last=0
 for(let i=0;i<plane;i++){
   const v=data[16+i*4+channel]
   const q=channel===0||channel===3?v:Math.round(v*.25)
   bytes[16+plane*channel+i]=q-last
   last=q
 }
}
const out=gzipSync(bytes,{level:8})
writeFileSync('assets/Akasha/Squall.bin',out)
console.log(w,h,d,'voxels •',out.byteLength,'bytes')
