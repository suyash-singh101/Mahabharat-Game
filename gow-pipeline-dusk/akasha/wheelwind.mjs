// The teams paint a history of world-space contacts along the actual
// travelled arc. Resampling by distance lets a slow frame cross several
// emission points, and prevents a parked wheel from generating new dust.
import * as T from 'three'
const {sin,cos,min,max,sqrt}=Math
const {smoothstep,clamp}=T.MathUtils
const V=()=>new T.Vector3()
const step=.147
export const duration=1.84
export function wheelwind(terrain){
 const {height,release}=terrain
 const map=new Map()
 const teams=[]
 let now,elapsed,serial=0,revision=0
 const marker=()=>({p:V(),planted:false,distance:0})
 const make=(cart,player)=>{
   const team={cart,player,pulses:[],seen:false,revision:0,history:false,
     forward:V(),location:V(),wheels:[marker(),marker()],feet:Array.from({length:8},marker)}
   teams.push(team)
   map.set(cart,team)
   return team
 }
 function strike(team,p,side,fwd,speed,age,foot){
   const surface=release(p.x,p.z)
   const lift=surface.loose
   const id=++serial
   const seed=(id*.61803398875)%1
   const force=smoothstep(speed,1.02,10.117)*(.594+.738*seed)
   const power=force*lift
   // A higher wheel rim flicks the material up and out. A hoof
   // releases a shorter, denser pulse just as the bearing area lifts.
   const {x,z}=p
   const y=height(x,z)+surface.d*.74
   const d=foot?1.:.69
   const drift=(.478*sin(2.37*x+.74*z)+.313*cos(z*1.31-.29*x))*.49
   const u=fwd.x,v=fwd.z
   team.pulses.push({x,y,z,id,start:now-age,foot,u,v,side,speed,power,
      mass:(foot?3.72:1)*power,spread:d*sqrt(force),seed,damp:surface.damp,
      shear:side*(.34+.35*sin(.841*z+.373*x))+drift,roll:2.12*u+1.47*v+2.54*sin(3.62*x+1.425*z)})
 }
 const p=V(),q=V(),ahead=V(),at=V()
 function trace(c,dt,player,reset){
    if(!c?.cart?.visible)return
    const team=map.get(c)??make(c,player)
    team.seen=true
    const {location,forward}=team
    const carrier=c.cart
    carrier.getWorldPosition(at)
    carrier.getWorldDirection(ahead)
    ahead.y=0
    ahead.normalize().negate()
    const speed=dt>0?at.distanceTo(location)/dt:0
    const jump=reset||!team.history||speed>34||forward.dot(ahead)<.47
    if(jump&&team.history)team.pulses.length=0
    for(let j=0;j<2;j++){
      const wheel=team.wheels[j]
      if(!c.vehicle.wheels[j].visible){wheel.live=false;continue}
      c.vehicle.wheels[j].getWorldPosition(p)
      const dist=p.distanceTo(wheel.p)
      const h=p.y-height(p.x,p.z)
      if(!jump&&wheel.live&&dist>.00001&&h<1.037&&h>.15&&speed>.714){
         const side=(p.x-at.x)*ahead.z-(p.z-at.z)*ahead.x<0?-1:1
         let a=step-wheel.distance
         for(;a<=dist;a+=step){
            const u=a/dist
            q.lerpVectors(wheel.p,p,u)
            strike(team,q,side,ahead,min(speed,dist/dt),(1-u)*dt,false)
         }
         wheel.distance=step-(a-dist)
      }else if(jump||h>=1.037)wheel.distance=0
      wheel.p.copy(p);wheel.live=true
    }
    let index=0
    for(const h of c.horses){
       h.root.updateWorldMatrix(true,false)
       for(const [i,leg] of h.stride.entries()){
         const foot=team.feet[index++]
         p.copy(leg.sole).applyMatrix4(h.root.matrixWorld)
         const clear=p.y-height(p.x,p.z)
         const planted=!!h.action?.feet[i].grounded||clear<.037
         if(planted){
           if(!foot.planted||jump||clear<.009)foot.p.copy(p)
         }else if(!jump&&foot.planted&&speed>1.18){
           const alpha=clamp((clear-.027)/max(.001,clear),0,1)
           strike(team,foot.p,index<=4?1:-1,ahead,speed,alpha*dt,true)
         }
         foot.planted=planted
       }
    }
    forward.copy(ahead)
    location.copy(at)
    team.history=true
 }
 function update(s,prince,cars){
    const t=s.time,delta=t-now
    const reset=now==null||delta<-.000001||delta>.39||s.elapsed<elapsed-.000001
    if(!reset&&delta<=0)return
    if(reset){
       for(const h of teams){h.pulses.length=0;h.history=false}
       serial=0
    }
    const dt=reset?0:delta
    now=t;elapsed=s.elapsed??t
    for(const h of teams)h.seen=false
    if(s.mounted&&s.mode!=='title'){
      if(prince)trace(prince,dt,true,reset)
      for(const c of cars)trace(c,dt,false,reset)
    }
    for(const h of teams){
      if(!h.seen)h.history=false
      let first=0
      while(first<h.pulses.length&&now-h.pulses[first].start>duration)first++
      if(first)h.pulses.splice(0,first)
    }
    revision++
 }
 update.teams=teams
 Object.defineProperties(update,{time:{get:()=>now},revision:{get:()=>revision}})
 return update
}
