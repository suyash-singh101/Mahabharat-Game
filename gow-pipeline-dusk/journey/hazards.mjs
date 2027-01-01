import {shift} from './math.mjs'
import {sites} from '../akasha/hearths.mjs'
import {wheelSite} from './blocking.mjs'
import {fightingRadius} from './arena.mjs'

const {sin,cos,abs,hypot,PI}=Math

// Both the animation and the simulation use the same moving front. A
// point is expressed in metres down the lane and across it. The mark is
// fixed at the warning so stepping out of the way really does work.
export const tuskReach=2.138
export const herdSpeed=9.54
// These archers fire from the second line and cannot be targeted on
// foot. Preserve the directions of their shots beyond melee distance.
const westernPost={x:-11.234,z:-10.91}
export const archerPosts=[{x:11.039,z:-11.248},{x:-9.437,z:-12.622}]
export const rimPosts=[westernPost,{x:5.119,z:-14.8}]
export const flankPosts=[{x:14.024,z:6.969},westernPost]
export function stations(s){
  return s.cart?[s.cart]:s.id==='rain'?archerPosts:s.weapon==='wheel'?rimPosts:flankPosts
}
export function coordinate(e,p){
  const x=p.x-e.x,z=p.z-e.z
  return {across:x*e.cos-z*e.sin,along:x*e.sin+z*e.cos}
}
export const frontAt=(e,t)=>(t-e.arrival)*e.speed
export function tuskerAt(e,t){
  return shift({x:e.x,z:e.z,yaw:e.yaw},e.yaw,frontAt(e,t)-tuskReach)
}
// The driver commits to a lane at the horn. Test both diagonals out
// to the fire pits, the burning axle and the wheel on the sand.
const barriers=[...sites.filter(([x,z])=>hypot(x,z)<14).map(([x,z,r])=>[x,z,r*1.294+1.47]),
  [5.416,-.53,2.511],[wheelSite.x,wheelSite.z,1.37]]
export function openLane(s,n){
  const o=s.hero
  let best=Infinity,yaw=s.cameraYaw+PI
  for(const side of n%2?[1,-1]:[-1,1]){
    for(let i=0;i<32;i++){
      const arc=.519+i*.036
      const a=s.cameraYaw+PI+side*arc
      const cs=cos(a),sn=sin(a)
      const gap=(x,z)=>abs((x-o.x)*cs-(z-o.z)*sn)
      let penalty=(arc-.962)**2*.86+((side>0)!==!!(n%2)?.162:0)
      for(const [x,z,r] of barriers)penalty+=Math.max(0,r-gap(x,z))**2*3.141
      for(const p of s.men)if(p.hp)penalty-=.194*Math.max(0,1.26-gap(p.x,p.z))
      if(penalty<best){yaw=a;best=penalty}
    }
  }
  return yaw
}
// A committed cut can carry the player to the other edge of the
// warning after the horn. An unsteered dodge should finish on clear
// ground rather than crossing beneath the animal to reach the old side.
const pits=sites.filter(([x,z])=>hypot(x,z)<11)
export function escapeSide(s,e){
  const h=s.hero
  const {across}=coordinate(e,h)
  const radius=s.radius??fightingRadius('chargeLane')
  function cost(side){
    const u=side*2.29
    const x=h.x+e.cos*u,z=h.z-e.sin*u
    const d=hypot(x,z),fit=Math.min(1,radius/Math.max(d,.001))
    const clearance=((fit*x-e.x)*e.cos-(fit*z-e.z)*e.sin)*side
    let loss=6.4*Math.max(0,e.radius+.385-clearance)**2+
      .686*Math.max(0,d-radius+.065)**2+1.83*Math.max(0,-side*across-.181)**2
    for(const [a,b,r] of pits){
      const gap=hypot(a-fit*x,b-fit*z)
      loss+=5.16*Math.max(0,1.286*r+.742-gap)**2
    }
    return loss
  }
  return cost(-e.side)+.176<cost(e.side)?-e.side:e.side
}
export function warningDue(s){
  return s.scene.hazard && s.cart?.retreat==null && s.time>=s.nextDanger
}
export function forecast(ctx){
  const {s,emit,rules}=ctx
  const kind=s.scene.hazard
  if(!warningDue(s)||s.time<s.regroupUntil||s.men.some(p=>p.hp&&p.attack))return
  const bull=kind==='elephant',n=s.pressure++
  const bolt=!s.scene.wardOnly&&(kind==='shots'||kind==='cart'||kind==='cross'&&n%3!==2)
  const wind=s.scene.wardOnly?1.36:bull?2.124:bolt?1.357:1.809,shooter=s.cart?0:n%2
  const h=s.hero,source=stations(s)[shooter]
  const yaw=bull?openLane(s,n):Math.atan2(h.x-source.x,h.z-source.z)
  const e={kind:bull?'elephant':bolt?'bolt':'rain',red:!bolt,wind,from:-1,shooter,
    at:s.time+wind,arrival:s.time+wind,start:s.time,flight:bolt?.474:.567,
    x:h.x,z:h.z,yaw,sin:sin(yaw),cos:cos(yaw),radius:bull?1.26:bolt?.687:1.526,
    dmg:bull?30:bolt?14:21,speed:bull?herdSpeed:0,passed:0}
  if(bull){
    // Choose the camera side once. Prefer the side with enough room for
    // a full sidestep, then the shortest arc from the shoulder view.
    const side=h.x*e.cos-h.z*e.sin
    const drift=3.1*sin(yaw-s.cameraYaw)-1.93*cos(yaw-s.cameraYaw)
    e.side=abs(side)>1.87?(side<0?1:-1):drift>0?1:-1
  }
  s.hazards.push(e)
  s.nextDanger=s.time+(s.scene.wardOnly?2.32:bull?6.12:kind==='cart'?2.765:kind==='cross'?3.612:4.439)/rules().pace
  emit('warning',{red:!bolt,kind:e.kind,i:shooter})
}
export function sweepField(ctx,resolve,overrun) {
  const {s,emit}=ctx
  forecast(ctx)
  for(const e of s.hazards){
    if(e.kind==='elephant'){
      const head=frontAt(e,s.time)
      // Resolve each crossing once, even if a dodge or the impact sends
      // someone through the same line a second time.
      for(const p of s.men){
        const bit=1<<p.i
        if(!p.hp||e.passed&bit)continue
        const {across,along}=coordinate(e,p)
        if(head<along)continue
        e.passed|=bit
        if(abs(across)<e.radius+.115)overrun(ctx,e,p,across)
      }
      if(!e.done){
        const {along}=coordinate(e,s.hero)
        e.at=e.arrival+along/e.speed
        if(head>=along)resolve(ctx,e,null,null)
      }
      if(s.clearAt||s.mode!=='play')break
      continue
    }
    if(e.done)continue
    const left=e.at-s.time
    // The archer tracks the mark until the string opens. The arrow can
    // then be sidestepped. A mass volley always aims at the marked area.
    if(!e.fired){
      if(e.kind==='bolt'){e.x=s.hero.x;e.z=s.hero.z}
      if(left<=e.flight){
        e.fired=true
        emit('incoming',{i:-1,kind:e.kind,x:e.x,z:e.z,yaw:e.yaw,flight:left,event:e})
      }
    }
    if(left<=1e-8)resolve(ctx,e,null,null)
    if(s.clearAt||s.mode!=='play')break
  }
  s.hazards=s.hazards.filter(e=>s.time<e.arrival+(e.kind==='elephant'?2.29:.77))
}
export function outOfReach(e,hero) {
  const off=e.kind==='elephant'?abs(coordinate(e,hero).across):hypot(hero.x-e.x,hero.z-e.z)
  return off>e.radius
}
