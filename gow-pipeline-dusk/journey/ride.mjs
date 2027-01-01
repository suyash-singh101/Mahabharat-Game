import {clamp, decay, mix, smooth, tau, wrap} from './math.mjs'
import {closePass,makePass,exchange,passSpacing} from './royal.mjs'

const {sin,cos,max,min,abs,sqrt}=Math
export const approachTime=2.38
// Distance is integrated in metres. The road runs in the empty file between
// successive turns of the Dusk host. Keep the high-frequency ripple of the
// rank OUT of the camera rail. It is for the soldiers, not for the axle.
const pitch=19.3, first=22.8+12.35, start=first+pitch*4.307
export function road(travel, offset=0){
  const radius=sqrt(max(36*36,start*start-travel*pitch/Math.PI))
  const u=(radius-first)/pitch
  const over=max(0,travel-(start*start-36*36)*Math.PI/pitch)
  const angle=.41+tau*u-over/36
  const r=radius+offset+1.06*sin(3*angle+1.041*u)+.35*sin(7*angle-.58*u)
  const dr=pitch/tau+3.18*cos(3*angle+1.041*u)
  return {x:sin(angle)*r,z:-cos(angle)*r,yaw:wrap(-Math.PI/2-angle-Math.atan2(dr,r))}
}

export function beginRide({s}) {
  s.riders=s.scene.riders.map((o,i)=>({...o,i,max:o.hp,active:false,
    ahead:24,offset:o.side*2.24,delay:i*s.scene.stagger,until:0,attack:null,hits:0,
    wind:0,fallen:0,hitAt:-10,guard:0,broken:0,retreat:0,resist:0,volley:0,stun:0,
  }))
  s.action=null; s.bowBlock=null; s.ward=0; s.bow=.16; s.lean=0; s.shots=[]; s.swift=0; s.incoming=0
  s.net=s.scene.hazard==='six'
  s.nextField=s.net?.101:s.scene.hazard==='tusks'?.974:s.id==='crossfire'?2.02:4.823
  s.advance=0; s.focus=false; s.speed=12.3; s.exhausted=false; s.shotAt=s.releaseAt=-10
  s.aim=0; s.nextSalvo=s.net?s.time+2.277:0; s.dodgeUntil=0
  s.sight=0; s.elevation=0; s.drawFocus=0; s.braceShot=null
  for(const r of s.riders)r.active=!r.delay
  s.rider=s.riders.find(r=>r.active)
  // Open on a posed formation even before the first input tick.
  spacing(s,0)
}
function aim({s,axes},dt) {
  const [x,w]=axes()
  if(w>=-.5||s.stamina>=24)s.exhausted=false
  s.focus=w<-.5 && s.stamina>1&&!s.exhausted
  if(s.focus){
    s.stamina=max(0,s.stamina-dt*21);s.spender=s.time
    if(s.stamina<=1)s.exhausted=true
  }
  const moving=s.action?.id==='dodge'
  const v=moving?s.action.direction*6.7*(1-smooth(s.time-s.action.start,.14,.47)):x*3.87
  const speed=(w>.4?15.68:11.96)+.53*Math.sin(s.flow*.93)
  s.speed=mix(s.speed,speed,decay(dt,4))
  s.lean=mix(s.lean,clamp(v/4,-1,1),decay(dt,8))
  let inside=-2.35
  if(s.id==='prince'&&!s.riders[0].hp){
    const u=s.age-s.riders[1].delay
    inside+=1.192*smooth(u,-.969,-.136)*(1-smooth(u,.336,1.322))
  }
  s.lane=clamp(s.lane+v*dt,inside,2.35)
  s.meters+=dt*s.speed; s.flow+=dt
  s.advance=mix(s.advance,w,decay(dt,3.47))
  spacing(s,s.advance)
  const alive=s.riders.filter(p=>p.hp&&p.active)
  const nearest=alive.reduce((best,p)=>{
    const rank=a=>abs(a.offset-s.lane)+.098*a.ahead-(s.rider===a?.62:0)
    return !best || rank(p)<rank(best)?p:best
  },null)
  if(!s.rider?.hp||!s.rider.active)s.locked=false
  if(!s.locked&&(!s.rider?.hp||s.targetUntil<=s.time&&!s.action))s.rider=nearest
  const target=!s.action?.released&&s.action?.target?.hp?s.action.target:s.rider
  // The bow follows the chord of the road. At the inner turn the
  // tangent alone can point a full chariot width past the target.
  let desired=0
  if(target?.hp){
    const place=road(s.meters,s.lane)
    const dx=target.pose.x-place.x,dz=target.pose.z-place.z
    const a=sin(place.yaw),b=cos(place.yaw)
    desired=Math.atan2(dz*a-dx*b+.21,max(3,dx*a+dz*b+.024))
  }
  s.aim=mix(s.aim,desired,decay(dt,s.action?.hit?19.1:9.73))
  // Keep the eye independent of the string. A quick series of shots
  // should leave room for the second shooter.
  const a=s.action,age=a?s.time-a.start:0
  const load=a?.id==='pierce'?smooth(age,.079,.626)*(a.released?1-smooth(s.time-s.shotAt,.072,.459):1):0
  const focus=moving?0:max(s.focus?.803:0,load)
  s.drawFocus=mix(s.drawFocus,focus,decay(dt,focus>s.drawFocus?11.86:6.31))
  const gaze=desired*(.776+.224*s.drawFocus)
  s.sight+=clamp((gaze-s.sight)*decay(dt,9.16),-dt*2.225,dt*2.225)
  s.elevation=mix(s.elevation,target?.hp&&target.mount?1:0,decay(dt,6.38))
}
function spacing(s,w){
  for(const r of s.riders){
    if(s.id==='prince'&&r.i===1&&!r.active&&s.riders[0].hp)r.delay=max(r.delay,s.age+.96)
    r.active=s.age>=r.delay
    const royal=r.i===1&&s.id==='prince'
    r.approach=royal&&!s.riders[0].hp&&!r.active&&s.age>r.delay-1.1
    if(!r.active&&!r.approach)continue
    if(royal&&r.active&&!r.entrance){
      r.entrance=s.time
      s.targetUntil=0
    }
    if(r.active&&!r.until){
      r.until=s.time+styles[r.style].wait
      // Give the player the first exchange even against fast archery.
      // The first archer has already nocked his arrow on approach.
      r.resist=r.until+(r.volley===0?.703:0)
    }
    const age=max(0,s.age-r.delay)
    const last=r.ahead,side=r.offset
    const chase=s.id==='pursuit'||s.id==='crossfire'
    const draw=r.attack?smooth(s.time-r.attack.start,.048,.641)*(1-smooth(s.time-r.attack.at,-.263,.173)):0
    const near=r.style==='archer'?7.937:r.style==='prince'?9.457:chase?9.026:10.071
    const lead=sin(age*.81+1.537*r.i)
    const ideal=max(6.41,near+1.046*lead+.872*cos(age*1.32)-w*1.56)
    const off=r.side*(2.632+.337*cos(age*.91)+.283*sin(age*1.32)+.113*draw)
    const drop=r.fallen?s.time-r.fallen:0
    r.ahead=mix(r.i||s.net?20.74:16.53,ideal,smooth(age,0,approachTime))-min(22,drop*drop*7.15)
    r.offset=off+r.side*(1.53*smooth(drop,0,1.58)+.14*(1-smooth(s.time-r.hitAt,.06,.56)))
    if(r.mount==='howdah'){
      r.ahead=12.473+3.38*sin(age*.673+1.92*r.i)+4.278*(1-smooth(age,0,3.65))
         +.56*r.i-1.156*w-10.62*smooth(drop,0,2.68)
      r.offset=r.side*(4.213+.198*cos(age*1.06)+1.933*smooth(drop,0,2.551))
    }else if(s.net){
      r.ahead=mix(10.214+1.74*r.i,ideal,smooth(age,0,2.048))-min(22,drop*drop*7.15)
      r.offset=r.side*(1.646+.216*cos(age*1.767)+1.21*smooth(drop,0,1.36))
    }
    if(royal)passSpacing(s,r,s.age-r.delay,ideal)
    const dt=s.time-(r.spaced??s.time)
    r.vz=dt>0?clamp((r.ahead-last)/dt,-10,7):0
    r.vx=dt>0?clamp((r.offset-side)/dt,-2,2):0
    r.spaced=s.time
    r.pose=road(s.meters+r.ahead,r.offset)
  }
}

export function futureCart(s,r,flight){
  return road(s.meters+r.ahead+(s.speed+r.vz)*flight,r.offset+r.vx*flight)
}
export function arrowTime(r,charged){
  return clamp((r.ahead-.67)/((charged?62:49)-r.vz),.127,.382)
}

// The input commits a target. A hit only resolves after the arrow actually
// reaches that chariot. Preserve the stance at release, even when
// the next displayed frame lands inside the follow-through.
function loose({s,emit},a) {
  const charged=a.id==='pierce'
  s.swift=charged||a.counter?0:a.run
  s.lastDraw=charged?1:a.draw
  const mark=a.target?.hp?a.target:s.rider
  const target=mark&&{i:mark.i,pose:mark.pose,ahead:mark.ahead,offset:mark.offset,vz:mark.vz,vx:mark.vx}
  const release={time:s.time,age:s.age,meters:s.meters,lane:s.lane,lean:s.lean,aim:s.aim,target,
    ward:s.ward,releaseAt:s.releaseAt,hurtAt:s.hurtAt,lastDraw:s.lastDraw,action:{id:a.id,hit:a.hit,start:a.start,released:true,draw:s.lastDraw}}
  if(mark?.hp){
    const r=mark,flight=arrowTime(r,charged)
    const shot={i:r.i,r,counter:a.counter,result:{},at:s.time+flight,from:s.time,charged,perfect:a.perfect,
      broadhead:!!a.broadhead,damage:a.broadhead?r.hp:charged?(a.perfect?109:84):a.counter?72:Math.round(39*a.draw*a.draw),serial:a.serial}
    s.shots.push(shot)
    emit('loose',{i:r.i,flight,charged,serial:a.serial,result:shot.result,release,broadhead:shot.broadhead})
  }
  s.stats.shots++
  s.shotAt=s.time; a.released=true
  if(!mark)emit('loose',{i:-1,flight:.46})
}
// The bow and the buckler share a forearm. Drawing the bow opens the
// guard. A threatened archer can take cover only after his release.
const locked=(r,t)=>r.attack||r.salvo&&t<r.salvo.at+.27
function raise(r,t){
  const strong=r.style==='shield'||r.style==='prince'
  r.raisedAt=t
  r.guard=t+(strong?1.763:1.288)
  r.loweredAt=r.guard
  r.seekCover=false
}
function lower(r,t){
  r.seekCover=false
  if(r.guard>t){r.guard=0;r.loweredAt=t}
}
function arrowHits(ctx) {
  const {s,hit,shock,emit,note,complete}=ctx
  const t=s.time
  s.shots=s.shots.filter(shot=>{
    if(shot.at>t)return true
    const r=shot.r
    if(!r.hp){shot.result.outcome='wide';return false}
    const armoured=r.guard>t&&t-r.raisedAt>=.137
    const broke=armoured&&(shot.charged||shot.counter)
    const blocked=armoured&&!broke
    shot.result.outcome=blocked?'block':broke?'break':'hit'
    if(armoured)r.shieldHit=t
    const dmg=blocked?0:shot.damage+(broke?21:0)
    const old=r.hp
    r.hp=max(0,r.hp-dmg)
    r.hitAt=t
    if(!blocked){r.wound=t;r.hits++}
    if(broke||!r.hp){
      lower(r,t)
      r.broken=t
      if(broke){r.until=max(r.until,t+.613);note('Guard broken',.627)}
    }
    if(!blocked&&(shot.charged||shot.counter||!r.hp)){
      if(r.attack&&!r.attack.fired&&r.attack.at-t>.464&&r.attack.kind!=='volley'&&r.resist<=t){
        r.attack=null;r.until=t+1.05;r.resist=t+4.41
        note('Interrupted',.48)
      }
    }
    if(!r.hp){
      r.fallen=t
      if(s.id!=='prince')for(const next of s.riders)if(!next.active)next.delay=min(next.delay,s.age+.619)
      if(!r.attack?.fired)r.attack=null
      if(s.riders.every(o=>!o.hp))complete(s.id==='prince'?.0001:1.28)
    }else if(!blocked&&!broke&&r.hits%((r.style==='shield'||r.style==='prince')?2:3)===0){
      r.seekCover=true
      if(!locked(r,t))raise(r,t)
    }
    if(!blocked)hit(shot.perfect?22:shot.damage<24?2:11)
    else if(!s.message)note('Hold to pierce his shield',.877)
    shock(!r.hp?1.18:shot.charged||broke?.82:.44,!r.hp?.094:shot.charged||broke?.052:.025)
    emit('pierced',{i:r.i,blocked,broke,charged:shot.charged,broadhead:shot.broadhead,fallen:!r.hp,serial:shot.serial,damage:old-r.hp})
    return false
  })
}
function act(ctx,dt) {
  const {s,pressed,axes,spend,note,emit,consume,pending}=ctx
  let a=s.action
  // A tap and a held draw start on the same string. Commit to the
  // longer pull before the quick arrow leaves the fingers.
  if(a?.id==='loose'&&!a.counter&&!a.unlatched&&pressed.has('light')&&s.time-a.start>=.1&&s.stamina>=15){
    spend(15)
    Object.assign(a,{id:'pierce',hit:.418,link:.665,span:.797,draw:1})
  }
  if(a?.id==='pierce'&&!a.unlatched && pressed.has('light') && s.time-a.start>a.hit-.05 && s.time-a.start<1.16){
    a.hit+=dt; a.link+=dt; a.span+=dt
  }
  if(a && s.time-a.start>=a.span && !(a.id==='guard'&&pressed.has('guard')))s.action=a=null
  const defense=pending?.defence
  if(pending && (!a || defense&&a.id!=='dodge'&&!(a.unlatched&&!a.released)|| s.time-a.start>=a.link)){
    const {key}=consume()
    const common={start:s.time,serial:++s.serial,target:s.rider}
    if(key==='guard'){
      // A riposte requested a few frames early waits for the arrow.
      // A dodge can still cancel the brace against a red warning.
      const threat=s.danger
      const due=threat?.at-s.time
      const beat=clamp(due||.124,1/120,.124)
      const link=threat&&!threat.red&&due<.311?due+.004:.128
      s.action={...common,id:'guard',span:.404,link,beat}
      s.guardTime=s.time; emit('guard')
    } else if(key==='dodge'&&spend(13)){
      const direction=Math.sign(axes()[0]) || (s.lane>0?-1:1)
      s.action={...common,id:'dodge',span:.52,link:.32,direction}
      s.dodgeUntil=s.time+.446
      emit('dodge')
    } else if(key==='light'){
      const counter=s.counter>s.time
      if(!s.rider?.hp){
        if(s.riders.some(r=>r.hp&&!r.active)&&!s.message)note('Look ahead',.72)
      }else{
        // A quick shot has to come back to full draw. Consecutive
        // snap shots get less extension. Hold, split a shot or let
        // the draw recover to put the full energy back in the bow.
        const run=counter?0:s.time-s.shotAt>.73?1:min(5,s.swift+1)
        const draw=[1,1,1,.817,.572,.409][run]
        if(run>=4&&!s.message)note('Hold for a full draw',.913)
        s.action={...common,id:'loose',counter,draw,run,hit:counter?.115:.159,link:.399,span:.477}
        s.counter=0;emit('draw')
      }
    }
  }
  a=s.action
  if(a?.hit && !a.unlatched && s.time-a.start>=a.hit-1/30){
    s.releaseAt=s.time;a.unlatched=true
  }
  if(a?.hit && !a.released && s.time-s.releaseAt>=1/30-.00001 && a.unlatched){
    a.perfect=a.hit>=.64&&a.hit<=.875
    if(a.perfect){s.stats.perfect++;note('True draw',.46)}
    loose(ctx,a)
  }
  s.ward=a?.id==='guard'?min(1,s.ward+dt/a.beat):max(0,s.ward-dt/(a?.hit?.051:.121))
  const draw=a?.hit && !a.released?smooth(s.time-a.start,0,min(.4,a.hit)):0
  const goal=a?.released?.03:a?.id==='guard'?.19:.56
  s.bow=mix(s.bow,goal+(1-goal)*draw,decay(dt,a?.released?47:31))
}

// Chariot fire has two clocks. "from" is the rider actually drawing
// the bow. The shot then keeps travelling after he has fallen.
const styles={
  archer: {wait:.382,wind:1.228,pattern:['direct','direct'],rest:1.193},
  shield: {wait:.781,wind:1.142,pattern:['direct','fan'],rest:1.576},
  volley: {wait:.297,wind:1.047,pattern:['fan','direct','fan'],rest:1.04},
  bowman: {wait:.316,wind:1.025,pattern:['pair','direct','pair'],rest:.929},
  prince: {wait:.694,wind:1.237,pattern:['fan','pair','direct'],rest:.988},
}
const reaction=(r,t)=>r.guard>t||r.hp&&r.raisedAt!=null&&t-r.loweredAt<.172
function signal(ctx,r,rate,follow=false){
  const {s,emit}=ctx
  const profile=styles[r.style]
  const move=follow?'quick':profile.pattern[r.volley++%profile.pattern.length]
  const red=move==='fan'
  const wind=(red?1.667:follow?.873:profile.wind)/sqrt(rate)
  const at=s.time+wind
  const gap=s.net?.553:.487
  // Keep a return tap, sidestep or second guard physically possible.
  if(s.hazards.some(h=>!h.done&&abs(h.at-at)<gap)){
    if(!follow)r.volley--
    return false
  }
  if(s.riders.some(o=>o.attack&&abs(o.attack.at-at)<gap)){
    if(!follow)r.volley--
    return false
  }
  r.attack={from:r.i,at,wind,red,kind:red?'volley':'arrow',mark:s.lane,
    radius:red?1.363:.786,follow,repeat:move==='pair',start:s.time}
  s.nextSalvo=s.time+(move==='pair'?1.421:s.net?1.109:follow?.602:.785)/rate
  emit('warning',{red,i:r.i,follow})
  return true
}
function incoming(ctx) {
  const {s,rules,emit,hurt,note,meter,shock}=ctx
  const danger=[]
  for(const r of s.riders){
    if(!r.active||!r.hp&&!r.attack?.fired)continue
    if(r.hp&&r.seekCover&&!locked(r,s.time))raise(r,s.time)
    const rate=rules().pace*r.pace
    if(!r.attack&&!reaction(r,s.time)&&s.time>=max(r.until,s.nextSalvo))signal(ctx,r,rate)
    const p=r.attack
    if(!p)continue
    const left=p.at-s.time
    if(!p.fired&&left<.409){
      p.fired=true
      if(!p.red)p.mark=s.lane
      r.lastShot=s.time
      emit('incoming',{i:r.i,kind:p.kind,mark:p.mark,flight:left,event:p,seats:[{i:r.i,pose:r.pose}]})
    }
    if(left>0){danger.push(p);continue}
    r.attack=null
    r.until=s.time+styles[r.style].rest/rate
    resolve(ctx,p,r)
    if(r.hp&&p.repeat&&p.outcome!=='parry'&&!r.seekCover)signal(ctx,r,rate,true)
  }
  if(s.scene.hazard && s.age>=s.nextField){
    const kind=s.scene.hazard==='tusks'?'bull':'volley'
    const wind=kind==='bull'?2.33:s.net?1.914:1.74
    const p={from:-1,at:s.time+wind,wind,kind,mark:s.lane,red:true,
      radius:kind==='bull'?1.56:1.31,post:s.meters+wind*s.speed-(s.net?1.436:-1.871),formation:s.net}
    // Reserve a separate defensive window even when the field volley
    // becomes due in the middle of an archer's individual wind-up.
    if(s.riders.some(r=>r.attack&&abs(r.attack.at-p.at)<.55)){
      s.nextField=s.age+.099
    }else{
      s.hazards.push(p)
      if(s.net){
        // Only idle bowmen can join a salvo. Reset individual release slots
        // so that responding to a single warning always avoids the whole fan.
        for(const r of s.riders)if(r.hp&&!r.attack){
          lower(r,s.time)
          r.salvo=p
          r.until=max(r.until,p.at+.408)
        }
        s.nextSalvo=p.at+.36
      }
      emit('warning',{red:true,i:-1,kind})
      s.nextField+=(s.net?6.03:7.44)/rules().pace
    }
  }
  s.hazards=s.hazards.filter(p=>{
    const left=p.at-s.time
    if(left>0){
      danger.push(p)
      if(!p.fired&&left<.57){
        const seats=s.riders.filter(r=>r.hp&&r.salvo===p).map(r=>({i:r.i,pose:r.pose}))
        emit('incoming',{i:-1,kind:p.kind,mark:p.mark,flight:left,formation:p.formation,event:p,seats})
        p.fired=true
      }
    }else if(!p.done){p.done=true;resolve(ctx,p)}
    return left>-.83
  })
  s.danger=danger.sort((a,b)=>a.at-b.at)[0]||null
  const first=s.danger
  if(first&&!first.red&&first.fired&&(!s.braceShot||s.time-s.braceShot.at>1.38)){
    first.leanIn=0
    s.braceShot=first
  }
}
function resolve(ctx,p,r){
  const {s,emit,hurt,note,meter,shock,rules}=ctx
  if(s.dodgeUntil>s.time||abs(s.lane-p.mark)>p.radius){
    p.outcome='evade';s.stats.dodges++;meter(14);emit('evaded');s.counter=s.time+.81
  }else if(!p.red&&s.action?.id==='guard' && s.stamina>=6){
    const perfect=s.time-s.guardTime<rules().window+.04
    if(perfect){
      s.stats.parries++;meter(25);note('Arrow split');s.counter=s.time+.9
      if(r){
        lower(r,s.time);r.until+=.79
        if(r.hp&&!s.locked){s.rider=r;s.targetUntil=s.time+.931}
      }
    }else ctx.spend(6)
    p.outcome=perfect?'parry':'blocked'
    s.bowBlock={t:s.time,perfect,from:p.from}
    s.ward=1
    emit(p.outcome,{i:p.from});shock(.76,.056)
  }else{
    p.outcome=hurt(p.red?25:14,p.kind)?'hit':'immune'
    // A red hit can knock the draw down, never take back a released
    // arrow. Spend a volley only when the string actually lets go.
    if(p.outcome==='hit'&&p.red&&s.action?.hit&&!s.action.unlatched){
      s.action={id:'reel',start:s.time,span:.227,link:.156}
    }
  }
}
export function rideStep(ctx,dt) {
  const {s}=ctx
  if(s.id==='prince'&&!s.challenge)closePass(ctx)
  if(s.challenge){
    makePass(ctx,dt)
    spacing(s,0)
    exchange(ctx,dt,loose,arrowHits)
    return
  }
  aim(ctx,dt)
  if(!s.clearAt){
    act(ctx,dt)
    arrowHits(ctx)
    if(!s.clearAt)incoming(ctx)
    const p=s.braceShot
    if(p&&s.time-p.at<.49){
      const raised=s.action?.id==='guard'||p.outcome==='parry'||p.outcome==='blocked'
      p.leanIn=mix(p.leanIn,raised?1:0,decay(dt,14.3))
    }
  }else{
    s.action=null
    s.bow=mix(s.bow,.28,decay(dt,11))
    s.ward=max(0,s.ward-dt/.129)
  }
}
