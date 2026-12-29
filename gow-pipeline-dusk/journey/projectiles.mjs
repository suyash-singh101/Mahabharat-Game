import * as T from 'three'
import {arrow} from '../effects.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {UP} from './hold.mjs'
import {futureCart} from './ride.mjs'
import {fanDraw,returnFire} from './road-fire.mjs'
import {clamp,mix,random,smooth} from './math.mjs'

const {max,min,sin,cos,PI}=Math
const dir=yaw=>vec(sin(yaw),0,cos(yaw))
const get=o=>o.getWorldPosition(vec())
const point=(o,p)=>o.localToWorld(p)
const origin=o=>get(o)
const flightOf=(from,to,time,gravity=9.81)=>{
 const v=to.clone().sub(from).divideScalar(max(1e-6,time))
 v.y+=.5*gravity*time
 return v
}

// A shaft has one model from string to target. Buried arrows stay in the
// moving cart, coat or wheel in the touched joint's own frame of reference.
export function archery(cast,flare){
 const {world,body,bow,hero,archers,wheel}=cast
 const {stage,soil,prince}=world
 const geometry=arrow()
 const draw=new T.InstancedMesh(geometry.geometry,geometry.material,196)
 draw.castShadow=draw.receiveShadow=true;draw.frustumCulled=false
 draw.name='Reeds in flight'
 draw.count=0;draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const iron=new T.Mesh(bow.wide,bow.shaft.material)
 iron.name='The answering arrow'
 iron.castShadow=iron.receiveShadow=true;iron.visible=false
 stage.root.add(draw,iron)
 function broadhead(p,axis){
   iron.position.copy(p)
   iron.quaternion.setFromUnitVectors(UP,axis)
   iron.visible=true
 }
 const matrix=new T.Matrix4(),scale=vec(),orientation=quat()
 const arrows=[],bolts=[]
 let prior='',rng=random(17),fired=0,stored=0
 function send(p,along,light=0,width=1,retract=0,length=1){
   if(draw.count>=draw.instanceMatrix.count)return
   orientation.setFromUnitVectors(UP,along)
   if(light)bolts.push({point:p.clone().addScaledVector(along,-.146),axis:along.clone(),index:light-1})
   const pos=retract?p.clone().addScaledVector(along,-retract):p
   draw.setMatrixAt(draw.count++,matrix.compose(pos,orientation,scale.set(width,length,width)))
 }
 function embed(o,v,axis,shaft,time){
   shaft.node=o
   shaft.position=o.worldToLocal(v.clone())
   shaft.aim=axis.clone().applyQuaternion(o.getWorldQuaternion(quat()).invert())
   shaft.lodged=time
 }
 function pin(p,axis,node,now,life=15,depth=.078){
   const shot={land:true,end:now+life,depth}
   embed(node,p,axis,shot,now)
   arrows.push(shot)
 }
 const clear=()=>{prior='';arrows.length=bolts.length=0;draw.count=0;iron.visible=false;rng=random(17);stored=fired=0}
 function create(shot){
   shot.clock=shot.start
   shot.point=shot.from.clone()
   shot.v=flightOf(shot.point,shot.aimAt(shot.end-shot.start),shot.end-shot.start)
   if(shot.arc)shot.v.y+=shot.arc
   arrows.push(shot)
   return shot
 }
 function fire(s,e){
   const r=s.riders[e.i]
   const node=r&&cast.shooters[e.i].node(e.charged?'Head':'Chest')
   const cover=r&&cast.shooters[e.i].guardMount?.cover
   const caught=()=>e.result?.outcome==='block'||e.result?.outcome==='break'
   const start=e.release?.tip??bow.worldTip()
   const forward=dir(cast.road.yaw)
   const far=()=>start.clone().addScaledVector(forward,31)
   if(!r?.pose){create({from:start,start:e.time,end:e.time+e.flight,aimAt:far});return}
   const offset=vec((rng()-.5)*.2,e.charged?-.022:rng()*.097,-.136)
   const aimAt=left=>{
     const stop=futureCart(s,r,max(0,left))
     const brace=cover&&(caught()||!e.result?.outcome&&s.time>=r.raisedAt&&r.guard>=s.time+left)
     const pt=e.broadhead?r.crown.clone().lerp(r.socket,.227):
       brace?cover.localToWorld(vec(offset.x*.7,.068*offset.y,-.007)):
       node.localToWorld(offset.clone())
     pt.x+=stop.x-r.pose.x;pt.z+=stop.z-r.pose.z
     return pt
   }
   const primary={from:start,start:e.time,end:e.time+e.flight,aimAt,node,i:r.i,serial:e.serial,player:true,
     result:e.result,broadhead:e.broadhead,cover,bright:e.charged||e.burst?1:2,life:2.89}
   create(primary)
   if(e.burst)for(let j=0;j<4;j++){
     const a=j*PI*.5
     create({...primary,bright:2,arc:2+1.82*j,width:1.21,
       aimAt:left=>aimAt(left).add(vec(sin(a)*.153,cos(a)*.184,.17*sin(a)))})
   }
 }
 function incoming(s,e){
   if(s.mounted)return returnFire(cast,s,e,create)
   const rain=e.kind==='rain'
   const {x,z,yaw}=e
   const sources=e.i<0?cast.raid.targets.volley:[]
   const from=e.i>=0?cast.shooters[e.i]?.muzzle:sources[0]??cast.raid?.targets.salvo
   const count=rain?44:1
   for(let j=0;j<count;j++){
     const central=j===0,fan=rain&&!central
     const span=fan?(j<9?.794+.531*rng():1.48+2.39*rng()):0
     const angle=j*2.4+1.01*rng()
     const forward=dir(yaw)
     const distance=rain?9.78:16
     const pt=vec(x+sin(angle)*span,0,z+cos(angle)*span)
     pt.y=soil(pt.x,pt.z)-.061
     const mark=sources[j]??(!rain||central?from:null)
     const source=mark?mark.clone():
       pt.clone().addScaledVector(forward,-distance).add(vec(rng()-.5,rain?12:3.6,.24))
     const spread=.37*rng()-.223
     const end=e.time+e.flight+(fan&&!mark?spread:0)
     const aimAt=()=>{
       if(fan)return pt
       const guard=s.action?.id==='guard'
       const outcome=e.event?.outcome
       const caught=['parry','caught','blocked'].includes(outcome)
       const near=Math.hypot(s.hero.x-x,s.hero.z-z)<(e.event?.radius??.76)
       if(caught||!outcome&&near&&guard&&(!rain||s.weapon==='wheel'))return cast.contacts.cover.clone()
       if(outcome==='hit')return cast.chest()
       return vec(x,soil(x,z)+1.26,z)
     }
     create({start:e.time,end,from:source,aimAt,fan,hostile:true,event:e.event,bright:fan?j<33?2:0:1,
       width:central?1.33:1.587,life:fan?8.17:.36})
   }
 }
 function releaseStored(s,e){
   if(e.type==='contact'&&e.primary&&e.stored){
     const batch=arrows.filter(o=>o.node===wheel)
     for(let i=0;i<batch.length;i++){
       const old=batch[i]
       old.end=s.time
       const p=s.men.find(p=>p.i===e.i)??s.foe
       if(!p)continue
       const source=wheel.localToWorld(old.position.clone())
       const node=cast.unit[p.i].node('JOBack3')
       const target=get(node).add(vec(.078*sin(i*8),.151*cos(i*11),0))
       create({from:source,start:s.time,end:s.time+.107,aimAt:()=>target,node,bright:1,life:.944})
     }
     stored=0
   }
 }
 function settle(s,q,axis){
   if(q.fan){
     const hit=q.aimAt(0)
     flare('arrowSoil',hit,axis,.74)
     q.life=9.72
     embed(stage.root,hit,axis,q,q.end)
   }else if(q.player&&q.result?.outcome==='wide'){
     q.node=null
     q.life=.51;q.axis=axis;q.impact=q.point.clone()
   }else if(q.player&&s.id==='prince'&&q.i===1&&!q.broadhead&&!['block','break'].includes(q.result?.outcome)){
     // During the close pass, a glancing blow skids off his moving
     // armour. Leave room for his hands and the broadhead to follow.
     const forward=dir(cast.road.yaw)
     const side=forward.clone().cross(UP)
     q.impact=q.aimAt(0)
     q.node=null;q.life=.623;q.axis=axis
     q.v.copy(forward).multiplyScalar(s.speed-3.867).addScaledVector(side,-4.615)
     q.v.y=-1.119
   }else if(q.node){
     const shield=q.cover&&['block','break'].includes(q.result?.outcome)
     if(shield){
       q.node=q.cover;q.depth=.018
       q.life=q.result.outcome==='break'?.58:1.487
     }
     const pos=q.aimAt(0)
     if(q.broadhead){q.depth=.021;q.point.copy(pos)}
     embed(q.node,pos,axis,q,q.end)
   }else if(q.hostile){
     // The last fraction of a simulation tick can be shorter than the
     // velocity solver's minimum interval. Use the exact contact socket.
     if(q.missed)q.point.copy(q.aimAt(0))
     const outcome=q.event?.outcome
     const moved=outcome?['wide','evade','immune'].includes(outcome):s.action?.id==='dodge'||s.dodgeUntil>s.time
     const guard=outcome?['parry','blocked','caught'].includes(outcome):s.action?.id==='guard'
     if(q.missed?.()){
       q.axis=axis
       q.pass=true
       q.impact=q.point.clone()
       q.life=.734
     }else if(q.wound&&outcome==='hit'){
       flare('arrow',q.point,axis,.677)
       embed(q.wound,q.point,axis,q,s.time)
       q.depth=-.069;q.life=.556
     }else if(guard&&!moved&&s.weapon==='wheel'&&stored<3){
       const angle=.44+stored*2.37,r=.286+(.177+stored*.2)%.41
       const to=wheel.localToWorld(vec(sin(angle)*r,cos(angle)*r,.083))
       const d=wheel.getWorldDirection(vec()).negate()
       embed(wheel,to,d,q,s.time);q.life=90;stored++
     }else{
       if(!moved&&!(s.mounted&&guard))flare(guard?'parry':'arrow',q.point,axis,guard?1.09:.51)
       const speed=moved?17:5.37
       q.v.copy(axis).multiplyScalar(speed)
       if(!moved&&s.mounted&&guard){
         const front=dir(cast.road.yaw)
         const side=front.clone().cross(UP)
         q.v.copy(front).multiplyScalar(s.speed+2.465).addScaledVector(side,9.4)
         q.v.y=4.22+(q.wound?(q.rank-1)*5.481:0)
         if(outcome==='parry')q.split=side
       }else if(!moved){
         q.v.y+=2.59;q.v.x+=5.31;q.v.z*=-.4
       }
       q.axis=axis;q.impact=q.point.clone()
       q.life=.53
     }
   }else q.life=0
   q.land=true;q.touch=q.end;q.end+=q.life
 }
 function tick(s,q){
   const t=s.time
   if(t<q.start)return
   let left=q.end-t
   if(!q.land){
     const dt=min(q.end,t)-q.clock
     if(dt>0){
       const guide=q.aimAt(max(0,left))
       const travel=q.end-q.clock
       // A slow-motion shot can have a dozen displays in the last
       // 10 ms. Use the exact time remaining to the moving neck socket.
       const v=flightOf(q.point,guide,q.broadhead?travel:max(.01,travel))
       // Retain a ballistic arc while correcting for the moving chariots.
       if(q.arc)v.y+=q.arc*(2*(q.end-q.clock)/(q.end-q.start)-1)
       q.v.lerp(v,q.arc?.39:1)
       q.point.addScaledVector(q.v,dt)
       q.point.y-=4.905*dt*dt
       q.v.y-=9.81*dt
       q.clock+=dt
     }
     const along=q.v.clone().normalize()
     if(left>.00001){
       if(q.broadhead)broadhead(q.point,along)
       else send(q.point,along,q.bright,q.width??1.17)
       return
     }
     settle(s,q,along)
   }
   if(q.end<=t)return
   if(q.node){
     if(!q.node.parent)return
     if(q.player)for(let n=q.node;n;n=n.parent)if(!n.visible){q.end=t;return}
     if(q.node===wheel&&!wheel.visible){q.end=t;return}
     const p=q.node.localToWorld(q.position.clone())
     const v=q.aim.clone().applyQuaternion(q.node.getWorldQuaternion(quat()))
     const age=t-q.lodged
     v.y+=.106*Math.exp(-age*9.8)*sin(age*78)
     v.normalize()
     p.addScaledVector(v,q.depth??.09)
     if(q.broadhead)broadhead(p,v)
     else send(p,v,0,1,0)
   }else if(q.impact){
     const u=t-q.touch
     const p=q.impact.clone().addScaledVector(q.v,u)
     p.y-=4.905*u*u
     if(q.split){
       const a=q.axis.clone().applyAxisAngle(UP,u*17.4)
       send(p,a,0,1.2,0,.46)
       const other=p.clone().addScaledVector(q.axis,-.362).addScaledVector(q.split,-17.8*u)
       other.y-=5.14*u
       send(other,q.axis.clone().applyAxisAngle(UP,-u*19.3),0,1.14,0,.54)
     }else if(q.pass){
       const velocity=q.v.clone();velocity.y-=9.81*u
       send(p,velocity.normalize(),0,q.width)
     }else send(p,q.axis.clone().applyAxisAngle(UP,u*17.4),0)
   }
 }
 function update(s,events){
   if(prior!==s.id){
     if(!(prior==='wheel'&&s.id==='drona'))clear()
     // A checkpoint stores the number of shafts. Re-seat them if their
     // previous world transforms went away when the page reloaded.
     while(s.weapon==='wheel'&&stored<s.stored){
       const angle=.44+stored*2.37,r=.286+(.177+stored*.2)%.41
       const point=wheel.localToWorld(vec(sin(angle)*r,cos(angle)*r,.083))
       pin(point,wheel.getWorldDirection(vec()).negate(),wheel,s.time,90)
       stored++
     }
     prior=s.id
   }
   draw.count=bolts.length=0;iron.visible=false
   for(const e of events){
     if(e.id!==s.id)continue
     if(e.type==='loose')fire(s,e)
     else if(e.type==='incoming')incoming(s,e)
     else if(e.type==='contact')releaseStored(s,e)
     else if(e.type==='pierced'){
       const p=s.riders[e.i]
       const shield=e.blocked||e.broke?cast.shooters[e.i].guardMount?.cover:null
       const point=shield?get(shield):e.charged?p?.crown:p?.socket
       if(point)flare(e.blocked?'block':e.broke||e.charged?'heavy':'arrow',point,cast.forward,e.fallen?1.25:.811)
     }
   }
   fanDraw(cast,s,send)
   for(let i=arrows.length-1;i>=0;i--){
     const q=arrows[i]
     tick(s,q)
     if(q.land&&s.time>=q.end)arrows.splice(i,1)
   }
   draw.instanceMatrix.needsUpdate=true
   draw.visible=true
 }
 function flush(){
   draw.visible=!!draw.count
   draw.instanceMatrix.needsUpdate=true
 }
 return {update,clear,create,send,pin,bolts,flush,arrows,iron}
}
