import {footSpeed} from './combat-controls.mjs'
import {commit, stride, evadePose, fallFrame, rootStep} from './boss-strides.mjs'
import {captains} from './boss-roster.mjs'
import {movementYaw} from './movement.mjs'
import {keepOnField,openFieldRadius,clearPath} from './journey/arena.mjs'
import {strokes, chooseStroke, threats, attackEffort, commitEffort} from './boss-moves.mjs'

// Fixed steps make an opening the same length on a 40 or 144 Hz display.
// s.time drives animation/input. s.elapsed keeps the sparks alive through hitstop.
const tick = 1/120
const {min, max, hypot, sin, cos, atan2} = Math
const clamp = x => min(1, max(0, x))
const ease = x => clamp(x)**2 * (3 - 2*clamp(x))
const distance = (a,b) => hypot(b.x-a.x,b.z-a.z)
const yaw = (a,b) => atan2(b.x-a.x,b.z-a.z)
const heading = a => ({x:sin(a), z:cos(a)})
function advance(p,a,len) {
  p.x += sin(a)*len
  p.z += cos(a)*len
  keepOnField(p)
}
// Plan both landings inside the ring. At the rim, a point may have plenty
// of room along the lane normal but no room left to move on that chord.
function chargeLane(hero,foe,at,begin) {
  const bearing=yaw(hero,foe)-Math.PI/2
  let lane,best=Infinity
  for(let i=-62;i<=62;i++){
    const angle=i*.05,normal=bearing+angle
    const n=heading(normal),along=heading(normal-Math.PI/2)
    const h=hero.x*n.x+hero.z*n.z
    const offset=min(h-.43,max(h-.91,1.62))
    const u=hero.x*along.x+hero.z*along.z
    const costOfTurn=Math.abs(angle-.42)*.66
    if(costOfTurn>=best)continue
    let dodge,evadeYaw,escape=Infinity
    for(const turn of [-.53,.53,0]){
      const end={x:hero.x+sin(normal+turn)*1.92,z:hero.z+cos(normal+turn)*1.92}
      const blocked=!clearPath(hero,end)
      keepOnField(end)
      const clear=end.x*n.x+end.z*n.z-offset
      const cost=costOfTurn+(turn===-.53?0:.58)+(blocked?40:0)+max(0,1.52-clear)*24
      if(cost<escape){escape=cost;dodge=end;evadeYaw=normal+turn}
    }
    if(escape>=best)continue
    // The guard can stay on the far side when a fire cuts off the usual
    // sidestep. Test the path as well as the landing on each bank.
    for(const sign of [1,-1]){
      const side=offset+sign*1.62
      if(Math.abs(side)>openFieldRadius-.10)continue
      const span=Math.sqrt((openFieldRadius-.06)**2-side**2)
      const landing=foot=>{
        const v=min(span,max(-span,foot))
        return {x:n.x*side+along.x*v,z:n.z*side+along.z*v}
      }
      let target=landing(u-1.50)
      if(!clearPath(foe,target)){
        const safe=sign*(foe.x*n.x+foe.z*n.z-offset)>=1.62
        target=safe?{x:foe.x,z:foe.z}:landing(foe.x*along.x+foe.z*along.z)
      }
      const run=distance(foe,target)
      const cost=escape+(sign<0?1.8:0)+(clearPath(foe,target)?0:40)+
        max(0,1.76-distance(target,dodge))*4+max(0,run-2.95)*5+run*.36
      if(cost>=best)continue
      best=cost
      lane={normal,angle:normal-Math.PI/2,x:hero.x-(h-offset)*n.x,z:hero.z-(h-offset)*n.z,
        target,sign,evadeYaw,at,begin,until:at+1.92}
    }
  }
  return lane
}
function fighter(x,angle) {
  return {x, z:0, yaw:angle, speed:0, travel:0, push:0, pushYaw:0}
}

export function createBout(index=0) {
  const boss = captains[index]
  const hero = fighter(-1.1,Math.PI/2), foe = fighter(1.26,-Math.PI/2)
  if(boss.archer){hero.x=-1.92;foe.x=1.92}
  const s = {
    index, boss, hero, foe, state:'ready', phase:1, hp:100, life:boss.life,
    guard:boss.guard, broken:false, stamina:100, charge:0, chain:0, best:0,
    time:0, elapsed:0, freeze:0, ended:0, regroupUntil:0, action:null, intent:null, response:null,
    reply:null, lane:null, reaction:null, guardHeld:false, phaseTime:-9,
    cue:'', cueUntil:0, defended:0, evaded:0, total:0, lastHit:-10,
    get range() { return distance(hero,foe) },
    get canFinish() {
      return s.state==='fighting' && s.life<=boss.life*.19 && s.range<2.95 &&
        (!s.intent || s.intent.resolved) && s.action?.id!=='finish'
    },
  }
  const keys = new Set(), events = []
  let pending=null, previous='', linkedUntil=-1, nextAttack=boss.archer?.54:1.27, sequence=0, carry=0
  let viewYaw
  let lastCost=-2, openUntil=0, repeat='', wasMoving=false, serial=0, followUp=null
  const emit = (type, data={}) => events.push({type,at:s.elapsed,...data})
  function cue(text, duration=.68) {
    s.cue=text
    s.cueUntil=s.time+duration
  }
  function stop(n) { s.freeze=max(s.freeze,n) }
  function push(p,from,speed) { p.push=speed; p.pushYaw=yaw(from,p) }
  function earn(n) { s.charge=min(100,s.charge+n) }
  function spend(n) {
    if (n>0) { s.stamina=max(0,s.stamina-n); lastCost=s.time }
  }
  function moveYaw() {
    const f=Number(keys.has('forward'))-Number(keys.has('back'))
    const side=Number(keys.has('right'))-Number(keys.has('left'))
    return f||side ? movementYaw(viewYaw??yaw(hero,foe),side,f) : null
  }
  function resetChain() {
    previous=''
    linkedUntil=-1
  }
  function start() {
    if (s.state!=='ready') return
    s.state='fighting'
    emit('start')
  }
  function clearInput() {
    keys.clear()
    s.guardHeld=false
    pending=null
  }
  function input(key, down=true) {
    if (!down) {
      keys.delete(key)
      if (key==='guard') s.guardHeld=false
      return
    }
    if (s.state==='ready') start()
    if (s.state!=='fighting' || keys.has(key)) return
    keys.add(key)
    if (['forward','back','left','right'].includes(key)) return
    if (!['guard','dodge','light','heavy','burst','finish'].includes(key)) return
    if (key==='guard') s.guardHeld=true
    if (key==='burst' && s.charge<100 || key==='finish' && !s.canFinish) return
    const a=s.action
    const nextHit=a?.stroke && !a.stroke.endChain && (key==='light'||key==='heavy')
    // One intentional follow-up may be committed in the last 145 ms before
    // contact. A defensive input may always replace a buffered attack.
    if (pending && ['guard','dodge'].includes(pending.key) && nextHit) return
    let expires=nextHit && s.time-a.start>=(a.form?a.run+.105:a.stroke.hit-.145)
      ? max(s.time+.145,a.start+a.stroke.link+.025) : s.time+.145
    if (a?.id==='dodge' && s.reply?.kind==='dodge') expires=max(expires,a.start+.33)
    pending={key,expires,pressed:s.time}
    if (!s.freeze) consume()
  }
  function consume() {
    if (!pending || s.state!=='fighting') return
    if (pending.expires<s.time) { pending=null; return }
    const {key,pressed}=pending, a=s.action, age=a?s.time-a.start:0
    const defense=key==='guard'||key==='dodge'
    if (a) {
      if (a.id==='hurt' || a.id==='finish') return
      if (a.id==='dodge' && age<.32) return
      if (a.id==='guard' && !s.reply && age<.16) return
      if (a.stroke) {
        const m=a.stroke
        const cancel=m.hit + (m.heavy?.155:.025)
        if (defense ? age<cancel : age<m.link) return
      }
    }
    pending=null
    const now=s.time, angle=yaw(hero,foe)
    if (defense) {
      if (key==='dodge' && s.stamina<16) { cue('Catch your breath'); return }
      resetChain()
      s.reply=null
      s.action={id:key,start:now,serial:++serial}
      if (key==='dodge') {
        const steering=moveYaw()
        // Slip past a committed spear on the sword side. Against an elephant
        // clear its lane, or backstep if there is no immediate threat.
        const evade=s.intent && !s.intent.resolved
        const charge=evade && s.intent.id==='elephant'
        let dir=steering??(charge?s.lane.evadeYaw:evade?angle-.43*Math.PI:angle+Math.PI)
        const away=heading(dir)
        // At the arena rim the unsteered evade always has an escape route.
        if (!charge && steering==null && hypot(hero.x+away.x*1.2,hero.z+away.z*1.2)>openFieldRadius-.05) {
          const side=heading(angle-Math.PI/2)
          dir=angle+(hero.x*side.x+hero.z*side.z>0 ? 1 : -1)*Math.PI/2
        }
        s.action.yaw=dir
        s.action.facing=hero.yaw
        s.action.charge=charge
        spend(16)
        emit('dodge')
      } else emit('guard')
      return
    }
    if (key==='burst' && s.charge<100 || key==='finish' && !s.canFinish) return
    const reply=s.reply?.until>=now ? s.reply.kind : a?.id==='dodge'?'dodge':null
    const prev=now<=linkedUntil ? previous : ''
    const id=chooseStroke(key,prev,pressed-s.lastHit,reply)
    let m=strokes[id]
    const effort=attackEffort(s,id,reply)
    if (effort.cost>s.stamina) { cue('Parry or step back to recover'); return }
    if (id==='burst') s.charge=0
    spend(effort.cost)
    s.reply=null
    if (id==='finish') {
      nextAttack=now+2
      s.intent=null
      followUp=null
      s.response={kind:'stagger',start:now-.2,until:now+1}
    }
    const motion=commit(id,m,s.range,boss.archer&&reply,reply,0,a??null,age)
    // Leave one short plant in reserve for a retreat during the winding
    // cut. The step remains bounded even if the archer keeps backpedalling.
    if(motion.form){
      if(effort.cost)lastCost+=motion.stroke.hit-.19
      motion.measure+=boss.archer?.28:s.range>2.9?0:.841
      motion.distance=motion.measure
    }
    const leverage=commitEffort(s,effort,motion.stroke.link)
    s.action={id,...motion,leverage,serial:++serial,start:now,angle,landed:false,connected:false}
    m=motion.stroke
    hero.yaw=angle
    emit('swing',{id,hit:m.hit})
  }

  function phaseTwo() {
    if (s.phase===2) return
    s.phase=2
    s.phaseTime=s.time
    s.broken=index===0
    if (s.broken) s.guard=0
    sequence=0
    followUp=null
    cue(boss.phase,1.25)
    emit('phase')
  }
  function stagger(duration) {
    if ((s.intent?.id==='elephant'||s.intent?.released) && !s.intent.resolved) return
    s.intent=null
    followUp=null
    openUntil=s.time+duration
    nextAttack=openUntil+.32
    s.response={kind:'stagger',start:s.time,until:openUntil}
  }
  function breakGuard() {
    if (index===0) phaseTwo()
    else cue('Staggered',.88)
    stagger(index ? 1.23 : 1.57)
    emit('break')
    stop(.13)
  }
  function end(state) {
    s.state=state
    s.ended=s.time
    if (state==='lost') s.finalAttack=s.intent
    s.intent=null
    s.reply=null
    clearInput()
    emit(state)
  }

  function land(a) {
    const m=a.stroke, t=s.time
    a.landed=true
    if (s.range>a.reach+.29 || Math.cos(yaw(hero,foe)-hero.yaw)<.72) {
      resetChain()
      s.chain=0
      emit('miss',{id:a.id,serial:a.serial})
      return
    }
    a.connected=true
    a.impact=t
    const vulnerable=t<openUntil || s.intent?.resolved
    const armoured=s.intent && !s.intent.resolved && s.intent.id!=='feint'
    const guarding=!boss.archer && !vulnerable && !s.broken && !m.slip && s.guard>0 &&
      (!index || armoured || a.id==='thrust')
    const wasUp=s.guard>0
    if (wasUp) s.guard=max(0,s.guard-Math.round(a.leverage*m.pressure))
    const broken=wasUp && !s.guard
    const blocked=guarding && !broken
    a.blocked=blocked
    const damage=Math.round(a.leverage*m.damage*(blocked?.24:armoured && !m.slip?.36:1))
    s.life=max(0,s.life-damage)
    s.chain=t-s.lastHit<1.25?s.chain+1:1
    s.best=max(s.best,s.chain)
    s.total++
    s.lastHit=t
    previous=m.endChain?'':a.form?.shield?'ram':a.id
    linkedUntil=t+.56
    if (a.id!=='burst') earn(a.leverage<1||repeat===a.id?3:blocked?6:m.heavy?14:10)
    repeat=a.id
    s.reaction={start:t,kind:blocked?'block':'hit',power:m.heavy?1.34:1,motion:m.motion}
    const kind=!s.life || broken?'finish':blocked?'block':m.heavy?'heavy':'slash'
    emit('contact',{kind,id:a.id,serial:a.serial,blocked,broken,damage})
    stop(!s.life?.14:broken?.13:blocked?.036:m.heavy?.078:.045)
    if (!armoured || broken) push(foe,hero,broken?3.3:blocked?.65:m.heavy?2.6:1.24)
    if (!s.life) { end('won'); return }
    if (broken) breakGuard()
    else if (a.id==='burst') stagger(.86)
    else if (!s.intent || s.intent.resolved) {
      if (!s.response || s.response.until<=t) s.response={kind:blocked?'block':'hit',start:t,until:t+.36}
    }
    if (s.phase===1 && s.life<=boss.life*.56) {
      phaseTwo()
      stagger(1.02)
      if (index) nextAttack=t+1.10
    }
  }

  function telegraph(id) {
    const spec=threats[id]
    const wind=spec.wind*(s.phase===2 && !spec.red?.94:1)
    const a=s.intent={id,spec,start:s.time,wind,at:s.time+wind,resolved:false,angle:yaw(foe,hero)}
    if(spec.flight)a.mark={x:hero.x,z:hero.z}
    s.response=null
    followUp=null
    if (id==='elephant') {
      a.lane=s.lane=chargeLane(hero,foe,a.at,s.time)
    }
    emit('wind',{id})
  }

  function strike(a) {
    a.resolved=true
    a.impact=s.time
    const {spec,id}=a, t=s.time, delta=yaw(foe,hero)-a.angle
    const act=s.action, age=act?t-act.start:0
    const evade=act?.id==='dodge' && age>=.016 && age<=.40
    const guard=act?.id==='guard' && !spec.red
    const deflect=guard && age<=.255
    const reach=(id==='slam'?2.88:id==='sweep'?2.34:2.54)*boss.scale+(guard?.22:0)
    const inLine=spec.flight ? distance(hero,a.mark)<(id==='volley'?1.15:id==='fan'?1.42:.77) : id==='elephant' ?
      Math.abs((hero.x-a.lane.x)*cos(a.lane.angle)-(hero.z-a.lane.z)*sin(a.lane.angle))<1.06 :
      s.range<reach && cos(delta)>(id==='sweep'||id==='slam'?-.1:.83)
    const safe=act?.id==='burst' && age<.48
    nextAttack=t+spec.recovery+(s.phase===2?.42:.65)
    if (spec.follow) { followUp=spec.follow; nextAttack=t+.19 }
    else {
      openUntil=t+spec.recovery
      // Preserve paired attacks. After a complete sequence, let the
      // player decide whether to close the distance again.
      s.regroupUntil=t+(spec.red?2.27:1.95)
    }
    if (id==='slam') emit('slam')
    if (evade || !inLine || safe) {
      a.outcome='evade'
      if (evade) {
        s.evaded++
        s.reply={kind:'dodge',until:t+.78}
        earn(16)
        cue('Flank open')
      }
      emit('evade',{id})
    } else if (deflect) {
      a.outcome='parry'
      s.defended++
      s.reply={kind:'parry',until:t+.8}
      earn(26)
      s.stamina=min(100,s.stamina+12);s.exertion=null
      const wasUp=s.guard>0
      s.guard=max(0,s.guard-24)
      stop(.09)
      cue('Perfect deflect')
      emit('parry')
      push(foe,hero,1.82)
      followUp=null
      openUntil=t+1.10
      nextAttack=openUntil+.50
      if (wasUp && s.guard===0) {
        if (!index) phaseTwo()
        a.shatter=true
        stop(.13)
        emit('break')
        openUntil=t+1.52
        nextAttack=openUntil+.36
      }
    } else if (guard && s.stamina>=22) {
      a.outcome='guard'
      spend(22)
      push(hero,foe,1.6)
      stop(.045)
      emit('guardHit')
      cue('Blocked')
    } else {
      a.outcome='hurt'
      s.hp=max(0,s.hp-spec.damage)
      s.chain=0
      s.reply=null
      resetChain()
      pending=null
      s.action={id:'hurt',start:t,serial:++serial,clip:spec.red?'0136':'0135'}
      hero.push=0
      stop(spec.red?.092:.065)
      cue(guard?'Guard exhausted':spec.red?'Dodge the red attack':'Deflect at the gold flash')
      emit('hurt',{id})
      if (!s.hp) end('lost')
    }
  }

  function moveStroke(a,age) {
    const {x,z}=stride(a,age-tick,age)
    // Keep authored travel until the other fighter or the arena stops it.
    // On a clean hit the defender can give ground through the follow-through.
    const space=a.connected?min(1.34,a.reach):a.reach
    if (!a.landed&&s.range<space) {
      // Give a long blade space to pass while the defender anticipates it.
      // At the ring wall, transfer only the obstructed part to the attacker.
      const separation=min(tick*2,space-s.range)
      const before=s.range
      advance(foe,yaw(hero,foe),separation)
      advance(hero,yaw(foe,hero),max(0,separation-(s.range-before)))
    }
    if (a.connected&&!a.blocked&&z>s.range-space) {
      advance(foe,yaw(hero,foe),min(tick*2.35,max(0,z-s.range+space)))
    }
    if (x)advance(hero,hero.yaw+Math.PI/2,x)
    // The plant is fixed at takeoff. An opponent can still move outside
    // the measured advance before the blade crosses the line.
    const step=min(z,max(0,s.range-space),a.landed?Infinity:a.measure)
    a.measure-=step
    advance(hero,hero.yaw,step)
  }

  function playerStep() {
    const a=s.action, t=s.time
    if (!a) {
      const dir=moveYaw()
      hero.walk=dir
      if (dir!=null) advance(hero,dir,tick*footSpeed(keys,2.36))
      hero.yaw=yaw(hero,foe)
      return
    }
    hero.walk=null
    const age=t-a.start
    if (a.id==='hurt') {
      const recoil=rootStep(a.clip,(age-tick)*53,age*53)
      advance(hero,hero.yaw,recoil.z)
      advance(hero,hero.yaw+Math.PI/2,recoil.x)
      if (age>.335) s.action=null
    } else if (a.id==='dodge') {
      const progress=n=>evadePose(a,n).progress
      advance(hero,a.yaw,(a.charge?1.92:1.54)*(progress(age)-progress(age-tick)))
      const turn=yaw(hero,foe)-a.facing
      hero.yaw=a.facing+atan2(sin(turn),cos(turn))*ease((age-.056)/.257)
      if (age>=.51) s.action=null
    } else if (a.id==='guard') {
      hero.yaw=yaw(hero,foe)
      if (!s.guardHeld && age>(s.reply?.kind==='parry'?.54:.335)) s.action=null
    } else {
      if (age<a.stroke.hit-.11) hero.yaw=yaw(hero,foe)
      moveStroke(a,age)
      if (!a.landed && age>=a.stroke.hit) land(a)
      if (age>=a.stroke.end) s.action=null
    }
  }

  function opponentStep() {
    const t=s.time
    if (s.response && t>=s.response.until) s.response=null
    if (s.guard===0 && !s.broken && t>openUntil && s.intent?.id!=='elephant') s.guard=boss.guard
    if (s.intent?.resolved && (t-s.intent.at>=s.intent.spec.recovery || (followUp && t>=nextAttack))) {
      s.intent=null
    }
    if (!s.intent && t>=nextAttack && t>=s.regroupUntil && (boss.archer||s.range<3.62)) {
      const pattern=boss.attacks[s.phase-1]
      telegraph(followUp || pattern[sequence++%pattern.length])
    }
    const a=s.intent
    if (!a) {
      foe.yaw=yaw(foe,hero)
      if (t>=openUntil && t>=s.regroupUntil && !s.response && s.action?.id!=='finish') {
        const goal=boss.archer?3.79:2.25*boss.scale
        advance(foe,foe.yaw,min(tick*1.95,max(-tick*(boss.archer?1.79:.88),s.range-goal)))
      }
      return
    }
    if (a.resolved) return
    const left=a.at-t
    if (left>(a.spec.flight??(a.id==='elephant'?.65:a.id==='rush'?.30:.175))) a.angle=yaw(foe,hero)
    foe.yaw=a.angle
    if (!a.warned && left<=(a.spec.red?.41:.245)) { a.warned=true; emit('glint',{red:a.spec.red}) }
    if(a.spec.flight){
      if(!a.released){
        a.mark.x=hero.x;a.mark.z=hero.z
        if(left<=a.spec.flight){
          a.released=true
          emit('loose',{id:a.id})
        }else{
          // An archer kites backward during the draw and plants to shoot.
          const pace=2.75*ease((left-a.spec.flight)/.21)
          advance(foe,a.angle,min(0,max(-tick*pace,s.range-3.98)))
          if(s.range<2.67)advance(foe,a.angle+(sequence%2?1:-1)*Math.PI*.56,tick*pace*.61)
        }
      }
    } else if (a.id!=='elephant') {
      // Retreat into a spear's measure, then plant before the weapon goes live.
      const goal=(a.id==='sweep'?1.83:a.id==='slam'?2.15:1.96)*boss.scale +
        (!a.spec.red && s.action?.id==='guard'?.626:.16) + (a.id==='rush'?1.03*ease((left-.06)/.31):0)
      const speed=a.id==='rush' && left<.38 ? 6.9 : 2.38
      advance(foe,a.angle,min(tick*speed,max(-tick*2.32,s.range-goal)))
    } else {
      const {target,normal,x,z}=a.lane
      const away=(foe.x-x)*sin(normal)+(foe.z-z)*cos(normal)
      // Once in the clear, hold the sidestep if the player presses in.
      // Walking back to the mark would jam the long blade against the grip.
      if(away*a.lane.sign<1.58||!s.action?.stroke||s.range>s.action.reach+.12)
        advance(foe,yaw(foe,target),min(tick*2.62,distance(foe,target)))
    }
    if (left<=1e-8) strike(a)
  }

  function simulate() {
    s.elapsed+=tick
    if (s.state==='ready') return
    if (s.freeze>1e-8) { s.freeze=max(0,s.freeze-tick); return }
    s.time+=tick
    if (s.lane && s.time>s.lane.until) s.lane=null
    const px=hero.x,pz=hero.z,qx=foe.x,qz=foe.z
    if (s.state==='fighting') {
      if (s.reply?.until<s.time) s.reply=null
      if (s.chain && s.time-s.lastHit>1.25) s.chain=0
      if (s.time>lastCost+.56 && s.action?.id!=='guard') s.stamina=min(100,s.stamina+tick*22)
      consume()
      playerStep()
      if (s.state==='fighting' && !s.freeze) opponentStep()
      const close=s.action?.reach<1.32?s.action:null
      const minRange=close?close.reach+(1.32-close.reach)*ease((s.time-close.start-close.stroke.hit)/(close.stroke.end-close.stroke.hit)):1.32
      if (s.range<minRange) {
        advance(hero,yaw(foe,hero),minRange-s.range)
        if (s.range<minRange) advance(foe,yaw(hero,foe),minRange-s.range)
      }
    }
    if (s.state==='won' && s.action?.stroke && s.time-s.action.start<s.action.stroke.end) {
      moveStroke(s.action,s.time-s.action.start)
    }
    if (s.state==='lost') {
      const age=s.time-s.ended
      advance(hero,hero.yaw,rootStep('0200',fallFrame(age-tick),fallFrame(age)).z)
    }
    if (s.state!=='ready' && !s.freeze) {
      for (const p of [hero,foe]) {
        if (p.push>.01) {
          advance(p,p.pushYaw,p.push*tick)
          p.push*=Math.exp(-8*tick)
        }
      }
    }
    const travel=(p,x,z)=>{
      const len=hypot(p.x-x,p.z-z)
      const prior=Math.floor(p.travel/.44)
      p.travel+=len
      p.speed+=(len/tick-p.speed)*.16
      if (Math.floor(p.travel/.44)>prior) emit('step',{enemy:p===foe})
    }
    travel(hero,px,pz)
    travel(foe,qx,qz)
    if (hero.speed>.55 && !wasMoving) emit('step',{enemy:false})
    wasMoving=hero.speed>.55
  }

  return {
    s,start,input,clearInput,
    tick(dt,heading) {
      viewYaw=heading
      carry+=dt
      while (carry+1e-10>=tick) { carry-=tick; simulate() }
      return events.splice(0)
    },
    status() {
      const {state,phase,hp,life,guard,stamina,charge,chain,best,time,freeze,broken,range,
        defended,evaded,total,canFinish}=s
      const a=s.action, b=s.intent
      return {index,state,phase,hp,life,guard,stamina,charge,chain,best,time,freeze,broken,range,
        defended,evaded,total,canFinish,action:a?.id,age:a?time-a.start:0,link:a?.stroke?.link,
        incoming:b?.id,until:b?b.at-time:null,red:!!b?.spec.red,outcome:b?.outcome,
        cue:s.cueUntil>time?s.cue:'',reply:s.reply?.kind,buffer:pending?.key}
    },
  }
}
