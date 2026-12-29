// Exercise both sculptures at double the source sampling frequency. Measure
// skinned ring envelopes against independently evaluated ivory centres,
// with room for the gold sleeves and the heads of their rivets.
import * as T from 'three'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {armour} from './caparison.mjs'
import {sculptBull,riggedBull} from './gaja.mjs'
import {ivory} from './ivory.mjs'
import {applyFlex} from './flex.mjs'
import {test} from '../browser.mjs'
import {pilot,replayInputs} from '../native-rig/pilot.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const loader=new GLTFLoader().register(p=>{
 p.json.materials=p.json.materials.map(({name})=>({name}))
 return {name:'Coordinates'}
})
const load=path=>loader.parseAsync(Uint8Array.from(readFileSync(path)).buffer,'')
const model=(await load('../public/charge-ultra/models/elephant_ultra.glb')).scene
const source=sculptBull(model.getObjectByName('WarElephantMesh'))
const flex=new Float32Array(Uint8Array.from(readFileSync('assets/Akasha/Flex.bin')).buffer)
const V=(...p)=>new T.Vector3(...p),hz=120
const {min,max}=Math
const mm=x=>Math.round(1000*x)
const results=[]
for(const raised of [0,1])for(const full of [true,false]){
 const {scene:group,animations}=await load('assets/Enemies/Elephant-'+(raised?'B':'A')+'.glb')
 applyFlex(animations,flex,raised)
 const bull=riggedBull({group},source,raised?1:-1,full)
 const gear=armour(bull,raised,full?!!raised:!raised,full)
 const {mesh,profile:{end,cols,n}}=gear
 for(const object of [bull,mesh]){
  for(const [key,a] of Object.entries(object.geometry.attributes)){
   assert(a.array.every(Number.isFinite),object.name+' invalid '+key)
  }
 }
 const teeth=[]
 for(const side of [-1,1]){
  const {curve,rings,radius}=ivory(side,raised)
  for(let i=0;i<=108;i++){
   const t=i/108,mounted=rings.some(([a,b])=>t>=a-.008&&t<=b+.008)
   teeth.push({c:curve.getPoint(t).multiplyScalar(.001),r:(radius(t)+(mounted?15:0))*.001})
  }
 }
 const skull=bull.skeleton.getBoneByName('Skull')
 const tip=bull.skeleton.getBoneByName('Trunk6')
 const mixer=new T.AnimationMixer(group),fromSkull=new T.Matrix4().makeTranslation(0,2.5,1.16)
 const inv=new T.Matrix4(),point=V(),ring=Array.from({length:8},()=>V())
 const begin=end-n*cols
 for(const clip of animations){
  mixer.stopAllAction()
  mixer.clipAction(clip).play()
  const count=Math.round(clip.duration*hz)
  let clearance=1,speed=0,accel=0,minY=1
  const history=[]
  for(let i=0;i<=count;i++){
    const t=i/hz
    mixer.setTime(t)
    gear.update(t,raised)
    group.updateMatrixWorld(true)
    inv.copy(skull.matrixWorld).invert().premultiply(fromSkull)
    for(let j=0;j<=n;j+=full?8:2){
      point.set(0,0,0)
      for(let r=0;r<ring.length;r++){
        const v=mesh.getVertexPosition(begin+j*cols+Math.floor(cols*r/ring.length),ring[r])
        minY=min(minY,v.y)
        point.add(v.applyMatrix4(inv))
      }
      point.multiplyScalar(1/ring.length)
      let radius=0
      for(const v of ring)radius=max(radius,v.distanceToSquared(point))
      radius=Math.sqrt(radius)
      for(const {c,r} of teeth){
        const d=point.distanceToSquared(c)
        if(d<(r+radius+clearance)**2)clearance=Math.sqrt(d)-radius-r
      }
    }
    const p=tip.localToWorld(V(.018,.162,.016))
    history.push(p)
    if(i>0)speed=max(speed,p.distanceTo(history[i-1])*hz)
    if(i>1)accel=max(accel,point.addVectors(p,history[i-2]).addScaledVector(history[i-1],-2).length()*hz*hz)
  }
  results.push({raised,full,clip:clip.name,count,mm:mm(clearance),minY:mm(minY),speed:+speed.toFixed(2),accel:+accel.toFixed(2)})
 }
}
console.table(results)
for(const row of results){
 assert(row.mm>=6&&row.minY>10&&row.speed<7&&row.accel<130,JSON.stringify(row))
}
if(!process.env.GEOMETRY_ONLY)await test(async page=>{
 await page.evaluate(pilot,replayInputs)
 const checks=await page.evaluate(()=>{
   const game=window.__GOW__,root=game.studyRoot(),soil=root.parent.userData.footing
   game.bossFrame(1/60)
   const v=root.position.clone(),result=[]
   root.traverseVisible(mesh=>{
     if(mesh.name!=='Gaja • war elephant')return
     const p=mesh.geometry.attributes.position,legs=[1,1,1,1]
     for(let i=0;i<p.count;i++){
      if(p.getY(i)>.153)continue
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      const id=(p.getZ(i)>0)*2+(p.getX(i)>0)
      legs[id]=Math.min(legs[id],v.y-soil(v.x,v.z))
     }
     result.push(legs.map(h=>Math.round(h*1000)))
   })
   return result
 })
 console.log(checks.length*4,'stationary feet in mm',checks)
 assert.equal(checks.length,7)
 assert(checks.flat().every(h=>h>=-16&&h<=0))
},{w:854,h:480})
