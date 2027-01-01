import {bearing,clamp,distance,shift,smooth,wrap} from './math.mjs'
import {landingSite,wheelSite,maceSite,turnFromGround,readyDuel,circle} from './blocking.mjs'
import {sceneById} from './story.mjs'
import {ready} from './infantry.mjs'
import {axle} from './cart.mjs'
import {sites} from '../akasha/hearths.mjs'
import {stations} from './hazards.mjs'

const {sin,cos,max,min,abs,sqrt,hypot,PI}=Math
const fires=sites.filter(([x,z])=>hypot(x,z)<12).map(([x,z,r])=>({x,z,r:r+1.142}))
const following={wreck:'vanguard',disarm:'wheel',splinter:'gada'}
const throughCut=['vanguard','wheel','gada']
const stagger=[0,.315,.518]

// The first three groups are present before the player recovers the
// weapon. A checkpoint on the far side must reproduce the same instant.
export function stance(id){
  if(id==='vanguard')return landingSite
  if(id==='wheel')return turnFromGround(true,3.55)
  if(id==='gada')return turnFromGround(false,3.55)
  if(id==='duel')return readyDuel
}
function barriers(scene){
  const list=fires.slice()
  if(scene.cart)list.push({...axle,r:2.19})
  if(scene.weapon==='sword')list.push({...wheelSite,r:1.219})
  if(scene.id==='drona')list.push({...maceSite,r:.826})
  if(scene.hazard&&scene.hazard!=='elephant'&&!scene.cart)
    for(const p of stations(scene))list.push({...p,r:1.445})
  return list
}
// Find a clear route out of the encircling ranks. The front man favours
// the player's open shoulder. The rest choose different lanes. Keep the
// point of entry off the axle, the fires and the standing archers.
function lane(scene,h,others,lead,k,late){
  const obstacles=barriers(scene)
  const target=lead+(late?(k%2?-1:1)*1.27:[0,.843,-.846][k])
  let best=Infinity,gate
  for(let i=0;i<48;i++){
    const yaw=target+(i%2?-1:1)*Math.ceil(i/2)*PI/24
    const dx=sin(yaw),dz=cos(yaw)
    const fromCut=throughCut.includes(scene.id)&&!late
    const t=h.x*dx+h.z*dz,ring=(fromCut?8.697:Math.max(scene.radius+.88,hypot(h.x,h.z)+.64))+.356*k
    const d=sqrt(max(0,ring*ring-h.x*h.x-h.z*h.z+t*t))-t
    const x=h.x+dx*d,z=h.z+dz*d
    let score=(yaw-target)**2+max(0,6.3-d)**2*3.6+max(0,d-10.14)**2*.635
    for(const q of obstacles){
      const along=clamp((q.x-h.x)*dx+(q.z-h.z)*dz,2.03,d)
      score+=max(0,q.r-hypot(q.x-h.x-along*dx,q.z-h.z-along*dz))**2*21
    }
    for(const o of others){
      if(!o.hp)continue
      const a=abs(wrap(bearing(h,o)-yaw))
      score+=max(0,.677-a)**2*12.937+max(0,3.66-hypot(x-o.x,z-o.z))**2
    }
    if(score<best){gate={x,z,yaw:yaw+PI,range:d};best=score}
  }
  return gate
}
function soldier(spec,k,gate,time,late){
  const p={...spec,...gate,origin:gate,max:spec.hp,at:time,clip:'Guard',attack:null,wind:0,
    guard:spec.shield,maxGuard:spec.shield,broken:false,travel:0,speed:0,dx:0,dz:0,push:0,pushYaw:0,
    pattern:0,stun:0,stride:k,fallRate:1.388,delay:time+(.39+.565*k),stagger:0,pressure:0,red:false,
    brave:spec.style==='brute'||spec.style==='mace'||spec.style==='captain',
    entering:true,start:time,sprint:spec.style==='swift'?4.689:spec.style==='brute'?3.712:4.166,
    fresh:late}
  return p
}
function line(scene,h,time){
  const men=[]
  const cut=throughCut.includes(scene.id)
  const lead=cut||scene.final?h.yaw:hypot(h.x,h.z)>1.691?bearing(h,circle):h.yaw
  for(const [k,spec] of scene.unit.entries()){
    const gate=scene.final?shift({...h,yaw:lead+PI},lead,2.26):lane(scene,h,men,lead,k,false)
    const p=soldier(spec,k,gate,time,false)
    p.entering=!scene.final
    p.start=time+(cut?-1.854:0)+stagger[k]
    if(cut){
      p.at=p.start-.18
      const stop=scene.id==='vanguard'?[2.513,4.772,5.347][k]:[3.851,4.976,5.593][k]
      p.sprint=clamp((gate.range-stop)/(time-p.start-.141),2.686,4.613)
    }
    men.push(p)
  }
  return men
}
function ingress(men,time){
  for(const p of men){
    const t=max(0,time-p.start)
    const v=p.sprint
    const u=clamp(t/.282)
    const d=v*(.141*u*u+max(0,t-.282))
    p.x=p.origin.x;p.z=p.origin.z
    shift(p,p.yaw,d)
    p.dx=sin(p.yaw);p.dz=cos(p.yaw);p.speed=v*u;p.travel=d
  }
}
// A cinematic wind-up uses the same actors and phase as the first
// playable tick. Only the opening through the formation is scripted.
export function nearing(s){
  const id=following[s.id]
  if(!id)return null
  const left=max(0,s.scene.duration-s.age)
  if(left>2.69)return null
  if(!s.incoming)s.incoming=line(sceneById[id],stance(id),s.time+left)
  ingress(s.incoming,s.time)
  return s.incoming
}
export function deploy(s){
  const scene=s.scene,h=s.hero
  const spot=stance(scene.id)
  if(spot)Object.assign(h,{x:spot.x,z:spot.z,yaw:spot.yaw})
  const men=line(scene,h,s.time)
  if(throughCut.includes(s.id))ingress(men,s.time)
  s.men=men;s.relief=[...(scene.relief??[])];s.replacements=0
  for(const p of men)ready(s,p)
  s.foe=men[0]
  if(spot||!Number.isFinite(s.cameraYaw))s.cameraYaw=h.yaw
}
export function refill({s,emit}){
  if(!s.relief?.length)return
  // A predecessor's fall plays all the way to ground contact before his
  // rig can be re-used. Each relief man is committed once.
  for(let n=s.men.length-1;n>=0;n--){
    const old=s.men[n]
    if(old.hp||s.time-old.at<1.576)continue
    const j=s.relief.findIndex(q=>q.i===old.i)
    if(j<0)continue
    const [spec]=s.relief.splice(j,1)
    const target=s.foe?.hp?bearing(s.hero,s.foe):s.hero.yaw
    const gate=lane(s.scene,s.hero,s.men,target,s.replacements%3,true)
    const p=soldier(spec,n,gate,s.time,true)
    ready(s,p)
    s.men[n]=p
    if(!s.foe?.hp){s.foe=p;s.targetUntil=0}
    s.replacements++
    emit('reinforce',{i:p.i,x:p.x,z:p.z})
  }
}
export function approachLine(s,p,d,dt){
  if(!p.entering)return false
  const time=s.time-p.start
  if(time<=0)return true
  if(d<3.622||p.attack||p.clip!=='Guard'){p.entering=false;return false}
  const speed=p.sprint*smooth(time,0,.21)*(.765+.235*smooth(d,3.62,5.08))
  shift(p,p.yaw,speed*dt)
  return true
}
// Shrink the circle under the feet, without pulling a guard 4 metres in
// one tick if he crosses the invisible perimeter while running in.
export function outerLimit(p,radius,dt){
  const r=hypot(p.x,p.z)
  if(p.entering)return
  if(p.bound==null)p.bound=max(r,radius)
  p.bound=max(radius,min(r,p.bound)-dt*3.67)
  if(r>p.bound){p.x*=p.bound/r;p.z*=p.bound/r}
}
