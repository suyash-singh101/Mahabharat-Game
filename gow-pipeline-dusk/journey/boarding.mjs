// The boarder's lunge, the catch and the drop share one moving frame
// with the driver. No camera-space props or alternate hero are used.
import {vec,quat} from '../native-rig/anatomy.mjs'
import {performanceBank,upperBody} from '../native-rig/poses.mjs'
import {heroBlock,boarderBlock} from '../native-rig/boarding-motion.mjs'
import {leftSpear} from '../native-rig/boarding-spear.mjs'
import {sampler} from '../native-rig/legion.mjs'
import {rotate,turn,UP,FORWARD} from './hold.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {road} from './ride.mjs'
import {girth} from '../akasha/physique.mjs'

const {sin,cos,min,max,PI,sqrt,abs,exp}=Math
const ease=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const bump=(x,width)=>exp(-((x/width)**2))
const world=o=>o.getWorldPosition(vec())
const localAngle=(a,b)=>a.clone().invert().multiply(b)
const mask=upperBody
// The original opponent somersaults around a different axis. That
// half-turn crosses the bind at push frame 75. Here the chariot rail
// supplies the pivot, so the deck pose owns the pelvis through release.
const railing={...mask,joPelvis1:0}
const rotateY=phi=>turn(0,phi,0)

export function contest(s){
 const t=s.age,b=s.taken.bind,h=s.taken.throw
 const prompt=s.prompt
 const pressure=prompt?clamp(1-prompt.left/prompt.limit):0
 const d=(b?t-b.age:min(0,t-1.45))-.122
 const heave=h?t-h.age:min(0,t-4.38)
 const won=h?.good===true,lost=h?.good===false,cut=b?.good===false
 const jump=smooth(d,-.364,.491)
 const brace=smooth(d,-.034,.487)
 const answer=prompt?.effect==='throw'?(s.autoQte?clamp(pressure/.47):clamp(prompt.holdTime/prompt.hold)):0
 const effort=h?(won?1-smooth(heave,.17,.5):0):answer
 const burn=prompt?.effect==='throw'?pressure:0
 const crush=lost?ease(heave,.029,.399,.639,1.09):0
 const wrench=lost?ease(heave,.845,1.435,1.533,1.963):0
 const contact=heave-(won?.522:1.423)
 const kicked=won?smooth(contact,0,.146):0
 const loose=h?smooth(contact,-.116,.027):0
 const fly=h?max(0,contact):0
 const hurt=cut?ease(d,.001,.171,.255,.73):0
 const twist=.39*sin(t*9.6)+.61*sin(t*4.608+.61)
 const shove=brace*(1-loose)*(.51+.28*twist+.57*crush-.58*effort-.3*smooth(heave,0,.2)+.216*wrench)
 const gather=smooth(t,2.64,4.347)*(1-smooth(heave,.11,.553))
 const struggle=brace*(1-loose)
 const tremor=(sin(s.elapsed*17.56)+.63*sin(s.elapsed*28.9))*struggle
 const flinch=lost?bump(heave-.416,.121):0
 // The source pair and rail are sampled at 30 Hz. Start the counter
 // on the dip before the launch, so its lift meets the kick at frame 49.
 const frame=clamp((t-1.063)*30,0,104)
 // Keep camera and the two performances on one sample clock per
 // event. A slow press can extend the bind without skipping its end.
 const shot={catch:clamp(16+d*30,0,45),strain:clamp(30*(t-3.012),0,88),
   counter:lost?min(105,37+30*max(0,heave)):min(144,33+30*max(0,heave))}
 const root=smooth(t,.036,.864)*(1-smooth(contact,.812,2.1))
 return {t,b,h,d,heave,won,lost,cut,jump,brace,effort,crush,wrench,contact,kicked,loose,fly,hurt,twist,
   shove,gather,struggle,tremor,flinch,frame,shot,root,burn,pressure}
}

// Project the common shaft centre into the reach of all engaged hands.
// At every projection the proposed hand orientation is already known,
// so the wrist (and not the centre of the palm) defines the reach sphere.
function gripLine(engaged,centre){
 const rings=[]
 for(const pin of engaged){
   const {kit,j,pad,axis,out,w}=pin
   const {arm,fit,palm}=kit.arms[j]
   const {at,world}=kit.body
   const wrist=at(arm.a).add(rotate(palm,fit(axis,out)))
   const elbow=world(at(arm.b))
   const r=elbow.distanceTo(world(at(arm.a)))+elbow.distanceTo(world(at(arm.c)))-.003
   rings.push({c:world(wrist).sub(pad),r,w})
 }
 for(let k=0;k<18;k++){
   let moved=false
   for(const {c,r,w} of rings){
     if(!w)continue
     const delta=centre.clone().sub(c)
     const d=delta.length(),limit=r+1.05*(1-w)
     if(d>limit+.00001){centre.addScaledVector(delta,(limit-d)/d);moved=true}
   }
   if(!moved)break
 }
 for(const pin of engaged){
   const {kit,j,pad,axis,out,pole,w}=pin
   const target=centre.clone().add(pad)
   const hand=kit.place(j,kit.body.local(target),axis,out,pole,w)
   pin.at=kit.body.world(hand)
   pin.gap=pin.at.distanceTo(target)
 }
}
export function boarding(cast,targets){
 const {hero,body,kit,bow,world:venue}=cast
 const {cars,prince,soil,feet}=venue
 const index=2,f=cast.unit[index],guard=cast.guards[index],enemy=cast.rivals[index]
 const other=enemy.body,hand=enemy.kit
 const group=f.group,base=sampler(f)
 const pose=performanceBank(body,heroBlock)
 const paired=performanceBank(other,boarderBlock)
 const stab=performanceBank(other,leftSpear)
 const grip=f.node('HandR'),spear=f.node('LanceGrip')
 const deck=prince.cart
 const cue=new Set()
 const at=(id,fn)=>{if(!cue.has(id)){cue.add(id);fn()}}
 const marks={head:vec(),mask:vec(),clasp:vec(),knee:vec(),target:vec(),hilt:vec(),point:vec()}
 targets.contest=marks
 function reset(){
   cue.clear();base.reset();hand.clear()
   group.rotation.set(0,0,0)
   spear.rotation.set(0,0,0)
   spear.position.setScalar(0)
 }
 function prepare(s){
   const q=contest(s)
   hero.position.copy(deck.localToWorld(vec(-.384-.121*q.root,.809,.296+.14*q.root)))
   hero.quaternion.copy(deck.quaternion).multiply(rotateY(PI-q.root*PI*.5))
 }
 function princePose(s,q){
   const {t,d,root,brace,won,cut,jump,shove,heave,effort,gather,crush,contact,flinch,hurt,loose,tremor,frame}=q
   const {at,angle,lead,rear,hip,face,turn:tilt}=body
   body.frame()
   const start=at(body.pelvis),l=angle(lead.c),r=angle(rear.c)
   const hit=smooth(d,-.366,.001)*(1-smooth(d,.303,.58))
   const kick=won?ease(heave,.058,.324,.984,1.651):0
   const strain=gather*.28+.366*effort+.17*crush
   const load=smooth(t,.273,1.13)*(1-smooth(contact,.379,1.558))
   if(!load)return
   const wrist=at(body.right.c),wq=angle(body.right.c),arm=at(body.right.b).sub(at(body.right.a))
   const p=pose('lock',frame,load,mask).clone()
   if(hit){
     const wound=cut?smooth(d,-.122,.034):0
     pose('catch',q.shot.catch,hit*.376*(1-wound),mask)
     if(wound)pose('miss',q.shot.catch,hit*.574*wound,mask)
   }
   if(strain)pose('strain',q.shot.strain,strain,mask)
   if(q.h)pose(q.lost?'fail':'push',q.shot.counter,
     ease(heave,0,.197,q.lost?.56:.799,q.lost?.941:1.489)*(q.lost?.416:.641),mask)
   const wind=won?smooth(heave,.086,.379):0
   const push=won?ease(heave,.327,.533,.58,.89):0
   // Carry the original upper body's lateral shift through the pelvis.
   // On a failed throw the shaft meets the breastplate.
   const pinned=q.lost?ease(heave,.153,.395,.405,.583):0
   const seat=brace*(1-smooth(heave,0,.166))
   const slip=q.lost?ease(heave,.021,.379,.439,.777):0
   const level=.88-.115*shove-.038*hit-.048*gather+.049*effort-.09*hurt-.118*crush-.174*q.wrench
   const depth=.111+.066*p.z-.022*brace-.067*shove+.043*effort-.13*crush-.14*hurt
   const offset=vec(.124+p.x*(.286+.714*seat)+.011*tremor-.031*effort+.118*q.wrench,
     level+.014*sin(s.time*12.5)+seat*(p.y-.976)+.058*slip,
     depth+seat*(p.z-.049)+.073*slip+.157*pinned)
   tilt(body.pelvis,load*(.237+.091*brace-.149*shove-.339*hurt-.142*effort-.321*crush+.437*q.wrench),
     load*(-.055+.15*shove+.115*effort+.514*q.wrench),load*(-.128+.076*shove))
   if(kick){
     const k=25+(heave-.517)*30
     const leg=kit.take(72,k,kick,null)
     offset.lerp(vec(.094,.954+.024*push,.089+.051*push),kick)
     offset.y+=kick*(leg.y-.92)*.396
   }
   offset.lerp(start,1-load)
   hip(offset.x,offset.y,offset.z)
   const crown=at(body.head)
   const engage=brace*(1-smooth(heave,.018,.219))
   const lower=engage*clamp(crown.y-(1.514-.049*shove+.026*q.twist+.049*effort),-.112,.069)
   const drive=engage*clamp(crown.z-(.317-.112*shove+.088*effort),-.065,.161)
   hip(offset.x,offset.y-lower,offset.z-drive)
   const foot=vec(.184,.091,.23)
   const plant=ease(t,.435,.776,4.452,6.143)
   foot.z+=.039*plant
   lead.to(foot,vec(.32,0,1),load,l.premultiply(rotateY(-.149)))
   const retract=smooth(heave,.644,1.252)
   const ankle=vec(-.187,.093,-.156)
   if(kick){
     ankle.lerp(at(rear.c),kick)
     const step=smooth(heave,.14,.352)*(1-retract)
     ankle.lerp(vec(-.045,1.016+.029*push,.39+.543*push),step*.743)
     ankle.y=max(ankle.y,.091)
   }
   rear.to(ankle,vec(-.56-.31*wind,0,1),load,r.slerp(angle(rear.c),kick))
   face(.044+.11*hurt-.21*crush+.036*shove, .014-.098*shove+.146*effort+.17*hurt+.27*flinch-.174*push-.167*q.wrench,.93*load)
   if(kick||loose){
     const k=smooth(contact,q.won?-.343:-.167,.154)*(1-smooth(contact,.74,1.55))
     kit.place(0,vec(-.58,1.119+.18*push,-.31+.18*push),vec(.03,1,.1),vec(-1,-.25,.432),vec(-1,-.74,-.47),k)
     kit.open('Right',.891*k)
   }
   if(contact>-.364){
     // Bring the drawing hand back by its wrist path. Interpolating
     // elbow rotations directly flips the upper arm near extension.
     const u=smooth(contact,.279,1.21)
     const away=vec(-.551,1.125,-.136).lerp(wrist,u)
     const pole=vec(-1,-.661,-.586).lerp(arm.clone().normalize(),u)
     const palm=kit.arms[0].fit(UP,vec(-1,-.25,.432)).slerp(wq,u)
     body.right.to(away,pole,smooth(contact,-.364,q.won?-.221:-.125),palm)
   }
   kit.open('Right',.788*ease(d,-.48,-.124,-.057,.143))
 }
 function rivalPose(s,q){
   const {t,d,jump,brace,shove,heave,effort,crush,contact,kicked,loose,fly,hurt,twist,tremor,frame}=q
   const cart=cars[0],sweep=smooth(t,0,1.21),slip=smooth(d,.193,1.82)
   const lag=smooth(d,.949,4.83)
   const a=road(s.meters+2.038*(1-sweep)-.156-2.463*slip-12.4*lag,
     2.244+1.213*(1-sweep)+1.924*slip+.81*lag)
   cart.cart.visible=lag<.996
   cart.drive(s.time+.217,s.meters,a.x,a.z,a.yaw+.141*slip,-.483*(1-sweep)+.331*slip,.144*slip)
   enemy.select('spear',{broken:true})
   group.visible=true;group.scale.setScalar(1.014)
   const flying=sin(PI*jump)
   const retreat=loose*smooth(contact,-.082,.222)
   const fall=q.lost?1.63:0
   const lateral=.618+.026*twist+.067*q.crush+.128*retreat+fly*(q.lost?1.993:3.44)
   const rise=.327*flying+fly*(2.131-fall-4.931*fly)
   const drift=.477+.014*brace+fly*((q.lost?3.96:.78)+7.13*min(fly,.83))
   const land=deck.localToWorld(vec(lateral,.811+rise,drift))
   const rail=cart.cart.localToWorld(vec(-.437,.815,.307))
   group.position.copy(rail).lerp(land,jump)
   group.quaternion.copy(deck.quaternion).multiply(rotateY(-PI*.5+.247*(1-jump)))
   const roll=smooth(contact,.041,.851)
   group.quaternion.multiply(turn((q.lost?.973:-1.386)*roll,1.06*roll+.417*q.wrench,.926*roll-.304*q.wrench))
   base.play(176,(s.time*28)%143,s.time,0,0)
   other.frame()
   const {at,angle,rear,lead,hip,face,turn:tilt}=other
   const l=angle(lead.c),r=angle(rear.c)
   const attack=clamp((d+.712)*30/23)
   const shift=paired('lock',frame,1,mask).clone()
   if(brace<1)stab(526,29+23*attack,1-brace,mask)
   if(q.effort)paired('strain',q.shot.strain,.167*q.effort,mask)
   if(q.h){
     const extra=q.won?'push':'fail'
     paired(extra,q.shot.counter,(q.won?.747:.344)*smooth(heave,0,.227)*
       (1-(q.lost?smooth(heave,.499,.868):smooth(contact,-.186,.083))),railing)
   }
   if(fly>0)paired(q.won?'push':'fail',q.shot.counter,smooth(fly,.001,.229),railing)
   const high=.798-.108*shove+.006*brace+.036*attack+.063*crush+.014*tremor+(shift.y-1)*brace
   hip(.015+shift.x*brace+.043*twist,high-.134*flying-.102*ease(d,.49,.677,.731,1.021)-.042*effort,
     .125+.153*attack-.33*brace+.091*shove-.021*effort-.036*loose)
   tilt(other.pelvis,-.098-.317*brace+.20*shove-.136*effort+.123*crush-.242*kicked,.161*(1-attack),0)
   const crown=body.local(world(other.head))
   const p=at(other.pelvis)
   const opposed=brace*(1-smooth(contact,-.208,.077))
   const depth=clamp(crown.z-(.782-.157*shove+.061*effort-.261*crush),-.219,.228)
   const height=clamp(1.513-.061*shove+.053*effort+.052*crush+.026*twist-crown.y,-.147,.062)
   hip(p.x,p.y+opposed*height,p.z+opposed*depth)
   const tuck=smooth(contact,.074,.46)
   // Lower the pelvis only by the amount the shorter reach needs.
   // Keep the lateral and forward weight transfer from the performance.
   const backFoot=vec(-.175-.119*tuck,.091+.24*flying+.237*tuck,-.18-.118*flying+.484*tuck)
   const frontFoot=vec(.205+.084*tuck,.093+.23*flying+.267*tuck,.242+.216*flying-.556*tuck)
   const reach=(leg,foot)=>{
     const thigh=at(leg.a),knee=at(leg.b)
     const length=thigh.distanceTo(knee)+knee.distanceTo(at(leg.c))-.003
     const {x,y,z}=thigh.sub(foot)
     return y-sqrt(max(.01,length*length-x*x-z*z))
   }
   const drop=max(0,reach(lead,frontFoot),reach(rear,backFoot))*(1-tuck)*smooth(jump,.56,.97)
   if(drop)other.offset(other.pelvis,0,-drop,0)
   rear.to(backFoot,vec(-.54,0,1),1,r.premultiply(turn(-.62*tuck,0,-.24*tuck)))
   lead.to(frontFoot,vec(.47,0,1),1,l.premultiply(turn(.26*tuck,0,.12*tuck)))
   face(-.057+.197*(1-brace),-.11+.231*crush+.098*effort-.21*kicked,.956*(1-roll))
   if(fly>.37){
     const base=soil(group.position.x,group.position.z)
     const lowest=min(...[other.head,other.lead.c,other.rear.c,other.pelvis,other.back].map(o=>world(o).y))
     group.position.y+=max(0,base+.121-lowest)
     other.frame()
   }
   group.userData.fallen=roll
   group.visible=fly<1.36
 }
 function leverage(s,q){
   const {t,d,jump,brace,effort,crush,contact,kicked,loose,fly,hurt,shove,tremor,twist,heave}=q
   const press=smooth(d,-.424,.066)
   const load=smooth(t,.335,1.061)*(1-smooth(contact,.077,1.361))
   const grab=smooth(d,q.cut?.104:-.133,q.cut?.313:.014)*(1-smooth(contact,q.won?-.366:-.361,q.won?-.211:-.124))
   const wheel=smooth(d,.009,.354)
   // Lead with the left hand. Keep the butt alongside the ribs until
   // the prince turns the point. Both palms use this same world axis.
   const castOut=smooth(d,-.531,-.026)
   const approach=vec(-.217+.014*castOut,.956+.041*castOut,.361+.28*castOut)
   const centre=other.world(approach)
   // On a failed defence, follow the fitted chest and bracer surfaces.
   // The shared grip solver still places both fighters on the same shaft.
   const inset=1-girth
   const mid=vec(-.065-.061*twist-.049*crush,1.181+.055*shove+.107*crush-.015*effort+.008*tremor,
     .563-.109*shove-(.193+.28*inset)*crush+.133*effort-.142*hurt+.105*smooth(heave,.136,.517)*Number(q.won))
   centre.lerp(body.world(mid),smooth(d,.071,.415))
   const cutLine=q.cut?smooth(d,-.063,.064):0
   const axis=vec(.064-(.383-.197*cutLine)*press,.493*(1-press)-.065*press,-1).normalize()
   const deflect=q.won?smooth(heave,.22,.582):0
   const main=vec(-.933+.397*deflect,.076-.103*twist+.122*effort-.193*crush+.41*deflect,
       -.226+.106*shove-.12*effort+.148*deflect).normalize()
   axis.lerp(main,wheel).normalize()
   const yaw=hero.getWorldQuaternion(quat())
   const facing=group.getWorldQuaternion(quat())
   const worldAxis=rotate(axis,yaw)
   const spins=smooth(contact,-.006,.681)
   if(loose){
     centre.lerp(other.world(vec(-.035,1.031+.154*spins,.589+.047*spins)),smooth(contact,-.137,.299))
     worldAxis.lerp(rotate(vec(.923,.387,.041),facing),spins).normalize()
   }
   const parried=smooth(d,-.14,.198)
   const carry=vec(.417+(.827*parried-.481*cutLine*(1-smooth(d,.027,.157)))*castOut,
     .346-.188*castOut+.075*cutLine*(1-smooth(d,.037,.221)),1).normalize()
   worldAxis.lerp(rotate(carry,facing),1-smooth(d,.034,.251)).normalize()
   axis.copy(rotate(worldAxis,yaw.clone().invert()))
   const toward=rotate(worldAxis,facing.clone().invert())
   const right=-.324,left=.061+.043*(1-wheel)
   const interval=mix(.647,.264,wheel)
   const out=vec(-.066,.596,1).normalize()
   const side=vec(-.13,-.387,1).normalize()
   const bowQ=turn(.414-.54*wheel-.273*effort,.218+.217*wheel,-1.108+.438*wheel-.236*crush)
   const bank=bow.root.quaternion.clone().slerp(bowQ,load)
   const tip=rotate(UP,bank),push=rotate(FORWARD,bank)
   const sockets=[
     {kit:hand,j:0,pad:worldAxis.clone().multiplyScalar(right),axis:toward,out:side,pole:vec(-1,-.86,-.38),w:1},
     {kit:hand,j:1,pad:worldAxis.clone().multiplyScalar(left),axis:toward.clone().negate(),out,pole:vec(1,-1,-.244),w:1-smooth(contact,.008,.179)},
     {kit,j:0,pad:worldAxis.clone().multiplyScalar(interval),axis,out:vec(-.3,-.227,1),pole:vec(-1,-1,-.277),w:grab},
     {kit,j:1,pad:worldAxis.clone().multiplyScalar(-.128).add(rotate(vec(.027,-.049,-.033),yaw)),axis:tip,out:push,pole:vec(.91,-.978,-.41),w:wheel*(1-smooth(contact,q.won?-.366:-.413,q.won?-.233:-.171))},
   ]
   // Keep the left fist in the bow throughout. The raised horn locks
   // under the shaft as the drawing hand closes around the wood.
   const rest=bow.root.position.clone().lerp(vec(.347,.981-.112*hurt+.03*twist,.492-.31*loose),load)
   if(load)kit.place(1,rest,tip,push,vec(.89,-.59,-.56))
   if(d<.359&&load){
     const catchAt=vec(-.432+(.213-.115*inset)*cutLine,1.313+.096*cutLine-.079*hurt,.478-(.049-.06*inset)*cutLine)
     kit.place(0,catchAt,axis,vec(-.3,-.227,1),vec(-1,-.941,-.19),load)
   }
   if(contact>0){
     // The unarmed hand lets go after the foot lands, opening towards
     // the hero before trailing behind the fall.
     const release=smooth(contact,0,.458)
     hand.place(1,vec(.412+.186*release,1.397+.218*release,.572-.838*release),
       vec(-.563,.178,1),vec(.474,1,.273),vec(1,-.931,-.315))
   }
   gripLine(sockets,centre)
   const tipAxis=quat().setFromUnitVectors(UP,worldAxis)
   grip.quaternion.copy(localAngle(other.right.c.getWorldQuaternion(quat()),tipAxis))
   spear.position.y=-.439+.156*press-.106*wheel
   spear.quaternion.identity()
   hand.open('Left',smooth(contact,.041,.241))
   hand.settle(s.time)
   kit.settle(s.time)
   bow.root.position.copy(kit.grip(1))
   bow.root.quaternion.copy(bank)
   if(load>.052)bow.tension(0,vec(-.024,.047,-.18),false)
   guard.trace()
   const point=guard.points[8]
   marks.point.copy(point)
   marks.hilt.copy(sockets[0].at)
   marks.clasp.copy(centre)
   marks.target.copy(sockets[2].at)
   marks.head.copy(cast.face())
   marks.mask.copy(guard.points[0])
   marks.knee.copy(world(body.rear.c))
   marks.pads=sockets.map(p=>[p.w,p.gap])
   targets.gripGap=grab>.999?sockets[2].gap:undefined
   targets.enemy.copy(marks.mask)
   targets.eye.copy(centre)
   cast.target=marks.mask.clone()
   if(fly>.255)cast.target.lerp(hero.localToWorld(vec(0,1.4,8)),smooth(fly,.255,.873))
   if(q.b?.landed)at('catch',()=>{
     const hit=q.cut?spear.localToWorld(vec(0,1.483,0)):marks.target
     cast.fx.flare(q.cut?'hurt':'parry',hit,worldAxis,.813)
   })
   if(q.b&&d>.588)at('deck',()=>cast.fx.flare('slam',guard.points[6],worldAxis,.799))
   if(q.lost&&q.h.landed)at('press',()=>cast.fx.flare('hurt',spear.localToWorld(vec(0,.545,0)),worldAxis,.804))
   if(q.won&&q.h.landed)at('kick',()=>cast.fx.flare('heavy',marks.knee,rotate(FORWARD,yaw),1.09))
   if(fly>(q.lost?.517:.641))at('tumble',()=>{
     const p=world(other.back)
     p.y=venue.soil(p.x,p.z)+.042
     cast.fx.flare('slam',p,rotate(FORWARD,yaw),1.298)
   })
   if(!q.b)cast.fx.stars.glint(point,.472*ease(t,.857,1.223,1.386,1.564),false,s.time)
 }
 function update(s){
   const q=contest(s)
   marks.q=q
   if(q.contact>2.246){
     body.frame();kit.settle(s.time)
     return
   }
   princePose(s,q)
   rivalPose(s,q)
   leverage(s,q)
   f.gear.update(s.time)
   f.expression={time:s.elapsed,clip:q.fly>0?'Hit':'Attack',age:q.fly||.29+.107*q.twist,wind:.399}
   group.userData.technique='two-handed spear'
   group.userData.performance=q.fly>0?'throw':q.d<0?'thrust':'clash'
   f.cloth(s.elapsed,feet)
 }
 return {prepare,update,reset,marks}
}
