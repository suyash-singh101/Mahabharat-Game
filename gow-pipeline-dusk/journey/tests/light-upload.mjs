// Reconstruct both alternating GPU textures from the actual upload boxes.
// Compare every cell to a full update, including borders and empty frames.
import assert from 'node:assert/strict'
import {lightWriter,lightLevels} from '../../akasha/light-upload.mjs'
const size=66*34*100,byte=(x,y,z)=>x+66*(y+34*z)
const field=new Uint8Array(size),source={image:{width:66,data:field}}
const atlas=[0,1].map(()=>({pixels:new Uint8Array(size).fill(113),version:1}))
let sent=0
const write=lightWriter({
 copyTextureToTexture(src,target,box,dest){
   if(!box){
     assert.deepEqual(dest.toArray(),[66,0,0])
     target.pixels.set(field)
     sent+=size
     return
   }
   const {min:a,max:b}=box
   assert.deepEqual(dest.toArray(),[66+a.x,a.y,a.z])
   for(let z=a.z;z<b.z;z++)for(let y=a.y;y<b.y;y++){
     const start=byte(a.x,y,z)
     target.pixels.set(src.image.data.subarray(start,start+b.x-a.x),start)
     sent+=b.x-a.x
   }
 },
},source)
let seed=2249
const integer=n=>(seed=Math.imul(seed,1664525)+1013904223>>>0)%n
for(let i=0;i<140;i++){
 const dst=atlas[i&1]
 if(i===70||i===71){dst.version++;dst.pixels.fill(77)}
 const bounds=new Int32Array([66,-1,66,-1,66,-1])
 field.fill(0)
 const count=i%13<3?0:i%9===0?20:1
 for(let k=0;k<count;k++){
   const x=integer(63)+1,y=integer(31)+1,z=integer(63)+1
   for(const [j,v] of [z,x,y].entries()){
     bounds[j*2]=Math.min(bounds[j*2],v)
     bounds[j*2+1]=Math.max(bounds[j*2+1],v+1)
   }
   // Trilinear contribution to eight children and their ancestors.
   for(let b=0;b<8;b++){
     let px=x+(b&1),py=y+(b>>1&1),pz=z+(b>>2)
     for(const [,u,v] of lightLevels){
       field[byte(px+u,py,pz+v)]=1+integer(255)
       px=Math.ceil(px/2);py=Math.ceil(py/2);pz=Math.ceil(pz/2)
     }
   }
 }
 write(dst,bounds)
 assert.ok(Buffer.from(dst.pixels).equals(field),'Irradiance atlas diverged on update '+i)
}
assert.ok(sent<size*60,'Expected bounded uploads')
console.log('140 light volumes matched full updates across movement, empty space and restoration.')
