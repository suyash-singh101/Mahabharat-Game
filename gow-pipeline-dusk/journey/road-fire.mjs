import {vec} from '../native-rig/anatomy.mjs'
import {road} from './ride.mjs'
import {clamp,smooth} from './math.mjs'
import {UP} from './hold.mjs'

const {min,max,sin,cos,abs}=Math
const point=node=>node.getWorldPosition(vec())
const wing=i=>i<0
const caught=p=>p.outcome==='parry'||p.outcome==='blocked'

// A rider spreads five shafts across one lane. In a coordinated
// volley each bow covers a smaller part of the line. Side shafts are
// visible on the string during the draw, before the first glint.
function spread(p){return p.kind==='triple'?3:!p.red?1:wing(p.from)?3:5}
function finger(p,k,actor){
 const {muzzle,node}=actor
 const cord=point(node('String'))
 const nocked=actor.expression?.clip==='Attack'&&actor.expression.age<.65
 const front=nocked?point(node('ArrowTip')):muzzle
 const axis=front.clone().sub(cord)
 const len=axis.length()
 const span=wing(p.from)?.076:.068
 const reach=smooth(actor.expression?.age??1,.14,.45)
 axis.normalize().applyAxisAngle(UP,span*k*reach)
 const tip=cord.addScaledVector(axis,len)
 tip.y+=.009*k
 return {tip,axis}
}
function players(cast,p){
 if(!wing(p.from))return [{actor:cast.shooters[p.from],i:p.from}]
 return cast.raid.targets.company??[]
}
export function fanDraw(cast,s,send){
 if(!s.mounted||s.scene.kind!=='ride')return
 const nock=p=>{
   if(!p||!p.red&&p.kind!=='triple'||p.kind==='bull'||p.fired||p.done)return
   const count=(spread(p)-1)/2
   for(const {actor} of players(cast,p)){
     if(!actor?.muzzle||actor.expression?.clip!=='Attack'||actor.expression.age<.14)continue
     for(let i=-count;i<=count;i++)if(i){
       const {tip,axis}=finger(p,i,actor)
       send(tip,axis,0,1.23,0,1.04)
     }
   }
 }
 for(const r of s.riders)nock(r.attack)
 for(const p of s.hazards)nock(p)
}

function atRelease(s,e,tip,i){
 const start=e.seats?.find(q=>q.i===i)?.pose
 const end=s.riders[i]?.pose
 if(!start||!end||s.time-e.time<1e-6)return tip
 return tip.sub(vec(end.x,0,end.z)).applyAxisAngle(UP,start.yaw-end.yaw)
    .add(vec(start.x,0,start.z))
}

// Each reed belongs to one bow and crosses one portion of the deck.
// All the reeds in the same warning share a single defensive decision.
// Misses continue past the deck even if another reed finds the player.
export function returnFire(cast,s,e,create){
 const p=e.event
 if(!p||p.kind==='bull')return
 const line=players(cast,p).filter(o=>o.actor?.muzzle)
 if(!line.length)return
 const count=spread(p),half=(count-1)/2
 const three=p.kind==='triple'
 const total=count*line.length
 const step=2*p.radius/total
 const index=()=>clamp(Math.floor((s.lane-p.mark+p.radius)/step),0,total-1)
 const safe=()=>p.outcome?['wide','evade','immune'].includes(p.outcome):
   abs(s.lane-p.mark)>p.radius||s.action?.id==='dodge'||s.clearAt
 const yaw=cast.road.yaw
 const width=v=>v.x*-cos(yaw)+v.z*sin(yaw)
 if(line.length>1)line.sort((a,b)=>width(a.actor.muzzle)-width(b.actor.muzzle))
 let n=0
 for(const {actor,i} of line){
   for(let k=-half;k<=half;k++){
     const j=n++
     const missed=()=>!p.royal&&(safe()||index()!==j)
     const arm=three&&k?(k>0?cast.body.right:cast.body.left):null
     const wound=arm?arm.a:cast.body.back
     const lane=p.mark+step*(j-(total-1)/2)
     const from=atRelease(s,e,k?finger(p,k,actor).tip:actor.muzzle.clone(),i)
     const aimAt=left=>{
       const distance=s.meters+s.speed*max(0,left)
       if(!missed()){
         const guard=p.outcome?caught(p):!p.red&&(s.action?.id==='guard'||three&&s.ward>.154)
         const hit=guard?cast.bow.ward(three?k:0):arm?point(arm.a).lerp(point(arm.b),.638):cast.chest()
         const pos=road(distance,s.lane)
         hit.x+=pos.x-cast.road.x
         hit.z+=pos.z-cast.road.z
         return hit
       }
       const pos=road(distance,lane)
       const shoulder=cast.hero.position.clone()
       shoulder.x+=pos.x-cast.road.x
       shoulder.z+=pos.z-cast.road.z
       shoulder.y+=1.471+.067*sin(4*j)
       return shoulder
     }
     create({start:e.time,end:e.time+e.flight,from,aimAt,hostile:true,event:p,
       source:i,rank:j,missed,wound:three?wound:null,bright:k?2:1,width:k?1.107:1.363,life:.67})
   }
 }
}
