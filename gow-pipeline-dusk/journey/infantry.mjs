import {bearing,clamp,distance,shift,smooth,wrap} from './math.mjs'
const {min,max,abs,PI,hypot}=Math

// Each man can see a wind-up inside his own forward arc. He decides once.
// No moving guard after the attack has been committed, no invulnerable
// sidesteps. Evasion here is actual movement of the posed hurt volumes.
export function ready(s,p){
  p.raised=false
  p.answer=null
  p.stepAside=null
  p.nextStep=s.time+(p.style==='swift'?(s.ring>=6?.02:.375):1.256)
  p.openUntil=0
  p.recent=-6
  p.raisedUntil=0
  p.read=0
}
export function breakLine(p){
  p.raised=false;p.answer=null;p.stepAside=null;p.raisedUntil=0
}
function exit(s,p,side){
  const angle=bearing(p,s.hero)+PI*.647*side
  const point=shift({...p},angle,1.663)
  let cost=2*max(0,hypot(point.x,point.z)-s.radius+.38)
  if(s.cart?.hp)cost+=max(0,2.244-distance(s.cart,point))
  for(const q of s.men)if(q.hp&&p!==q)cost+=max(0,1.911-distance(q,point))
  return {angle,cost}
}
function dodge(s,p,at){
  const l=exit(s,p,1),r=exit(s,p,-1)
  const choice=l.cost===r.cost?(p.pattern%2?l:r):l.cost<r.cost?l:r
  if(choice.cost>.643)return false
  p.stepAside={yaw:choice.angle,start:max(s.time,at-.292),end:at+.056,length:p.style==='swift'?1.794:1.415}
  p.nextStep=s.time+(p.style==='swift'?2.97:4.29)
  p.answer=p.style==='swift'?'hook':'fast'
  p.delay=at+.175
  return true
}
export function stepAside(s,p,dt){
  const k=p.stepAside
  if(!k)return false
  const u=smooth(s.time,k.start,k.end)
  const last=smooth(s.time-dt,k.start,k.end)
  shift(p,k.yaw,(u-last)*k.length)
  if(u===1){
    p.stepAside=null
    s.nextAttack=min(s.nextAttack,p.delay)
  }
  return true
}
export function anticipate(s,p){
  const t=s.time,a=s.action
  if(p.clip==='Block'&&t>=p.raisedUntil)p.raised=false
  if(p.clip!=='Guard'||p.stepAside||t<p.openUntil||t<p.stun||!a?.stroke||
     a.landed||a.id==='burst'||a.id==='finish'||a.slip||p.read===a.serial)return
  const at=a.start+a.hit,eta=at-t
  if(eta>.341||eta<.096||distance(s.hero,p)>3.193)return
  if(abs(wrap(bearing(p,s.hero)-p.yaw))>1.289)return
  p.read=a.serial
  const primary=a.target===p
  const ready=t>=p.nextStep&&primary&&eta>(a.rushed?.153:.194)
  if(ready&&(a.rushed||(p.style==='swift'&&a.heavy)||(!p.guard&&p.brave&&p.stagger>=2))&&dodge(s,p,at))return
  if(p.guard<=0||a.stroke.slip||p.style==='jab'&&!p.pattern&&s.id==='vanguard')return
  if(!primary&&(!p.brave||distance(s.hero,p)>2.623))return
  if(t-p.recent<.19||p.answer)return
  p.raised=true
  p.cover=a.id==='cleave'||a.id==='crush'?'high':a.id==='rise'?'low':'mid'
  p.raisedUntil=at+.045
  p.clip='Block';p.at=t;p.speed=0
}

export function turnBlow(s,p){
  const t=s.time
  p.pushYaw=bearing(s.hero,p)
  p.push=p.brave?.776:1.276
  p.guardHit=t;p.at=t;p.clip='Block';p.speed=0
  p.attack=null;p.wind=0;p.raised=true;p.raisedUntil=t+.135
  p.stepAside=null
  p.answer=p.style==='swift'?'fast':p.style==='captain'?'jab':p.style==='brute'?'hook':'fast'
  p.delay=t+(p.brave?.147:.228)
  s.nextAttack=min(p.delay,s.nextAttack)
  p.recent=t
}

// Rankers can be driven back. A veteran changes footing after a series
// of unopposed light hits and fights through the end of a committed blow.
export function resistance(s,p,a){
  const t=s.time
  if(t-p.recent>1.17)p.stagger=0
  p.stagger++;p.recent=t
  if(!p.attack||t<p.openUntil||a.slip)return false
  if(a.rushed)return true
  if(a.heavy)return p.brave&&p.attack.at-t<.294
  const protectedWind=p.brave?.73:p.guard?.518:p.stagger>2?.508:.266
  return p.attack.at-t<protectedWind
}

export function rocked(s,p,broke,burst,heavy){
  breakLine(p)
  const time=s.time
  const beat=p.style==='swift'?.225:p.brave?.196:.315
  const stun=broke?.825:burst?.616:s.action?.rushed?.162:heavy?.449:beat
  p.stun=time+stun
  p.delay=p.stun+(broke?.248:p.brave?.058:.082)
  if(broke||burst)p.openUntil=p.stun
  p.nextStep=broke?max(p.nextStep,time+1.43):p.nextStep
  if(p.hp&&(s.action?.rushed||p.brave&&p.stagger>=2)&&!burst&&!broke){
    p.answer=p.style==='brute'?'rush':'fast'
    s.nextAttack=min(s.nextAttack,p.delay)
  }
}

export function canExecute(s,p){
  if(!p?.hp||p.cart||p.guard||distance(s.hero,p)>=3.08)return false
  if(s.scene.final)return false
  const threshold=clamp(p.max*.27,32,71)
  return p.hp<=threshold&&(p.clip==='Hit'||s.time<p.openUntil||p.hp<24)
}
