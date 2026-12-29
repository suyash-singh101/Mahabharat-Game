import {vec} from '../native-rig/anatomy.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {equipBows,mountedPose} from './bow-cover.mjs'
import {road} from './ride.mjs'
import {clamp,mix,smooth} from './math.mjs'
const {sin,cos,min,max,PI}=Math

// A fixed pair draws in the margins of the road. The elephant crews and
// two racing chariots draw alongside them on the first pass through the six.
// Sampling precedes projectile creation, even at the end of a coarse tick.
export function skirmish(cast,seats,targets,elephant){
  const {world,archers,hero}=cast
  const {wings=[],soil}=world
  const shooters=cast.shooters=[...archers,...seats.crew.map(seat=>seat?.actor)]
  equipBows(shooters,cast.material)
  const chests=[],warn=[]
  function reset(){
    for(const f of wings)f.group.visible=false
    targets.volley=[]
    targets.company=[]
    warn.length=chests.length=0
  }
  function banks(s,p){
    const t=s.time-p.at,shot=t+.57
    const point=road(s.meters+s.speed*max(0,-t),p.mark)
    const aim=vec(point.x,soil(point.x,point.z)+1.76,point.z)
    for(const [i,f] of wings.entries()){
      const side=i?-1:1
      const loc=road(p.post+1.023*i,side*(4.309+.256*i))
      const o=f.group
      o.visible=p.post-s.meters>-7.26
      if(!o.visible)continue
      o.scale.setScalar(1.144)
      o.position.set(loc.x,soil(loc.x,loc.z)-.027,loc.z)
      sight(f,aim)
      const pose=archeryPose(f,s,aim,{release:shot,draw:p.wind-.57,seed:1.573*i,red:true,fromBank:true})
      targets.company.push({actor:f,i:-1-i})
      targets.volley.push(pose.muzzle)
      warn.push(pose.muzzle)
      chests.push(pose.heart)
    }
  }
  function flank(s,r){
    const i=r.i-2
    const fallen=r.fallen?s.time-r.fallen:-1
    if(fallen>2.66)return
    const loc={...r.pose}
    loc.yaw-=r.side*(.048+.121*sin(s.time*.938+i))
    const beast=elephant(s,i,loc,s.time*.91+i*.489)
    const mark=seats.play(s,i,{...mountedPose(s,r),fallen},smooth(fallen,.117,1.42))
    r.socket=mark??beast.node('Mahout').getWorldPosition(vec())
    r.crown=shooters[r.i]?.node('Head').getWorldPosition(vec())??r.socket
  }
  function before(s){
    if(s.scene.kind!=='ride')return
    const salvo=s.hazards.find(p=>p.kind==='volley')
    for(const r of s.riders){
      if(!r.active)continue
      if(r.mount)flank(s,r)
      if(r.socket&&(!r.fallen||s.time-r.fallen<.53))chests.push(r.socket)
      if(!salvo||!r.hp||r.salvo!==salvo)continue
      const muzzle=shooters[r.i]?.muzzle
      if(muzzle){
        targets.company.push({actor:shooters[r.i],i:r.i})
        targets.volley.push(muzzle)
        warn.push(muzzle)
      }
    }
    if(salvo)banks(s,salvo)
  }
  function update(s){
    for(const p of s.hazards){
      const dt=p.at-s.time
      if(p.kind==='bull'){
        const route=road(s.meters+dt*(s.speed+7.57)+4.29,p.mark)
        route.yaw+=PI
        const f=elephant(s,1,route,s.time)
        const head=f.node('Skull').getWorldPosition(vec())
        cast.fx.stars.glint(head,.83*smooth(dt,.104,.71),true,s.time)
      }else if(p.kind==='volley'){
        const w=smooth(dt,.493,.602)*(1-smooth(dt,.99,1.551))
        for(const muzzle of warn)cast.fx.stars.glint(muzzle,w*1.234,true,s.elapsed*1.764)
      }
    }
  }
  return {before,update,reset,warn,chests,shooters}
}
