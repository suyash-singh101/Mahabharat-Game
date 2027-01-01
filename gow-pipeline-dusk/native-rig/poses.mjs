import {decode64} from '../akasha/bytes.mjs'
import {MathUtils} from 'three'
import {vec,quat} from './anatomy.mjs'

// Every column is a contiguous set of compressed local joint orientations.
// Reuse the decoded curves across the three independent spear rigs.
const decoded=new WeakMap()
export function motionData(source){
 if(decoded.has(source))return decoded.get(source)
 const data={}
 for(const [id,m] of Object.entries(source)){
   const raw=new Int16Array(decode64(m.q).buffer)
   const span=4*(m.end-m.first+1)
   const channels=m.keys.map((name,i)=>[name,Float32Array.from(raw.subarray(span*i,span*(i+1)),n=>n/32767)])
   data[id]={...m,channels}
 }
 decoded.set(source,data)
 return data
}

export function performanceBank(body,source){
 const data=motionData(source),pose=quat(),next=quat(),hips=vec(),end=vec()
 const channels={}
 for(const [id,m] of Object.entries(data))channels[id]=m.channels.map(([name,q])=>[body.bone(name),q,name])
 return (id,frame,weight=1,mask=null,position=false)=>{
   const m=data[id],index=MathUtils.clamp(frame,m.first,m.end)-m.first
   const f=Math.min(Math.floor(index),m.end-m.first-1)
   const t=index-f
   for(const [o,q,name] of channels[id]){
     const amount=(mask?.[name]??1)*weight
     if(!amount)continue
     pose.fromArray(q,4*f).slerp(next.fromArray(q,4*f+4),t).normalize()
     o.quaternion.slerp(pose,amount)
   }
   hips.fromArray(m.pelvis,3*f).lerp(end.fromArray(m.pelvis,3*f+3),t)
   if(position){
      end.copy(body.at(body.pelvis)).lerp(hips,weight)
      body.hip(end.x,end.y,end.z)
   }
   return hips
 }
}
export const upperBody={
 JORightUpperLeg1:0,JORightLowerLeg1:0,JORightAnkle1:0,
 JOLeftUpperLeg1:0,JOLeftLowerLeg1:0,JOLeftAnkle1:0,
}
