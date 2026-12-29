import {clamp,mix,smooth,bearing,shift,approach,wrap,distance} from './math.mjs'
import {breakLine} from './infantry.mjs'
import {performanceBank} from '../native-rig/poses.mjs'
import {reactions} from './reactions.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {turn} from './hold.mjs'

const {abs,max,min,sin,cos,PI}=Math
// A short pressure stroke creates space for a second, lethal action.
// Time zero is the plant after the run-in. The play clock freezes at
// either physical intersection, never at an arbitrary camera key.
const sheets={
  sword:{open:'ram',end:'rise',contact:.264,separate:.409,impact:.744,out:1.231,
    pocket:1.238,reach:1.427,reaction:286,frames:[6,12,21,32]},
  wheel:{open:'ram',end:'cleave',contact:.281,separate:.439,impact:.886,out:1.402,
    pocket:1.827,reach:2.059,reaction:290,frames:[0,3,9,18]},
  mace:{open:'punish',end:'return',contact:.277,separate:.403,impact:.806,out:1.32,
    pocket:1.291,reach:1.515,reaction:284,frames:[2,12,19,31]},
}
export function closeIn(s,a,p){
  const book=sheets[s.weapon],now=s.time
  const gap=distance(s.hero,p)
  const yaw=bearing(s.hero,p)
  const turn=max(0,abs(wrap(s.hero.yaw-yaw))-.718)*.064
  a.run=clamp((gap-book.pocket-.371)/5.447,0,.304)+turn
  if(a.run<.054)a.run=0
  const local=now+a.run,at=local+book.contact,swap=local+book.separate
  a.hit=a.run+book.impact
  a.link=a.span=a.run+book.out
  a.reach=book.reach
  a.stroke.hit=a.hit;a.stroke.link=a.link;a.stroke.end=a.span
  const pair={book,at,swap,release:local+book.impact,local,from:now,gap,yaw,stop:null}
  pair.focus=!s.hazards.some(e=>e.kind==='elephant'||!e.done&&e.kind==='rain')
  p.pair=a.pair=pair
  const strike={serial:a.serial,heavy:true,start:now,run:a.run,hit:a.hit,span:a.span,stroke:a.stroke}
  pair.first={...strike,id:book.open,hit:a.run+book.contact,span:a.run+book.separate+.194,clip:'0051',stroke:{...a.stroke,hit:a.run+book.contact,end:a.run+book.separate+.194}}
  pair.final={...strike,close:true,id:book.end,run:a.run+book.separate}
  // A caught man cannot launch a fresh swing in the middle of the bind.
  // Keep his actual weapon attached until his fall releases the grip.
  breakLine(p)
  p.attack=null;p.wind=0;p.red=false;p.speed=0
  p.clip='Guard';p.at=now;p.push=min(p.push,1.048)
  p.delay=now+a.span+.17
  s.immune=now+a.span+.084
  s.nextAttack=max(s.nextAttack,local+book.impact+.142)
  s.nextDanger=max(s.nextDanger,now+a.span-.067)
}
export function pairedStroke(a,t){
  return !a?.pair?a:t<a.pair.swap?a.pair.first:a.pair.final
}
export function bindStep(s,a,dt){
  const {hero:h,time:t}=s,p=a.target,b=a.pair
  const yaw=bearing(h,p)
  a.yaw=approach(a.yaw,yaw,dt*9.31)
  h.yaw=approach(h.yaw,a.yaw,dt*14.52)
  if(!p.hp||a.landed)return
  const {book,at}=b
  const first=b.stop??at
  const close=smooth(t,b.from,at-.019)
  const spring=smooth(t,first,first+.231)
  const distanceTo=mix(b.gap,book.pocket,close)+(book.reach-book.pocket)*spring
  const amount=clamp(distance(h,p)-distanceTo,-dt*2.7,dt*6.27)
  const share=amount<0?.775:.155
  shift(h,yaw,amount*(1-share))
  shift(p,yaw,-amount*share)
  a.travel+=max(0,amount*(1-share))
}
// Body contact is required for both strikes. A foe swept away by a
// tusker, for instance, leaves the whole second swing in open air.
export function checkBind(ctx,a){
  const {s,rig,shock,emit}=ctx
  const p=a.target,b=a.pair,t=s.time
  if(b.stop!=null||!p.hp||t<b.at-.137||t>b.swap-.016)return
  const contact=rig?rig.contacts.strike(s,p):t>=b.at?{}:null
  if(!contact)return
  b.stop=t;b.point=contact.point
  b.catchWeight=smooth(t,b.from,b.at)
  shock(.916,.067,-1)
  emit('prise',{i:p.i,point:contact.point,weapon:s.weapon,offset:t-b.at})
}

const filter={joPelvis1:.723,JOLeftClavicle1:.692,JORightClavicle1:.686,JOLeftUpperArm1:.51,
  JORightUpperArm1:.347,JOLeftLowerArm1:.406,JORightLowerArm1:.317,
  JOLeftWrist1:.132,JORightWrist1:.088,JORightAnkle1:.029,JOLeftAnkle1:.029}
export function yieldToStrike(body){
  const take=performanceBank(body,reactions)
  return (p,t)=>{
    const b=p.pair
    if(!b||!p.hp)return
    body.frame()
    const {book}=b
    const [a,c,d,e]=book.frames
    const dt=t-(b.stop??b.at)
    const over=smooth(t,b.release+.031,b.release+.24)
    const f=b.stop==null?mix(a,c,smooth(t,b.from,b.at)):
      dt<.227?mix(mix(a,c,b.catchWeight),d,1-(1-dt/.227)**1.38):
      mix(d,e,smooth(t,b.stop+.227,b.release+.079))
    const amt=.84*smooth(t,b.from,b.from+.121)*(1-over)
    if(!amt)return
    const base=body.at(body.pelvis)
    const l=body.angle(body.lead.c),r=body.angle(body.rear.c)
    const hip=take(book.reaction,f,amt,filter)
    const drop=b.stop==null?0:smooth(dt,0,.127)
    const arch=sin(PI*smooth(dt,0,.257))*drop
    const y=clamp(hip.y,.604,.846)
    body.hip(mix(base.x,hip.x*.47,amt),mix(base.y,y,amt),mix(base.z,-.046*drop,amt))
    body.rear.to(vec(-.215,.088+.103*arch,-.29-.126*drop),vec(-.43,0,1),amt,
      r.premultiply(turn(.38*arch,0,0)))
    body.lead.to(vec(.221,.098+.017*drop,.246-.084*drop),vec(.51,0,1),amt,l)
    body.face(.063,-.017-.065*drop,.417*amt)
  }
}
