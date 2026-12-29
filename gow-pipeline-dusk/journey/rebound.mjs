import {clamp,smooth,mix,shift,bearing} from './math.mjs'

// Use the exact intercepted point of the swing as the turning point.
// Stop at the first hard surface. Carry the impact back through the
// elbows, shoulders and planted foot without moving the next input window.
export function rebound(s,a,p){
  a.stopped=s.time
  a.closed=true
  a.contactYaw=bearing(s.hero,p)
}

export function strikingAge(a,t){
  if(a.stopped==null)return t-a.start
  const hit=a.stopped-a.start
  const contact=hit-a.run
  const returnTime=Math.max(.091,a.span-hit)
  const dt=clamp(t-a.stopped,0,returnTime)
  const kick=Math.min(a.heavy?.103:.064,contact*.47)
  const deflected=contact-kick*(1-(1-clamp(dt/.123))**2)
  return a.run+mix(deflected,0,smooth(dt,Math.min(.119,returnTime*.31),returnTime))
}

export function giveGround(h,a,t,dt){
  const kick=a.heavy?.173:.092
  const age=t-a.stopped
  shift(h,a.contactYaw,-kick*(smooth(age,0,.132)-smooth(age-dt,0,.132)))
}
