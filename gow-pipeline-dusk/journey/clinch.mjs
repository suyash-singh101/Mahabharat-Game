import {clamp,confine,distance,mix,shift,smooth,bearing,wrap} from './math.mjs'
import {clearPath} from './arena.mjs'
import {stagger,phaseChange} from './duelist.mjs'

const {min,PI}=Math
// A single interactive weapon lock in the last duel. Enter between
// committed strikes, at the two real roots. The clock, current health,
// balance, flags and checkpoint never leave the battle.
export function closeQuarters(ctx){
  const {s,consume,emit}=ctx
  if(!s.scene.final||s.phase<2||s.contested||s.clearAt)return false
  const p=s.foe,h=s.hero,a=s.action
  if(p.hp<=90||p.attack||p.clip==='Attack'||p.clip==='Fall'||s.time<p.stun-.124||s.time<s.immune||distance(h,p)>3.44)return false
  if(a?.stroke&&(!a.landed||s.time-a.start<a.link-.045)||a?.id==='hurt'||a?.id==='dodge')return false
  const theta=bearing(h,p)
  const center={x:(h.x+p.x)*.5,z:(h.z+p.z)*.5}
  // The lock shares one axis. Check the routes to both planted feet and
  // all three ways to release before committing either character.
  confine(center,s.radius-1.11)
  const at=d=>shift({...center},theta,d)
  const back=at(-2.62),advance=at(2.78),side=at(-1.47)
  shift(side,theta-PI/2,1.92)
  const fits=q=>q.x*q.x+q.z*q.z<=s.radius*s.radius
  if(!fits(side)||!fits(back)||!fits(advance)||!clearPath(back,advance)||!clearPath(at(-1.47),side)||
     !clearPath(h,at(-.587))||!clearPath(p,at(.587))||
     !clearPath(h,at(-.664))||!clearPath(p,at(.664)))return false
  consume()
  s.contested=true
  s.clinch={started:s.time,startAge:s.age,scene:s.scene,center,theta,h:{x:h.x,z:h.z,yaw:h.yaw},p:{x:p.x,z:p.z,yaw:p.yaw},clock:0}
  s.scene={...s.scene,kind:'scene',beats:[
    {at:s.age+1.156,key:'guard',duration:2.09,hold:.641,effect:'resist',label:'Push him back'},
    {at:s.age+2.436,key:'light',duration:1.61,effect:'reverse',label:'Strike back'}
  ]}
  s.beatIndex=0;s.taken={};s.action=null;s.previous=null;s.canFinish=false
  s.counter=0;s.danger=null;s.early=null;s.message=null
  h.vx=h.vz=0;h.walk=null
  p.raised=false;p.clip='Guard';p.push=p.speed=0;p.flurry.length=0
  contestStep(ctx)
  emit('clinch')
  return true
}
const turn=(a,b,u)=>a+wrap(b-a)*u
function root(p,start,point,yaw,t){
  const move=smooth(t,.016,.774)
  p.x=mix(start.x,point.x,move);p.z=mix(start.z,point.z,move)
  p.yaw=turn(start.yaw,yaw,smooth(t,0,.438))
}
export function contestStep(ctx){
  const {s,emit,hurt,hit,shock,meter,note}=ctx
  const q=s.clinch,p=s.foe,h=s.hero
  const t=q.clock=s.time-q.started
  const grip=s.taken.resist,reply=s.taken.reverse
  const won=!!grip?.good,failed=grip?.good===false
  const resolved=!!reply
  const reversal=won&&!!reply?.good
  const escape=failed&&!!reply?.good
  const missed=reply?.good===false
  if(failed){
    const cue=s.scene.beats[1]
    cue.key='dodge';cue.label='Slip the blow'
  }
  const press=s.prompt?.effect==='resist'?clamp(s.prompt.holdTime/.641):won?1:0
  const recoil=smooth(t,1.933,2.443)
  const open=smooth(t,2.558,3.116)
  const release=smooth(t,3.151,3.92)
  // Hold the planted feet through the lock. Pressure is taken at the
  // hip and wrists until one of the two actually has to step back.
  const push=(won?1:-1)*.186*recoil
  const close=.664-.077*smooth(t,.487,.854)
  const yaw=q.theta
  const toward=shift({...q.center},yaw,-close+push-(won?.232:.697)*recoil)
  const away=shift({...q.center},yaw,close+push+(won?.753:.291)*recoil)
  if(reversal){
    shift(toward,yaw,.26*open)
    shift(away,yaw,1.231*release)
  }else if(escape){
    shift(toward,yaw-PI/2,1.914*open)
    shift(away,yaw,-.447*open)
  }else if(missed){
    shift(toward,yaw,-1.121*release)
    shift(away,yaw,-.208*open)
  }
  root(h,q.h,toward,yaw,t)
  root(p,q.p,away,yaw+PI,t)
  if(resolved){
    h.yaw=turn(yaw,bearing(h,p),release)
    p.yaw=turn(yaw+PI,bearing(p,h),release)
  }
  s.cameraYaw=turn(s.cameraYaw,h.yaw,.11)
  Object.assign(q,{won,failed,press,recoil,open,release,reversal,escape,missed})
  if(t>=.943&&!q.clash){
    q.clash=true
    emit('lockImpact');shock(1.07,.052,-1)
  }
  if(t>=2.13&&!q.broken){
    q.broken=true
    if(!won)ctx.spend(min(24,s.stamina))
    emit('lockBreak',{won})
  }
  if(t>=3.159&&!q.struck){
    q.struck=true
    if(reversal){
      const dmg=min(137,p.hp-1)
      p.hp-=dmg;hit(27);p.balance=0
      phaseChange(ctx,p)
      emit('lockHit',{damage:dmg});shock(1.279,.079)
    }else if(escape){
      meter(15);s.stats.dodges++;emit('evaded')
    }else{
      emit('lockHurt')
      hurt(won?16:29,'iron',true)
    }
  }
  if(t<4.074||s.mode!=='play')return
  s.scene=q.scene;s.clinch=null;s.early=null;s.beatIndex=0
  s.stamina=min(84-39*s.stand.wear,s.stamina+16)
  s.action=null;p.at=s.time;p.push=0;p.wind=0;p.clip='Guard'
  s.nextAttack=p.delay=s.time+(missed?.354:.599)
  if(reversal){
    stagger(s,p,.749);p.push=0
    note('Off balance',.628)
  }
  if(!missed){
    s.counter=s.time+.637;s.counterType=escape?'dodge':'parry'
  }
  s.immune=s.time+.162
  s.guardTime=-1
  emit('unlock',{won:!missed})
}
