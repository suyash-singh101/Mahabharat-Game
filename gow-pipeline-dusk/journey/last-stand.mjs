import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {performanceBank} from '../native-rig/poses.mjs'
import {lastMotion} from '../native-rig/last-motion.mjs'
import {upperBody} from '../native-rig/poses.mjs'
import {clamp,mix,smooth,shift,bearing} from './math.mjs'
import {turn,UP,FORWARD,rotate} from './hold.mjs'
import {axis,terrain,place,basis,at,rotation,landing} from './fragments.mjs'
import {replica,maceHead} from './weapons.mjs'

const {sin,cos,min,max,PI,abs,exp,hypot,acos,atan2}=Math
const pulse=(x,w)=>exp(-((x/w)**2))
const window=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const sample=(t,keys)=>{
 const a=keys.findIndex(p=>p[0]>t)
 if(a<0)return keys.at(-1)[1]
 if(!a)return keys[0][1]
 const [u,x]=keys[a-1],[v,y]=keys[a]
 return mix(x,y,(t-u)/(v-u))
}
const faceOf=b=>at(b.head)
const palms=(b,kit)=>[0,1].map(i=>b.world(kit.grip(i)))
const hammer=(o)=>o.localToWorld(vec(0,maceHead,0))
const aimAlong=v=>turn(acos(clamp(v.y,-1,1)),atan2(v.x,v.z))
const direction=(p,q)=>q.clone().sub(p).normalize()

// Retain the actual fitted last contact, including the two hand frames.
// No re-centring is needed if the duel ends near the edge of the field.
const chain=lastMotion[201].keys
function remember(b,prop){
 b.frame()
 const joints=chain.map(k=>b.bone(k)).filter(Boolean).map(o=>[o,o.quaternion.clone()])
 const centre=b.at(b.pelvis)
 const q=prop.quaternion.clone(),p=prop.position.clone()
 function apply(weight){
   for(const [o,q]of joints)o.quaternion.slerp(q,weight)
   const hip=b.at(b.pelvis).lerp(centre,weight)
   b.hip(hip.x,hip.y,hip.z)
 }
 return {apply,q,p}
}
function keepArms(b){
 const joints=[b.right,b.left].flatMap(arm=>[arm.a,arm.b,arm.c]).map(j=>[j,b.angle(j)])
 return w=>{for(const [o,q]of joints)b.orient(o,b.angle(o).slerp(q,w))}
}

const sonProfile={i:2,style:'mace',at:0,clip:'Guard',scale:1.13,travel:0,speed:0,
  red:false,wind:1,recovery:.714,hp:1,weapon:'mace',broken:false}

export function lastStand(cast){
 const {world,body:b,hero,player,kit,mace,leverage}=cast
 const {soil,stage}=world
 const foe=cast.rivals[2],other=cast.unit[2],u=foe.body,arms=foe.kit
 const dark=foe.mace
 const group=new T.Group()
 group.name='The last measure';stage.root.add(group)
 const loose=[replica(group,mace,'The golden mace'),replica(group,dark,'Fallen iron')]
 const me=performanceBank(b,lastMotion),him=performanceBank(u,lastMotion)
 const marks={hero:vec(),son:vec(),left:vec(),right:vec(),head:vec(),eye:vec(),
   hand:vec(),gold:vec(),iron:vec(),mine:vec(),his:vec(),knuckles:vec(),wound:vec(),count:0}
 let opening=null,clock=null,locations=null
 const seen=new Set(),launch=[null,null],gripping=[null,null]
 const once=(key,fn)=>{if(!seen.has(key)){seen.add(key);fn()}}
 function reset(){
   seen.clear();launch.fill(null);gripping.fill(null);opening=null;clock=null;locations=null
   group.visible=false;for(const gear of loose)gear.visible=false
 }
 function sampleEnemy(s,params,moving=false){
   const p={...sonProfile,...s.blocking.enemy,...params}
   other.group.visible=true
   other.gear.setBroken(false)
   foe.select('mace',p)
   const step={tag:2,frame:(p.travel/(2.16*p.scale)+.62)%1,guard:1-moving}
   foe.foundation(p,s.time,moving!==false?step:{tag:5,frame:(s.time*30)%260})
   other.expression={time:s.time,age:s.age,clip:'Guard',dead:false,wind:1}
   other.gear.update(s.time)
 }
 // Trail the weapon in one hand. Solve the pitch about the actual pad
 // against the terrain even when the walking shoulder is at its highest.
 // The free hand comes across to catch the butt as the head swings out.
 function trail(s,pick,carry){
   const t=s.age
   const close=smooth(t,3.158,3.966)
   const tug=sin(PI*pick)
   const right=vec(-.374,.727,.028)
   const q=quat(),pad=vec(0,.14,0)
   let angle=2.373,grip
   const yaw=-2.79+.024*sin(t*4.31)
   for(let i=0;i<5;i++){
     q.copy(turn(angle,yaw))
     grip=arms.place(0,right,rotate(UP,q),rotate(vec(.58,0,.93),q),vec(-1,-.422,-.741))
     const head=grip.clone().add(rotate(vec(0,maceHead-pad.y,0),q))
     const surface=u.world(head)
     const height=soil(surface.x,surface.z)+.181
     const lift=(u.world(grip).y-height)/(sonProfile.scale*(maceHead-pad.y))
     if(i!==4)angle=acos(clamp(-lift,-.977,.177))
   }
   const hand=grip.clone()
   hand.lerp(vec(-.346,1.154,.382),pick)
   hand.x-=.115*tug
   q.slerp(turn(1.043,-.803,.19),pick)
   const p=hand.sub(rotate(pad,q))
   p.lerp(vec(-.161,.943,.299),carry)
   q.slerp(turn(.122,.052,.63),carry)
   const drive=.098*cos(2*PI*s.blocking.travel/(2.16*sonProfile.scale))
   arms.place(1,vec(.321,.851+drive*.481,.353+drive),vec(.304,.88,.171),vec(-.431,.126,1),vec(1,-.351,-.834))
   const free=u.at(u.left.c),rest=u.angle(u.left.c)
   // At full extension, keep the grip centre on the path the free arm
   // can join. Until the catch only the right arm limits travel.
   const bare=arms.place(0,p.clone().add(rotate(pad,q)),rotate(UP,q),rotate(vec(.58,0,.93),q),vec(-1,-.7,-.45))
   const one=bare.sub(rotate(pad,q))
   foe.heft.sample({enemy:true,t:s.time,key:'drag'},{body:true,lock:true,position:p,rotation:q})
   if(close<1){
     const end=dark.position.clone()
     end.lerp(one,1-close)
     foe.heft.sample({enemy:true,t:s.time,key:'drag'},{body:true,lock:true,position:end,rotation:q,grounded:true})
     u.left.to(free.lerp(u.at(u.left.c),close),vec(1,-.521,-.816),1,rest.slerp(u.angle(u.left.c),close))
     arms.open('Left',.517*(1-close))
     dark.userData.gripError=arms.grip(0).distanceTo(rotate(pad,q).add(end))
   }
   arms.settle(s.time)
 }
 function arrive(s){
   const t=s.age
   const {pace,travel,stride}=s.blocking
   const h=s.hero
   const walk=t<3.62&&h.walk!=null
   hero.position.copy(terrain(soil,h,-.022))
   hero.rotation.set(0,h.yaw,0)
   player.apply(walk?'1199':'0569',walk?h.travel*10.42%44:s.time*30%200,'arrive'+walk,s.time,.175,()=>{
     b.frame()
     const fatigue=window(t,.184,.914,4.394,6.041)
     const breath=.052*fatigue*sin(5.749*s.elapsed)
     b.turn(b.low,.171*fatigue+breath,.113*fatigue,-.088*fatigue)
     b.turn(b.mid,.118*fatigue,0,-.067*fatigue)
     b.face(0,.079*fatigue,.874)
     const ready=window(t,4.383,4.883,5.71,6.365)
     const p=vec(-.179,1.084-.236*fatigue-.169*ready+breath,.376+.118*fatigue)
     const q=turn(.113+.934*fatigue+.339*ready,-.271*fatigue+.177*ready,.635+.156*fatigue+.739*ready)
     leverage.mace.sample({t:s.time,key:'slacken'},{body:true,lock:true,position:p,rotation:q})
     kit.settle(s.time)
   })
   const gait=window(t,.213,.684,4.857,5.647)
   sampleEnemy(s,{speed:gait*1.749,travel,at:s.time-t},gait)
   const pick=smooth(t,2.894,4.73)
   const carry=smooth(t,4.673,5.829)
   const torque=sin(pick*PI)
   const pull=1-smooth(t,5.006,6.13)
   const hip=u.at(u.pelvis)
   u.hip(hip.x-.092*torque,hip.y-.147*torque,hip.z-.072*torque)
   u.turn(u.low,(.185+.191*torque)*pull,-.196*pull-.218*torque,-.162*pull)
   u.turn(u.back,.123*pull,-.283*pull+.174*torque,-.104*pull)
   u.face(0,-.096+.137*pick,.94)
   trail(s,pick,carry)
   marks.iron.copy(hammer(dark));marks.gold.copy(hammer(mace))
   cast.target=faceOf(u)
 }
 function intro(s){
   if(!s.men.length){
     // Direct scene inspection begins in the same crossed guard as a
     // successful close-range finisher. Normal play always supplies it.
     const h=s.hero
     hero.position.copy(terrain(soil,h,-.022))
     hero.rotation.set(0,h.yaw,0)
     player.apply('0569',3,'test',s.time,0)
     leverage.mace.sample({t:s.time,key:'test',move:'finish',hit:.56,age:.553,end:1.28,heavy:true})
     sampleEnemy(s,{})
     foe.heft.sample({t:s.time,enemy:true,key:'raise',move:'drive',hit:.82,age:.641,end:1.43})
   }
   const mine=remember(b,mace),his=remember(u,dark)
   const {first,yaw,reach}=s.blocking
   const placeAt=(x,z,h)=>terrain(soil,shift(shift({...first},yaw,z),yaw+PI/2,x),h)
   const turned=turn(0,yaw+PI)
   const enemyGround=placeAt(.206,reach+1.889,-.008)
   const hand=rotate(vec(-.003,.11,.739).multiplyScalar(sonProfile.scale),turned)
   const pos=enemyGround.clone().add(hand)
   pos.y=soil(pos.x,pos.z)+.103
   locations=[
     {p:placeAt(-1.357,-.971,.118),q:turn(1.478,yaw-.747)},
     {p:pos,q:turned.multiply(turn(1.469,-1.294))},
   ]
   opening={mine,his}
   clock=s.time-s.age
 }
 function fling(s,i,contact,drop,time){
   const t=s.age
   const object=loose[i]
   const u=t-drop
   if(!launch[i])launch[i]=basis(contact)
   const {p,q}=locations[i]
   object.visible=true;contact.visible=false
   landing(object,launch[i],u,p,q,i?-1:1,i?.718:1.141,time)
   const pt=hammer(object)
   if(t>=drop+time)once('fallen'+i,()=>cast.fx.flare('step',pt,axis(s.blocking.yaw),1.31))
   return pt
 }
 function down(s){
   const t=s.age
   const {standing,loss,effort,yaw}=s.blocking
   const flight=sample(t,[[.169,0],[.437,8],[.891,22],[1.156,32],[1.808,53],[2.437,69],[4.063,136],[4.597,146],
    [5.222,165],[5.678,177],[6.185,186],[6.791,191],[7.58,193]])
   const frame=standing?flight:min(flight,148+43*smooth(t,5.034,7.571))
   const last=sample(t,[[7.593,47],[7.764,50],[8.107,55],[8.222,57],[8.69,68],[10.091,82],[14.532,95]])
   const recovery=window(t,4.52,5.73,7.574,7.968)
   const hit=smooth(t,7.59,7.901)
   const give=smooth(t,.176,.641)
   const rest=1-smooth(t,.168,.469)
   const aimAt=terrain(soil,s.blocking.enemy,1.319)
   const clutch=s.prompt?.effect==='rise'?s.prompt.holdTime/s.prompt.hold:
     s.taken.rise?.good?1-smooth(t,4.419,4.994):0
   hero.position.copy(terrain(soil,s.hero,-.022))
   hero.rotation.set(0,s.hero.yaw,0)
   const kick=window(t,7.57,7.677,7.911,8.311)
   player.apply('0569',3,'last effort',s.time,0,()=>{
     b.frame()
     me(201,frame,1,null,true)
     if(hit)me(200,last,hit,null,true)
     // Keep the battered prince on his elbow. The source recovery bridges
     // off both feet. Here his hips give way before his shoulders follow.
     const arch=window(frame,148,161,171,184)
     if(arch){
       const hip=b.at(b.pelvis),head=faceOf(b)
       const wanted=max(0,hip.y-mix(.353,.264,standing?0:1))
       const drop=arch*min(wanted,max(0,head.y-soil(head.x,head.z)-.141))
       b.hip(hip.x,hip.y-drop,hip.z)
       b.turn(b.low,.154*arch,0,-.035*arch)
     }
     const ground=window(t,1.132,1.345,5.422,6.345)+smooth(t,7.971,8.246)
     if(ground){
       const chin=faceOf(b)
       const p=b.at(b.pelvis)
       const clear=clamp(soil(chin.x,chin.z)+.164-chin.y,0,.148)
       b.hip(p.x,p.y+clear*ground,p.z)
     }
     if(rest)opening.mine.apply(rest)
     if(t<.394){
       const {p,q}=opening.mine
       const position=p.clone().add(vec(-.213,.179,-.151).multiplyScalar(give))
       const angle=q.clone().multiply(turn(-.741*give,.596*give,.371*give))
       leverage.mace.sample({t:s.time,key:'release'},{body:true,lock:true,position,rotation:angle})
       mace.visible=true
       launch[0]=basis(mace);gripping[0]=keepArms(b)
     }else if(t<.748)gripping[0]?.(1-smooth(t,.394,.748))
     if(clutch){
       b.turn(b.low,-.056*clutch,.144*clutch,.016*clutch)
       b.turn(b.mid,-.062*clutch,.059*clutch,.022*clutch)
     }
     const attention=window(t,2.727,3.92,4.625,5.28)
     b.turn(b.neck,-.084*attention,-.062*attention,-.062*attention)
     b.turn(b.head,-.134*attention,-.13*attention,-.084*attention)
     const reaching=window(frame,181,188,194,199)*(1-smooth(t,7.613,7.882))
     if(reaching){
       const hand=vec(-.548,.139,.563)
       const lunge=(standing?.653:.385)*smooth(t,6.111,7.461)
       b.face(.203,.306+.161*effort,.891*reaching)
       kit.place(0,hand,vec(.073,.124,-1),vec(-.419,-1,.191),vec(-1,-.318,-.474),reaching)
       kit.place(1,vec(.224,.319+.317*lunge,.674+.53*lunge),vec(.13,1,-.31),vec(.26,.284,1),vec(.488,-1,-.366),reaching)
     }
     const breath=window(t,1.398,2.34,4.079,5.01)
     b.turn(b.back,-.047*breath*sin(t*5.56)+.115*kick,0,.056*kick)
     kit.open('Left',smooth(t,.321,.536)*.726)
     kit.open('Right',smooth(t,.296,.646)*(.764-.449*clutch))
     kit.settle(s.time)
   })
   if(t>=.394)marks.gold.copy(fling(s,0,mace,.394,.937))
   else marks.gold.copy(hammer(mace))
   cast.target=aimAt
   Object.assign(hero.userData,{performance:hit?200:201,frame:hit?last:frame,technique:t<.394?'gada':'unarmed'})
 }
 function getUp(s){
   const t=s.age
   const {launched,approach,yaw,standing}=s.blocking
   sampleEnemy(s,{})
   const enter=sample(t,[[.163,0],[.398,5],[.819,16]])
   const frame=sample(t,[[.819,0],[.991,1],[1.834,16],[2.663,29],[3.623,43],
      [4.411,51],[4.935,61],[5.394,71],[5.939,84],[6.412,95],[7.126,103]])
   const blend=1-smooth(t,.122,.399)
   const tag=t<.819?376:381
   const data=him(376,enter,1,null,false).clone()
   const join=smooth(t,.741,.949)
   if(join)data.lerp(him(381,frame,join,null,false),join)
   const height=.855*data.y
   const projected=mix(mix(.79,.187,smooth(t,.568,.822))+.237*sin(PI*clamp((t-.173)/.646)),height,join)
   u.hip(data.x*.855,projected,data.z*.855)
   if(blend)opening.his.apply(blend)
   if(t<.376){
     const {p,q}=opening.his
     const pivot=window(t,0,.159,.208,.368)
     const velocity=smooth(t,.165,.435)
     const pt=u.local(cast.chest()).add(vec(.196,.169,0))
     const position=p.clone().lerp(vec(-.061,1.134,.358),pivot)
     const shaft=pt.clone().sub(position).normalize()
     const align=aimAlong(shaft)
     position.lerp(pt.clone().addScaledVector(shaft,-maceHead),pivot)
     position.add(vec(.474*velocity,.231*velocity,0))
     const rot=q.clone().slerp(align,pivot).multiply(turn(-.31*velocity,1.338*velocity,.213*velocity))
     foe.heft.sample({t:s.time,key:'exchange',enemy:true},{body:true,lock:true,position,rotation:rot})
     launch[1]=basis(dark);gripping[1]=keepArms(u)
     marks.iron.copy(hammer(dark));marks.wound.copy(u.world(pt))
   }else if(t<4.576){
     if(t<.714)gripping[1]?.(1-smooth(t,.376,.714))
     marks.iron.copy(fling(s,1,dark,.376,1.167))
   }else loose[1].visible=false
   const settle=window(t,.823,.971,1.678,1.88)
   if(settle){
     const top=faceOf(u)
     const y=soil(top.x,top.z)+.201
     const p=u.at(u.pelvis)
     u.hip(p.x,p.y+max(0,y-top.y)*settle,p.z)
   }
   if(t>3.169)retrieve(s)
   if(t>.37&&t<4.65){
     const open=window(t,.373,.624,4.167,4.66)
     arms.open('Left',open*.714);arms.open('Right',open*.671)
   }
   arms.settle(s.time)
   other.expression={time:s.time,age:t,clip:t<.192||t>6.841&&t<8.48?'Attack':t<2.691?'Hit':'Guard',dead:false,wind:7.59}
   other.group.userData.performance=tag
   other.group.userData.frame=tag===376?enter:frame
 }
 function retrieve(s){
   const t=s.age
   const reach=smooth(t,3.483,4.569),rise=smooth(t,4.611,5.753)
   const drag=locations[1]
   const p=u.local(drag.p)
   const q=rotation(other.group).invert().multiply(drag.q)
   const current=vec(-.214,.977,.333)
   p.lerp(current,rise)
   p.y+=.102*sin(rise*PI)
   q.slerp(turn(.071,.04,.706),rise)
   const settle=smooth(t,5.536,6.399)
   const stepping=window(t,5.137,5.715,6.974,7.422)
   const lift=window(t,6.383,7.108,7.214,7.586)
   const strike=window(t,7.312,7.637,7.983,8.878)
   const trailing=smooth(t,7.602,7.89)
   const weight=settle
   const hips=u.at(u.pelvis)
   const stance=.809-.178*strike+.029*lift+.034*stepping*sin(11*t)
   const advance=weight*(.033+.219*strike+.037*lift)
   u.hip(hips.x-.044*strike,mix(hips.y,stance,weight),hips.z+advance)
   u.turn(u.low,.227*strike-.136*lift,.177*lift-.154*strike,0)
   u.turn(u.mid,.217*strike-.111*lift,.228*lift-.16*strike,-.097*lift)
   u.turn(u.back,.121*strike,.153*lift,0)
   u.face(.052,-.419-.269*strike,.94*settle)
   const step=sin((t-5.236)*10.867)
   for(const [leg,side]of [[u.lead,1],[u.rear,-1]]){
      const sway=step*side*stepping
      leg.to(vec(side*.223,.084+.094*max(0,sway),side*.223+.121*sway+.135*strike),
         vec(side*.471,0,1),weight,u.angle(leg.c))
   }
   const head=faceOf(b)
   const contact=u.local(head).add(vec(-.047,.173,-.114))
   if(t<7.63||!marks.blow)marks.blow=contact.clone()
   const effort=vec(.016,1.553,.346)
   p.lerp(effort,lift)
   q.slerp(turn(-.348,-.152,.067),lift)
   const angle=aimAlong(marks.blow.clone().sub(vec(-.043,1.097,.621)).normalize())
   const hit=marks.blow.clone().sub(rotate(vec(0,maceHead,0),angle))
   hit.y-=.513*trailing;hit.x+=.286*trailing
   p.lerp(hit,strike)
   q.slerp(angle.multiply(turn(.291*trailing,.218*trailing,-.194*trailing)),strike)
   foe.heft.sample({enemy:true,t:s.time,key:'stand'},{position:p,rotation:q,body:true,lock:true,approach:reach,grounded:t<4.594})
   dark.visible=t>=4.576
   if(dark.visible)marks.iron.copy(hammer(dark))
 }
 function motion(s){
   group.visible=true
   if(s.id==='silence')arrive(s)
   else{
     if(!opening)intro(s)
     down(s);getUp(s)
   }
   cast.feet[3]?.fit()
   other.cloth(s.elapsed,world.feet)
   marks.hero.copy(hero.position)
   marks.son.copy(other.group.position)
   marks.head.copy(faceOf(b));marks.eye.copy(faceOf(u))
   marks.hand.copy(b.world(kit.grip(1)))
   marks.knuckles.copy(b.world(kit.grip(0)))
   marks.left.copy(at(b.left.a));marks.right.copy(at(b.right.a))
   marks.mine.copy(cast.chest());marks.his.copy(at(u.back))
 }
 function show(s){
   if(s.id!=='fall'&&s.id!=='silence'){group.visible=false;return}
   const t=s.age
   const d=axis(s.hero.yaw)
   if(s.id==='silence'){
     if(t>.828&&t<3.567){
       const p=terrain(soil,marks.iron,.017)
       once('drag'+Math.floor(t*8),()=>cast.fx.flare('step',p,d,.673))
     }
     return
   }
   if(t>=.17)once('mutual',()=>cast.fx.flare('heavy',marks.iron,d,1.146))
   if(t>=1.05)once('ground',()=>cast.fx.flare('slam',marks.hero,d,1.193))
   if(t>=1.61)once('second',()=>cast.fx.flare('slam',marks.son,d,.912))
   if(t>=7.59)once('last',()=>cast.fx.flare('heavy',marks.iron,d,1.723))
 }
 reset()
 return {motion,reset,marks,loose,group,show,get locations(){return locations}}
}
