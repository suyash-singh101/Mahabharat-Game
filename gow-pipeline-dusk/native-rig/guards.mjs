import * as T from 'three'
import {legion} from './legion.mjs'
const v=()=>new T.Vector3()
const {min}=Math
const {clamp}=T.MathUtils

export function fitGuard(f,soil,floor){
 const {group,node}=f,player=legion(f,soil,floor)
 const joints=['JoHead1','JOBack3','joPelvis1','JORightLowerLeg1','JOLeftLowerLeg1','JORightAnkle1','JOLeftAnkle1','ShieldBoss','SpearTip'].map(node)
 const points=joints.map(v)
 function reset(){player.reset()}
 function sample(p,time,aim,clear){
  player.sample(p,time,aim,clear)
  trace()
 }
 function trace(){
  joints.forEach((o,i)=>o.getWorldPosition(points[i]))
 }
 const segments=[[0,0,.147],[0,1,.149],[1,2,.29],[2,3,.162],[2,4,.162],[3,5,.138],[4,6,.138],[7,7,f.shieldRadius]]
 const axis=v(),test=v(),delta=v()
 // Sweep a cross-section of the curved blade between consecutive 120 Hz
 // poses. Work against the posed head, trunk, each leg and the round shield.
 function contact(p,blade,prior,onlyShield=false,radius=.041){
  let best=1,point=null,guard=false
  for(const [a,b,r]of segments){
   const shield=a===7
   if(shield&&(p.broken||p.weapon==='mace')||!shield&&onlyShield)continue
   const start=points[a]
   axis.subVectors(points[b],start)
   const den=axis.lengthSq()||1,rad=r*p.scale+radius
   for(let i=0;i<blade.length;i++){
    const n=min(6,Math.ceil(blade[i].distanceTo(prior[i])/.058))||1
    for(let j=1;j<=n;j++){
     test.lerpVectors(prior[i],blade[i],j/n)
     delta.subVectors(test,start)
     const u=clamp(delta.dot(axis)/den,0,1)
     const err=delta.addScaledVector(axis,-u).lengthSq()/(rad*rad)
     if(err<best){best=err;point=test.clone();guard=shield}
    }
   }
  }
  return point?{point,guard}:null
 }
 return {sample,reset,contact,points,trace,group,gear:f.gear}
}

