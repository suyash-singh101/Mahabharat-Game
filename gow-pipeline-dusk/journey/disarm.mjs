import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {upperBody,performanceBank} from '../native-rig/poses.mjs'
import {bladeMotion} from '../native-rig/blade-motion.mjs'
import {heroBlock} from '../native-rig/boarding-motion.mjs'
import {clamp,mix,smooth,bearing} from './math.mjs'
import {UP,FORWARD,RIGHT,turn,rotate} from './hold.mjs'
import {at,axis,terrain,place,basis} from './fragments.mjs'
import {replica} from './weapons.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {gauntlet} from './gear.mjs'
import {fracture} from './fracture.mjs'
import {archerPosts,rimPosts} from './hazards.mjs'
import {pickup} from './pickup.mjs'

const {sin,cos,min,max,PI,abs,exp,sqrt}=Math
const pulse=(t,w)=>exp(-((t/w)**2))
const window=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const upper={...upperBody,joPelvis1:.48,JONeck1:.47,JoHead1:.36}
const high=vec(0,1,0)
const breakAt=[1.97,4.2,3.31]
const releaseAt=[1.52,3.671,1.815]

export function weaponLoss(cast){
 const {world,body:b,player,hero,kit,archers,wheel,mace,leverage}=cast
 const {soil,stage}=world
 const group=new T.Group()
 group.name='The field of broken arms';stage.root.add(group)
 const targets={centre:vec(),edge:vec(),dhal:vec(),hunter:[],aim:[vec(),vec()],impact:[null,null,null],
   arrows:[vec(),vec(),vec()],hand:vec(),rise:vec(),face:vec(),wheel:vec()}
 const weapons=[player.blade,player.shield,wheel]
 const broken=['sword','shield','wheel'].map((name,i)=>fracture(group,weapons[i],name,soil))
 const lifts=[pickup(cast,true),pickup(cast,false)]
 const loose=replica(group,mace,'The fallen gada')
 place(loose,lifts[1].rest,lifts[1].rotation)
 const arm=gauntlet(cast)
 const steel=performanceBank(b,bladeMotion)
 const pressure=performanceBank(b,heroBlock)
 const used=new Set()
 const once=(name,fn)=>{if(!used.has(name)){used.add(name);fn()}}
 const foeMark=(s,i,shot,draw=1.03)=>{
   const f=archers[i],o=f.group
   o.visible=true
   o.scale.setScalar(1.126)
   const post=s.id==='splinter'?rimPosts[i]:s.age>6.311?{x:-7.918,z:-1.272}:archerPosts[i]
   o.position.copy(terrain(soil,post,-.023))
   const point=targets.aim[i]
   sight(f,point)
   const info=archeryPose(f,s,point,{release:shot,draw,seed:i})
   targets.hunter[i]=info
   cast.fx.stars.glint(info.muzzle,window(shot,-.747,-.406,-.117,.033)*.417,false,s.elapsed*1.173)
   return info
 }
 function reset(){
   group.visible=false;loose.visible=false
   used.clear()
   for(const o of broken)o.reset()
   for(let i=0;i<3;i++)targets.impact[i]=null
 }
 function props(s){
   group.visible=!s.mounted&&!(['vanguard','chargeLane'].includes(s.id))&&s.id!=='fall'
   if(!group.visible)return
   loose.visible=(s.id==='drona'||s.id==='splinter')&&!s.taken.take&&s.prompt?.effect!=='take'
   for(const part of broken)part.draw(s.time)
 }
 function sword(s){
   const t=s.age
   const ready=window(t,.421,1.458,2.056,2.617)
   const open=smooth(t,1.387,1.961)
   const lost=smooth(t,1.974,2.277)
   const shock=window(t,1.962,2.099,2.311,2.814)
   const guard=s.taken.cover
   const miss=guard?.good===false
   const raise=guard?smooth(t-guard.age,0,.351):0
   const wait=window(t,2.346,3.343,3.787,4.24)
   const strike=window(t,4.199,4.396,4.499,4.985)
   const toss=smooth(t,4.21,4.578)
   const stagger=window(t,4.202,4.462,4.731,5.331)
   const cover=raise*(miss?.544:1)*(1-toss)
   const prepare=window(t,.264,1.131,4.415,4.989)
   if(ready)steel(416,24+9.711*open,.577*ready,upper)
   if(shock)pressure('miss',9+(t-1.97)*32,.53*shock,upper)
   if(strike)pressure('fail',11+(t-4.2)*27,.387*strike,upper)
   const flex=.116*ready+.093*shock+.113*raise+.176*strike
   const legs=[b.angle(b.rear.c),b.angle(b.lead.c)]
   if(prepare){
     const hips=b.at(b.pelvis)
     const p=hips.lerp(vec(-.06+.118*shock,.96-flex,-.079*shock+.19*strike),prepare)
     b.hip(p.x,p.y,p.z)
     b.rear.to(vec(-.267,.094,-.283-.165*shock),vec(-.491,0,1),prepare,legs[0])
     b.lead.to(vec(.242,.095,.349+.113*ready),vec(.581,0,1),prepare,legs[1])
     b.turn(b.low,.129*ready-.244*shock-.133*strike,-.38*ready+.497*wait-.136*shock,.163*shock)
     b.turn(b.mid,.162*open*prepare-.354*shock-.184*strike,-.47*ready+.374*cover,.083*shock+.261*strike)
     b.turn(b.back,.157*cover-.101*ready,.241*wait-.249*strike,-.128*ready)
     const wrist=window(t,2.104,2.351,2.662,3.061)
     b.face(-.287*ready+.669*wait-.633*wrist,-.026-.12*shock-.417*wrist,.94*prepare)
   }
   if(stagger)kit.take(122,3.419+clamp((t-4.29)*19.2,0,23),.761*stagger,null,true)
   const weight=window(t,.413,1.018,4.292,4.85)
   const hip=vec(-.356,1.08,.276)
   hip.lerp(vec(-.469,1.495,.326),ready)
   hip.y+=.268*open*(1-lost)-.284*shock
   hip.z+=.113*open*(1-lost)-.314*lost
   hip.x-=.173*lost
   arm.blade(hip,vec(-.62+.748*ready-.563*lost,.39+.471*ready-.576*lost,.81-.566*ready+.298*lost),RIGHT,weight)
   const grip=vec(.334,1.027,.459).lerp(vec(.341,1.348,.559),wait)
   grip.lerp(vec(.096,1.614,.719),cover)
   grip.lerp(vec(.482,.856,.226),strike)
   arm.shield(grip,turn(-.213-.107*wait+.576*strike,.251+.344*wait-.583*strike,.173*strike-.124*ready),prepare)
   kit.open('Right',.89*window(t,2.142,2.371,4.931,5.466))
   kit.open('Left',.817*window(t,4.216,4.501,5.146,5.538))
   player.blade.visible=t<breakAt[0];player.shield.visible=t<breakAt[1]
   targets.edge.copy(player.blade.localToWorld(vec(.019,.166,.002)))
   targets.dhal.copy(player.disc())
   targets.aim[0].copy(targets.edge);targets.aim[1].copy(targets.dhal)
   const which=t<2.84?0:1
   cast.target=terrain(soil,archerPosts[which],1.736)
   if(t>=2.008&&t<2.733)cast.target.lerp(at(player.blade),window(t,2.,2.23,2.464,2.745))
   if(t>=4.369)cast.target.lerp(lifts[0].rest,smooth(t,4.378,4.856))
   Object.assign(hero.userData,{technique:t<1.97?'sword and shield':t<4.2?'shield':'disarmed',performance:t<1.97?416:122})
 }
 function shield(s){
   const t=s.age
   const brace=s.taken.brace
   const effort=s.prompt?.effect==='brace'?s.prompt.holdTime/s.prompt.hold:brace?.good?1:0
   const damaged=brace?.good===false
   const ready=window(t,.184,1.091,3.343,3.978)
   const weight=ready*(.547+.453*effort)
   const hit=pulse(t-2.372,.131)+.627*pulse(t-2.812,.106)+.539*pulse(t-3.048,.116)
   const blow=smooth(t,3.294,3.591)
   const stagger=window(t,3.292,3.552,3.829,4.319)
   const collapse=damaged?window(t,2.32,2.498,2.555,2.915):0
   const u=window(t,1.303,1.846,2.95,3.592)
   const frame=12+clamp((t-1.218)*27,0,44)
   if(u)pressure('strain',frame,.347*u,upper)
   const legs=[b.angle(b.rear.c),b.angle(b.lead.c)]
   if(ready){
     const p=b.at(b.pelvis).lerp(vec(.059*hit,.966-.12*weight-.109*hit-.107*collapse,
        -.082*hit+.142*weight-.157*collapse),ready)
     b.hip(p.x,p.y,p.z)
     b.turn(b.low,.154*weight-.238*hit-.224*collapse,-.321*ready+.184*hit,.183*hit)
     b.turn(b.mid,.168*weight-.217*hit,.192*ready,-.119*weight)
     b.turn(b.back,.113*weight-.18*hit,.163*ready,.073*hit)
     b.face(.134*ready,-.293*weight+.081*hit,.83*ready)
     b.rear.to(vec(-.272,.099,-.283-.173*u),vec(-.49,0,1),ready,legs[0])
     b.lead.to(vec(.249,.096,.294+.136*u),vec(.48,0,1),ready,legs[1])
   }
   const lift=smooth(t,.442,1.661)
   const q=turn(mix(.284,-.687,lift)+.181*hit+.62*collapse,mix(-.363,-.136,lift)+.238*hit,-.124+.257*hit)
   const hold=vec(-.118+.143*lift,.868+.424*lift+.163*effort-.198*hit-.37*collapse,.521+.094*lift-.106*hit)
   const p=hold.add(rotate(vec(0,.654,.02),q))
   return ()=>fitShield(s,p,q,stagger,blow)
 }
 function fitShield(s,p,q,stagger,blow){
   const t=s.age
   b.frame()
   leverage.wheel.sample({t:s.time,key:'brace'},{position:p,rotation:q,body:true,lock:true,approach:1-smooth(t,3.34,3.674)})
   targets.wheel.copy(at(wheel))
   for(let i=0;i<2;i++)targets.aim[i].copy(wheel.localToWorld(vec(i?.272:-.076,i?.593:.017,.061)))
   wheel.visible=t<breakAt[2]
   if(blow&&t>=breakAt[2]){
     if(stagger)kit.take(122,3+min(22,(t-3.313)*26),stagger*.917,null,true)
     const part=window(t,3.286,3.578,3.917,4.318)
     kit.place(0,vec(-.758,1.437,.043),UP,FORWARD,vec(-1,-.6,.09),part)
     kit.place(1,vec(.712,1.302,.242),UP,FORWARD,vec(1,-.46,.105),part)
     kit.open('Right',.93*part);kit.open('Left',.814*part)
   }
   cast.target=terrain(soil,rimPosts[0],1.76).lerp(lifts[1].rest,smooth(t,3.377,4.374))
 }
 function motion(s){
   const {arrive,run,stand}=s.blocking
   const t=s.age,rim=s.id==='disarm',lift=lifts[rim?0:1]
   const {hero:h}=s
   hero.position.copy(terrain(cast.support.actor,h,-.022));hero.rotation.set(0,h.yaw,0)
   const walk=h.walk!=null&&t<arrive-.419
   const id=walk?'1199':'0569'
   // Fit the spokes after the stride blend. Otherwise the feet stop
   // correctly but the wrists lag behind the incoming wheel.
   let brace
   player.apply(id,walk?h.travel*10.42%44:s.time*30%200,s.id+'-'+id,s.time,.113,()=>{
     b.frame()
     if(t>arrive-.523){
       lift.lift(s)
     }else if(t<run+.589){
       if(rim)sword(s)
       else brace=shield(s)
     }else{
       cast.target=lift.rest.clone()
       b.face(.183,.456,.821)
       kit.open('Left',.732);kit.open('Right',.717)
     }
     if(!brace)kit.settle(s.time)
   })
   if(brace){brace();kit.settle(s.time)}
   targets.centre.copy(hero.position)
   targets.hand.copy(hero.localToWorld(kit.grip(0)))
   targets.face.copy(cast.face())
   targets.rise.copy(t<stand?lift.rest:at(lift.gear))
 }
 function show(s,events=[]){
   const rim=s.id==='disarm',t=s.age,u=t-s.blocking.stand
   const fx=cast.raid.debris
   const after=s.blocking.arrive
   if(t<after){
     for(let i=0;i<2;i++){
       const shot=rim?releaseAt[i]:i?2.617:releaseAt[2]
       const lead=foeMark(s,i,t-shot,rim?(i?1.39:1.197):1.245)
       const end=rim?breakAt[i]:i?3.31:2.32
       const aim=targets.aim[i]
       const index=rim?i:2
       if(t<end){
         const bolt=fx.arrow('stroke'+i,t,shot,end,lead.muzzle,aim,{weight:1.58,arc:.074})
         if(bolt)targets.arrows[index].copy(bolt)
       }else{
         once('bolt'+s.id+i,()=>{
           const d=aim.clone().sub(fx.flights.get('stroke'+i)?.source??lead.muzzle).normalize()
           const shatter=rim||i
           if(shatter){
             broken[index].launch(s.time,d.clone().multiplyScalar(1.311))
             targets.impact[index]={d,p:aim.clone()}
             targets.arrows[index].copy(aim)
           }
           cast.fx.flare(shatter?'heavy':'block',aim,d,shatter?1.651:1.128)
           fx.burst('hit'+i,end,aim,d,rim?'steel':'teak',shatter?1.218:.592,shatter?68:23)
         })
       }
       const point=targets.impact[index]
       if(point&&(rim||i)&&t<end+.341){
         const {p,d}=point
         const dt=t-end
         const miss=i&&s.taken.cover?.good===false
         const glance=rim&&i&&!miss?vec(-.754,.598,.177).normalize():d
         const pass=p.clone().addScaledVector(glance,18.56*dt)
         if(miss&&dt>.049)continue
         cast.fx.shots.send(pass,glance,1,1.27)
       }
     }
     if(!rim)salvo(s)
   }
   const gear=lifts[rim?0:1],floor=gear.rest,pull=s.blocking.pull
   if(u>-.81&&pull<.171){
     const mark=rim?floor:rotate(vec(0,.627,0),gear.rotation).add(floor)
     cast.fx.stars.glint(mark,(rim?.288:.183)*window(pull,-.792,-.327,-.047,.171),false,s.elapsed)
   }
   for(const e of events){
     if(e.type==='settle')cast.fx.flare('step',floor,axis(s.hero.yaw),.893)
     if(e.type==='beatContact'&&e.effect===(rim?'lift':'take'))cast.fx.flare('step',floor,axis(s.hero.yaw),1.368)
   }
   if(rim&&u>1.433&&u<2.815){
     const p=wheel.localToWorld(vec(.077,-.099,.072))
     targets.aim[0].copy(p)
     const f=foeMark(s,0,u-1.765,1.132)
     fx.arrow('first ward',u,1.765,2.162,f.muzzle,p,{arc:.143,linger:.648,weight:1.24})
     if(u>2.162)once('ward',()=>cast.fx.flare('block',p,axis(s.hero.yaw),1.31))
   }
   props(s)
 }
 function salvo(s){
   const t=s.age
   const fx=cast.raid.debris
   if(t<1.284||t>4.184)return
   for(let i=0;i<30;i++){
     const angle=i*2.399
     const end=i<12?2.134+.036*i:2.817+.026*(i-12)
     const start=end-.666-.193*abs(sin(3*i))
     const aimed=i%4!==2
     const r=.689-.035*abs(sin(i))
     const pt=aimed?wheel.localToWorld(vec(sin(angle)*r,cos(angle)*r,.042)):
       terrain(soil,hero.position.clone().addScaledVector(axis(angle),1.728+.87*sin(i)),.043)
     const source=()=>pt.clone().addScaledVector(axis(-2.293+.997*sin(angle)),9.145)
       .add(vec(0,4.138+2.923*cos(i)+i*.243,0))
     if(aimed&&t>=3.31)continue
     fx.arrow('splinter'+i,t,start,end,source,pt,{arc:.67,weight:1.03,linger:2.93,color:i%2?1:2,pierce:.068})
     if(t>=end)once('hit'+i,()=>{
       const d=axis(s.hero.yaw)
       cast.fx.flare(aimed?'arrow':'arrowSoil',pt,d,.716)
       if(aimed)fx.burst('chip'+i,end,pt,d,'teak',.515,9)
     })
   }
 }
 reset()
 return {motion,props,show,targets,lifts,reset,group,broken,loose}
}
