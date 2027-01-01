import {distance,clamp,shift,bearing,approach,smooth} from './math.mjs'
import {approachLane} from './arena.mjs'

const {max,min,sin,cos,PI}=Math
const phases=[
  [['drive'],['haft','backhand'],['slam'],['drive','haft']],
  [['backhand','sweep'],['haft','drive'],['breaker'],['sweep','backhand']],
  [['drive','haft','slam'],['sweep','backhand'],['breaker','drive'],['haft','backhand','sweep']]
]
export function challenge(s,p){
  // The final record measures resistance. Healing between rings cannot
  // erase the wounds from the volleys, including when resuming an old save.
  s.hp=clamp(s.hp,36,68)
  s.stamina=84
  s.stats.stand=0
  s.stand={start:s.elapsed,entryHp:s.hp,wear:0,spent:0,blood:0,wind:0,ending:null}
  p.balance=0
  p.openUntil=0;p.struck=-3;p.buckled=-3;p.guardHit=-3
  p.bout=0;p.flurry=[];p.combo=0;p.step=1
  p.blocked=0;p.raised=false
  p.delay=s.time+.31
}

// Only count live combat here. Pauses, films, hit stops and the prompted
// weapon lock cannot take away a player's remaining strength.
export function endure(ctx,dt){
  const {s}=ctx,q=s.stand,p=s.foe
  if(!q||q.ending)return
  q.spent+=dt
  q.wear=clamp(max(q.spent/33,1-s.hp/68))
  s.stamina=min(s.stamina,84-39*q.wear)
  s.stats.stand=s.elapsed-q.start
  // With no fresh bandages the cost of each exchange increases. A clean
  // parry gives a short respite, but even perfect defence has a limit.
  if(q.spent>3.5){
    const exertion=s.action?.stroke?.38:s.hero.walk!=null?.22:0
    q.blood+=dt*(1.17+2.76*q.wear+exertion)*(s.time<q.wind?.27:1)
    if(q.blood>=1){q.blood--;s.hp=max(0,s.hp-1)}
  }
  if(!s.hp||p.hp<=1)return lastEffort(ctx)
  phaseChange(ctx,p)
}

// The same final rise leads into the two simultaneous blows in the film.
// There is no kill, victory reward, missed QTE, or checkpoint restart here.
export function lastEffort({s,emit,consume}){
  const q=s.stand,h=s.hero,p=s.foe
  if(!q||q.ending)return
  if(s.clinch)s.scene=s.clinch.scene
  s.clinch=s.danger=s.prompt=s.message=s.action=s.previous=null
  s.canFinish=false;s.counter=0;s.freeze=0;s.impact=null
  s.hp=s.stamina=0;s.state='lastEffort'
  consume()
  h.walk=null;h.vx=h.vz=0
  p.attack=null;p.flurry.length=0;p.push=0;p.raised=false
  p.clip='Guard';p.at=s.time;p.speed=0
  // He can step onto the apron during the camera move if Abhimanyu
  // has him wedged between a fire and the outside of the wheel tracks.
  let path=approachLane(p,h,s.radius+.38)
  if(!path.length)path=approachLane(p,h,s.radius+1.37)
  const travel=path.reduce((d,b,i)=>d+distance(path[i-1]??p,b),0)
  const length=2.69+max(0,travel-1.35)/4.05
  const retreat=distance(h,p)<2.65&&path.length===1
  q.ending={at:s.time,length,age:0,path,travel,speed:retreat?clamp(travel,1.74,4.68):4.68}
  s.stats.stand=s.elapsed-q.start
  s.cleared=s.time
  s.clearAt=s.time+length
  s.immune=s.clearAt+1
  emit('lastEffort')
}
export function finalApproach(s,dt){
  const h=s.hero,p=s.foe,q=s.stand.ending
  const t=q.age=s.time-q.at,left=q.length-t
  s.stamina=0
  const yaw=bearing(h,p)
  h.yaw=approach(h.yaw,yaw,dt*5.3)
  p.yaw=approach(p.yaw,yaw+PI,dt*5.6)
  s.cameraYaw=approach(s.cameraYaw,yaw,dt*2.3)
  const x=p.x,z=p.z
  // Walk the distance left by the actual fight. A player can have dodged
  // to the rim or been caught almost chest-to-chest.
  if(q.path.length){
    const mark=q.path[0],d=distance(p,mark)
    const step=min(d,clamp(q.travel*4.67,.19,q.speed)*dt*smooth(t,0,.29))
    shift(p,bearing(p,mark),step)
    q.travel-=step
    if(d===step)q.path.shift()
  }
  const stride=Math.hypot(p.x-x,p.z-z)
  p.speed=stride/dt
  if(stride>.0004){
    p.dx=(p.x-x)/stride;p.dz=(p.z-z)/stride;p.travel+=stride
  }
  if(left<1.02&&p.clip!=='Attack'){
    p.clip='Attack';p.technique='breaker';p.at=s.time
    p.wind=1.28;p.recovery=.84;p.red=true
  }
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
  if(s.stand)s.stand.wind=s.time+1.12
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
  const pressure=1-p.hp/p.max
  // A wounded checkpoint changes the stance immediately. Enter the
  // struggle only after an exchange has actually happened in this duel.
  const q=s.stand
  const attrition=q?max(q.spent/33,1-s.hp/q.entryHp):0
  const next=pressure>=.68||attrition>=.74?3:pressure>=.337||attrition>=.23?2:1
  if(next<=s.phase||p.hp<=1)return
  s.phase=next;p.bout=0
  p.flurry.length=0
  emit('secondWind',{phase:next})
}
