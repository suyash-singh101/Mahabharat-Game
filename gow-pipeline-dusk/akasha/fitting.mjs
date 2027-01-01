// A damped least-squares hand correction at impact, sampled on the same
// fixed clock as the sweep. The pose is restored before the next simulation
// step. Rendering reapplies the cached rotations even if a frame was skipped.
import * as T from 'three'
import {locate} from './crossing.mjs'
import {pair,fitSurfaces} from './contact.mjs'
const {smoothstep}=T.MathUtils
const {min,max}=Math
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()
const angle=(x,s)=>x.angleTo(s)

function chain(model,shield){
 const arm=shield?'JOLeft':'JORight'
 return [
  ['JOBack1',.073],['JOBack2',.048],['JOBack3',.028],
  [arm+'Clavicle1',.052],[arm+'UpperArm1',.134],
  [arm+'LowerArm1',.073],[arm+'Wrist1',.071]
 ].map(([name,w])=>({joint:model.getObjectByName(name),from:Q(),delta:Q(),last:Q(),goal:Q(),w:w*w,r:V(),cap:min(w*1.85,.1669)}))
}

const position=(o,pt)=>o.getWorldPosition(pt)
export function fitting(hero,rig,feet){
 const sword=chain(hero.model,false),shield=chain(hero.model,true)
 const src=V(),goal=V(),grad=V(),tmp=V(),axis=V(),basis=Q(),rot=Q(),local=Q()
 const inv=new T.Matrix3()
 const before=[new T.Matrix4(),new T.Matrix4()]
 function track(){
   before[0].copy(rig.sword.matrixWorld)
   before[1].copy(rig.shield.matrixWorld)
   for(const h of sword)h.last.copy(h.joint.quaternion)
 }
 let change=null,drawn=false
 function rewind(){
   if(!drawn||!change)return
   for(const {joint,from} of change.path)joint.quaternion.copy(from)
   drawn=false
 }
 function reset(){rewind();change=null}
 function request(a,defender,touch,time){
   const ram=a.stroke.motion==='ram'
   const prop=ram?rig.shield:rig.sword,path=ram?shield:sword
   const pivot=position(path[4].joint,V())
   const hit=pair(prop,defender,touch.point,ram,pivot,before[ram?1:0])
   if(!hit)return
   const velocity=hit.source.clone().sub(tmp.copy(hit.local).applyMatrix4(before[ram?1:0])).multiplyScalar(120)
   Object.assign(hit,{path,time,serial:a.serial,velocity})
   if(!change||change.serial!==a.serial){
     change=hit
     if(hit.face)for(const h of path)h.goal.copy(h.last).slerp(h.joint.quaternion,hit.advance)
   }
   return hit
 }
 function solve(hit){
   const {path,prop}=hit
   let error
   for(let step=0;step<22;step++){
     prop.localToWorld(src.copy(hit.local))
     grad.subVectors(goal,src)
     error=grad.length()
     if(error<.000047)break
     // J J^T for a group of ball joints. The outer products are summed
     // in the common world basis. Use an angular trust region per joint.
     const soft=step<3?.000089:.0000025
     let a=soft,b=soft,c=soft,d=0,e=0,f=0
     for(const h of path){
       const r=h.r.subVectors(src,position(h.joint,tmp))
       const {x,y,z}=r
       // As a joint meets its angular stop, shift the remaining load to
       // the neighbouring joints. An unconstrained inverse keeps trying
       // the already saturated shoulder on every iteration.
       const space=h.cap-angle(h.joint.quaternion,h.from)
       const w=h.weight=h.w*(.073+.927*smoothstep(space,0,.029))
       a+=w*(y*y+z*z);b+=w*(x*x+z*z);c+=w*(x*x+y*y)
       d-=w*x*y;e-=w*x*z;f-=w*y*z
     }
     inv.set(a,d,e,d,b,f,e,f,c).invert()
     grad.applyMatrix3(inv)
     for(let k=path.length-1;k>=0;k--){
       const {joint,r,weight:w,from,cap}=path[k]
       axis.crossVectors(r,grad)
       const length=axis.length()
       if(length<1e-9)continue
       rot.setFromAxisAngle(axis.divideScalar(length),min(.093,w*length))
       joint.parent.getWorldQuaternion(basis)
       local.copy(basis).invert().multiply(rot).multiply(basis).multiply(joint.quaternion)
       const diff=angle(local,from)
       if(diff>cap)local.slerp(from,1-cap/diff)
       joint.quaternion.copy(local)
     }
   }
   let peak=0
   for(const h of path){
     h.delta.copy(h.joint.quaternion).multiply(rot.copy(h.from).invert())
     peak=max(peak,angle(h.joint.quaternion,h.from))
   }
   prop.localToWorld(src.copy(hit.local))
   hit.maxRotation=peak;hit.error=src.distanceTo(goal)
 }
 // Hold the contact during hitstop, including the single shared step in
 // which two adjacent shields can both be crossed by the same attack.
 function settle(s){
   track()
   const h=change
   if(!h)return
   const age=s.time-h.time
   if(age>.132||age<0||s.action?.serial!==h.serial){change=null;return}
   if(age>.009||h.fixed===s.time)return
   h.fixed=s.time
   const {group,cloth}=h.soldier
   group.updateMatrixWorld(true)
   // Planting a defender's feet moves the thigh plates under the blade.
   // Sample the same pose as the draw, then unwind it before the next tick.
   const legs=feet?.get(group)
   try{
     legs?.fit()
     cloth?.plates?.()
     group.updateMatrixWorld(true)
     locate(h,goal)
   }finally{
     if(legs){
       legs.reset()
       cloth?.plates?.()
       group.updateMatrixWorld(true)
     }
   }
   if(goal.distanceToSquared(h.point)>.135**2)goal.copy(h.point)
   for(const j of h.path){
     j.from.copy(j.joint.quaternion)
     if(h.face)j.joint.quaternion.rotateTowards(j.goal,j.cap*.983)
   }
   drawn=true
   solve(h)
   h.where=goal.clone()
   rewind()
 }
 function render(s,trail){
   rewind()
   if(!change)return trail
   const h=change
   const scale=1-smoothstep(s.time-h.time,.011,.132)
   for(const {joint,from,delta} of h.path){
     from.copy(joint.quaternion)
     joint.quaternion.premultiply(rot.identity().slerp(delta,scale))
   }
   drawn=true
   if(!trail)return trail
   h.prop.updateWorldMatrix(true,false)
   return h.ram?trail:{...trail,base:h.prop.localToWorld(V(.016,.151,.003)),tip:h.prop.localToWorld(V(.28746042,.9298748,.00602594))}
 }
 return {render,settle,rewind,request,reset,prepare:unit=>{fitSurfaces(rig,unit);track()},get current(){return change}}
}
