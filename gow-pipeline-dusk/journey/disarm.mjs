import * as T from 'three'
import {vec} from '../native-rig/anatomy.mjs'
import {upperBody,performanceBank} from '../native-rig/poses.mjs'
import {heroBlock} from '../native-rig/boarding-motion.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {UP,FORWARD,turn,rotate} from './hold.mjs'
import {at,axis,terrain,place,basis} from './fragments.mjs'
import {replica} from './weapons.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {fracture} from './fracture.mjs'
import {archerPosts,rimPosts} from './hazards.mjs'
import {pickup} from './pickup.mjs'
import {firstBlock} from './wheel-lift.mjs'
import {piercedAt} from './wounds.mjs'

const {sin,cos,min,abs,exp}=Math
const pulse=(t,w)=>exp(-((t/w)**2))
const window=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const upper={...upperBody,joPelvis1:.48,JONeck1:.47,JoHead1:.36}
const high=vec(0,1,0)
const breakAt=3.31

export function weaponLoss(cast){
 const {world,body:b,player,hero,kit,archers,wheel,mace,leverage}=cast
 const {soil,stage}=world
 const group=new T.Group()
 group.name='The field of broken arms';stage.root.add(group)
 const targets={centre:vec(),aim:[vec(),vec()],impact:null,rise:vec(),face:vec(),wheel:vec()}
 const broken=fracture(group,wheel,'wheel',soil)
 const lifts=[pickup(cast,true),pickup(cast,false)]
 const loose=replica(group,mace,'The fallen gada')
 place(loose,lifts[1].rest,lifts[1].rotation)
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
   cast.fx.stars.glint(info.muzzle,window(shot,-.747,-.406,-.117,.033)*.417,false,s.elapsed*1.173)
   return info
 }
 function reset(){
   group.visible=false;loose.visible=false
   used.clear()
   broken.reset()
   targets.impact=null
 }
 function props(s){
   group.visible=!s.mounted&&!(['vanguard','chargeLane'].includes(s.id))&&s.id!=='fall'
   if(!group.visible)return
   loose.visible=(s.id==='wheel'||s.id==='splinter')&&!s.taken.take&&s.prompt?.effect!=='take'
   broken.draw(s.time)
 }
 function shield(s){
   const t=s.age
   const brace=s.taken.brace
   const effort=s.prompt?.effect==='brace'?s.prompt.holdTime/s.prompt.hold:brace?.good?1:0
   const damaged=brace?.good===false
   const ready=window(t,.184,1.091,3.343,3.978)
   const weight=ready*(.547+.453*effort)
   const left=window(t,piercedAt[0],2.812,2.828,3.003)
   const right=window(t,piercedAt[1],3.048,3.064,3.27)
   const hit=pulse(t-2.372,.131)+.627*left+.539*right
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
     // The shoulder behind the struck plate gives first. The hips and
     // the hands still have to support the forward weight of the rim.
     b.turn(b.back,.113*weight-.18*hit+.119*(left+right),
       .163*ready+.098*(left-right),.073*hit+.078*(right-left))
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
   wheel.visible=t<breakAt
   if(blow&&t>=breakAt){
     if(stagger)kit.take(122,3+min(22,(t-3.313)*26),stagger*.917,null,true)
     const part=window(t,3.286,3.578,3.917,4.318)
     kit.place(0,vec(-.758,1.437,.043),UP,FORWARD,vec(-1,-.6,.09),part)
     kit.place(1,vec(.712,1.302,.242),UP,FORWARD,vec(1,-.46,.105),part)
     kit.open('Right',.93*part);kit.open('Left',.814*part)
   }
   cast.target=terrain(soil,rimPosts[0],1.76).lerp(lifts[1].rest,smooth(t,3.377,4.374))
 }
 function motion(s){
   const {arrive,run,stand,stance}=s.blocking
   const t=s.age,rim=s.id==='disarm',lift=lifts[rim?0:1]
   const {hero:h}=s
   hero.position.copy(terrain(cast.support.actor,h,-.022));hero.rotation.set(0,h.yaw,0)
   const walk=h.walk!=null&&t<arrive-.419
   const id=walk?'1199':'0569'
   // End the last stride on the right boot regardless of where the
   // previous fight finished. The left foot steps up to the load.
   const closing=t>=run
   const stride=closing&&walk?44+12.4-10.42*Math.hypot(h.x-stance.x,h.z-stance.z):h.travel*10.42
   const frame=walk?stride%44:s.time*30%200
   // Solve contacts after the stride blend so neither the shield nor
   // the planted foot gets pulled back toward the outgoing pose.
   let afterStride
   player.apply(id,frame,s.id+'-'+id,s.time,closing&&!walk?.387:.113,()=>{
     b.frame()
     if(t>arrive-.523){
       if(t<stand)afterStride=()=>lift.lift(s,id,frame)
       else lift.lift(s,id,frame)
     }else if(!rim&&t<run+.589){
       afterStride=shield(s)
     }else{
       cast.target=lift.rest.clone()
       afterStride=()=>b.face(.183,-.25,.821*(rim?1:smooth(t,run+.589,arrive-.523)))
       kit.open('Left',.732);kit.open('Right',.717)
     }
     if(!afterStride)kit.settle(s.time)
   })
   if(afterStride){afterStride();kit.settle(s.time)}
   targets.centre.copy(hero.position)
   targets.face.copy(cast.face())
   targets.rise.copy(t<stand?lift.rest:at(lift.gear))
 }
 function show(s,events=[]){
   const rim=s.id==='disarm',t=s.age,u=t-s.blocking.stand
   const fx=cast.raid.debris
   const after=s.blocking.arrive
   if(!rim&&t<after){
     for(let i=0;i<2;i++){
       const shot=i?2.617:1.815,end=i?breakAt:2.32
       const lead=foeMark(s,i,t-shot,1.245)
       const aim=targets.aim[i]
       if(t<end){
         fx.arrow('stroke'+i,t,shot,end,lead.muzzle,aim,{weight:1.58,arc:.074})
       }else{
         once('bolt'+i,()=>{
           const d=aim.clone().sub(fx.flights.get('stroke'+i)?.source??lead.muzzle).normalize()
           if(i){
             broken.launch(s.time,d.clone().multiplyScalar(1.311))
             targets.impact={d,p:aim.clone()}
           }
           cast.fx.flare(i?'heavy':'block',aim,d,i?1.651:1.128)
           fx.burst('hit'+i,end,aim,d,'teak',i?1.218:.592,i?68:23)
         })
       }
     }
     if(targets.impact&&t<breakAt+.341){
       const {p,d}=targets.impact
       cast.fx.shots.send(p.clone().addScaledVector(d,18.56*(t-breakAt)),d,1,1.27)
     }
     salvo(s)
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
     fx.arrow('first ward',u,1.765,firstBlock,f.muzzle,p,{arc:.143,linger:.648,weight:1.24})
     if(u>firstBlock)once('ward',()=>cast.fx.flare('block',p,axis(s.hero.yaw),1.31))
   }
   props(s)
 }
 const wound=vec(),out=vec()
 function rearVolley(fx,t){
   for(let i=0;i<piercedAt.length;i++){
     const end=piercedAt[i],start=end-.369
     if(t<start||t>end+.19)continue
     cast.wear.impact(i,wound,out)
     const id='rear'+i
     if(t<end){
       const source=()=>wound.clone().addScaledVector(out,9.72)
       fx.arrow(id,t,start,end,source,wound,{arc:.162,weight:1.43})
     }else once(id,()=>{
       cast.fx.flare('arrow',wound,out,i?.86:.94)
       if(!i)fx.burst('reed',end,wound,out,'teak',.712,12)
     })
   }
 }
 function salvo(s){
   const t=s.age
   const fx=cast.raid.debris
   if(t<1.284||t>4.184)return
   rearVolley(fx,t)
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
