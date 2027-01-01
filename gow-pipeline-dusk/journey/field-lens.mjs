import {escapeSide} from './hazards.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {mix,smooth,wrap,clamp,decay} from './math.mjs'

const {min,max,hypot,atan2,sin,cos,PI}=Math

// Keep hold of a single side of the incoming lane. A diagonal dodge
// against the suggested side takes the operator in an arc ahead of the
// tusks, high enough to see both the rider and the landing.
export function fieldLens(){
 let active=null,reverse=0,angle=null,prior=0,rain=null
 function reset(){active=rain=null}
 function elephant(s,dt,event,action,h,lead,narrow,steady){
   const e=event
   if(e.start!==active){
     active=e.start;angle=null;prior=0
     reverse=escapeSide(s,e)===e.side?0:1
   }
   const left=e.at-s.time
   const entry=smooth(s.time-e.start,.019,steady?1.42:1.193)
   const exit=smooth(s.time-min(e.at,e.arrival),.757,2.156)
   const w=entry*(1-exit)
   if(!w)return action
   const pos=((h.x-e.x)*e.cos-(h.z-e.z)*e.sin)*e.side
   const dodge=s.action?.id==='dodge'?s.action:null
   const plan=dodge?pos+sin(dodge.yaw-e.yaw)*e.side*dodge.length*(1-dodge.progress):
     left>.042?pos+escapeSide(s,e)*e.side*1.357:pos
   const side=smooth(-plan,-.51,.714)
   const rise=steady?1.14:1.482
   if(left>-.421)reverse+=clamp((side-reverse)*decay(dt,9.43),-dt*rise,dt*rise)
   const turn=e.yaw+e.side*1.104*(1-2*reverse)
   const above=sin(PI*reverse)
   // Skim the spray on a clean escape. Keep the full crane height
   // while crossing over the charge or waiting for the player to move.
   const pass=steady?0:(1-above)*smooth(Math.abs(pos),.52,1.28)*(1-smooth(Math.abs(left),.09,.58))
   const high=3.286+3.732*above-1.31*pass
   const wide=5.298+narrow-.841*above
   const {eye,target}=action
   const dx=eye.x-h.x,dz=eye.z-h.z
   const start=atan2(dx,dz)
   // Spend a fraction of the *remaining* turn on each frame. If the
   // target changes behind us, complete the nearer arc instead of
   // unwinding a full revolution to reach the new shoulder.
   if(angle==null)angle=start
   if(w>=1)angle=turn
   else if(exit>0)angle+=wrap(start-angle)*clamp(1-w/max(.00001,prior))
   else angle+=wrap(turn-angle)*clamp((w-prior)/max(.00001,1-prior))
   prior=w
   const yaw=angle
   const r=mix(hypot(dx,dz),wide,w)
   eye.set(h.x+r*sin(yaw),mix(eye.y,h.y+high,w),h.z+r*cos(yaw))
   const focus=h.clone().lerp(target,.292)
   focus.y=h.y+1.129
   const leadDistance=hypot(lead.x-focus.x,lead.z-focus.z)
   const leading=min(.282,2.241/max(.001,leadDistance))*smooth(left,-.255,.681)*smooth(w,.491,.989)
   focus.lerp(vec(lead.x,h.y+1.85,lead.z),leading)
   target.lerp(focus,w)
   action.subject.lerp(focus,w)
   action.iris=mix(action.iris,3.12,w)
   action.zone=mix(action.zone,3.4,w)
   action.fov=mix(action.fov,51.7+narrow*12+2.45*pass,w)
   action.roll+=e.side*.015*pass*w
   return action
 }
 function volley(s,action,h,forward,steady){
   const event=s.hazards[0]
   if(event?.kind==='rain')rain=event
   if(!rain)return action
   // A kill clears the warning and cancels future damage in one tick.
   // Complete the move back to the shoulder even on that exact tick.
   if(event!==rain&&!s.clearAt){rain=null;return action}
   const end=s.clearAt?min(rain.arrival,s.cleared):rain.arrival
   const w=smooth(s.time-rain.start,.014,.555)*(1-smooth(s.time-end,.011,.608))
   if(w<=0){if(s.time>end)rain=null;return action}
   action.eye.addScaledVector(forward,-.678*w)
   const evade=!steady&&s.action?.id==='dodge'?s.action:null
   const arc=evade?w*sin(PI*evade.progress)*sin(evade.yaw-s.cameraYaw):0
   action.eye.x+=.36*forward.z*arc
   action.eye.z-=.36*forward.x*arc
   action.roll+=.017*arc
   action.eye.y+=1.319*w
   action.target.lerp(vec(rain.x,h.y+.225,rain.z),.345*w)
   action.subject.lerp(action.target,w)
   action.fov+=6*w
   action.iris=mix(action.iris,2.74,w)
   action.zone=mix(action.zone,2.47,w)
   return action
 }
 return {reset,elephant,volley}
}
