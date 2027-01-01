import {vec} from '../native-rig/anatomy.mjs'
import {smooth} from './math.mjs'
import {track} from './tracking.mjs'
import {axis} from './fragments.mjs'

const {PI,max,min}=Math
export function bindShot(s,cast,frame,blend,base,options){
  const {head,helm,hero,son,clash,iron,edge}=cast.clasp.marks
  const q=s.clinch,t=q.clock
  const {theta,won,missed,reversal,escape}=q
  const side=axis(theta-PI/2),forward=axis(theta),up=vec(0,1,0)
  const from=(p,u,h,z)=>p.clone().addScaledVector(side,u).addScaledVector(up,h).addScaledVector(forward,z)
  const face=head.clone().lerp(helm,.5)
  const chest=hero.clone().lerp(son,.5)
  const meet=track('catch',min(46,Math.max(0,t-.212)*61))
  const bind=track('lock',Math.max(0,t-.918)*27)
  const heave=track(won?'push':'fail',Math.max(0,t-1.669)*32)
  const kick=track(missed?'miss':'toss',Math.max(0,t-2.767)*30)
  const slim=max(0,1.68-cast.world.camera.aspect)
  const steady=options.steady?0:1
  const threat=frame(from(face,1.58+.386*slim,.196+.237*meet.h,-1.252+.244*meet.d),
      helm.clone().lerp(iron,.247),40.3+7*slim,1.413,.578,helm,steady*(-.04+.204*meet.roll))
  const catchShot=frame(from(face,2.417+.247*slim+.45*meet.d,.046+.263*meet.h,-.368-.342*meet.x),
      face.clone().lerp(clash,.41),43.1+6*slim,1.379,.517,clash,steady*(-.034+.246*meet.roll))
  const bindShot=frame(from(face,1.836+.291*slim+.214*bind.d,.078+.261*bind.h,.247+.214*bind.x+.09*bind.yaw),
      from(face,0,-.061-.039*q.press,.013),37.8+8*slim,1.451,.533,face,steady*(.017+.31*bind.roll))
  const winner=won?head:helm
  const heaveShot=frame(from(face,2.154+.556*slim+.38*heave.d,-.136+.31*heave.h,.079+.336*heave.x),
      face.clone().lerp(winner,.151),39.5+7*slim,1.427,.74,winner,steady*(.046+.216*heave.roll))
  const wide=frame(from(chest,2.638+.617*slim+.511*kick.d,.151+.492*kick.h,-.443+.277*kick.x),
      chest.clone().lerp(face,.316),42.2+9*slim,1.946,.906,face,steady*(.328*kick.roll))
  const victim=reversal?helm:head,weapon=reversal?edge:iron
  const event=escape?chest:victim.clone().lerp(weapon,.32)
  const cut=frame(from(event,escape?1.633+.531*slim:2.084+.331*slim,escape?1.576+.191*kick.h:-.004+.231*kick.h,escape?-2.974:reversal?.843:-.816),
      event.clone().lerp(chest,.372),43+9*slim,1.765,.851,event,steady*((reversal?-.084:.093)+.306*kick.roll))
  let shot=blend(base,threat,smooth(t,0,.539))
  shot=blend(shot,catchShot,smooth(t,.514,.941))
  shot=blend(shot,bindShot,smooth(t,.941,1.284))
  shot=blend(shot,heaveShot,smooth(t,1.863,2.232))
  shot=blend(shot,wide,smooth(t,2.183,2.419))
  shot=blend(shot,cut,smooth(t,escape?2.619:2.772,3.137))
  // Travel with the defeated fighter’s weight before dropping back
  // across the player's shoulder. Keep the separation readable while
  // both combatants are moving and the next target comes back into play.
  if(reversal){
    const recoil=frame(from(chest,3.633+.833*slim,.271,-.536),
          chest.clone().lerp(face,.437),45.7+9*slim,2.59,1.41,face)
    shot=blend(shot,recoil,smooth(t,3.169,3.529))
  }
  shot=blend(shot,base,smooth(t,reversal?3.338:3.281,4.032))
  return shot
}
