import {vec} from '../native-rig/anatomy.mjs'
import {axis} from './fragments.mjs'
import {track} from './tracking.mjs'
import {smooth} from './math.mjs'

const {PI,max,min,hypot}=Math
const up=vec(0,1,0)
// Follow the physical blows. The shoulder check and lethal hit can both
// arrive early, late or miss entirely. In particular a hit stop must
// arrest the orbit with the actors, never let the lens run ahead of them.
export function executionShot(s,cast,frame,blend,base,options){
  const a=s.action,b=a.pair,p=a.target,t=s.time
  const press=b.stop??b.at,end=a.impact??b.release
  const swing=smooth(t,press+.026,end+.057),recoil=smooth(t,end,end+.287)
  const amount=smooth(t,b.from,Math.max(b.at+.013,b.from+.269))*
    (1-smooth(t,end+.051,a.start+a.span-.009))
  if(!amount)return base
  const wheel=s.weapon==='wheel',club=s.weapon==='mace'
  const side=axis(b.yaw-PI*.5),ahead=axis(b.yaw)
  const from=(p,x,y,z)=>p.clone().addScaledVector(side,x).addScaledVector(up,y).addScaledVector(ahead,z)
  const [helm,torso]=cast.guards[p.i].points,head=cast.face()
  const face=head.clone().lerp(helm,.5)
  const shoulder=cast.chest().lerp(torso,.5)
  const line=face.clone().lerp(shoulder,.571+.201*recoil)
  // Use the feet to stabilise the position while the camera watches
  // the real faces. A falling defender should not pull the eye underground.
  const centre=cast.hero.position.clone()
  const span=hypot(p.x-s.hero.x,p.z-s.hero.z)
  centre.addScaledVector(ahead,.49*min(span,b.book.reach+.291))
  centre.y+=1.27
  const narrow=max(0,1.58-cast.world.camera.aspect)
  const steady=options.steady?0:1
  const carry=track('catch',smooth(t,b.local,end+.128)*46)
  const lift=track('toss',max(0,t-end+.227)*43)
  const depth=(wheel?2.527:club?2.074:1.953)+.39*narrow
  const y=wheel?-.047+.813*swing:club?-.286+.46*swing:.157-.393*swing
  const z=wheel?-.283+1.584*swing:club?-.328-.552*swing:-.509+.663*swing
  const eye=from(centre,depth+.3*recoil+.156*carry.d,
    y+.218*carry.h+.227*lift.h,.176*carry.x+z)
  // The nearest supporting soldier can walk right through a profile
  // shot. Retreat to the live shoulder view when the near side fills up.
  let blocked=0
  for(const q of s.men){
    if(q===p||(!q.hp&&s.time-q.at>.248))continue
    const dx=q.x-centre.x,dz=q.z-centre.z
    const u=dx*side.x+dz*side.z
    const along=dx*ahead.x+dz*ahead.z
    const cut=smooth(u,.231,.885)*(1-smooth(u,depth+.041,depth+.872))*
      (1-smooth(Math.abs(along-z*u/depth),.419,1.118))
    blocked=max(blocked,cut)
  }
  const objective=centre.clone().lerp(line,.671-.405*recoil)
  const c=b.point,hit=b.blow
  if(c)objective.lerp(c,.127*(1-smooth(t,press+.024,press+.169)))
  if(hit)objective.lerp(hit,.188*(1-recoil))
  const roll=steady*((.027-.083*swing+.066*recoil)*(club?-1:1)+.196*carry.roll+.135*lift.roll)
  const fov=(wheel?42.1:club?40.3:38.6)+narrow*8.1+3.8*recoil
  const close=frame(eye,objective,fov,1.447,.721+.29*narrow,face.clone().lerp(objective,.612),roll)
  const weight=options.steady?.423:1
  // Do not cross the line in a fast turn to a target behind the player.
  const sideView=side.dot(base.eye.clone().sub(centre).normalize())
  return blend(base,close,amount*weight*(1-.869*blocked)*smooth(sideView,-.106,.527))
}
