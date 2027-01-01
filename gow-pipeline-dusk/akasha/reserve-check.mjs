import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeRetinue} from './retinue.mjs'
import {closeLine,progress} from './shield-line.mjs'
import {signals} from './reserve.mjs'
import {stampede} from './stampede.mjs'
const read=name=>{
 const b=gunzipSync(readFileSync(new URL('../assets/Akasha/'+name+'.bin',import.meta.url)))
 return decodeRetinue(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}
const bank=read('Reserve'),staticLine=read('Retinue')
for(const e of bank){
 const w=12*e.bones,base=staticLine[e.id]
 assert.deepEqual(e.joints,base.joints)
 for(const {arc,end,start} of e.takes){
  assert.equal(arc.length,end+1)
  assert(arc.every((v,i)=>v>=0&&v<5&&(!i||v>=arc[i-1])))
  const origin=base.poses.image.data.slice(0,w)
  const first=e.poses.image.data.slice(w*start,w*start+w)
  // Half floats admit two encodings of zero.
  assert(first.every((v,i)=>v===origin[i]||((v|origin[i])&0x7fff)===0))
 }
}
const {posts,files,flags}=closeLine(bank)
const {min,max,hypot}=Math
let inside=20,outside=0,distance=Infinity,gap=Infinity,cases=0
assert(files.length>=76)
assert.equal(flags.length,12)
for(const calls of [[0,0,0],[0,.139,.56],[1.785,4.02,9.75],[0,8,19]]){
 const xs=[],zs=[]
 for(let j=0;j<(calls[2]+5)*60;j++){
  const t=j/60
  for(let i=0;i<files.length;i++){
   const p=files[i]
   const d=progress(p,t-calls[p.call])
   const x=xs[i]=p.x+p.dx*d,z=zs[i]=p.z+p.dz*d
   const r=hypot(x,z)
   inside=min(r,inside);outside=max(r,outside)
   for(const post of posts){
    const dx=post.x-x,dz=post.z-z
    if(dx*dx+dz*dz<16)gap=min(gap,hypot(dx,dz)-post.radius)
   }
   for(let k=0;k<i;k++){
    const dx=xs[k]-x,dz=zs[k]-z
    distance=min(distance,dx*dx+dz*dz)
   }
   cases++
  }
 }
}
assert(inside>15.32&&outside<18)
assert(distance>.945**2&&gap>-.001)
const resources={textures:new Set()},uniforms={advanceLit:{},tAdvance:{}}
const wake=stampede(files,{height:(x,z)=>.12*Math.sin(.5*x+z),release:()=>({loose:.73})},resources,uniforms)
for(const r of [15,30,60,120,144]){
 const s={state:'fighting',time:0,guard:3}
 const order=signals()
 for(let i=0;i<=r*5;i++){
   s.time=i/r
   s.guard=3-Math.min(3,Math.floor(s.time))
   const d=order(s)
   for(let k=0;k<3;k++)assert.equal(d[k],k+1<=s.time?k+1:Infinity)
   if(i===r*3)wake(s.time,d,1)
 }
 assert.equal(uniforms.advanceLit.value,1)
 const map=uniforms.tAdvance.value.image.data
 const nz=map.reduce((n,q)=>n+(q>0),0)
 assert(nz>500&&nz<map.length/3)
 wake(19,order(s),1)
 assert.equal(uniforms.advanceLit.value,0)
 assert(order({...s,time:0,state:'ready',guard:3}).every(t=>t===Infinity))
}
console.log({cases,inside,outside,gap,distance:Math.sqrt(distance),calls:[0,1,2].map(j=>files.filter(p=>p.call===j).length)})
