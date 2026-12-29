// The descent into the vyuha. Time belongs to the ready pose. Nothing
// advances the attack clock until the player chooses to enter the fight.
// Every position is world-space in metres, lenses use vertical degrees.
import * as T from 'three'
const {sin,cos,PI,min,max,atan,tan}=Math
const {smoothstep,lerp}=T.MathUtils
const rad=PI/180,V=(...p)=>new T.Vector3(...p)
const go=(a,b,t)=>V(...a).lerp(V(...b),t)

export const movement=[
 [0,'The wheel'],
 [5.7,'The line'],
 [9.68,'The sentry'],
 [13.12,'The chariot'],
 [16.91,'The challenger'],
 [19.82,'The prince'],
 [23.62,'The vanguard']
]
export const duration=27.3
export function passageFrame(t,now,aspect,soil=()=>0){
 const id=max(0,movement.findLastIndex(([at])=>t>=at))
 const [start,name]=movement[id]
 const next=movement[id+1]?.[0]??duration
 const u=min(1,max(0,(t-start)/(next-start)))
 const f=lerp(u,smoothstep(u,0,1),.26)
 const mix=(a,b)=>lerp(a,b,f)
 function take(a,b,c,d,angle,iris,zone,narrow=1.28){
  const focus=go(c,d,f),eye=go(a,b,f)
  const extra=max(1,min(narrow,1.49/aspect))
  const fov=2*atan(tan(angle*.5*rad)*extra)/rad
  return {id,name,u,eye,focus,fov,iris,zone}
 }
 if(id===0){
  const h=mix(412,262),a=mix(.72,-.128),d=mix(52,138)
  const x=d*sin(a),z=d*cos(a)
  return take([x,h,z],[x,h,z],[.4,3.6,.1],[6,3.4,-23],mix(50.7,43.3),2.2,1,1.846)
 }
 if(id===1)return take([-17.6,21.6,38.9],[-9.8,13.25,24.2],
   [21,5.2,-59],[11,5.75,-32],mix(42,36.6),2,1)
 if(id===2)return take([4.2,1.08,-6.1],[5.58,2.12,-2.78],
   [9.74,3.35,-6.78],[9.32,3.56,-6.23],mix(41.3,31.6),2.47,.34)
 if(id===3){
  // Run ahead on the same circular track. By changing angular lead and
  // height instead of zooming, keep the cart, flags and men in parallax.
  const a=-.731+now*.433
  const at=(angle,h,r)=>[r*sin(angle),h,-r*cos(angle)]
  const road=angle=>soil(20.45*sin(angle),-20.45*cos(angle))
  // Frame against the supporting bank under the team, averaged over the
  // wheelbase to suppress the ripples in the wheel ruts.
  const x=a+mix(.125,.154)
  const rise=road(a)*.18+road(x-.031)*.32+road(x+.018)*.32+road(x+.069)*.18
  const p=at(a+mix(.512,.358),mix(1.08,2.28)+.75*rise,mix(19.57,21.31))
  const b=at(x,mix(1.264,1.516)+.92*rise,20.43)
  return take(p,p,b,b,mix(31.8,38.5),2.18,.43)
 }
 if(id===4)return take([-1.731,1.23,1.42],[-1.674,1.334,.738],
   [-.889,1.439,.31],[-.891,1.47,.321],mix(27,22),4.6,.23)
 if(id===5)return take([-1.507,1.565,.753],[-1.407,1.704,.546],
   [-1.926,1.619,.462],[-1.909,1.647,.437],mix(36.85,28.62),4.4,.16)
 const p=take([-2.97,1.441,2.143],[-2.77,1.217,3.46],
   [-1.242,1.353,.248],[-1.01,1.244,.325],mix(32.4,38),1.44,.72)
 p.land=smoothstep(u,.28,1)
 return p
}

export function passage({now,history,show,soil}){
 let active=false,last=-1,age=0,owned
 function start(){
  if(active)return
  active=true;age=0;last=-1
  show(true)
 }
 function stop(){
  if(!active)return
  active=false
  show(false)
  if(owned){
   delete owned.userData.iris;delete owned.userData.zone;delete owned.userData.passageBeat
   owned=null
  }
  history()
 }
 function advance(dt,camera,target,state){
  if(!active)return
  if(state.index!==3||state.state!=='ready'){stop();return}
  age+=dt
  if(age>=duration){stop();return}
  // The combat camera was evaluated this frame. It remains live and
  // responds instantly on interruption or the final blend to player control.
  const p=passageFrame(age,now(),camera.aspect,soil)
  if(last!==p.id){last=p.id;history()}
  const keep=p.land??0
  owned=camera
  camera.userData.passageBeat=age-movement[5][0]
  camera.userData.iris=lerp(p.iris,1.16,keep)
  camera.userData.zone=lerp(p.zone,.94,keep)
  camera.position.lerp(p.eye,1-keep)
  target.lerp(p.focus,1-keep)
  camera.fov=lerp(p.fov,camera.fov,keep)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
 }
 return {start,stop,advance,get active(){return active},
  state:()=>({active,time:age,shot:active?last:null,duration})}
}
