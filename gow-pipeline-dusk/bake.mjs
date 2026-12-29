// Preserve the original meshes, joint order, portrait morphs and original textures.
// Only append the baked actions and an optional stage parent to their GLBs.
import {test} from './browser.mjs'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const specs=JSON.parse(read('motion/hero.json')).clips
const cast=['Abhimanyu','Spearman-A','Spearman-B','Archer-A','Archer-B','Elephant-A','Elephant-B']
const filename=name=>name==='Abhimanyu'?'sources/Abhimanyu-Yuva.glb':'assets/Enemies/'+name+'.glb'
const tmp='work/stage/'
mkdirSync(tmp,{recursive:true})
function table(){return new Map()}
function submit(channels,frames){
 for(const [id,path,vector] of frames){
   const tag=id+'/'+path
   if(!channels.has(tag))channels.set(tag,{id,path,values:[]})
   channels.get(tag).values.push(vector)
 }
}
const stage=cast.map(()=>table()),sources={},film=[]
await test(async page=>{
 await page.evaluate(()=>window.__GOW__.setPaused(true))
 for(const name in specs){
  const frames=await page.evaluate(({name,n})=>{
   const g=window.__GOW__
   return JSON.stringify(Array.from({length:n},(_,i)=>g.recordPerformance(name,i/60)))
  },{name,n:1+Math.round(specs[name].duration*60)})
  const keys=sources[name]=table()
  for(const frame of JSON.parse(frames))submit(keys,frame)
 }
 for(let offset=0;offset<=990;offset+=90){
  const raw=await page.evaluate(off=>JSON.stringify(Array.from({length:Math.min(90,991-off)},(_,i)=>window.__GOW__.record((i+off)/60))),offset)
  for(const {actors,camera,arrows} of JSON.parse(raw)){
   actors.forEach((keys,i)=>submit(stage[i],keys))
   film.push({camera,arrows})
  }
 }
},{w:640,h:360})
write(tmp+'film.json',JSON.stringify(film))
function build(name,entries,out,stageMode){
 const buf=read(filename(name)),end=20+buf.readUInt32LE(12)
 const j=JSON.parse(buf.toString('utf8',20,end)),blocks=[buf.subarray(end+8)]
 let off=blocks[0].length
 const pack=(arr,type,mm=false)=>{
   const fl=Float32Array.from(arr)
   assert(fl.every(Number.isFinite))
   const bufferView=j.bufferViews.push({buffer:0,byteOffset:off,byteLength:fl.byteLength})-1
   blocks.push(Buffer.from(fl.buffer));off+=fl.byteLength
   return j.accessors.push({bufferView,count:fl.length/({SCALAR:1,VEC3:3,VEC4:4})[type],type,componentType:5126,...(mm?{min:[fl[0]],max:[fl.at(-1)]}:{})})-1
 }
 let root
 if(stageMode){
  const scene=j.scenes[j.scene||0]
  root=j.nodes.push({name:name+' | Ground',children:scene.nodes})-1
  scene.nodes=[root];j.animations=[]
 }
 for(const [key,channels] of Object.entries(entries)){
  const spec=specs[key],n=stageMode?991:Math.round(spec.duration*60)+1
  const times=pack(Array.from({length:n},(_,i)=>i/60),'SCALAR',true)
  const clip={name:key,channels:[],samplers:[],extras:stageMode?{frames:n}:{source:spec.source,contact:spec.contact,motion:'In place',edge:spec.edge}}
  for(let {id,path,values} of channels.values()){
   assert.equal(values.length,n,name+' '+id+' '+path)
   if(id<0)id=root
   const node=j.nodes[id]
   const rest=path==='weights'?j.meshes[node.mesh].weights:node[path]
   const base=rest??(path==='rotation'?[0,0,0,1]:path==='scale'?[1,1,1]:values[0].map(()=>0))
   const changed=(v,b)=>v.some((x,i)=>Math.abs(x-b[i])>1e-6)
   if(!values.some(v=>changed(v,base)))continue
   for(let i=1;i<n;i++){
    const q=values[i],prev=values[i-1]
    if(path==='rotation'&&q.reduce((s,x,k)=>s+x*prev[k],0)<0)for(let l=0;l<4;l++)q[l]*=-1
    if(!stageMode){
     // Return eyes, hair, expression and head offsets smoothly to guard.
     const u=Math.max(0,1-(n-1-i)/10),a=u*u*(3-2*u)
     if(a&&(path==='weights'||node.name==='Head'||node.name.startsWith('Eye.')))
       for(let k=0;k<q.length;k++)q[k]+=a*(values[0][k]-q[k])
    }
    if(path==='rotation'){const len=Math.hypot(...q);assert(len>.95);for(let k=0;k<4;k++)q[k]/=len}
   }
   const output=pack(values.flat(),{rotation:'VEC4',translation:'VEC3',scale:'VEC3',weights:'SCALAR'}[path])
   const sampler=clip.samplers.push({input:times,output,interpolation:'LINEAR'})-1
   clip.channels.push({sampler,target:{node:id,path}})
  }
  console.log(name,key,clip.channels.length,n)
  assert(clip.channels.length>=8)
  j.animations.push(clip)
 }
 j.buffers[0].byteLength=off
 const json=Buffer.from(JSON.stringify(j)),aligned=Buffer.alloc(4*Math.ceil(json.length/4),32)
 json.copy(aligned)
 const hdr=Buffer.from(buf.subarray(0,20));hdr.writeUInt32LE(28+aligned.length+off,8);hdr.writeUInt32LE(aligned.length,12)
 const bin=Buffer.alloc(8);bin.writeUInt32LE(off,0);bin.write('BIN\0',4)
 write(out,Buffer.concat([hdr,aligned,bin,...blocks]))
}
cast.forEach((name,i)=>build(name,{[name+' | First ring']:stage[i]},tmp+name+'.glb',true))
build('Abhimanyu',sources,'assets/Abhimanyu.glb',false)
