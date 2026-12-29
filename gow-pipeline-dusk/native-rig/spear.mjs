import {MathUtils} from 'three'
import {anatomy,vec} from './anatomy.mjs'
import {performanceBank} from './poses.mjs'
import {spearMotion} from './spear-motion.mjs'
const {sin,cos,PI,max,min}=Math
const {smoothstep:ease,lerp,clamp}=MathUtils
const curve=(t,x,y,z,w)=>ease(t,x,y)*(1-ease(t,z,w))
const coverArm={JOLeftUpperArm1:.29,JOLeftLowerArm1:.29,JOLeftWrist1:.29}

// [take, contact, end, first] in 30 Hz source frames. Only use the
// intended blow in a combination. The next soldier owns the next attack.
function action(p){
 if(p.technique==='hook')return [157,72,87,57]
 if(p.technique==='sweep')return [158,24.28,32,10]
 if(p.red||p.technique==='rush'||p.technique==='slam')return [328,18.62,40,11]
 if(p.technique==='fast')return [164,7.34,18]
 if(p.i===2||p.technique==='delayed')return [158,24.1,32,7]
 if(p.i===1)return [164,7.38,18]
 return [163,19.74,31]
}

export function spearTechnique(f){
 const body=anatomy(f.group,f.bone)
 const {at,angle,hip,head,left,right,rear,lead,back}=body
 const play=performanceBank(body,spearMotion)
 const rate=1/120
 let last=-1,started=-1
 const target=vec(),line=vec()
 function reset(){last=started=-1}
 // The source travels several metres, sometimes through other ranks.
 // Use its knee direction, roll and lift. Between the two transfers of
 // weight keep the sole at the guard or landing mark. Lower the hips by
 // the minimum distance necessary to reach a planted boot.
 function feet(style,pull,u,base){
   const turn=style===157
   const fast=style===164
   const low=style===328
   const drive=turn?curve(pull,-.45,.04,.186,.426):fast?curve(pull,-.279,-.108,.123,.316):
     low?curve(pull,-.315,-.123,.335,.644):curve(pull,-.262,-.063,.086,.34)
   const rise=Math.sin(PI*drive)
   const goals=[]
   let drop=0
   for(let j=0;j<2;j++){
     const front=j===0
     const leg=front?lead:rear
     const {p,q}=base[j]
     const step=front!==turn
     const end=turn?vec(-.22,.09,.26):vec(low?.094:.17,.09,fast?.347:.401)
     const ankle=at(leg.c)
     const goal=step?p.lerp(end,drive):p
     const height=ankle.y
     goal.y=step?max(ankle.y,.082+.132*rise):min(ankle.y,.079+ease(drive,.94,1)*.112)
     if(step&&drive>.98)goal.y=min(.079+min(.1,.116*rise),goal.y)
     const air=ease(min(height,goal.y),.144,.281)
     const toe=angle(leg.c)
     toe.slerp(q,1-air*.727)
     goal.x=lerp(goal.x,ankle.x,air*.84)
     goal.z=lerp(goal.z,ankle.z,air*.84)
     const h=at(leg.a),k=at(leg.b)
     const length=h.distanceTo(k)+k.distanceTo(ankle)-.003
     const span=(goal.x-h.x)**2+(goal.z-h.z)**2
     const down=h.y-goal.y-Math.sqrt(max(.04,length*length-span))
     drop=max(drop,down*(1-ease(goal.y,.091,.155)))
     goals.push({leg,goal,toe})
   }
   if(drop>0)body.offset(body.pelvis,0,-min(.134,drop)*ease(u,0,.222),0)
   for(const {leg,goal,toe}of goals)leg.to(goal,null,1,toe)
 }
 function sample(p,t,aim){
   const dt=last<0?rate:clamp(t-last,0,.085)
   last=t
   const time=t-p.at,attack=p.clip==='Attack',block=p.clip==='Block'
   const stop=p.clip==='Hit'||p.clip==='Fall'
   const breath=t*(1.77+.21*p.i)+2.48*p.i
   const mode=p.technique
   const heavy=p.red||mode==='rush'||mode==='slam'
   const wide=mode==='sweep'||mode==='hook'
   const pull=attack?time-p.wind:-1
   const recovery=p.recovery??.72
   const [style,hit,end,first=0]=action(p)
   const inTime=max(0,p.wind+(first-hit)/30)
   const outTime=min(p.wind+recovery,p.wind+(end-hit)/30)
   const u=attack?curve(time,max(0,inTime-.236),max(.131,inTime+.055),outTime-.199,outTime+.009):0
   const tack=attack?ease(pull,heavy?-.352:-.255,-.039)*(1-ease(pull,.068,.85*recovery)):0
   const step=attack?ease(pull,heavy?-.413:-.298,-.055):0
   const swing=wide&&attack?clamp(pull/.22,-1,1):0
   const cross=swing*(1.45-.51*swing*swing)
   const brace=block?curve(time,.01,.125,.225,.53):0
   const fading=attack||block||p.at===0?1:ease(time,.012,.185)
   const move=clamp(p.speed/2.7,0,1)
   // High point under the arm, measured overhand beat, or a low
   // passing step. All drive from the rear foot before the hand fires.
   const carry=vec(-.21+.031*sin(breath),[.39,.62,.255][p.i]+.042*cos(breath),1).normalize()
   if(stop)return {carry:carry.set(-.32,.75,.69).normalize(),extension:0,dt}
   body.frame()
   if(attack){
     if(started!==p.at){
       started=p.at
       target.copy(body.world(vec(0,1.184,1.91)))
     }
     if(aim&&pull<.028)target.copy(aim)
     line.copy(body.local(target))
   }
   const from=at(body.pelvis)
   const short=attack?ease(-line.z,-1.15,-.55)*curve(pull,-.324,-.083,.066,.338):0
   const recoil=(style===164?.38:.255)*short
   if(attack){
     const frame=clamp(hit+30*pull,first,end)
     const base=[lead,rear].map(o=>({p:at(o.c),q:angle(o.c)}))
     const raw=play(style,frame,u,p.broken?null:coverArm)
     // Keep the source crouch. Seat the lowest ankle on its supporting
     // sole, then use only the fraction of the stride inside the rank.
     const lift=.096-min(at(lead.c).y,at(rear.c).y)
     hip(lerp(from.x,raw.x,u),from.y+u*lift,
       lerp(from.z,raw.z*.19+.116*tack-.067-recoil,u))
     if(u)feet(style,pull,u,base)
     const name=f.group.userData
     name.sourceId='spear-'+style
     name.nativeFrame=frame
     name.motion=wide?'Hook with spear':heavy?'Passing spear thrust':style===158?'Shielded spear drive':'Overhand spear jab'
   }
   // Keep the leading rim clear of the weapon, recover behind the
   // shield on withdrawal, and let the bare arm tuck after it breaks.
   const closed=block?.61+brace*.39:attack?u:0
   if(closed>0||p.broken){
     const raised=vec(.084+.24*tack+.044*heavy,1.05+.06*p.i+.08*brace-.06*tack,
       .582-.183*tack-.103*brace-.25*short+.052*sin(2*PI*step))
     if(block&&p.cover){
       const recoil=1-ease(t-(p.guardHit??-2),.04,.216)
       const height=p.cover==='high'?1.378:p.cover==='low'?.889:1.092
       raised.set(.045,height-.069*recoil,.539-.123*recoil)
     }
     if(p.broken)raised.lerp(vec(.32,.77-.15*tack,.287-.29*tack),.74)
     const free=p.broken&&style!==328&&style!==157?u:0
     left.to(raised,vec(1,-1,-.44),p.broken?.83*(1-free):closed)
   }
   // Retain the shoulder drive and the elbow's native bend plane.
   // Carry on the outside of the helmet. Against a close shield,
   // recoil at the elbow so there is space for the blade beyond the fist.
   const over=style!==157&&style!==328
   const base=vec(-.285-.04*p.i,.919+.083*p.i+.019*sin(breath),.043+.025*cos(breath))
   right.to(base,vec(-1,-.77,-.56),(.74-.21*move)*fading*(1-u))
   if(attack){
     const hand=at(right.c)
     const torso=at(back)
     const crown=at(head)
     const passing=ease(hand.y,torso.y,torso.y+.328)
     const centre=lerp(torso.x,crown.x,passing)
     const extend=ease(hand.z-torso.z,.02,.813)
     const x=min(centre-.358+extend*.168,at(right.a).x-(style===328?.233:.126))
     const meet=hand.clone()
     meet.x=min(meet.x,x-(mode==='hook'?.115:0))
     const check=curve(pull,-.315,-.036,.099,.393)
     const near=ease(-line.z,-1.58,-1.075)*check
     meet.x-=.05*short+near*(style===164?.15:.091)
     meet.z=lerp(meet.z,min(meet.z,max(.196-recoil,line.z-.522)),near)
     meet.y=lerp(meet.y,max(meet.y,min(line.y-.061,torso.y+.066)),near)
     if(meet.distanceToSquared(hand)>.000001){
       const pole=near?at(right.b).sub(at(right.a)).lerp(vec(-.175,-.218,-.14),near):null
       right.to(meet,pole,u)
     }
     if(!wide)carry.lerp(vec(.06,over?-.148:.081,1),u)
     else {
       const yaw=cross*(mode==='hook'?.35:.78)
       carry.lerp(vec(sin(yaw),.044,cos(yaw)),u)
     }
   }
   const extension=attack?curve(pull,wide?-.16:-.291,-.008,.026,wide?.124:.31):0
   return {carry:carry.normalize(),extension,aim:attack?target:null,dt,shieldYaw:closed*(.19*tack-.23*brace)}
 }
 return {sample,reset}
}
