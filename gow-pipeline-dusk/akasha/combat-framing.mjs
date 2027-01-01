// Shared live framing for the campaign and both duel directors. Shoulder
// is measured from behind the hero towards his sword side. All distances
// are in metres. Each director still owns its own clearance and damping.
import {MathUtils} from 'three'
const {smoothstep,lerp}=MathUtils
const {max,min}=Math
export function exchange(s,range,aspect,steady){
  const a=s.action,id=a?.id,age=a?s.time-a.start:0
  const tell=s.danger??s.intent
  const guard=id==='guard',evade=id==='dodge'
  const meet=a?.stroke?.hit,ram=a?.stroke?.motion==='ram'
  const high=!!a?.stroke?.heavy
  const red=tell?.red||tell?.spec?.red
  const threat=tell&&!tell.resolved&&!red?1-smoothstep(tell.at-s.time,.11,.57):0
  const cover=guard?1-smoothstep(age,.32,.66):0
  const parry=max(threat,cover)
  // Keep the lead shoulder during the run. Show the full lateral arc
  // through the linked return, then settle back as the last foot plants.
  const reach=meet?smoothstep(age,0,min(.21,meet*.6))*(1-smoothstep(age-meet,.18,.59)):0
  const drive=meet?smoothstep(age,max(0,meet-.44),meet)*(1-smoothstep(age-meet,.088,.423)):0
  const sidestep=evade?Math.sin(Math.PI*min(1,age/.51)):0
  const back=id==='return',last=id==='thrust'||id==='low'
  const flank=ram?1.254:back?1.47:last?1.39:.78+.36*drive
  const orbit=lerp(lerp(.777,flank,reach),1.517,parry)+.14*sidestep
  const low=ram?1.054:high?1.47:back?1.21:1.03
  const height=lerp(lerp(1.56,low,reach),1.42,parry)+.36*sidestep
  const depth=lerp(3.24+(high?.21:0)-.31*drive,2.78,parry)+.46*sidestep+.44*max(0,range-1.93)
  const fov=lerp(47.2+2.49*reach+(high?1.2:0)-1.18*drive,44,parry)+3.1*sidestep
  const bank=lerp((ram||back?-.014:.013)*drive,.012,parry)-.014*sidestep
  const weight=steady?0:smoothstep(aspect,.9,1.58)*(1-smoothstep(range,2.59,4.24))
  return {weight,orbit,height,depth,fov,bank}
}

// A single damped displacement. The first sample is centred even when
// contact falls exactly on a rendered frame. Use real time during hitstop.
export function impulse(age,strength){
  if(age<0||age>.41||!strength)return 0
  return .05*strength*Math.sin(44*age)*Math.exp(-11.5*age)
}
