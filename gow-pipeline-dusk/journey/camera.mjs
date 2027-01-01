import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {smooth,clamp,mix,decay,wrap} from './math.mjs'
import {since,evadeTime} from './mounted.mjs'
import {carriageShot,passage,track} from './tracking.mjs'
import {wreckShot} from './wreck-shot.mjs'
import {lossShot} from './loss-shot.mjs'
import {lastShot} from './last-shot.mjs'
import {clearLens} from './sightlines.mjs'
import {bindShot} from './clasp-shot.mjs'
import {executionShot} from './finish-shot.mjs'
import {fieldLens} from './field-lens.mjs'
import {impulse} from '../akasha/combat-framing.mjs'
import {meleeLens} from './melee-lens.mjs'
import {archeryShot} from './archery-shot.mjs'

const {sin,cos,max,min,PI,abs,hypot}=Math
const vertical=vec(0,1,0)
const direction=a=>vec(sin(a),0,cos(a))
function frame(eye,target,fov=39,iris=1.28,zone=.94,subject=target,roll=0){
 return {eye,target,fov,iris,zone,subject,roll}
}
function blend(x,y,u){
 if(u<=0)return x
 if(u>=1)return y
 const eye=x.eye.clone().lerp(y.eye,u)
 const a=x.eye.distanceTo(x.target),b=y.eye.distanceTo(y.target)
 // The near face and the distant standard have equal angular weight.
 // Otherwise a twenty-metre target completes its turn in the first frames.
 const k=.737*clamp(u*a/max(.0001,(1-u)*b+u*a))+.263*u
 const first=x.target.clone().sub(x.eye)
 const second=y.target.clone().sub(y.eye)
 const aim=first.lerp(second,k).add(eye)
 return frame(eye,aim,
    mix(x.fov,y.fov,u),mix(x.iris,y.iris,u),mix(x.zone,y.zone,u),
    x.subject.clone().lerp(y.subject,u),mix(x.roll,y.roll,u))
}
export function cinematography(world,cast,options,clear=clearLens(world)){
 const {camera,soil}=world
 const {hero}=cast
 const subject=vec(),melee=meleeLens(world,clear),field=fieldLens()
 let lastId='',lastTime=-1,old=null,previous=null,yaw=0,origin=null,road=null,priorRoad=null
 // A blend across two moving scenes keeps the old composition in deck
 // coordinates. Otherwise the rider would travel eight metres through it.
 function transport(shot,a,b){
   if(!shot||!a||!b)return shot
   const roll=b.yaw-a.yaw
   const move=p=>p.clone().sub(a.p).applyAxisAngle(vertical,roll).add(b.p)
   return {...shot,eye:move(shot.eye),target:move(shot.target),subject:move(shot.subject)}
 }
 function portrait(s,idle){
   const t=s.elapsed,aspect=camera.aspect
   const head=cast.face()
   const distance=idle?1.72+.075*cos(t*.23):1.39-.14*smooth(s.age,0,2.4)
   const q=hero.getWorldQuaternion(quat())
   const angle=(idle?.674:.626)-.105*cos(t*.259)
   const eye=head.clone().add(direction(angle).applyQuaternion(q).multiplyScalar(distance))
   eye.y+=idle?-.071+.033*sin(t*.26):.021
   const right=head.clone().sub(eye).cross(vertical).normalize()
   const target=head.clone().addScaledVector(right,idle?-clamp(.245*aspect,.08,.732):-.044)
   target.y-=idle?(aspect<1?.278:.133):.049
   return frame(eye,target,(idle?29.2:26.5)+max(0,1-aspect)*18,1.21,.41,head)
 }
 function rail(s){
   const t=s.time,age=s.age
   const h=hero.position
   const base=cast.road
   const dir=direction(base.yaw),right=dir.clone().cross(vertical)
   const at=(x,y,z)=>h.clone().addScaledVector(right,x).addScaledVector(dir,z).add(vec(0,y,0))
   const steady=options.steady
   const lane=s.lane||0,roll=steady?0:.013*sin(t*2.92)+.028*s.lean
   const narrow=max(0,1.32-camera.aspect)
   if(s.scene.kind==='ride')return archeryShot(camera,cast,frame,blend,s,at,{dir,right,narrow,roll,steady})
   const aim=cast.target.clone()
   aim.y+=.192
   const cockpit=at(.756-.08*lane,1.945+.177*narrow,-2.427-.55*narrow)
   if(!steady)cockpit.y+=.024*sin(12.5*t)+.017*cos(18*t)
   const anchor=at(.488,1.381,3.23).lerp(aim,.16)
   const chase=frame(cockpit,anchor,49.5+narrow*11,2.9,2.41,at(0,1.33,2.2),roll)
   if(s.id==='title')return portrait(s,true)
   if(s.id==='wreck')return wreckShot(camera,cast,frame,blend,s,chase)
   if(s.id==='charge'){
     const close=portrait(s,false)
     const breathe=track('chase',min(104,age*31.2))
     close.eye.addScaledVector(right,.154*breathe.x).addScaledVector(dir,-.115*breathe.d)
     close.eye.y+=.42*breathe.h
     close.roll=breathe.roll*.437
     const side=frame(at(-1.744,1.682,.268),cast.face().lerp(cast.bow.worldTip(),.309),32,1.59,.61,cast.face())
     const flank=frame(at(-2.833,.033,5.953),at(-.45,.88,3.2),48,1.8,1.3)
     const guide=cast.raid.targets
     const read=frame(at(-2.862,1.751,-.486),at(-.39,1.416,.64),36,1.57,.68)
     const temp=ats=>ats.clone().lerp(guide.flag,.71)
     const mark=frame(at(-.643,1.77,-2.216),temp(at(.08,1.445,2.4)),34.2,2.17,2.63,at(0,1.615,4.41))
     const glide=frame(at(-2.595,1.589,3.152),guide.flag.clone(),39,2.14,1.93,guide.flag)
     const crest=frame(at(-3.157,.52,5.686),at(-.152,1.22,2.826),46,2.36,1.69)
     const run=since(s,'pennant')
     const threat=passage(camera,cast,frame,blend,s,chase,at,{t:age,guide,dir,right,narrow,evade:evadeTime(s)})
     let result=blend(close,side,smooth(age,1.267,2.59))
     result=blend(result,read,smooth(age,2.63,3.197))
     result=blend(result,mark,smooth(age,3.14,3.77))
     result=blend(result,glide,smooth(run,.101,.579))
     result=blend(result,crest,smooth(run,.528,1.491))
     result=blend(result,flank,smooth(age,5.395,6.281))
     const pull=frame(at(-3.842,1.27,2.91),at(.88,1.19,4.384),59,1.86,1.98)
     result=blend(result,pull,smooth(age,6.29,6.977))
     return blend(result,threat,smooth(age,6.785,7.531))
   }
   const guide=cast.raid.targets
   if(s.id==='boarding')return carriageShot(camera,cast,frame,blend,s,chase,options)
   if(s.id==='bull')return passage(camera,cast,frame,blend,s,chase,at,
     {t:age,guide,dir,right,narrow,evade:evadeTime(s),release:since(s,'mahout')})
   return chase
 }
 function combat(s,dt){
   const h=hero.position
   const p=s.foe
   const plane=p?vec(p.x,soil(p.x,p.z),p.z):h.clone().addScaledVector(direction(s.hero.yaw),1.8)
   const lag=decay(dt,7.76)
   if(!origin){origin=h.clone();yaw=s.cameraYaw}
   yaw+=clamp(wrap(s.cameraYaw-yaw)*lag,-3.66*dt,3.66*dt)
   origin.lerp(h,lag)
   const forward=direction(yaw)
   const narrow=max(0,1.43-camera.aspect)
   if(s.scene.wardOnly){
     // Look across the spokes from the shooting side. The high rain
     // camera would hide the embedded arrows behind the edge of the rim.
     const center=origin.clone().addScaledVector(forward,.52)
     center.y+=1.26
     const eye=center.clone().addScaledVector(direction(yaw+1.895),-3.44-.9*narrow)
     eye.y=origin.y+1.42
     return frame(eye,center,43+10*narrow,2.45,2.02)
   }
   const a=s.action
   const club=s.weapon==='mace'||s.weapon==='wheel'
   const strike=a?.heavy?s.time-a.start-a.hit:-2
   const overhead=club?smooth(strike,-(a?.hit||.4),-.47*(a?.hit||.4))*(1-smooth(strike,-.123,.231)):0
   const weight=club?.37+.68*overhead:0
   const action=melee.shot(s,dt,frame,origin,plane,yaw,weight,narrow,options.steady)
   const {eye,target}=action
   if(s.clinch)return bindShot(s,cast,frame,blend,action,options)
   if(a?.pair?.focus)return executionShot(s,cast,frame,blend,action,options)
   if(s.cart&&cast.raid?.cart){
     const t=s.cart.retreat==null?-1:s.time-s.cart.retreat
     const wreck=s.cart.fallen!=null?s.time-s.cart.fallen:-1
     const launching=smooth(t,0,.282)*(1-smooth(t,.839,1.791))
     const setup=1-smooth(s.age,.841,1.96)
     const wide=max(setup,launching,smooth(wreck,0,.143)*(1-smooth(wreck,.168,.922)))
     const show=max(launching,setup)
     const look=cast.raid.cart.head.clone().lerp(cast.raid.cart.weak,smooth(t,.137,.892))
     const goal=target.clone().lerp(look,.271*show)
     const orbit=eye.clone().addScaledVector(forward,-.693)
     orbit.y+=.442
     return blend(action,frame(orbit,goal,48.63+11*narrow,2.464,3.56,goal),wide)
   }
   const hazard=s.hazards[0]
   if(hazard?.kind==='elephant'&&cast.raid?.field?.bull)
     return field.elephant(s,dt,hazard,action,h,cast.raid.field.bull.loc,narrow,options.steady)
   field.volley(s,action,h,forward,options.steady)
   return s.stand?.ending?lastEffort(s.stand.ending,h,plane,action):action
 }
 let lastStand,side
 function lastEffort(end,h,plane,action){
   // Follow the same shoulder round to his face, then make room for
   // both weapons as he stands. Interpolating eye positions would cut
   // through the fighter on the turn from the rear.
   const t=end.age,left=end.length-t
   const kneel=smooth(t,.028,options.steady?1.25:1.08)
   const rise=1-smooth(left,.037,1.24)
   const near=h.clone().lerp(plane,.467)
   near.y=h.y+1.25
   const face=cast.face(),shoulder=cast.chest().lerp(face,.363)
   const target=action.target.clone().lerp(shoulder,kneel).lerp(near,rise)
   const delta=action.eye.clone().sub(h)
   const start=Math.atan2(delta.x,delta.z)
   const axis=Math.atan2(plane.x-h.x,plane.z-h.z)
   if(end!==lastStand){side=wrap(start-axis)<0?-1:1;lastStand=end}
   const endYaw=axis+side*mix(options.steady?1.25:.68,1.785,rise)
   const arm=mix(mix(hypot(delta.x,delta.z),1.607,kneel),3.678,rise)
   const eye=h.clone().lerp(near,rise).addScaledVector(direction(start+wrap(endYaw-start)*kneel),arm)
   eye.y=mix(mix(action.eye.y,face.y-.215,kneel),h.y+1.023,rise)
   return frame(eye,target,mix(action.fov,39.8+5.6*rise,kneel),1.542,1.252,target)
 }
 // Across two waves the new target can arrive from behind. Carry the
 // previous bearing forward around the fighter instead of cutting a
 // chord through him. The arc stays continuous as the next foe runs in.
 let handAngle
 function changeGuard(from,goal,u){
   const shot=blend(from,goal,u)
   const h=hero.position
   const x=from.eye.x-h.x,z=from.eye.z-h.z
   const x1=goal.eye.x-h.x,z1=goal.eye.z-h.z
   const start=Math.atan2(x,z)
   const swing=wrap(Math.atan2(x1,z1)-start)
   handAngle=handAngle==null?swing:handAngle+wrap(swing-handAngle)
   const r=mix(hypot(x,z),hypot(x1,z1),u)
   const yaw=start+handAngle*u
   const eye=vec(h.x+sin(yaw)*r,shot.eye.y,h.z+cos(yaw)*r)
   return {...shot,eye,target:from.target.clone().lerp(goal.target,u)}
 }
 function update(s,dt,snap=false){
   const changed=lastId!==s.id||lastTime>s.time||snap
   if(changed){
     handAngle=null
     if(snap||lastTime>s.time){old=null;world.reset()}
     previous=old;priorRoad=road
     origin=null;melee.reset();field.reset()
     lastId=s.id
   }
   lastTime=s.time
   const goal=s.mounted?rail(s):s.id==='disarm'||s.id==='splinter'?lossShot(camera,cast,frame,s):
     s.id==='fall'?lastShot(camera,cast,frame,blend,s):clear.fit(combat(s,dt),hero.position,dt,snap||s.age<dt)
   const u=smooth(s.age,0,s.id==='fall'?.255:s.scene.kind==='fight'?.52:s.id==='splinter'?1.19:.69)
   road=s.mounted&&s.id!=='title'?{p:world.prince.cart.position.clone(),yaw:cast.road.yaw}:null
   const orbit=s.scene.kind==='fight'||s.id==='splinter'
   const shot=previous&&u<1?orbit?changeGuard(previous,goal,u):
     blend(transport(previous,priorRoad,road),goal,u):goal
   if(s.scene.kind==='fight'){
     clear.skirt(shot,hero.position,dt,snap||!old)
     if(!s.clinch&&!s.stand?.ending&&!s.action?.pair?.focus)clear.compose(shot,hero.position,camera.aspect)
     clear.settle(shot,hero.position,dt,snap||!old||changed||!!s.clinch,options.steady)
   }
   old=shot
   const hit=s.elapsed-(s.impact?.at??-5)
   const proximity=clamp(shot.eye.distanceTo(shot.subject)*.407,.17,1)
   const jolt=options.steady?0:proximity*impulse(hit,s.impact?.power)
   const dir=shot.target.clone().sub(shot.eye).normalize()
   const right=dir.clone().cross(vertical).normalize()
   camera.position.copy(shot.eye).addScaledVector(dir,jolt*.64)
   camera.position.addScaledVector(right,jolt*(s.impact?.side||1))
   camera.position.y+=jolt*.614
   subject.copy(shot.target)
   subject.y+=jolt*.17
   // Protect the horizontal composition of a paired action. The close
   // portrait at the beginning still takes advantage of the tall frame.
   let fit=1
   if(camera.aspect<(s.clinch?1.458:1.19)){
     const stage=s.scene.kind==='scene'
     const paired=s.id==='boarding'||s.clinch||s.stand?.ending||s.action?.pair
     const heroOnly=s.id==='charge'?1-smooth(s.age,1.31,2.32):0
     const fill=s.clinch?1.458:paired?1.177:stage?.876:s.net&&s.mounted?.84:s.mounted?.652:.571
     const width=max(1,fill/camera.aspect)
     if(s.id!=='title')fit=mix(width,1,heroOnly)
   }
   camera.fov=fit===1?shot.fov:min(109,360/PI*Math.atan(Math.tan(PI/360*shot.fov)*fit))
   camera.lookAt(subject)
   camera.rotateZ(shot.roll+.183*jolt*(s.impact?.side||1))
   camera.userData.subject=camera.position.distanceTo(shot.subject)
   camera.userData.iris=shot.iris
   camera.userData.zone=shot.zone
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
 }
 return {update,subject,reset(){old=previous=origin=null;lastTime=-1}}
}
