import {test} from '../browser.mjs'
import {pilot,replayInputs} from '../native-rig/pilot.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

// Check rendered boot positions against the measured displacement texture.
// A step enters the trail queue at the end of the scene draw. It becomes
// visible at the next draw, so resample only after this change takes effect.
await test(async page=>{
 await page.evaluate(pilot,replayInputs)
 const init=await page.evaluate(()=>{
   const g=__GOW__,scene=g.studyRoot().parent
   let frame=-1
   const actors=scene.userData.combatants
   const shoes=actors.map((obj,i)=>{
    const shoe=obj.getObjectByName(i?'Kuru • field shoes':'Kosala • leather uppers')
    const p=shoe?.geometry.attributes.position
    if(!p)throw Error(obj.name+' missing shoes')
    const pads=[[],[]]
    for(const k of new Set(shoe.geometry.index.array))if(p.getY(k)<.111&&k%5===0)pads[+(p.getX(k)>0)].push(k)
    return {obj,p,shoe,pads}
   })
   const vec=scene.position.clone()
   let bed,count=-1,step=-1,maxError=0
   window.readStep=()=>{
     const {s}=window.fightStep()
     // Interrupt a buffered counter on its second frame. The camera may
     // redraw many times, but must preserve the tap and the simulation.
     if(++frame===474){
       g.photoPlate('Abhimanyu',{},3)
       g.photoPlate('close')
       if(s.time!==g.boss().time)throw Error('Photo changed the encounter clock')
     }
     const sampled=step
     step=g.getStats().footfalls
     if(count!==sampled||!bed){
       bed=g.referenceBed()
       count=sampled
       for(let k=0;k<1024;k++){
        const x=4*Math.cos(k*31),z=-2.5+5*Math.sin(k*89)
        maxError=Math.max(maxError,Math.abs(scene.userData.footing(x,z)-bed(x,z)))
       }
     }
     const result=[]
     for(let i=0;i<shoes.length;i++){
      const {obj,p,shoe,pads}=shoes[i]
      if(!obj.visible)continue
      const feet=pads.map(row=>{
       let gap=2,spot,floor
       for(const k of row){
        shoe.applyBoneTransform(k,vec.fromBufferAttribute(p,k)).applyMatrix4(shoe.matrixWorld)
        const y=bed(vec.x,vec.z),d=vec.y-y
        if(d<gap){gap=d;spot=[vec.x,vec.z];floor=y}
       }
       return [gap,...spot,floor].map(v=>Math.round(v*1000))
      })
      result.push({i,feet})
     }
     return {time:s.elapsed,step,result,state:s.state,hits:s.total,maxError}
   }
   return {probes:shoes.map(s=>s.pads.map(p=>p.length)),stats:g.getStats()}
 })
 console.log(init)
 const rows=[]
 for(let start=0;start<772;start+=38){
   const batch=await page.evaluate(n=>Array.from({length:n},()=>window.readStep()),Math.min(38,772-start))
   rows.push(...batch)
   console.log(rows.length,rows.at(-1).state,rows.at(-1).step)
 }
 const dir='work/akash/'+(process.env.NAME||'sole-test')
 mkdirSync(dir,{recursive:true})
 writeFileSync(dir+'/ground.json',JSON.stringify({init,rows}))
 for(let i=0;i<4;i++){
  const sequence=rows.flatMap(({result},j)=>result.filter(o=>o.i===i).map(({feet})=>[j,...feet.slice().sort((a,b)=>a[0]-b[0])[0]]))
  const ordered=sequence.sort((a,b)=>a[1]-b[1])
  assert(ordered[0][1]>=-13,'Sole below terrain on actor '+i+' at frame '+ordered[0][0])
  console.log(i,ordered.length,ordered[0],ordered.filter(a=>a[1]<-13).length,[.1,.25,.5,.75,.95].map(q=>ordered[Math.floor(q*ordered.length)][1]))
 }
 console.log('Worst sampled bed mismatch (mm)',rows.at(-1).maxError*1000)
 assert.equal(rows.at(-1).state,'won')
 assert(rows.at(-1).step>0)
 assert.equal(rows.at(-1).hits,9)
 assert(rows.at(-1).maxError<.0001)
},{w:920,h:518})
