import {collapse} from '../akasha/collapse.mjs'
import {footing} from '../akasha/plant.mjs'
import {createVanguard} from './vanguard.mjs'

// Route the same input, controls, camera, audio and particle renderer to the
// selected encounter. Restore actor visibility and ground contacts on exit.
export function encounters({boss,hero,nativeHero,unit,scene,root,soil,fx}){
 const floor=scene.userData.footing??soil
 const falls=unit.map(actor=>collapse(actor,floor))
 const feet=new Map([nativeHero,...unit].map(actor=>[actor.root||actor.group,footing(actor.model,floor)]))
 const group=createVanguard({scene,root,hero:nativeHero,player:boss.fighter,unit,soil,fx,floor,feet})
 function rewind(force=false){
  for(const [,leg] of feet)leg?.reset()
  for(let i=0;i<falls.length;i++)if(force||!unit[i].group.userData.sunkFinal)falls[i].reset()
 }
 let selected=boss,saved=null,clothFrame=0
 function leave(){
  rewind(true)
  selected.leave()
  if(saved){
    scene.userData.combatants=saved.actors
    saved.actors.forEach((o,i)=>o.visible=saved.visible[i])
    saved=null
  }
  selected=boss
 }
 function enter(i){
  rewind(true)
  if(i!==3){
    if(selected===group)leave()
    return boss.enter(i)
  }
  if(boss.active)boss.leave()
  if(!saved){
    const actors=scene.userData.combatants
    saved={actors,visible:actors.map(o=>o.visible)}
    actors.forEach(o=>o.visible=false)
  }
  hero.root.visible=false
  selected=group
  for(const actor of unit)actor.cloth(-1)
  group.enter()
  return group.bout
 }
 return {enter,leave,get active(){return selected.active},get bout(){return selected.bout},
  heroReport:()=>selected.heroReport?.(),status:()=>selected.status(),
  advance(...args){rewind();return selected.advance(...args)},
  render(camera){
   rewind()
   selected.render(camera)
   if(selected===group){
    for(let i=0;i<unit.length;i++){
     const g=unit[i].group
     if(g.userData.sunkFinal)continue
     if(!g.visible&&!g.userData.despawned)continue
     falls[i].fit()
     if(g.userData.sinkY>0){
      g.position.y-=g.userData.sinkY
      g.updateMatrixWorld(true)
     }
     if(g.userData.despawned)g.userData.sunkFinal=true
    }
   }
   for(const [actor,leg] of feet)if(actor.visible&&!actor.userData.sleeping)leg?.fit()
   if(selected===group){
    clothFrame++
    const cp=camera?.position
    for(let i=0;i<unit.length;i++){
     const actor=unit[i],g=actor.group
     if(!g.visible||g.userData.sleeping)continue
     if(cp&&clothFrame>2){
      const dx=g.position.x-cp.x,dz=g.position.z-cp.z
      if(dx*dx+dz*dz>12.25&&((clothFrame+i)&1)!==0)continue
     }
     actor.cloth(group.bout.s.elapsed,floor)
    }
   }
  },
  setNative:actor=>boss.setNative(actor)}
}

