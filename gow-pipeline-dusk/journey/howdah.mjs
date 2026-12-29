import {vec} from '../native-rig/anatomy.mjs'
import {sight,archeryPose} from './marksman.mjs'
import {clamp,smooth,mix} from './math.mjs'
import {road} from './ride.mjs'
import {since} from './mounted.mjs'
const {sin,cos,min,max,PI}=Math

// The first bull runs against the current. The second bears the bowman.
// Never turn a full-grown elephant through a half circle in two strides.
export function bullPath(s,first=false){
 const turn=s.taken.swerve
 if(first){
   const odds=turn?s.age-turn.age:min(0,s.age-1.18)
   const lat=1.278-.63*smooth(odds,-.48,.617)
   const d=4.34+20.53*(.756-odds)
   const loc=road(s.meters+d,lat)
   loc.yaw+=PI+.114
   return loc
 }
 const t=s.age
 const pass=smooth(t,4.687,7.79)
 const d=9.716+(4.13-t)*4.88-6.718*pass
 const loc=road(s.meters+d,2.654+.602*sin(.855*t)+1.069*pass)
 loc.yaw-=.131+.266*pass
 return loc
}

export function howdahs(cast,targets){
 const {stage,soil}=cast.world
 const crew=cast.elephants.map((f,i)=>{
   const anchor=f.node('Thorax')
   const o=anchor.getObjectByName(i?'Archer-B':'Archer-A')
   const actor=stage.crew?.find(([n,u])=>u.group===o)?.[1]
   return o&&{o,anchor,actor,q:o.quaternion.clone(),p:o.position.clone(),aim:null,pose:null}
 })
 function reset(){
   for(const seat of crew)if(seat){
     seat.o.visible=true;seat.o.position.copy(seat.p);seat.o.quaternion.copy(seat.q)
     seat.aim=null
   }
   targets.salvo=null
 }
 function play(s,i,params,fall=0){
   const seat=crew[i]
   if(!seat)return
   const {o,actor,anchor,p}=seat
   const aim=cast.chest()
   seat.aim=aim
   seat.pose=params
   o.position.copy(p).add(vec(-1.673*fall,-4.767*fall*fall,1.34*fall))
   o.visible=fall<.945
   if(!actor)return o.getObjectByName('Chest').getWorldPosition(vec())
   sight(actor,aim,.63*fall)
   const draw=archeryPose(actor,s,aim,params)
   if(params.release>-.174&&params.release<.34)targets.salvo=draw.muzzle
   return draw.heart
 }
 // The common stage cycles the distant howdah crews after the battle
 // update. Keep the two active seats bound to this encounter's clock.
 function after(s){
   for(const seat of crew)if(seat?.aim&&seat.actor)archeryPose(seat.actor,s,seat.aim,seat.pose)
 }
 return {crew,reset,play,after}
}

export function bullEncounter(cast,targets,seats,elephant,arrowCue,once){
 const {soil}=cast.world
 const {hero}=cast
 function draw(s){
   const t=s.age
   const steady=since(s,'swerve')
   const a=bullPath(s,true)
   const dt=steady<0?min(0,t-1.18):steady
   if(dt<1.92){
     const f=elephant(s,0,a,s.time*1.18)
     const crown=f.node('Skull').getWorldPosition(vec())
     targets.bull.copy(crown)
     if(dt<.71)cast.fx.stars.glint(crown,.912*smooth(t,.374,.95)*(1-smooth(dt,.04,.51)),true,s.time)
     if(!s.taken.swerve?.good&&dt>=.747)once(s,'bull',()=>{
       cast.fx.flare('slam',hero.position,hero.getWorldDirection(vec()),1.44)
     })
   }
   const second=bullPath(s)
   const e=elephant(s,1,second,t*1.09)
   const release=since(s,'mahout')
   const hit=s.taken.mahout?.good
   const fall=hit?smooth(release,.278,1.328):0
   const fired=release<0?min(-.374,t-4.496):release-.376
   const point=seats.play(s,1,{release:fired,draw:1.42,fallen:hit?release-.259:-1,seed:1},fall)||
       e.node('Mahout').getWorldPosition(vec())
   targets.enemy.copy(point)
   if(t<2.12)return
   arrowCue(s,'mahout',point,.226,hit,'finish')
   if(hit&&release>=.259&&fall<.924){
     const dir=point.clone().sub(hero.position).normalize()
     cast.fx.shots.send(point,dir,0,1.247,.05)
   }
   if(!hit&&s.taken.mahout&&fired>=0){
     const n=targets.salvo||point
     if(!targets.last)targets.last=n.clone()
     const u=clamp(fired/.273)
     if(u<1){
       const d=cast.chest().sub(targets.last)
       cast.fx.shots.send(targets.last.clone().addScaledVector(d,u),d.normalize(),1,1.25)
     }
   }
   if(fired<-.23)cast.fx.stars.glint(point,smooth(t,2.74,3.73)*.846,false,s.time)
   if(!s.taken.mahout||release<.63)cast.target=point.clone()
 }
 return {draw}
}
