import {distance,clamp,shift,bearing} from './math.mjs'

const {max,min,sin,cos,PI}=Math
const phases=[
  [['drive'],['haft','backhand'],['slam'],['drive','haft']],
  [['backhand','sweep'],['haft','drive'],['breaker'],['sweep','backhand']],
  [['drive','haft','slam'],['sweep','backhand'],['breaker','drive'],['haft','backhand','sweep']]
]
export function challenge(s,p){
  p.balance=0
  p.openUntil=0;p.struck=-3;p.buckled=-3;p.guardHit=-3
  p.bout=0;p.flurry=[];p.combo=0;p.step=1
  p.blocked=0;p.raised=false
  p.delay=s.time+.31
}

// The opponent commits to a foot and an order of blows at the start of
// each exchange. Parrying one interrupts the rest. An early dodge avoids
// only the first swing and leaves a second, separately readable beat.
export function challengeMove(s,p){
  if(!p.flurry.length){
    const list=phases[s.phase-1]
    const guard=s.action?.id==='guard'&&s.time-s.action.start>.42
    p.flurry=guard&&p.bout>0?['breaker']:[...list[p.bout%list.length]]
    p.bout++;p.combo=0;p.step*=-1
  }
  p.raised=false;p.combo++
  return p.flurry.shift()
}
export function prepare(s,p){
  const t=s.time,a=s.action
  p.raised=false
  if(p.hp<=1)return
  const open=t<p.openUntil||t<p.stun
  if(!open&&t-p.struck>2.16)p.balance=max(0,p.balance-.069)
  if(p.clip==='Hit'&&t>=p.stun){
    p.clip='Guard';p.at=t
  }
  if(open||p.attack||p.clip==='Fall'||p.clip==='Attack')return
  // Put the shaft across the line as the player winds up. Don't change
  // where a missed attack lands or defend the recovery of a heavy swing.
  const attacking=a?.stroke&&!a.landed&&!a.slip&&a.id!=='burst'&&a.id!=='finish'
  const duration=attacking?a.hit-(t-a.start):Infinity
  const defending=p.clip==='Block'
  if(defending&&(t<p.raiseUntil||t-p.at<.167)){p.raised=true;return}
  if(!attacking||p.read===a.serial||duration>.35||duration<.092||
     distance(s.hero,p)>3.23||s.nextAttack-t<.112&&p.flurry.length)return
  p.read=a.serial
  p.raiseUntil=t+duration+.059
  p.cover=['cleave','crush'].includes(a.id)?'high':a.id==='return'?'left':'right'
  p.clip='Block';p.at=t;p.raised=true
}
export function circle(s,p,dt,d,toward){
  const t=s.time
  const inReply=t<p.openUntil||p.flurry.length
  const reach=inReply||t>s.nextAttack-.259?1.79:2.325+.325*cos((t-s.combatStart)*2.13)
  shift(p,toward,clamp((d-reach)*4.72,-2.03,4.53)*dt)
  if(!inReply)shift(p,toward+PI/2,p.step*(1.323+.425*sin((t-s.combatStart)*2.82))*dt)
}
export function returnStroke(s,p,event){
  const follow=!!p.flurry.length
  const pace=s.phase===1?1:s.phase===2?1.122:1.169
  const recovery=follow?(event.red?.279:.181):event.red?1.087:.677
  p.recover=s.time+recovery/pace
  p.delay=s.nextAttack=p.recover+(follow?.013:.118)/pace
  if(!follow)p.openUntil=s.time+(event.red?1.371:.863)/pace
  p.recovery=max(.24,p.recover-s.time)
}
export function stagger(s,p,seconds){
  p.flurry.length=0
  p.raised=false
  p.openUntil=s.time+seconds
  p.delay=s.nextAttack=p.openUntil+.114
  p.clip='Hit';p.at=s.time;p.attack=null;p.wind=0
  p.pushYaw=bearing(s.hero,p);p.push=2.38
  p.stun=s.time+min(.547,seconds)
}
export function parryClub(ctx,p){
  const {s}=ctx
  p.balance=min(99,p.balance+21)
  p.struck=s.time
  stagger(s,p,1.119)
}
export function hitClub(ctx,p,a,touch,base){
  const {s,emit,note}=ctx
  const t=s.time
  const burst=a.id==='burst'
  const live=p.attack
  const opened=t<p.openUntil||a.slip
  const covered=!!(touch.club&&!opened&&!burst)
  const clash=covered&&live
  const weight=burst?43:a.slip?35:a.heavy?24:9
  const recovering=opened||t<p.recover&&!p.attack
  const braced=!recovering&&!!live
  const force=covered?1.152:braced?.728:1
  const power=burst?.537:covered?a.heavy?.207:.013:braced?.197:a.slip?.932:recovering?.724:.483
  p.struck=t
  if(t-p.buckled>1.2)p.balance=min(100,p.balance+force*weight)
  const broke=p.balance>=99.999
  if(broke){
    p.buckled=t;p.balance=0;s.stats.stuns++
    note('Off balance',.75)
    stagger(s,p,1.235)
    emit('crumple',{i:p.i,point:touch.point})
  }else if(covered){
    if(clash){
      p.attack=null;p.wind=0;p.raised=true;p.flurry.length=0
      p.cover=a.heavy?'high':a.id==='return'?'left':'right'
    }
    p.guardHit=t;p.blocked++;p.raiseUntil=t+.162
    p.push=.819;p.pushYaw=bearing(s.hero,p)
    p.delay=s.nextAttack=t+(clash?.292:.138)
    p.clip='Block';p.at=t
  }else if(burst){
    stagger(s,p,.528)
  }
  return {damage:base*power,block:covered,broke,hold:broke||covered||braced||burst}
}
export function phaseChange(ctx,p){
  const {s,emit}=ctx
  const next=p.hp/p.max>.663?1:p.hp/p.max>.319?2:3
  if(next<=s.phase||p.hp<=1)return
  s.phase=next;p.bout=0
  p.flurry.length=0
  emit('secondWind',{phase:next})
}
