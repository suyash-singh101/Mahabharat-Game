import {vec} from '../native-rig/anatomy.mjs'
import {upperBody,performanceBank} from '../native-rig/poses.mjs'
import {heroBlock} from '../native-rig/boarding-motion.mjs'
import {clamp,smooth,mix} from './math.mjs'
import {rotate,UP,FORWARD,turn} from './hold.mjs'
const {sin,PI,min,max}=Math
const drawMask={...upperBody,joPelvis1:.42,JONeck1:.51,JoHead1:.52}
const leanMask={...upperBody,joPelvis1:.267,JONeck1:.51,JoHead1:.273}
export function evadeTime(s){
 const bull=s.id==='bull'
 const u=s.taken.swerve?s.age-s.taken.swerve.age:min(0,s.age-(bull?1.18:7.8))
 const failed=s.taken.swerve?.good===false
 const near=bull?.756:.941
 const drive=blend(u,-.081,.286,near,near+.67)
 const crash=failed?blend(u,near-.053,near+.143,near+.233,near+.67):0
 const duck=(failed?.252:.864)*drive+.614*crash
 return {u,failed,drive,duck,crash,shot:clamp(42+u*34,0,80),impact:near}
}
const blend=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
export function since(s,id){return s.taken?.[id]?max(0,s.age-s.taken[id].age):-100}

function notes(s){
 const t=s.age,id=s.id,a=s.action
 const pose={draw:.18,release:-5,guard:0,duck:0,side:0,load:0,look:0,catch:0,shove:0,flinch:0}
 if(id==='title'){
   pose.draw=.095
   pose.look=.342+.072*sin(s.elapsed*.44)
 }else if(id==='charge'){
   pose.draw=.1+.9*smooth(t,1.99,3.71)
   pose.release=since(s,'pennant')
   pose.turn=evadeTime(s)
   pose.look=.398*(1-smooth(t,1,2.39))
 }else if(id==='boarding'){
   pose.draw=.368*(1-smooth(t,.114,.528))+.184*smooth(since(s,'throw'),1.716,2.448)
   pose.look=-.69*(1-smooth(t,.371,.939))
   const recoil=s.taken.throw?.good===false?1.423:.522
   pose.catch=smooth(t,.26,.542)*(1-smooth(since(s,'throw')-recoil,.334,1.241))
 }else if(id==='gate'){
   pose.look=.91*blend(t,.64,1.65,8.43,10.55)
 }else if(id==='bull'){
   pose.turn=evadeTime(s)
   pose.draw=.15+.85*smooth(t,2.491,4.02)
   pose.release=since(s,'mahout')
 }else if(id==='order'){
   pose.draw=.28
   pose.look=.441*blend(t,0,1.54,3.2,5.3)
 }else if(id==='wreck'){
   pose.draw=.21+.79*smooth(t,.818,2.17)
   pose.release=t-5.57
   pose.flinch=.334*blend(t,5.57,5.746,6.213,6.817)
   pose.look=.237*smooth(t,5.61,6.27)
   pose.duck=.84*smooth(t,6.91,8.43)
 }else{
   const age=a?s.time-a.start:0
   const draw=a?.draw??1
   pose.draw=a?.hit&&!a.released?mix(.548,draw,smooth(age,0,min(.371,a.hit-1/30))):.548
   pose.release=s.time-s.releaseAt
   pose.guard=smooth(s.ward??0)
   const hit=s.time-(s.bowBlock?.t??-10)
   pose.check=blend(hit,0,.073,.104,.258)*(s.bowBlock?.perfect?1:.59)
   pose.duck=a?.id==='dodge'?blend(age,0,.155,.321,.512):0
   pose.side=pose.duck*(a?.direction||1)
   if(a?.id==='pierce')pose.load=smooth(age,.23,.78)
   if(a?.id==='burst')pose.load=1
   const q=s.challenge
   if(q){
     const t=q.age,draw=smooth(q.draw)
     const u=smooth(t,0,.271)
     const miss=q.miss?smooth(s.time-q.miss,.078,.486):0
     const recover=q.miss?smooth(s.time-q.miss,.764,1.216):0
     const dodge=q.initial?.id==='dodge'?s.time-q.initial.start:2
     pose.duck=blend(dodge,0,.155,.321,.512)
     pose.side=pose.duck*(q.initial?.direction||1)
     pose.draw=mix(pose.draw,mix(.206+.471*smooth(t,2.544,2.943),1,draw),u*(1-recover))
     pose.fetch=t>=2.168&&t<2.936
     pose.broad=t>=2.405
     pose.load=(.287*smooth(t,2.162,2.879)+.713*draw)*(1-miss)
     pose.look=.063*sin(t*3.76)*(1-draw)*(1-recover)
     pose.flinch=q.injury?blend(s.time-q.injury,-.034,.085,.133,.525)*.685:0
     pose.throwaway=miss*(1-recover)
   }
 }
 if(pose.turn){
   pose.duck=pose.turn.duck
   pose.side=pose.duck*(pose.turn.failed?.5:-1)
   pose.look+=pose.turn.drive*(id==='bull'?.193:-.195)
 }
 const released=pose.release
 const release=blend(released,.014,.125,.168,.297)
 if(released>=0 && id!=='wreck'){
   const recover=id==='charge'||id==='bull'?.172:pose.draw
   pose.draw=mix(mix(s.lastDraw??1,.27,smooth(released,.034,.16)),recover,smooth(released,.174,.306))
 }
 pose.releasePose=release
 pose.draw=clamp(pose.draw*(1-.95*pose.guard)*(1-.654*pose.duck))
 pose.flinch=max(pose.flinch,blend(s.time-s.hurtAt,-.008,.064,.086,.48))
 return pose
}

function drawPose(take,s,t,{release,draw,guard,duck},nocking){
  // The last draw frame joins the hold and loose at the recorded
  // wrists. Start from the ready frame on a second press, compressing
  // those five frames only when an arrow must leave sooner.
  const active=s.action,road=s.scene.kind==='ride'
  const fullTake=road?1:s.id==='charge'?smooth(s.age,1.11,2.656):s.id==='bull'?smooth(s.age,2.331,3.334):0
  const fired=nocking&&release<.317
  const hold=active?.hit&&!active.released&&!active.unlatched?s.time-active.start:0
  const holdFrame=hold?max(0,hold-1/6)*30:t*30
  const frameDraw=clamp(14.94+11.06*draw,15,26)
  let clip=130,frame=fullTake?frameDraw:mix(17,26,smooth(draw)),post=0
  if(fullTake){
    if(fired){
      clip=132;frame=release*30
      post=1-smooth(release,.163,.317)
    }else if(draw>.999){
      clip=131;frame=holdFrame%60
    }else if(hold&&draw>=.54){
      frame=min(26,21+5*hold/min(1/6,active.hit-1/30))
      if(frame===26){clip=131;frame=holdFrame%60}
    }
  }
  if(fullTake<1)take(130,mix(17,26,smooth(draw)),.936,drawMask)
  if(fullTake){
    if(fired&&post<1)take(130,frameDraw,fullTake,upperBody)
    take(clip,frame,fullTake*(fired?post:1),upperBody)
  }
  const form=fullTake*(1-.951*guard)*(1-.621*duck)
  return {clip,frame,fullTake,form}
}

// The cart deck is a moving frame of reference. Boots brace across the
// axle, absorbing the vertical motion at the knees. During a shot the
// bow is an extension of the left arm. Only the drawing fingers open.
export function mounted(kit,player,bow){
 const {take,place,body,open}=kit
 const platform=performanceBank(body,heroBlock)
 const {at,face,turn:tilt,hip,angle,lead,rear}=body
 const reed=bow.shaft.clone()
 reed.name='Fresh reed';reed.visible=false;bow.root.add(reed)
 const quiver=player.root.getObjectByName('Abhimanyu_Quiver')
 const lastString=vec(-.024,.047,-.697)
 const atRest={carry:0,reach:0,hook:0}
 function replenish(clock,pluck,nock,drawArm,nape){
   // Reuse the draw and release from the source. There is no pickup
   // in this take. Bring the next arrow from the nearest fletching
   // round the outside of his face before seating it on the string.
   const fetch=body.local(quiver.localToWorld(vec(-.041,.592,-.009)))
   const start=pluck?2.405:.118
   const progress=(clock-start)/(pluck?.531:.209)
   const carry=clamp(progress)
   let reach
   const lift=smooth(carry,.006,.536)
   const swing=nape.clone().add(vec(-.394,.213,.053))
   const free=fetch.clone().lerp(swing,lift)
   free.y+=.184*sin(PI*lift)
   free.z-=.067*sin(PI*lift*2)
   if(pluck){
     const grab=smooth(clock,2.168,2.406)
     reach=grab*(1-smooth(carry,.412,.995))
     nock.lerp(free,reach)
     nock.x-=.249*sin(PI*grab)
   }else{
     const grab=smooth(clock,.036,.12)
     reach=smooth(clock,.002,.056)*(1-smooth(carry,.412,.995))
     nock.lerp(drawArm.clone().lerp(free,grab),reach)
   }
   const hook=reach*smooth(progress,-.167,.249)*(1-smooth(carry,.323,.681))
   return {fetch,carry,reach,hook}
 }
 function transfer(pull,left,q,{fetch,carry},guard){
   const moving=carry>0&&carry<.999999&&guard<.084
   reed.visible=moving
   if(moving){
     reed.geometry=bow.shaft.geometry
     const hand=pull.clone().sub(left).applyQuaternion(q.clone().invert())
     const down=body.local(quiver.localToWorld(vec(-.041,.411,-.009))).sub(fetch).normalize()
     const out=vec(.565,-.386,-.737)
     const flip=vec(-.396,-.471,-.83)
     const direction=down.lerp(out,smooth(carry,.023,.242)).lerp(flip,smooth(carry,.177,.447)).normalize()
     direction.lerp(vec(-.72,-.31,.146),smooth(carry,.351,.581))
     direction.lerp(vec(0,0,1),smooth(carry,.528,.789)).normalize()
     direction.applyQuaternion(q.clone().invert())
     const drawn=rotate(UP,bow.shaft.quaternion)
     direction.lerp(drawn,smooth(carry,.646,.997)).normalize()
     reed.quaternion.setFromUnitVectors(UP,direction)
     reed.position.copy(hand).addScaledVector(direction,mix(.492,.779,smooth(carry,.322,.746)))
   }
 }
 function pose(s,aim,finish){
   const t=s.id==='title'?s.elapsed:s.time
   const m=notes(s)
   const {draw,release,guard,duck,side,load,look,flinch,releasePose}=m
   const broken=s.id==='wreck'&&s.age>=5.57
   const breath=sin(t*1.81),jounce=.03*sin(12.5*t)+.011*sin(t*21.1)
   const after=clamp(release/.334)
   const nocking=release>=0&&release<.334&&!broken
   const loose=nocking?blend(release,.006,.073,.089,.173):0
   const hurt=flinch*(.62+.39*sin(t*14))
   const check=(m.check??0)*guard
   player.apply('0569',t*30%200,'mounted',t,0,()=>{
     body.frame()
     const l=angle(lead.c),r=angle(rear.c)
     const {form,fullTake,clip,frame}=drawPose(take,s,t,m,nocking)
     tilt(body.pelvis,0,-.343*form)
     if(m.turn?.drive){
       const {shot,crash,drive}=m.turn
       platform('swerve',shot,.531*drive,leanMask)
       if(crash)platform('miss',clamp((m.turn.u-m.turn.impact)*42+12,0,45),.72*crash,leanMask)
     }
     const lean=.165*clamp(s.lean,-1,1)
     const rise=s.scene.kind==='ride'?smooth(draw,.38,.935)*(.051+.043*smooth(s.aim,.118,.468)):0
     hip(-.056*draw-.081*side+.051*check,.888+jounce+rise-.244*duck-.045*load-.051*hurt-.057*guard,
       .026+.073*m.shove-.076*hurt)
     tilt(body.low,.078*(1-form)+.48*duck-.27*hurt,.22*look-.064*guard,.148*side+lean)
     tilt(body.mid,.06*(1-form)+.194*duck-.226*hurt,.33*look+.136*m.shove,.17*side+.093*hurt)
     tilt(body.back, .038*breath*(1-form)-.099*hurt-.184*check,.16*look+.126*guard-.338*check,lean*.399+.086*guard)
     rear.to(vec(-.21,.094,-.236),vec(-1,0,.62),1,r.premultiply(turn(0,-.42,0)))
     lead.to(vec(.237,.092,.248),vec(.77,0,1),1,l.premultiply(turn(0,-.29,0)))
     const up=aim?.y||0
     face(look+.023*sin(t*3.73),up-.041+.08*hurt,.93)
     const nape=at(body.head)
     const drawArm=kit.grip(0)
     const elbow=at(body.right.b).sub(at(body.right.a))
     const bowArm=at(body.left.b).sub(at(body.left.a))
     const anchor=nape.clone().add(vec(-.103-.05*fullTake,-.074-.002*fullTake,.03+.062*fullTake))
     const relaxed=s.id==='title'?1:s.id==='charge'?1-smooth(s.age,1.44,2.38):s.id==='gate'?smooth(s.age,6.03,7.89):0
     const level=m.broad?smooth(s.challenge.age,2.413,2.936)*(1-m.throwaway):0
     const bank=.066+.28*(1-draw)+.63*relaxed+.788*guard+.149*duck+.073*side+.126*hurt
     const cant=bank-.127*level*(1-smooth(draw,.674,1))
     const q=turn(-up+(.672-.598*level)*(1-draw)-.368*guard-.93*hurt,.157*(1-draw)+.37*look,-cant)
     const depth=.246+.451*draw+form*(.071*sin(draw*PI)+.045*draw)
     const grip=anchor.clone().add(rotate(vec(.024,-.047,depth),q))
     grip.x+=.313*(1-draw)+.067*guard+.227*hurt
     grip.y+=.039*releasePose-.137*duck-.145*m.catch-.269*relaxed
     grip.z+=.189*(1-draw)+.21*m.shove-.149*guard
     if(form>0&&form<.99999){
       const source=at(body.left.c)
       const hand=kit.arms[1]
       const basis=hand.fit(rotate(UP,q),rotate(FORWARD,q))
       source.add(rotate(hand.palm,basis))
       grip.lerp(source,form)
     }
     // Brace the lower horn with the free hand. Take the shock on the
     // bent limb between the palms and carry it out across the shoulder.
     q.slerp(turn(-.079+.147*check,.027-.482*check,-1.278+.265*check),guard)
     grip.lerp(vec(.158-.091*check,1.363+.153*check,.539-.145*check),guard)
     const axis=rotate(UP,q),ahead=rotate(FORWARD,q)
     let left
     if(form>=.99999){
       body.orient(body.left.c,kit.arms[1].fit(axis,ahead))
       left=kit.grip(1)
     }else left=place(1,grip,axis,ahead,vec(1,-.47,-.22).lerp(bowArm.normalize(),form))
     bow.root.position.copy(left)
     bow.root.quaternion.copy(q)
     const nock=left.clone().add(rotate(vec(-.024,.047,-depth),q))
     const rest=vec(-.024,.047,-.18)
     const snap=smooth(release,0,1/30)
     nock.lerp(anchor,.34*draw*(1-form))
     const reload=m.fetch?replenish(s.challenge.age,true,nock,drawArm,nape):
       nocking&&!m.broad?replenish(release,false,nock,drawArm,nape):atRest
     const {reach,hook,carry}=reload
     if(broken)nock.lerp(nape.clone().add(vec(-.426,-.324,-.209)),smooth(release,0,.165)*(.67+.33*hurt))
     if(m.catch){
       nock.lerp(vec(-.475,1.173+.175*guard-.133*m.load,.44-.184*m.load+.194*m.shove),m.catch)
     }
     // Bias the elbow behind the arrow. Keep the pole on the lower
     // outside of the quiver reach as the wrist passes the ear.
     const pole=vec(-1,.241*draw-.287*(1-draw)-.593*loose,-.827-.288*draw+.313*loose)
     const lower=bow.parts[0]
     if(guard)nock.lerp(left.clone().add(rotate(lower.pad,q)),guard)
     const fingers=guard?axis.clone().lerp(rotate(lower.tangent,q),guard).normalize():axis
     const handOut=vec(-.26,-.043,1)
     if(hook){
       fingers.lerp(vec(.493,.147,-.857),hook).normalize()
       handOut.lerp(vec(.451-.649*smooth(carry,.19,.436),.925,.473),hook)
     }
     const pull=place(0,nock,fingers,handOut,pole.lerp(elbow.normalize(),form*(1-.682*reach)))
     const press=m.turn?smooth(m.turn.drive,.15,.821):0
     if(press){
       const support=vec(-.485,.799-.143*duck,.394)
       pull.copy(place(0,support,vec(.523,.483,.382),vec(.305,-.716,1),vec(-1,-.63,-.411),press))
       open('Right',.586*press)
     }
     const atHand=pull.clone().sub(left).applyQuaternion(q.clone().invert())
     if(!nocking)lastString.copy(atHand)
     if(nocking){
       const restTime=smooth(release,.291,.334)
       const joined=atHand.clone()
       atHand.copy(lastString).lerp(rest,snap)
       atHand.z+=.027*sin(146*(release-1/30))*snap*(1-after)**2
       atHand.lerp(joined,restTime)
     }
     if(guard||m.catch||press||m.fetch)atHand.lerp(rest,max(guard,m.catch,press,m.fetch?reach:0))
     const ready=!s.challenge||s.challenge.age<.44||m.broad&&m.throwaway<.319
     const nocked=ready&&!m.fetch&&!broken&&m.catch<.35&&press<.074&&(!nocking||release<1/30-1e-5||release>=.327-1e-7)&&guard<.15
     const bend=clamp((-atHand.z-.177)/.53)
     bow.shaft.geometry=m.broad?bow.wide:bow.regular
     bow.tension(bend,atHand,nocked,.35*sin(t*21)*load)
     transfer(pull,left,q,reload,guard)
     if(guard||m.catch)open('Right',.227*guard*(1-smooth(m.catch,.59,.97)))
     else open('Right',min(.94,.143+.672*loose+.64*flinch),true)
     if(broken)open('Left',smooth(s.age,5.63,5.94))
     if(form<.99999&&s.id!=='boarding'&&(s.id!=='wreck'||s.age<5.528))kit.settle(t)
     player.root.userData.technique=broken?'disarmed':'mounted bow'
     player.root.userData.performance=clip;player.root.userData.frame=frame
     if(finish)finish(s)
   })
   bow.root.visible=!broken
   return m
 }
 return {pose}
}
