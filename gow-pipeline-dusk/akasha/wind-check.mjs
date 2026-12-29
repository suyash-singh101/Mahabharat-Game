import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {cutSilk,cuts,vertices as n} from './silk-cut.mjs'
import {restoreSilk} from './flying-silk.mjs'
import * as T from 'three'
const {abs,min,max,hypot,sqrt}=Math
const [motion,normal]=restoreSilk(gunzipSync(readFileSync(new URL('../assets/Akasha/Vayu.bin',import.meta.url))))
const p=Float32Array.from(motion.image.data,T.DataUtils.fromHalfFloat),m=normal.image.data
assert.equal(n,motion.image.width)
assert(n<=8192)
assert(p.every(Number.isFinite))
for(let id=0;id<cuts.length;id++){
 const near=cutSilk(id).attributes,low=cutSilk(id,true).attributes
 const span=near.aLoom.array,k=span[0]
 assert(low.aLoom.array.every(r=>span[r-k]===r))
 for(let i=0;i<low.aLoom.count;i++){
  const u=low.aLoom.getX(i)-k
  for(const prop of ['position','uv','gowSurface']){
   for(let c=0;c<low[prop].itemSize;c++)assert.equal(low[prop].getComponent(i,c),near[prop].getComponent(u,c))
  }
 }
}
const frames=motion.image.height
let rms=0,speed=0,series=0,links=0,number=0,worst=0,seam=0,nearest=1
const distance=(a,i,j)=>hypot(a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2])
for(let f=0;f<frames;f++){
 let motion=0
 for(const {id,nx,ny,strip,offset,rest} of cuts.flat()){
  const stride=nx+1
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
   const tick=y*stride+x
   const i=4*(f*n+tick+offset),j=(i+4*n)%p.length
   if(x===0)assert(distance(p,i,j)<.00001)
   const v=distance(p,i,j)*36
   speed=max(speed,v);motion+=v*v
   nearest=min(nearest,hypot(m[i]-128,m[i+1]-128,m[i+2]-128)/127)
   if(strip)continue
   function error(k){
    const d=distance(p,i,i-4*k)/distance(rest,3*tick,3*(tick-k))-1
    worst=max(worst,abs(d));rms+=d*d;links++
   }
   if(x)error(1)
   if(y)error(stride)
  }
 }
 series+=motion;number+=n
 if(f===frames-1)seam=sqrt(motion/n)
}
rms=sqrt(rms/links)
const normalSpeed=sqrt(series/number)
console.log({number,links,nearest,rms,worst,speed,normalSpeed,seam})
assert(nearest>.988&&rms<.009&&worst<.17)
assert(speed<18&&seam<normalSpeed*1.44&&seam>normalSpeed*.38)
