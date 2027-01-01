import * as T from 'three'
import {anatomy,palmFit,vec,quat} from '../native-rig/anatomy.mjs'
import {holdAxis} from '../native-rig/fingers.mjs'
import {journeyMotion} from '../native-rig/journey-motion.mjs'
import {performanceBank} from '../native-rig/poses.mjs'

export const turn=(x=0,y=0,z=0)=>quat().setFromEuler(new T.Euler(x,y,z,'YXZ'))
export const UP=vec(0,1,0),FORWARD=vec(0,0,1),RIGHT=vec(-1,0,0)
export const rotate=(a,q)=>a.clone().applyQuaternion(q)

// Move the twist about the long axis of the wrist into the forearm.
// Both rigs put the wrist on the lower arm's local Y axis. Counter-rotate
// the hand by the same amount to keep the fingers fixed on the handle.
export function rollForearms(body,weight){
 if(!weight)return
 for(const {b,c} of [body.right,body.left]){
   const {y,w}=c.quaternion
   const twist=quat().set(0,y,0,w).normalize()
   if(weight<1)twist.slerp(quat(),1-weight)
   b.quaternion.multiply(twist)
   c.quaternion.premultiply(twist.invert())
 }
}
export function playerBody(actor){
 const nodes=new Map()
 actor.model.traverse(o=>nodes.set(o.name,o))
 return anatomy(actor.root,n=>nodes.get(n))
}

export function handles(body,soldier=false){
 const {right,left,at}=body
 const arms=[right,left].map((arm,i)=>{
   const side=i?-1:1
   const palm=soldier?vec(.052391*side,.103623,0).multiplyScalar(.855):vec(.03*side,.101,.007)
   const axis=soldier?holdAxis(side):vec(.042*side,i?.167:.211,i?-.985:-.976).normalize()
   const fit=palmFit(axis,palm)
   const pole=vec(-side,-.69,-.31)
   return {palm,axis,fit,pole,arm,side}
 })
 const reach=hand=>{
   const {a,b,c}=hand.arm
   const middle=at(b)
   return middle.distanceTo(at(a))+middle.distanceTo(at(c))-.0017
 }
 function grip(i){return at(arms[i].arm.c).add(rotate(arms[i].palm,body.angle(arms[i].arm.c)))}
 function place(i,p,along,out,pole,weight=1){
   const {arm,fit,palm}=arms[i]
   const rotation=fit(along,out)
   arm.to(p.clone().sub(rotate(palm,rotation)),pole??arms[i].pole,weight,rotation)
   return grip(i)
 }
 // Translate the whole prop into the intersection of the two reachable
 // spheres before posing either arm. Contact points cannot separate even
 // on an oblique hit. Hips and shoulders supply the rest of the reach.
 function pair(o,position,orientation,contacts,axis,outs,poles,approach=1,grounded=false,surface=null){
   const constraints=arms.map((hand,i)=>{
     const q=hand.fit(rotate(axis[i],orientation),rotate(outs[i],orientation))
     const delta=rotate(contacts[i],orientation).sub(rotate(hand.palm,q))
     const origin=at(hand.arm.a).sub(delta)
     return {origin,delta,q,d:reach(hand)}
   })
   const p=position.clone()
   // Project away from the body, then back into reach. Reserve the
   // final iterations for the arms so a full extension cannot slip.
   const normal=surface==null?null:rotate(FORWARD,orientation)
   const limit=normal?16:9,offset=vec()
   for(let i=0;!grounded&&i<limit;i++){
     let complete=true
     if(normal&&surface>p.dot(normal)+.00001&&i<11){
       p.addScaledVector(normal,surface-p.dot(normal))
       complete=false
     }
     for(const {origin,d} of constraints){
       offset.subVectors(p,origin)
       if(offset.lengthSq()>d*d+1e-8){
         complete=false
         p.copy(origin).add(offset.setLength(d))
       }
     }
     if(complete)break
   }
   o.position.copy(p);o.quaternion.copy(orientation)
   for(const [i,{q,delta}]of constraints.entries()){
     const hand=arms[i]
     hand.arm.to(p.clone().add(delta),poles?.[i]??hand.pole,approach,q)
   }
   o.userData.pads=contacts
 }
 // Reproject the forearm onto the new hinge line, transporting its
 // existing roll before allowing pronation. The end points remain the
 // exact ones solved by IK even when the source changes sign at extension.
 const previous=arms.map(()=>[{},{}])
 function settle(time){
   for(const [i,{arm}] of arms.entries()){
     const {a,b,c}=arm
     const q=[a,b,c].map(body.angle)
     const direction=[at(b).sub(at(a)).normalize(),at(c).sub(at(b)).normalize()]
     for(const [j,joint] of [a,b].entries()){
       const state=previous[i][j],dt=time-state.time
       const target=q[j]
       if(dt>=0 && dt<.147){
         const arc=quat().setFromUnitVectors(state.axis,direction[j])
         const roll=state.q.premultiply(arc)
         target.copy(roll.rotateTowards(target,dt*(j?14.3:12.16)))
         body.orient(joint,target)
       }
       state.q=target;state.axis=direction[j];state.time=time
     }
     body.orient(c,q[2])
   }
 }
 function clear(){for(const pair of previous)for(const p of pair)p.time=-Infinity}
 const fingers=[]
 for(const side of ['Right','Left']){
   for(const name of ['Pinky','Ring','Middle','Index','Thum']){
     for(const j of ['A','B','C']){
       const node=body.bone('JO'+side+name+j+'1')
       if(!node)continue
       // The two hand rigs flex around negative local X. Build the open
       // palm from its relaxed bind pose, retaining the metacarpal splay.
       const thumb=name==='Thum',index=name==='Index'||name==='Middle'
       const open=node.quaternion.clone()
       if(!thumb){
         const flex=j==='A'?(index?.114:.22):j==='B'?(index?.079:.214):.094
         const e=node.rotation.clone()
         e.x=-flex
         if(j==='A')e.z+=(name==='Index'?-.032:name==='Pinky'?.046:0)*(side==='Right'?1:-1)
         open.setFromEuler(e)
       }
       fingers.push({node,side,index,thumb,open})
     }
   }
 }
 function open(side,amount,draw=false,thumb=amount){
   for(const f of fingers){
     if(f.side!==side)continue
     const w=draw?(f.index?1.19:f.thumb?.754:.352):1
     f.node.quaternion.slerp(f.open,Math.min(1,(f.thumb?thumb:amount)*w))
   }
 }
 return {place,pair,grip,arms,body,open,settle,clear,take:performanceBank(body,journeyMotion)}
}
