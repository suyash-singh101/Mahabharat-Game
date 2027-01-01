// Measure actual skinned bearing surfaces as the pair rounds the road
// and when the campaign changes pace. Uses the same team() as ratha.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readArabian} from './arabian.mjs'
import {equineFace} from './chanfron.mjs'
import {prepareHorse,prepareTeam} from './ashva.mjs'
import {fascia} from './fascia.mjs'
import {team} from './hoof-road.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const load=new GLTFLoader().register(parser=>{
 parser.json.materials=[{name:'Clay'}]
 return {name:'Geometry'}
})
const bytes=file=>Uint8Array.from(readFileSync(file)).buffer
const motion=readArabian(bytes('assets/Akasha/Arabian.bin')),cache=bytes('assets/Akasha/Fascia.bin')
const {abs,sin,cos,min,max,PI}=Math
const V=(...p)=>new T.Vector3(...p),v=V()
const cart=new T.Group()
const model=()=>load.parseAsync(bytes('../public/charge-ultra/models/warhorse_bay.glb'))
const build=await prepareTeam(await model())
function actor(seed){
 const {model:root,mount:body,face}=build()
 root.updateMatrixWorld(true)
 const flex=fascia(body,cache)
 for(const m of [body,face.mesh]){
   const {attributes,index}=m.geometry
   const n=attributes.position.count
   for(const [name,attr] of Object.entries(attributes)){
     assert.equal(attr.count,n,m.name+' '+name+' is incomplete')
     assert(attr.array.every(Number.isFinite),m.name+' invalid '+name)
   }
   assert(index.array.every(i=>i<n),m.name+' invalid vertex index')
 }
 const hoof=Array.from({length:4},()=>[])
 const {position:p}=body.geometry.attributes
 for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i)
   if(v.y<.158)hoof[(v.z<.34?2:0)+(v.x<0?0:1)].push(i)
 }
 return {root,body,flex,face,seed,motion,hoof}
}
const horses=[actor(0),actor(1)]
{
 // Match the offline sculpt byte for byte, with separate animated bones.
 const reference=(await model()).scene.getObjectByName('WarhorseMesh')
 prepareHorse(reference)
 const face=equineFace(reference)
 for(const h of horses)for(const [a,b] of [[h.body,reference],[h.face.mesh,face.mesh]]){
   assert.deepEqual(a.geometry.index.array,b.geometry.index.array)
   for(const [key,attr] of Object.entries(b.geometry.attributes)){
     assert.deepEqual(a.geometry.attributes[key].array,attr.array,key)
   }
   assert.equal(a.skeleton,h.body.skeleton)
 }
 const [left,right]=horses
 assert.notEqual(left.body.geometry,right.body.geometry)
 assert.notEqual(left.body.skeleton,right.body.skeleton)
 const lid=h=>h.body.skeleton.getBoneByName('UpperL').quaternion
 const before=lid(right).clone()
 left.face.animate(2.6,0,0)
 assert(!lid(left).equals(before)&&lid(right).equals(before))
}
const road=1/20.45
const soil=(x,z)=>.033*sin(x*1.37+z*.17)+.016*cos(z*1.13)+.019*sin(.158*x)*sin(2.21*z)
const mm=x=>Math.round(x*10000)/10
const stats=[]
function run(speed,turn,height){
 const move=team(cart,horses,height,()=>{},road)
 const records=new Map()
 let minHeight=0,maxHeight=-1,slip=0,stuck=0,displace=0
 const hz=120,N=+process.env.SPAN||190
 for(let i=-97;i<=N;i++){
   const time=5+i/hz,travel=speed===0?0:18+i*speed/hz
   const a=turn?-.731+travel*turn:0
   move(time,travel,turn?sin(a)/turn:travel,turn?-cos(a)/turn:0,PI/2-a,0,0,turn)
   if(i<0)continue
   cart.updateMatrixWorld(true)
   for(const h of horses)for(const [id,foot] of h.stride.entries()){
     const k=foot.code+h.seed,ref=records.get(k)
     const world=h.root.localToWorld(foot.sole.clone())
     if(ref&&foot.planted)slip=max(slip,ref.distanceTo(world))
     if(!ref&&foot.planted)records.set(k,world)
     if(!foot.planted)records.delete(k)
     if(foot.planted)stuck++
     let low=Infinity
     for(const key of h.hoof[id]){
       h.body.getVertexPosition(key,v).applyMatrix4(h.body.matrixWorld)
       low=min(low,v.y-height(v.x,v.z))
     }
     if(foot.planted)maxHeight=max(low,maxHeight)
     minHeight=min(low,minHeight)
     displace=max(displace,foot.shift)
   }
 }
 const result={speed,arc:!!turn,uneven:height===soil,plant:stuck,lowest:mm(minHeight),hover:mm(maxHeight),slip:mm(slip),movement:mm(displace)}
 stats.push(result)
 console.log(JSON.stringify(result))
}
const plain=()=>0
run(20.45*.433,road,plain)
run(20.45*.433,road,soil)
for(const speed of [15.68,12.3,8.63,3.18,1.26,0])run(speed,0,soil)
assert(stats.every(r=>r.plant>0&&[r.lowest,r.hover,r.slip].every(Number.isFinite)))


assert(stats.every(r=>r.slip<=3.0&&r.lowest>=-6.0&&r.hover<.6),
 'Planted hoof missed the ground')

// Actual campaign rail, from rest, steering or braking.
import {road as path} from '../journey/ride.mjs'
const {smoothstep:s}=T.MathUtils
const transition=(kind,speed,offset=0,rate=120)=>{
 const move=team(cart,horses,soil,()=>{},road)
 let last=new Map(), drift=0,dx=0,up=0,count=0,d=offset
 for(let i=0;i<=rate*4;i++){
  const t=i/rate,v=kind==='brake'?speed*(1-s(t,.61,3.33)):kind==='speed'?speed+3.71*s(t,.6,1.61):speed
  d+=i===0?0:v/rate
  const lane=kind==='swerve'?2.12*sin(1.91*t):0
  const p=kind==='reset'?{x:d,z:0,yaw:PI/2}:path(d,lane)
  move(t,d,p.x,p.z,p.yaw)
  cart.updateMatrixWorld(true)
  for(const h of horses)for(const l of h.stride){
    const world=h.root.localToWorld(l.sole.clone())
    const key=h.seed+l.code
    const r=last.get(key)
    const height=world.y-soil(world.x,world.z)
    if(l.planted){
     up=max(up,height);count++
     if(r?.planted){
      const xz=Math.hypot(world.x-r.start.x,world.z-r.start.z)
      drift=max(xz,drift)
     }
    }
    if(r)dx=max(dx,r.world.distanceTo(world)*rate)
    last.set(key,{world,start:l.planted&&r?.planted?r.start:world,planted:l.planted})
  }
 }
 const r={hz:rate,kind,speed,plants:count,peak:+dx.toFixed(2),slip:mm(drift),hover:mm(up)}
 console.log(JSON.stringify(r))
 assert(count>0&&r.slip<=3&&r.hover<4&&dx<55,'Unstable stride during '+kind)
}
const cases=[['reset',1.26],['reset',3.18],['reset',0],['route',12.3],
 ['speed',11.96],['brake',13],['swerve',15.68]]
for(const hz of [120,24])for(const [kind,v] of cases)transition(kind,v,42,hz)
