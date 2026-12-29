import assert from 'node:assert/strict'
import {Matrix4,Quaternion} from 'three'
import {clearanceHeads} from '../../akasha/pole.mjs'
import {motionData} from '../../native-rig/poses.mjs'
import {spearMotion} from '../../native-rig/spear-motion.mjs'
import {cast,isolate,tick,v} from './field.mjs'

// Repeat a committed attack with the target still. This separates
// sliding introduced by retargeting from the AI's approach and turn.
const moves=[
 ['jab',0,.756,.59,163],['fast',1,.573,.37,164],
 ['delayed',2,1.14,.71,158],['hook',2,.79,.54,157],
 ['skewer',0,.958,.86,328,true],['rush',2,1.06,1.05,328,true],
 ['slam',2,1.23,1.18,328,true],['sweep',2,.948,.84,158,true]
]
const bank=motionData(spearMotion)
function monitor(f,guard){
 const shoes=f.model.getObjectByName('Kuru • field shoes')
 const {position,skinIndex}=shoes.geometry.attributes
 const soles=[2,3].map(side=>[...new Set(shoes.geometry.index.array)]
   .filter((i,k)=>k%109===0&&skinIndex.getX(i)===side)
   .map(i=>({i,prev:v()})))
 const pole=f.node('LanceGrip')
 const shaft=new Matrix4(),space=new Matrix4(),point=v()
 const surface=[]
 for(const id of ['Kaurava regalia','Vanguard • fitted armour','Einherjar Vanguard_Arms_and_hands']){
   const mesh=f.group.getObjectByName(id)
   const {position,skinIndex}=mesh.geometry.attributes
   const vertices=[]
   for(let i=0;i<position.count;i+=id==='Kaurava regalia'?19:71){
     const b=mesh.skeleton.bones[skinIndex.getX(i)].name
     if(/Head|HandL|Back|Pelvis|UpperArm|LowerArm|shoulder|UpperLeg/.test(b))vertices.push(i)
   }
   surface.push({mesh,position,vertices})
 }
 function clearance(){
   let nearest=1
   shaft.copy(pole.matrixWorld).invert()
   for(const {mesh,position,vertices}of surface){
     space.multiplyMatrices(shaft,mesh.matrixWorld)
     for(const i of vertices){
       point.fromBufferAttribute(position,i)
       mesh.applyBoneTransform(i,point).applyMatrix4(space)
       const {x,y,z}=point
       if(y< -1.08||y>1.798)continue
       const r=y>1.442?.041:y>1.232||y< -1?.03:.019
       nearest=Math.min(nearest,Math.sqrt(x*x+z*z)-r)
     }
   }
   return nearest
 }
 let count=0,slide=0,started=false
 function step(){
   let floor=Infinity
   for(const foot of soles){
     let n=0,velocity=0
     for(const {i,prev}of foot){
       point.fromBufferAttribute(position,i)
       shoes.applyBoneTransform(i,point).applyMatrix4(shoes.matrixWorld)
       floor=Math.min(floor,point.y)
       if(started&&point.y<.012&&prev.y<.012){
         velocity+=Math.hypot(point.x-prev.x,point.z-prev.z)/tick
         n++
       }
       prev.copy(point)
     }
     if(n)slide+=velocity/n
     if(n)count++
   }
   started=true
   return floor
 }
 const samples=clearanceHeads(cast.actor,[f])
 const boots=cast.feet[guard+1]
 return {samples,boots,step,clearance,average:()=>slide/count}
}

function play(move,gap,cover){
 const [technique,i,wind,recovery,clip,red=false]=move
 const label=technique+' at '+gap+(cover?' shield':' body')
 const p=isolate('vanguard',i,gap,{scale:1,weapon:'spear'})
 const f=cast.unit[i],guard=cast.guards[i]
 Object.assign(p,{x:0,z:0,yaw:0,at:0,clip:'Guard',speed:0,travel:0,wind:0})
 f.group.scale.setScalar(1)
 cast.player.reset()
 cast.hero.position.set(0,0,gap)
 cast.hero.rotation.y=Math.PI
 cast.sword.carry(cover?'0052':'0569',1,'upright',2,0)
 guard.reset()
 const target=cover?cast.player.disc():cast.chest()
 const {samples,boots,step,clearance,average}=monitor(f,i)
 const seq=bank[clip]
 const spine=seq.channels.filter(([name])=>/Back|Pelvis|Clavicle|Neck|Head/.test(name))
 const a=new Quaternion(),b=new Quaternion()
 let high=0,nearest=1,error=Infinity,previous
 for(let n=-35;n*tick<=wind+recovery;n++){
   const t=n*tick,offset=t-wind
   if(n===0)Object.assign(p,{wind,recovery,at:2,clip:'Attack',red,technique})
   guard.sample(p,t+2,n<0?null:target,samples())
   if(n<0)continue
   const {sourceId,nativeFrame}=f.group.userData
   assert.equal(sourceId,'spear-'+clip,label)
   if(Math.abs(offset)<.05){
     if(previous!=null)assert(Math.abs(nativeFrame-previous-30*tick)<1e-6,label+' changed tempo')
     previous=nativeFrame
     const key=nativeFrame-seq.first,j=Math.floor(key)
     for(const [name,q]of spine){
       a.fromArray(q,4*j).slerp(b.fromArray(q,4*j+4),key-j).normalize()
       assert(f.bone(name).quaternion.angleTo(a)<.002,label+' changed '+name)
     }
     error=Math.min(error,guard.points[8].distanceTo(target))
   }
   boots.fit()
   f.group.updateMatrixWorld(true)
   if(!cover)high=Math.max(high,step())
   if(n%3===0)nearest=Math.min(nearest,clearance())
   boots.reset()
 }
 assert(previous!=null&&error<.015,label+' missed by '+error)
 assert(nearest>-.012,label+' penetrated armour by '+(-nearest))
 if(!cover){
   assert(high<.021,label+' both feet off the ground')
   assert(average()<.22,label+' sliding '+average())
 }
}

export function spears(){
 for(const move of moves){
   play(move,1.88,false)
   if(!move[5])for(const gap of [1.65,1.88])play(move,gap,true)
 }
 console.log('All eight spear moves passed. Checked body and shield contact, armour, sole slip and source cadence.')
}
