import * as T from 'three'
import {buildSteps,finishSteps} from '../akasha/loading.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {ensign} from './banners.mjs'
import {chariotBreak} from './wreck.mjs'
import {fragments} from './fragments.mjs'
import {weaponLoss} from './disarm.mjs'
import {lastStand} from './last-stand.mjs'
import {lineage} from './lineage.mjs'
import {boarding} from './boarding.mjs'
import {howdahs,bullPath,bullEncounter} from './howdah.mjs'
import {skirmish} from './flanks.mjs'
import {battlefieldHazards} from './field.mjs'
import {brokenAxle} from './dismount.mjs'
import {bearing,clamp,decay,mix,smooth,shift} from './math.mjs'
import {since} from './mounted.mjs'
import {road} from './ride.mjs'
import {turn,UP,FORWARD} from './hold.mjs'

const {min,max,PI,sin,cos,abs,atan2,exp}=Math
const ground=(at,soil,h=0)=>vec(at.x,soil(at.x,at.z)+h,at.z)
const dir=yaw=>vec(sin(yaw),0,cos(yaw))
const worldPoint=o=>o.getWorldPosition(vec())
const ease=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const q=()=>quat()

// The same broken standard and the same spear point remain in the
// moving camera's field before, during and after a timed exchange.
export const roadScenes=cast=>finishSteps(prepare(cast))
export const prepareRoadScenes=cast=>buildSteps(prepare(cast))
function* prepare(cast){
 const {world,hero,unit,guards,material,archers,elephants}=cast
 const {stage,cars,prince,soil,feet}=world
 const root=new T.Group()
 root.name='The breach';stage.root.add(root)
 const pennant=ensign(root,material,true)
 const host=cars.map(c=>ensign(c.cart,material,false,true))
 const addBanner=(b)=>{b.base.scale.setScalar(.675);b.base.position.set(-.693,.812,.371);b.base.rotation.y=PI*.49}
 for(const b of host)addBanner(b)
 const pins=[]
 const targets={flag:vec(),pikes:vec(),enemy:vec(),gate:vec(),eye:vec(),crash:vec(),bull:vec()}
 const seats=howdahs(cast,targets)
 const flanks=skirmish(cast,seats,targets,elephant)
 const field=battlefieldHazards(cast,targets,elephant)
 const bull=bullEncounter(cast,targets,seats,elephant,arrowCue,at)
 yield
 const board=boarding(cast,targets)
 const debris=fragments(cast),wreck=chariotBreak(cast,debris)
 yield
 const cart=brokenAxle(cast,targets,debris)
 const loss=weaponLoss(cast),last=lastStand(cast)
 yield
 const roles=lineage(cast)
 let tag='',start=0
 const once=new Set()
 function trim(){
   for(const c of cars)c.archer.group.visible=false
   for(const h of host)h.base.visible=false
   seats.reset();flanks.reset()
 }
 function reset(){
   root.visible=false
   trim();board.reset();wreck.reset();loss.reset();last.reset();field.reset();cart.reset();debris.reset();tag=''
   pennant.base.visible=false
   once.clear();pins.length=0
 }
 function at(s,n,fn){
   if(!once.has(n)){once.add(n);fn()}
 }
 function before(s){
   trim()
   const t=s.age
   if(tag!==s.id){
     if(tag==='boarding'||s.id==='boarding')board.reset()
     tag=s.id;start=s.time-t;once.clear();pins.length=0;targets.last=null;debris.reset()
   }
   roles.update(s)
   field.before(s)
   cart.before(s)
   root.visible=s.mounted
   pennant.base.visible=s.id==='charge'&&t<6.16
   if(s.id==='wreck')return wreck.before(s)
   wreck.outside(s)
   flanks.before(s)
   if(pennant.base.visible){
     const lead=road(s.entryRoad+65.718,1.7)
     const {base,crown}=pennant
     base.position.copy(ground(lead,soil))
     base.rotation.set(0,lead.yaw+PI-.178,0)
     crown.rotation.set(0,0,0);crown.position.set(0,pennant.breakAt,0)
     targets.flag.copy(crown.localToWorld(vec(0,.219,.034)))
     const a=since(s,'pennant')-.267
     const hit=s.taken.pennant?.good??false
     const fall=hit?smooth(a,0,.837):.072*max(0,sin(14*a))*ease(a,0,.125,.32,.74)
     crown.rotation.set(-.34*fall,.29*fall,.14*sin(a*17)*fall-1.748*fall,'YXZ')
     crown.position.y-=1.8*fall*fall
     pennant.wave(s.time,fall,fall)
     if(t>2.26&&a<.12)return targets.flag.clone()
   }
   if(s.id==='boarding')return hero.localToWorld(vec(-2.518,1.28,.17))
   if(s.id==='bull'&&t>2.01&&t<5.31){
     const a=bullPath(s)
     return ground(a,soil,4.919)
   }
   return null
 }
 function extra(s,i,spec,aim,deck=0){
   const f=unit[i],g=guards[i],r=cast.rivals[i]
   const p={i,x:0,z:0,yaw:0,speed:0,travel:0,dx:0,dz:0,clip:'Guard',at:start,hp:100,
     scale:1.04,weapon:'spear',broken:false,wind:.752,red:false,technique:'jab',recovery:.73,...spec}
   f.group.visible=true;f.group.scale.setScalar(p.scale)
   f.gear.setBroken(false)
   r.select('spear',p)
   if(deck)p.ground=soil(p.x,p.z)+deck
   p.pushYaw??=p.yaw+PI
   g.sample(p,s.time,aim)
   if(!deck)cast.feet[i+1]?.fit()
   f.expression={time:s.time,age:s.time-p.at,clip:p.clip,dead:!p.hp,wind:p.wind}
   f.cloth(s.elapsed,feet)
   return g
 }
 function arrowCue(s,id,to,span,success,kind='arrow'){
   const age=since(s,id)-1/30
   const beat=s.taken[id]
   if(!beat||age<0)return
   const {shots,flare}=cast.fx
   const target=to.clone()
   if(!success)target.add(vec(1.84,1.272,-.497))
   at(s,'Loose '+id,()=>{
     const from=cast.bow.worldTip().addScaledVector(dir(cast.road.yaw),-min(.2,age)*s.speed)
     pins.push({id,from,to:target,span})
   })
   const shot=pins.find(o=>o.id===id)
   const du=age/span
   if(du<1){
     const from=shot.from,point=from.clone().lerp(target,du)
     point.y+=4.905*age*(span-age)
     const axis=target.clone().sub(from)
     axis.y+=4.905*span*(span-2*age)
     shots.send(point,axis.normalize(),1,1.26)
     targets.eye.copy(point)
   }else if(success){
     at(s,'Contact '+id,()=>flare(kind,to,to.clone().sub(shot.from).normalize(),1.27))
   }
 }
 function opening(s){
   const t=s.age
   if(t<5.98){
     arrowCue(s,'pennant',targets.flag,.2336,s.taken.pennant?.good,'heavy')
     const a=since(s,'pennant')-.267
     if(a>=0&&s.taken.pennant.good){
       const axis=dir(cast.road.yaw).applyAxisAngle(UP,-.132)
       const hit=pennant.crown.localToWorld(vec(.015,.24,.004))
       cast.fx.shots.send(hit,axis,0,1.08)
       debris.burst('mast',s.age-a,hit,axis,'teak',1.213,69)
     }
     if(t>2.3&&a<0)cast.fx.stars.glint(targets.flag,.753*ease(t,2.31,3.18,4.01,4.39),false,s.time)
   }
   if(t<4.82||t>10.76)return
   const success=s.taken.swerve?.good
   const strike=(s.taken.swerve?.age??7.935)+.941
   const dt=t-strike
   for(let i=0;i<3;i++){
     // Anchor each line to the metres the player will have travelled
     // on the contact tick, including time spent deciding in slow motion.
     const mark=s.entryRoad+12.3*(s.taken.swerve?strike:8.741+max(0,t-7.8))
     const station=road(mark+1.573+.387*i,i===0?1.282:1.66+1.209*i)
     const point=ground(station,soil)
     const yaw=station.yaw+PI+(i===0?.493:.261)
     const approach=smooth(dt,-1.75,-.142)
     point.addScaledVector(dir(yaw),-2.186*(1-approach))
     const fallen=!success&&dt>.054
     const y=station.yaw
     const target=ground(road(mark-.269+.116*i,(success?-1.97:.326)+1.062*i),soil,2.069-.138*i)
     if(!i&&!success&&dt>-.296){
       const aim=cast.chest().addScaledVector(dir(station.yaw),-dt*s.speed)
       target.lerp(aim,smooth(dt,-.296,-.054))
     }
     const clip=fallen&&i===0?'Fall':dt>-.931?'Attack':'Guard'
     const who=extra(s,i,{x:point.x,z:point.z,yaw,clip,red:true,wind:.926,technique:'rush',
       scale:1.053+.063*i,speed:dt<-.599?1.83:0,travel:approach*2.186,
       at:clip==='Fall'?start+strike+.054:clip==='Guard'?start:start+strike-.926},target)
     if(i===0){
       targets.pikes.copy(who.points[8])
       targets.wall=who.points[0].clone()
     }
     const heavy=ease(dt,-1.29,-1.12,-.127,.12)
     cast.fx.stars.glint(who.points[8],heavy*.643,true,s.time)
     if(fallen&&i===0)at(s,'impale',()=>cast.fx.flare('heavy',cast.chest(),dir(y),1.18))
   }
 }
 function elephant(s,index,loc,phase,flight=true){
   const f=elephants[index],o=f.group
   o.visible=true
   o.position.copy(ground(loc,soil,-.028));o.rotation.set(0,loc.yaw,0)
   o.scale.setScalar(1)
   f.play(flight?'Charge':'Guard',flight?(phase+1e3)%1:phase%4)
   return f
 }
 function update(s,events=[]){
   if(s.id==='disarm'||s.id==='splinter')loss.show(s,events)
   else loss.props(s)
   last.show(s)
   if(!s.mounted){field.update(s);cart.update(s,events);debris.shards(s.age);return}
   if(s.id==='charge')opening(s)
   else if(s.id==='boarding')board.update(s)
   else if(s.id==='wreck')wreck.update(s)
   else if(s.id==='bull')bull.draw(s)
   else if(s.scene.kind==='ride')flanks.update(s)
   debris.shards(s.age)
 }
 reset()
 function after(s){seats.after(s)}
 return {before,update,after,reset,seats,flanks,field,cart,pennant,targets,extra,elephant,arrowCue,board,wreck,debris,loss,last,roles}
}
