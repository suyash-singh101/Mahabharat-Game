// Frame an exchange in metres. At arm's length the eye is just over
// Abhimanyu's sword arm. Move towards the side as a lance comes up, so
// the space to the actual point reads across the frame. Only the visible
// wind-up and motion drive this move, never a prediction of player input.
import {exchange,impulse} from './combat-framing.mjs'
import * as T from 'three'
const {sin,cos,atan2,abs,exp,min,max,hypot,PI}=Math
const {clamp,smoothstep,lerp}=T.MathUtils
const v=(...a)=>new T.Vector3(...a)
const ray=a=>v(sin(a),0,cos(a))
const wrap=a=>atan2(sin(a),cos(a))

export function duelLens(){
 let view=null,viewYaw,distance,lift,lens,finishYaw,bank
 function reset(){view=null;finishYaw=null}
 function aim(s,camera,focus,dt,steady,kick,kickAt){
  const h=s.hero,p=s.foe,won=s.state==='won',ready=s.state==='ready'
  const yaw=atan2(p.x-h.x,p.z-h.z)
  const range=hypot(p.x-h.x,p.z-h.z)
  const wide=smoothstep(camera.aspect,.85,1.6)
  const motion=steady?0:wide
  const t=s.elapsed,age=t-kickAt
  const glide=steady?1:smoothstep(t,-.72,7.9)
  const close=ready?1-glide:0
  const salute=won&&!steady?smoothstep(s.time-s.ended,.43,3.52):0
  if(won&&finishYaw==null)finishYaw=viewYaw??yaw-PI/2
  const stroke=s.action?.id
  const high=stroke==='cleave'||stroke==='crush'||stroke==='rise'
  const dodge=stroke==='dodge'
  const threatened=s.intent||stroke==='guard'||dodge
  const tight=1-smoothstep(range,1.21,2.42)
  const side=threatened?.302:high?.365:.432+.182*tight
  const bias=ready?.249-.054*close+(steady?0:.028*sin(t*.256)):lerp(.19,side-.26,motion)
  let a=yaw-PI/2-(.26+wide*bias)
  const shot=exchange(s,range,camera.aspect,steady)
  const weight=s.state==='fighting'?shot.weight:0
  a=lerp(a,yaw-PI+shot.orbit,weight)
  if(won)a=finishYaw+salute*(1.49+.056*sin((s.time-s.ended)*.62))
  // Include a little space above the guard for overhead cuts. On narrow
  // screens the horizontal angle of view determines the safe distance.
  const retreat=ready?4.29-wide*(.88+.676*close):3.93-.142*wide
  const still=ready||won
  const move=still?0:motion
  const depth=lerp(retreat,3.30-.471*tight+(high?.137:0)+max(0,range-2.07)*.31,move)
  const y=1.045+wide*(ready?.19+.108*close:-.008)+.255*salute+
    move*(.077+.037*tight+(high?.145:0))
  const lead=threatened?.523:.547+.086*tight
  const k=won?.21-.137*salute:ready?.52+wide*(.24-close*.13):lerp(.48,lead,move)
  const goal=v(h.x,y,h.z).lerp(v(p.x,y+.018,p.z),k)
  const frame=max(lerp(depth,shot.depth,weight),(2.84-.62*wide)+range*.33,
   (range+(ready?1.37:1.69))/((ready?.81:.76)*camera.aspect))*(1.-.32*salute)
  const fov=lerp(ready?41-3*wide:41-4.15*salute+move*(2.73+2.57*tight),shot.fov,weight)
  const low=threatened?.19:high?.052:.068+.177*tight
  const rise=lerp(lerp(.67-wide*(ready?.745-.036*close:.303),low,move),shot.height-y,weight)-.625*salute+.215*max(0,frame-4)
  if(!view){view=goal.clone();viewYaw=a;distance=frame;lift=rise;lens=fov;bank=0}
  const lag=1-exp(-dt*9)
  view.lerp(goal,lag)
  const change=wrap(a-viewYaw)
  const angular=won?8.3:dodge?7.58:5.36
  viewYaw+=clamp(change*(1-exp(-angular*dt)),-dt*2.74,dt*2.74)
  const jolt=steady?0:impulse(age,kick)
  bank+=(shot.bank*weight-bank)*lag
  distance+=(frame-distance)*(1-exp(-dt*(distance<frame?9.1:6.05)))
  lens+=(fov-lens)*(1-exp(-dt*5.48))
  lift+=(rise-lift)*(1-exp(-dt*7.2))
  const sight=ray(viewYaw)
  camera.position.copy(view).addScaledVector(sight,distance-.64*jolt)
  camera.position.y+=lift+.614*jolt
  focus.copy(view).addScaledVector(ray(yaw),jolt)
  if(abs(camera.fov-lens)>.00005){camera.fov=lens;camera.updateProjectionMatrix()}
  camera.lookAt(focus)
  if(!steady)camera.rotateZ(bank+.183*jolt)
  camera.updateMatrixWorld()
  return {sight,view,distance}
 }
 return {aim,reset}
}
