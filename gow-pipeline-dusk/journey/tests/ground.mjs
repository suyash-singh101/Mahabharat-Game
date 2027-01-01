import assert from 'node:assert/strict'
import {game,cast,s,v,isolate,start} from './field.mjs'
import {wheelSite,maceSite} from '../blocking.mjs'
import {clearFires,clearPath} from '../arena.mjs'
import {scenes} from '../story.mjs'
import {collapse} from '../../akasha/collapse.mjs'
import {sites} from '../../akasha/hearths.mjs'
import {distance,shift,confine} from '../math.mjs'

const {sin,abs,hypot,max,min,PI}=Math
function embers(){
 const fires=sites.map(([x,z,r])=>({x,z,r:r*1.212+.483}))
 const fields=scenes.filter(o=>o.kind==='fight').map(o=>o.radius)
 for(const radius of [4.21,4.62,5.16,5.45,5.83,6.64,...fields]){
   for(let j=0;j<80;j++){
     const yaw=PI*j/40
     const p=shift({x:0,z:0},yaw,radius)
     clearFires(p,radius)
     for(let i=0;i<151;i++){
       const before={...p}
       shift(p,yaw+sin(i*.04)*1.932,.041)
       confine(p,radius)
       clearFires(p,radius)
       assert(hypot(p.x,p.z)<radius+.0001)
       assert(clearPath(p,p),'crossed the wreck or a fire')
       for(const o of fires)if(abs(p.x-o.x)<2)assert(distance(p,o)>o.r-.0001)
       assert(distance(p,before)<.042,'unstable contact at fire')
     }
   }
 }
}
// Sweep the actual soles over the elevated side of the rim, hub and
// gada. Sample one in every twenty-one vertices of each leather upper.
function stepOver(){
 const shoe=cast.actor.model.getObjectByName('Kosala • leather uppers')
 const pos=shoe.geometry.attributes.position
 const pads=[1,-1].map(side=>[...new Set(shoe.geometry.index.array)].filter(k=>pos.getY(k)<.148&&side*pos.getX(k)>0))
 const probe=v()
 let worst=0,highest=0
 for(const [id,site,count,offset,across] of [
   ['vanguard',wheelSite,50,25,[-.538,-.313,0,.313,.538]],
   ['wheel',maceSite,46,15,[-1.05,-.8,-.697,-.479,-.277]]
 ]){
   for(const walk of [false,true]){
     if(id==='wheel')start(id)
     else Object.assign(isolate(id),{x:0,z:3})
     const t=s.time
     s.action=null
     let i=0
     for(const z of across)for(let j=0;j<count;j++,i++){
       s.time=t+i/40;s.age=s.time-2
       const yaw=PI/2
       Object.assign(s.hero,{x:site.x+(j-offset)*.0583,z:site.z+z,yaw,walk:walk?yaw:null,travel:i*.0583})
       cast.pose(s,1/40)
       shoe.updateWorldMatrix(true,false);shoe.updateMatrixWorld(true)
       let planted=Infinity
       for(const sole of pads){
         let d=Infinity
         for(let k=0;k<sole.length;k+=21){
           const n=sole[k]
           probe.fromBufferAttribute(pos,n)
           shoe.applyBoneTransform(n,probe).applyMatrix4(shoe.matrixWorld)
           d=min(d,probe.y-cast.support.sole(probe.x,probe.z))
         }
         if(!walk)highest=max(highest,d)
         worst=min(worst,d)
         planted=min(planted,d)
       }
       assert(planted<.033,'both feet floating above gear')
     }
   }
 }
 assert(worst>-.015&&highest<.014,'loose gear support '+[worst,highest])
 game.title()
 console.log('Wheel and gada support passed in 960 poses. Deepest sole',(-1000*worst).toFixed(1),'mm.')
}
// Track material points on the shoe in consecutive poses. An ankle can
// move quite fast while the toe is still planted and should have no slip.
function planted(){
 const shoe=cast.actor.model.getObjectByName('Kosala • leather uppers')
 const pos=shoe.geometry.attributes.position
 const pads=[1,-1].map(side=>[...new Set(shoe.geometry.index.array)]
   .filter(n=>pos.getY(n)<.148&&side*pos.getX(n)>0)
   .filter((_,j)=>j%36===0).map(i=>({i,last:v()})))
 const dt=1/60,probe=v()
 let peak=0
 for(const guarding of [false,true])for(let i=0;i<8;i++){
   const yaw=i*PI/4,rate=guarding?1.61:4.17
   const p=isolate('vanguard',0,4.94)
   Object.assign(p,{x:4.4,z:3.4})
   if(guarding)s.action={id:'guard',start:s.time,serial:111,span:6,link:1}
   let count=0,slip=0
   for(let j=0;j<105;j++){
     const u=j*dt*rate
     s.time+=dt;s.age+=dt
     Object.assign(s.hero,{x:-1+u*sin(yaw),z:-1.2+u*Math.cos(yaw),yaw:0,walk:yaw,travel:u})
     cast.pose(s,dt)
     shoe.updateWorldMatrix(true,false);shoe.updateMatrixWorld(true)
     for(const foot of pads){
       let n=0,total=0
       for(const {i,last} of foot){
         probe.fromBufferAttribute(pos,i)
         shoe.applyBoneTransform(i,probe).applyMatrix4(shoe.matrixWorld)
         if(j>=12&&probe.y<.013&&last.y<.013){
           total+=distance(probe,last)/dt
           n++
         }
         last.copy(probe)
       }
       if(n>0){count++;slip+=total/n}
     }
   }
   assert(count>(guarding?90:26),'insufficient foot contact')
   assert(slip/count<(guarding?.12:.23),'sliding stride '+[guarding,i,slip/count])
   peak=max(peak,slip/count)
 }
 game.title()
 console.log('Eight running and guarded directions passed. Highest average slip',peak.toFixed(3),'m/s.')
}
// Replay the held end of an accelerated Vanguard fall. The shield and
// spear are still independent of the bones that support the armour.
export function restingGuard(){
 const p=isolate('vanguard',1),f=cast.unit[p.i],guard=cast.guards[p.i]
 let queries=0,revision=0
 const soil=()=>0
 soil.ceiling=()=>{queries++;return Infinity}
 soil.revision=()=>revision
 const support=collapse(f,soil)
 guard.sample(p,s.time)
 Object.assign(p,{at:s.time,hp:0,clip:'Fall',pushYaw:0})
 function fit(age){
   support.reset()
   guard.sample(p,s.time+age)
   queries=0
   support.fit()
   return f.node('Head').getWorldPosition(v())
 }
 fit(.01)
 const first=fit(1.93)
 assert(queries>0,'Missing first ground fit')
 const held=fit(1.99)
 assert.equal(queries,0,'Repeated contact pass on a held fall')
 assert(first.distanceTo(held)<1e-8,'Ground fit changed at rest')
 revision++
 const lifted=fit(2.03)
 assert(queries>0&&held.distanceTo(lifted)<1e-8,'Missed terrain revision')
 p.x+=.12
 const shifted=fit(2.08)
 assert(queries>0&&abs(shifted.x-lifted.x-.12)<1e-6,'Missed a moving root')
 support.reset()
 game.title()
}
export function groundCheck(){embers();stepOver();planted();restingGuard()}
