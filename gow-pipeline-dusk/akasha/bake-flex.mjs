// Solve angular clearance over an entire motion. A per-pose solve alone
// can abruptly transfer contact between the trunk tip and a proximal fold.
// Alternate smooth prediction and projection, then ease through the final
// few mm within the conservative contact shell. No integration at runtime.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {riggedBull,sculptBull} from './gaja.mjs'
import {armour} from './caparison.mjs'
import {trunkKeys} from './flex.mjs'
import {barrier} from './trunk-fit.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const loader=new GLTFLoader().register(p=>{
 p.json.materials=p.json.materials.map(({name})=>({name}))
 return {name:'Coordinates'}
})
const load=path=>loader.parseAsync(Uint8Array.from(readFileSync(path)).buffer,'')
const model=(await load('../public/charge-ultra/models/elephant_ultra.glb')).scene
const source=sculptBull(model.getObjectByName('WarElephantMesh'))
const {min,max,ceil,exp}=Math
const channels=[]
function filter({current,reference,loop},sigma,influence){
 const r=ceil(sigma*2.6)
 const kernel=Array.from({length:2*r+1},(_,j)=>exp(-.5*((j-r)/sigma)**2))
 const next=[]
 const n=current.length-1
 for(let i=0;i<=n;i++){
  const contact=new Float32Array(28)
  let norm=0
  for(let j=-r;j<=r;j++){
    const id=loop?(i+j+n)%n:max(0,min(n,i+j))
    const w=kernel[j+r],adjust=current[id],base=reference[id]
    for(let k=0;k<28;k++)contact[k]+=(adjust[k]-base[k])*w
    norm+=w
  }
  for(let k=0;k<28;k++)contact[k]=reference[i][k]+contact[k]*(1-influence)/norm
  next.push(contact)
 }
 return next
}
for(const raised of [0,1]){
 const gl=await load('assets/Enemies/Elephant-'+(raised?'B':'A')+'.glb')
 const bull=riggedBull({group:gl.scene},source,raised?1:-1,true)
 const gear=armour(bull,raised,!!raised,true)
 const joints=Array.from({length:7},(_,j)=>bull.skeleton.getBoneByName('Trunk'+j))
 const constrain=barrier(gear.mesh,raised,gear.profile)
 function project(frame,active){
   for(let i=0;i<7;i++)joints[i].quaternion.fromArray(frame,4*i).normalize()
   if(active)constrain()
   for(let i=0;i<7;i++)joints[i].quaternion.toArray(frame,4*i)
 }
 for(const clip of gl.animations){
   const tracks=trunkKeys(clip)
   const reference=Array.from(tracks[0].times,(_,j)=>{
     const frame=new Float32Array(28)
     tracks.forEach((t,i)=>frame.set(t.values.subarray(j*4,j*4+4),i*4))
     return frame
   })
   let current=reference.map(x=>x.slice())
   const loop=true
   const steps=18
   for(let it=0;it<steps;it++){
    for(const sample of current)project(sample,true)
    const u=it/(steps-1)
    const sigma=it===steps-1?2.167:5.8-4.1*u
    current=filter({current,reference,loop},sigma,.121*(1-u))
   }
   for(const sample of current)project(sample,false)
   for(let i=0;i<7;i++)for(const sample of current)channels.push(...sample.subarray(i*4,i*4+4))
   console.log(raised,clip.name,current.length,'samples')
 }
}
const data=Buffer.from(Float32Array.from(channels).buffer)
writeFileSync('assets/Akasha/Flex.bin',data)
console.log(data.length,'bytes')
