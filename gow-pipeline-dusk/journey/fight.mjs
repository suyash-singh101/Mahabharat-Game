import {footSpeed} from '../combat-controls.mjs'
import {plantSpears,grabSpear,throwStep,flySpears} from './spears.mjs'
import {giveGround,rebound} from './rebound.mjs'
import {advanceSword} from './swordsman.mjs'
import {rhythm,radiate,expand,edgeHit,groundBeat,groupSweep} from './sun.mjs'
import {closeIn,bindStep,checkBind} from './close-in.mjs'
import {anticipate,turnBlow,stepAside,resistance,rocked,canExecute,breakLine} from './infantry.mjs'
import {deploy,refill,approachLine,outerLimit} from './muster.mjs'
import {clearFires,keepOnField} from './arena.mjs'
import {sweepField,stations,warningDue,outOfReach,coordinate,escapeSide} from './hazards.mjs'
import {challenge,challengeMove,prepare,circle,returnStroke,parryClub,hitClub,phaseChange,endure,finalApproach} from './duelist.mjs'
import {warCart,standoff,clearAxle,dismount} from './cart.mjs'
import {chooseStroke,strokes,attackEffort,commitEffort} from '../boss-moves.mjs'
import {gadaForm,gadaMove,gadaAge,gadaTravel,gadaPower,gadaStrokes} from '../native-rig/gada-forms.mjs'
import {movementYaw} from '../movement.mjs'
import {backFoot,commit,evadePose,forwardWeight,retreatStep,stride} from '../boss-strides.mjs'
import {approach,bearing,clamp,decay,distance,mix,shift,smooth,wrap} from './math.mjs'

const {abs,atan2,cos,exp,hypot,max,min,PI,sin,sqrt}=Math
const power={spear:142,cut:32,return:39,thrust:57,low:65,rise:62,ram:72,pursue:51,crush:103,
  cleave:73,riposte:68,punish:102,flank:78,dash:47,burst:134,finish:999}
const arsenal={
  sword:{reach:0,tempo:1.06,damage:1,break:1,guard:1,push:1,arc:1},
  wheel:{reach:.14,tempo:.88,damage:1.26,break:1.64,guard:.48,push:1.67,arc:1.47},
  mace:{reach:.11,tempo:.76,heavyTempo:.79,damage:1.5,break:1.41,guard:1.59,push:1.24,arc:1.17},
}
// Each entry is [wind-up, damage, unblockable, reach, recovery]. Read the
// foe's shoulders rather than memorising one interval for every soldier.
const moves={
  jab:[.756,14,false,2.47,.59], skewer:[.958,22,true,2.99,.86],
  fast:[.573,12,false,2.46,.37], delayed:[1.14,21,false,2.57,.71],
  hook:[.79,19,false,2.31,.54], sweep:[.948,24,true,2.59,.84],
  rush:[1.06,29,true,3.26,1.05], slam:[1.23,34,true,2.87,1.18],
  haft:[.68,16,false,2.24,.29], drive:[.81,23,false,2.51,.69],
  backhand:[.573,18,false,2.66,.72], breaker:[1.29,36,true,3.31,1.08],
}
const plans={
  jab:['jab','jab','skewer','delayed'],swift:['fast','hook','sweep','jab'],
  captain:['delayed','rush','jab','fast','sweep'],brute:['slam','hook','rush','delayed'],
  mace:['drive','haft','backhand','breaker','drive','sweep','haft','backhand','slam'],
}
function pose(s,p,clip){
  p.clip=clip; p.at=s.time
  if(clip!=='Guard')p.speed=0
}
function cancel(p){p.attack=null;p.wind=0}
const alive=s=>s.men.filter(o=>o.hp>0)
const opponents=s=>s.cart?.hp?[...alive(s),s.cart]:alive(s)
const gap=(s,p)=>distance(s.hero,p)
const radial=(s,p)=>bearing(s.hero,p)
const steer=(ctx,[x,y])=>movementYaw(ctx.viewYaw??ctx.s.cameraYaw,x,y)
const facing=(s,p)=>abs(wrap(s.hero.yaw-radial(s,p)))

export function beginFight({s,emit}) {
  const {scene,hero:h,time}=s
  const final=scene.final
  s.mounted=false; s.bow=0; s.riders=[]; s.sinceSpend=0; s.nextCombatStep=time+.19
  s.cart=scene.cart?warCart():null
  deploy(s)
  s.spears=plantSpears(s)
  s.radius=max(scene.radius,hypot(h.x,h.z))
  if(final||s.id==='vanguard'||s.id==='wheel'||s.id==='gada'){
    h.vx=h.vz=h.travel=0;h.walk=null
  }
  s.nextAttack=time+(scene.grace??1.09)+(scene.id==='vanguard'&&s.advantage?.86:0)
  s.regroupUntil=time;s.exchangeCount=0
  if(s.advantage&&s.id==='vanguard'){s.charge=100;emit('landAdvantage')}
  s.pressure=0
  s.nextDanger=time+(scene.hazard==='elephant'?2.16:scene.hazard==='cross'?1.64:scene.cart?.584:3.37)
  if(scene.wardOnly)s.nextDanger=time+.32
  s.canFinish=false; s.stored=0; s.stack=0; s.counterType=null
  s.lastPerfect=-2; s.defensive=0; s.phase=1; s.rally=0; s.momentum=0
  s.combatStart=time
  if(final){challenge(s,s.foe);s.nextAttack=time+.717}
}
function lock(ctx) {
  const {s,axes}=ctx
  const list=opponents(s)
  if(!list.length)return
  if(!s.foe?.hp)s.locked=false
  if(s.foe?.hp && (s.locked || s.time<s.targetUntil || s.action?.stroke&&!s.action.landed))return
  const move=axes()
  const aim=hypot(...move)>.38
  const yaw=aim?steer(ctx,move):s.hero.yaw
  const value=p=>{
    const a=abs(wrap(radial(s,p)-yaw))
    const threat=p.attack?.at-s.time<.75 && p.attack?.at>=s.time
    return gap(s,p)+(aim?1.25:.42)*a-(p===s.foe?.65:0)-(threat?.92:0)+(p.cart?.51:0)
  }
  s.foe=list.reduce((a,b)=>value(b)<value(a)?b:a)
}
function defend(ctx,command) {
  const {s,axes,emit,spend}=ctx
  const dodge=command==='dodge'
  if(dodge && !spend(14))return
  s.previous=null;s.counter=0
  if(!dodge){
    if(s.action?.id!=='guard'||s.time-s.guardTime>=.348)s.guardTime=s.time
    const danger=s.danger,until=danger?.at-s.time
    const blade=s.weapon==='sword'&&until>.114&&until<=ctx.rules().window&&
      !danger.red&&(danger.kind==='fast'||danger.kind==='hook')&&s.men.some(p=>p.attack===danger&&p.weapon==='sword')
    const lift=s.weapon==='sword'&&until>0&&until<=ctx.rules().window&&!danger.red&&!blade
    s.action={id:'guard',lift:lift?until:null,start:s.time,span:.366,link:.13,serial:++s.serial,cover:danger?.kind,blade}
    emit('guard');return
  }
  const dir=axes(),h=s.hero
  let yaw=steer(ctx,dir)
  if(hypot(...dir)<.24){
    const danger=s.danger
    const source=danger?.yaw??s.cameraYaw
    const right=shift({...h},source-PI/2,2.46)
    const left=shift({...h},source+PI/2,2.46)
    const side=danger?.kind==='elephant'?escapeSide(s,danger):hypot(left.x,left.z)<hypot(right.x,right.z)?1:-1
    yaw=source+side*PI/2
  }
  s.action={id:'dodge',yaw,facing:h.yaw,start:s.time,progress:0,span:.516,link:.298,
    serial:++s.serial,length:s.weapon==='wheel'?1.84:2.29}
  emit('dodge')
}
export function strokeFor(weapon,id){
  const move=strokes[id]
  if(id==='burst')return {...move,...rhythm[weapon]}
  if(weapon==='mace'&&gadaStrokes[id])return {...move,...gadaStrokes[id],speed:1}
  const {tempo,heavyTempo}=arsenal[weapon]
  const speed=move.heavy&&heavyTempo||tempo
  return {...move,hit:move.hit/speed,link:move.link/speed,end:move.end/speed,speed}
}
function choose(ctx) {
  const {s,pending,pressed,consume,spend,emit,note,meter}=ctx
  const a=s.action
  const age=a?s.time-a.start:0
  let q=pending
  if(!q&&a?.id!=='guard'&&pressed.has('guard')&&s.stamina>6)q={key:'guard',defence:true}
  if(!q)return
  if(s.scene.wardOnly&&!q.defence){consume();return}
  if(a){
    if(a.id==='hurt'||a.id==='finish'||a.id==='burst'&&age<a.hit+groundBeat+.049)return
    const release=q.defence&&a.stroke?a.hit+(a.stroke.heavy?.057:.012):a.link
    const dodgeCancel=q.key==='dodge'&&a.stroke?.heavy&&age<a.hit*.38
    const parryCancel=a.id==='guard'&&s.counter>s.time
    if(age<release && !dodgeCancel&&!parryCancel)return
  }
  consume()
  if(q.defence){defend(ctx,q.key);return}
  if(!s.foe?.hp)return
  if(q.key==='spear'){grabSpear(ctx);return}
  const fin=q.key==='finish'
  if(fin&&s.scene.final)return
  if(fin&&!s.canFinish){note('Stagger a wounded foe to finish'); return}
  if(q.key==='burst'&&s.charge<100)return
  const counter=s.counter>s.time?s.counterType:a?.id==='dodge'?'dodge':null
  const prior=s.previous&&q.at<=s.previous.until?s.previous.id:''
  let id=chooseStroke(q.key,prior,q.at-s.recent,counter)
  if(s.weapon==='mace')id=gadaMove(q.key)
  const move=strokes[id]
  const effort=attackEffort(s,id,counter)
  if(effort.cost&&s.weapon==='mace'&&gadaStrokes[id])effort.cost+=gadaStrokes[id].cost-(move.cost||8)
  if(effort.cost&&!spend(effort.cost,'Parry to recover'))return
  const burst=id==='burst'
  if(burst){meter(-100);s.stats.bursts++;emit('burst')}
  const stroke=strokeFor(s.weapon,id)
  if(id==='finish'){s.immune=s.time+1.46;s.canFinish=false}
  const p=s.foe,d=gap(s,p)
  const reverse=id==='cut'&&s.weapon==='sword'?backFoot(s.hero,radial(s,p)):0
  const motion=commit(id,stroke,d,true,counter,reverse,s.weapon==='sword'?a??null:undefined,age,
    s.weapon==='mace'?gadaForm(id,d,a?.form):null)
  motion.reach=s.weapon==='wheel'?(id==='ram'?1.89:2.086):
    s.weapon==='mace'?(id==='finish'?1.36:motion.form?.reach??1.54):motion.form?motion.reach:clamp(motion.reach-.159,1.06,1.82)
  if(p.cart)motion.reach=1.379+standoff(p,s.hero)
  const chase=counter||id==='finish'?4.82:id==='cut'?3.22:3.64
  const advance=clamp(d-motion.reach,0,chase)
  if(motion.run>.36){
    const save=motion.run-.36
    motion.run=.36
    for(const field of ['hit','link','end'])motion.stroke[field]-=save
  }
  let leverage=commitEffort(s,effort,motion.stroke.link)
  const rushed=leverage<1
  if(rushed&&move.heavy&&s.weapon==='mace'){
    // An overextended gada must be lifted back to guard. The first part
    // of recovery cannot refill stamina while he is still swinging it.
    // Only stretch the stroke after the approach. Keep the contact and
    // animation clocks aligned, and scale energy with impact speed squared.
    const m=motion.stroke,slow=1+.37*(1-leverage)
    s.exertion.reset+=(m.link-motion.run)*(slow-1)
    for(const field of ['hit','link','end'])m[field]=motion.run+(m[field]-motion.run)*slow
    m.speed/=slow
    s.spender=s.time+m.hit
    leverage/=slow*slow
  }
  if(rushed&&!s.message)note('Off balance  ·  Parry or evade',.741)
  s.action={id,...motion,rushed,leverage,advance,travel:0,hit:motion.stroke.hit,link:motion.stroke.link,
    span:motion.stroke.end,start:s.time,serial:++s.serial,target:p,landed:false,connected:false,
    touched:new Set(),yaw:radial(s,p),slip:!!counter,heavy:!!move.heavy}
  if(burst)s.action.groupSweep=groupSweep(s,p)
  if(id==='finish')closeIn(s,s.action,p)
  s.counter=0;s.previous=null
  emit('swing',{heavy:!!move.heavy,action:id,weapon:s.weapon,delay:s.action.run,serial:s.action.serial})
}
function lead(weapon,burst){
  return weapon==='wheel'?(burst?.214:.151):weapon==='mace'?.125:burst?.148:.081
}
function moveHero(ctx,dt){
  const {s,emit,pressed,axes}=ctx
  const h=s.hero
  let a=s.action
  if(a&&s.time-a.start>=a.span && !(a.id==='guard'&&pressed.has('guard')&&s.stamina>3))s.action=null
  if(!s.clearAt)choose(ctx)
  a=s.action
  const age=a?s.time-a.start:0
  // The first sound is the fighter moving. Start displaced air at the
  // end of the actual stroke, including late plants and paired finishes.
  // An interrupted wind-up cannot leave a queued whoosh behind it.
  // The whirlwind moves air again on each turn while anyone is standing.
  const turns=a?.form?.passes?.length?[...a.form.passes.map(t=>gadaAge(a,t)),a.hit]:[a?.hit]
  const next=turns[a?.swung??0]
  if(a?.stroke&&!a.closed&&(!a.landed||turns.length>1)&&next!=null&&next-age<=lead(s.weapon,a.id==='burst')/a.stroke.speed+.068){
    a.swung=(a.swung??0)+1
    emit('pass',{weapon:s.weapon,action:a.id,heavy:!!a.heavy,serial:a.serial})
  }
  h.walk=null
  const fromX=h.x,fromZ=h.z
  const [x,y]=axes()
  const power=min(1,hypot(x,y))
  const limit=(!a?footSpeed(pressed,4.17):a.id==='guard'?1.61:0)*(1-.27*(s.stand?.wear??0))
  const yaw=steer(ctx,[x,y])
  const alpha=decay(dt,power?21:28)
  h.vx=mix(h.vx,sin(yaw)*limit*power,alpha)
  h.vz=mix(h.vz,cos(yaw)*limit*power,alpha)
  if(a?.id==='dodge'){
    const {progress}=evadePose(a,age)
    shift(h,a.yaw,(progress-a.progress)*a.length)
    a.progress=progress
  }else if(a?.id==='spear'){
    throwStep(ctx,a,age,dt)
  }else if(a?.pair){
    bindStep(s,a,dt)
  }else if(a?.stroke){
    const p=a.target,remaining=a.hit-age
    if(!a.landed&&p.hp){
      // A heavy blow has an earlier commitment. A defender who steps
      // wide after the plant can draw it past him. Quick replies track
      // through the opening instead.
      const planted=(a.heavy||a.rushed)&&!a.slip&&a.id!=='finish'&&a.id!=='burst'
      const turn=a.rushed&&remaining<.211?.51:planted?(remaining>.266?11:remaining>.159?1.86:.383):(remaining>.165?11.8:remaining>.083?4.51:1.54)
      a.yaw=approach(a.yaw,radial(s,p),dt*turn)
    }
    h.yaw=approach(h.yaw,a.yaw,dt*(remaining>.088?16:4.2))
    if(a.retreat)shift(h,h.yaw,-retreatStep(a.retreat,age+dt,dt))
    if(!a.landed){
      const native=stride(a,max(0,age-dt),age)
      const weight=smooth(age,.01,a.hit*.91)
      let step
      if(a.form?.gada){
        // The step is slow enough for a guard to edge back. Follow him in,
        // up to a stride past the ground first chosen.
        const goal=max(a.travel,min(a.advance+.74,a.travel+gap(s,p)-a.reach))
        if(age-dt<=a.run)a.base=min(a.travel,5.5*a.run)
        if(age<gadaAge(a,a.form.land))a.goal=goal
        step=clamp(gadaTravel(a,age,goal)-a.travel,0,min(max(0,gap(s,p)-a.reach),dt*8.92))
      }else step=min(max(0,gap(s,p)-a.reach),max(0,a.advance+.29-a.travel),
        max(native.z,weight*a.advance-a.travel,0),dt*8.92)*forwardWeight(a.retreat)
      shift(h,h.yaw,step);a.travel+=step
    }else if(a.stopped!=null){
      giveGround(h,a,s.time,dt)
    }else if(age-a.hit<.12 && a.id!=='finish'&&!a.form?.gada){
      shift(h,h.yaw,min(a.heavy?.58:.26,max(0,gap(s,p)-a.reach))*dt)
    }
  }else if(a?.id==='hurt'){
    if(a.knock!=null)shift(h,a.knock,dt*15.38*exp(-age*7.6))
    else shift(h,h.yaw,-dt*2.31*exp(-age*8))
  }else{
    h.x+=h.vx*dt;h.z+=h.vz*dt
    const incoming=a?.id==='guard'&&s.danger?.at-s.time<.535&&s.men.find(p=>p.attack===s.danger)
    if(incoming&&!incoming.red){
      a.cover=s.danger.kind
      a.incoming=incoming.weapon
    }
    const mark=incoming||s.foe
    const target=s.scene.wardOnly?s.cameraYaw:mark?.hp?radial(s,mark):power?yaw:h.yaw
    const turning=mark?.entering&&gap(s,mark)>5.38
    h.yaw=approach(h.yaw,target,dt*(incoming?15.47:turning?4.467:9.42))
  }
  if(a?.id==='guard'&&a.received!=null&&!a.deflected){
    const t=s.time-a.received
    shift(h,a.contactYaw,-.11*(smooth(t,0,.143)-smooth(t-dt,0,.143)))
  }
  keepOnField(h,s.radius)
  if(!a||a.id==='guard'){
    // Sample the planted stride along the path the fighter could
    // actually take, including a tangent along the fire or arena edge.
    const dx=h.x-fromX,dz=h.z-fromZ,d=hypot(dx,dz)
    if(d>.19*dt){h.travel+=d;h.walk=atan2(dx,dz)}
    if(d>.84*dt&&s.time>=s.nextCombatStep){
      emit('step');s.nextCombatStep=s.time+.29
    }
  }
}
function wind(ctx,p,move) {
  const {s,rules,emit}=ctx
  const [delay,dmg,red,reach,recovery]=moves[move]
  const pace=rules().pace*(s.phase===3?1.163:s.phase===2?1.084:1)
  const wind=delay/sqrt(pace)
  if(p.style!=='mace')breakLine(p)
  pose(s,p,'Attack')
  p.wind=wind;p.red=red;p.technique=move;p.recovery=recovery
  p.attack={from:p.i,kind:move,at:s.time+wind,wind,red,reach:p.weapon==='sword'?2.24:reach,dmg,recovery,yaw:p.yaw}
  p.pattern++
  s.nextAttack=p.attack.at+.43/pace
  emit('wind',{i:p.i,red,move})
}

// A pair of blows makes an exchange. Give the player the initiative after
// a parry, a committed red attack or the end of a mace combination.
function settleThreat(ctx,event,p,touch){
  resolve(ctx,event,p,touch)
  const {s,rules}=ctx
  if(p?.flurry?.length)return
  const pace=rules().pace
  s.exchangeCount++
  if(p&&!s.scene.final&&!event.red&&event.outcome!=='parry'&&s.exchangeCount<2){
    s.nextAttack=max(s.nextAttack,s.time+.43/pace)
    return
  }
  s.exchangeCount=0
  const rest=!p?1.42:event.red?2.36:s.scene.final?1.69:2.08
  s.regroupUntil=s.time+rest/pace
  // Leave a turn for the melee fighters between successive volleys.
  if(s.scene.wardOnly)s.regroupUntil=s.time+.37
  else if(!p)s.nextDanger=max(s.nextDanger,s.regroupUntil+.81/pace)
}

function tactics(ctx,dt){
  const {s,emit}=ctx
  const h=s.hero,now=s.time
  const list=alive(s)
  const focus=s.foe
  // They will not chase a retreat. Crowding a fresh defender while
  // off balance gives up the rest of the regrouping interval.
  if(s.action?.rushed&&focus&&gap(s,focus)<2.79&&s.counter<=now)
    s.regroupUntil=min(s.regroupUntil,now)
  const regroup=now<s.regroupUntil
  if(s.scene.final&&!s.clearAt)prepare(s,focus)
  else if(!s.clearAt)for(const p of list)anticipate(s,p)
  if(!s.clearAt&&!regroup&&now>=s.nextAttack&&!warningDue(s)&&
    !s.hazards.some(e=>!e.done)&&!list.some(p=>p.attack)){
    const choices=list.filter(p=>!p.stepAside&&(p.clip==='Guard'||p.clip==='Block'&&now-p.at>.141&&(p.style==='mace'||p.answer))&&p.delay<=now&&gap(s,p)<3.44)
    const score=p=>gap(s,p)-.53*Number(!!p.answer)-.33*(p===focus)-.161*(now-p.delay)
    choices.sort((a,b)=>score(a)-score(b))
    if(choices.length){
      const p=choices[0],seq=plans[p.style]
      const move=p.style==='mace'?challengeMove(s,p):p.answer||seq[p.pattern%seq.length]
      wind(ctx,p,move)
    }
  }
  for(const p of s.men){
    const startX=p.x,startZ=p.z
    if(p.pair&&(s.action?.pair!==p.pair||!p.hp))p.pair=null
    const age=now-p.at
    if(p.push>.01){
      const motion=p.push*dt
      shift(p,p.pushYaw,motion);p.push*=exp(-dt*(p.hp?7.8:5.4))
    }
    if(!p.hp){
      // Pelvis contact in each of the three different falls. Run this
      // on the pose clock so that hit-stop also holds the landing.
      const hz=p.weapon==='spear'&&p.i!==0?43:37
      if(!p.down&&age*hz*(p.fallRate||1)>=[15.6,37.9,40.3][p.i]){
        p.down=true
        emit('bodyDrop',{i:p.i,x:p.x,z:p.z})
      }
      keepOnField(p,s.radius+1.19)
      continue
    }
    if(p.clip==='Hit'&&now>=p.stun||p.clip==='Block'&&!p.raised&&age>.34||p.clip==='Attack'&&!p.attack&&now>=p.recover)pose(s,p,'Guard')
    const toward=bearing(p,h),aim=p.attack
    if(!aim||aim.at-now>.225)p.yaw=approach(p.yaw,toward,dt*(p===focus?5.65:4.3))
    const d=gap(s,p)
    if(aim){
      const left=aim.at-now
      if(left<.294&&!aim.flashing){aim.flashing=true;emit('glint',{i:p.i,red:aim.red})}
      if(left<.157&&!aim.swung){
        aim.swung=true
        emit('pass',{i:p.i,weapon:p.weapon,action:aim.kind,heavy:aim.red})
      }
      if(left>.205)aim.yaw=p.yaw
      if(p.weapon==='sword')advanceSword(p,aim,left,d,dt)
      else if(left>.133){
        const ideal=p.style==='mace'?1.695:p.scale*1.88
        shift(p,p.yaw,clamp((d-ideal)*9,-1.52,aim.red?4.18:2.92)*dt)
      }
    }else if(!p.pair&&p.clip==='Guard'&&!stepAside(s,p,dt)&&(regroup||!approachLine(s,p,d,dt))){
      const hunt=now>p.delay-.15
      const front=p===focus||list.length===1
      const fast=p.style==='swift'
      if(regroup){
        // Give ground if crowded. Hold it when the player backs away.
        const space=front?2.39:3.29
        shift(p,toward,clamp((d-space)*2.1,-.91,0)*dt)
      }else if(p.style==='mace')circle(s,p,dt,d,toward)
      else if(front){
        const reach=hunt?(p.brave?1.97:2.08)+(s.weapon==='wheel'?.38:0):2.47
        shift(p,toward,clamp((d-reach)*3.81,-1.28,fast?2.63:2.13)*dt)
      }else{
        const side=(p.stride+(focus?.stride??0))%2?1:-1
        const axis=focus?.hp?radial(s,focus):h.yaw
        const arc=axis+side*(.99+.22*sin(now*1.36+p.i)+.24*fast)
        const target=shift({...h},arc,hunt?3.09:3.67)
        shift(p,bearing(p,target),min(fast?2.32:1.86,distance(p,target)*2.73)*dt)
      }
    }
    if(s.cart?.hp)clearAxle(s.cart,p,.423)
    for(const other of list){
      if(p===other)continue
      const space=distance(p,other)
      if(space<1.225)shift(p,bearing(other,p),(1.225-space)*.58)
    }
    const touch=.87*p.scale+(s.weapon==='wheel'?(aim?.48:.81):0)
    const overlap=max(0,touch-gap(s,p))
    if(overlap){
      const a=radial(s,p)
      shift(p,a,overlap*.73);shift(h,a,-overlap*.27)
    }
    outerLimit(p,s.radius+.38,dt)
    clearFires(p,p.entering?Infinity:p.bound,p.clip==='Guard'&&!p.pair?h:null)
    const length=hypot(p.x-startX,p.z-startZ)
    if(p.clip==='Guard' && length>.0004){p.dx=(p.x-startX)/length;p.dz=(p.z-startZ)/length;p.travel+=length}
    p.speed=mix(p.speed,min(length/dt,4.76),.21)
    if(p.entering&&p.travel>(p.stepAt??.047)){
      emit('advanceStep',{i:p.i,x:p.x,z:p.z,yaw:p.yaw})
      p.stepAt=p.travel+1.202*p.scale
    }
  }
  if(s.cart?.hp){clearAxle(s.cart,h);dismount(s)}
  keepOnField(h,s.radius)
}
function impact(ctx,p,a,touch,primary){
  const {s,emit,note,hit,shock,meter}=ctx
  const weapon=a.id==='spear'?'spear':s.weapon
  const w=weapon==='spear'?arsenal.sword:arsenal[weapon],burst=a.id==='burst',finish=a.id==='finish'
  const force=touch.force??1
  // Splash falls off from the blow. The early turns of the whirlwind each
  // land part of its force, and the last sweep carries the rest.
  const weight=touch.area??(touch.wave?.761*force:touch.turning?a.form.splash.weight:primary||a.form?.gada?1:burst?.942:.73)
  let dmg=(weapon==='mace'&&gadaPower[a.id]||power[a.id])*w.damage*weight*(a.leverage??1)
  const danger=p.attack
  const armored=danger?.red&&danger.at-s.time<danger.wind-.164
  const block=p.guard>0&&touch.guard!==false&&p.clip!=='Hit'&&!a.stroke.slip&&!a.slip&&!burst&&!finish
  let deflect=block&&(!a.heavy||p.raised)&&!armored
  let broke=false
  if(p.guard>0&&(block||burst||finish)){
    const pressure=(burst?211:a.stroke.pressure)*w.break*(a.leverage??1)
    p.guard=max(0,p.guard-pressure)
    if(p.guard===0){
      // Smashing a shield spends most of the blow on the shield.
      // Its owner is open for the follow-up. A flank hit avoids it.
      if(!burst&&!finish&&weapon!=='spear')dmg*=p.raised?.18:.349
      p.broken=broke=true;deflect=false;s.stats.stuns++
      emit('shatter',{i:p.i,point:touch.point});note('Guard broken')
    }else if(deflect)dmg*=a.heavy?.394:.089
    else if(block)dmg*=.615
  }
  if(p.cart){
    p.damaged=s.time
    p.face=touch.side??-1
    dismount(s)
    dmg*=a.heavy?(touch.part==='hub'?2.21:1.72):.82
  }
  const boss=p.style==='mace'
  const duel=boss&&!finish?hitClub(ctx,p,a,touch,dmg):null
  if(duel){dmg=duel.damage;deflect=duel.block;broke=duel.broke}
  const old=p.hp
  p.hp=max(boss?1:0,p.hp-Math.round(dmg))
  if(boss&&p.hp)phaseChange(ctx,p)
  const uninterrupted=duel?.hold&&p.hp>1
  if(!boss&&deflect&&p.hp&&!danger){
    turnBlow(s,p)
  }else if(!p.cart&&!uninterrupted){
    const unstoppable=burst||finish||broke||a.slip
    // Armoured attacks have a committed final section. A parry, a rush
    // into the flank, a broken guard or a burst can still interrupt it.
    const brace=!boss&&resistance(s,p,a)
    const resist=!boss&&p.hp>1&&!unstoppable&&(armored||brace||deflect&&danger)
    p.pushYaw=touch.wave?bearing(s.wave.point,p):touch.from?bearing(touch.from,p):radial(s,p)
    p.push=(resist?.46:burst?11*force:broke?8.5:a.heavy?5.91:3.01)*w.push*(boss?.63:1)
    if(!p.hp||!resist){
      cancel(p)
      pose(s,p,p.hp?'Hit':'Fall')
      if(!boss)rocked(s,p,broke,burst,a.heavy)
      else{
        p.stun=s.time+.31
        if(p.hp===1){p.stun=s.time+2.09;p.flurry.length=0}
        else if(p.hp>1)p.stun=min(p.stun,max(s.time+.126,p.openUntil))
        p.delay=max(s.time+.138,p.openUntil)
      }
      if(!p.hp)p.deadAt=s.time
      if(listOnly(s,p))s.nextAttack=min(s.nextAttack,p.delay)
    }
  }else if(p.cart&&!p.hp){
    p.fallen=s.time;emit('wrecked',{point:touch.point});meter(26);note('Axle shattered')
  }
  if(deflect&&!broke&&p.hp&&!burst&&weapon!=='spear')rebound(s,a,p)
  a.connected=true
  if(primary)a.contact=p.i
  const kind=!p.hp?'finish':broke?'heavy':deflect?'block':burst?'solar':a.heavy?'heavy':'slash'
  hit(burst||deflect?0:!primary?3:a.slip?17:a.rushed?2:a.heavy?13:8)
  emit('contact',{i:p.i,kind,point:touch.point,offset:s.time-a.start-a.hit,damage:old-p.hp,action:a.form?.shield?'ram':a.id,weapon,
    fallen:!p.hp,primary,serial:a.serial,wave:!!touch.wave||!!touch.area,cart:!!p.cart,club:!!touch.club})
  if(primary){
    const heavy=a.heavy||broke
    const force=!p.hp||broke?1.54:heavy?1.07:deflect?.35:.644
    shock(force,!p.hp?.112:broke?.123:heavy?(s.weapon==='mace'?.107:.082):.048,a.id==='return'?-1:1)
    s.momentum=force
  }
  if(finish&&!boss){s.hp=min(100,s.hp+10);meter(8);note('Second wind')}
}
function listOnly(s,p){return s.men.every(other=>other===p||!other.hp)}
// The ground, and the men around it, take part of a full gada blow.
function quake(ctx,a,point){
  const {s,emit,shock}=ctx,{radius,weight}=a.form.splash
  a.quaked=true
  const {x,z}=point
  if(a.heavy){
    emit('quake',{point,radius,serial:a.serial})
    if(!a.connected)shock(1.02,.05)
  }
  for(const p of opponents(s)){
    if(a.touched.has(p.i)||p.cart||p.entering)continue
    const d=max(0,hypot(p.x-x,p.z-z)-.28)
    if(d>radius)continue
    a.touched.add(p.i)
    if(!a.connected)a.impact=s.time
    const u=d/radius,far=max(.001,hypot(p.x-x,p.z-z))
    const mark={x:p.x+(x-p.x)/far*.19,y:point.y+(a.heavy?.42:0),z:p.z+(z-p.z)/far*.19}
    impact(ctx,p,a,{point:point.clone?.().set(mark.x,mark.y,mark.z)??mark,area:weight*(1-.45*u),from:{x,z},guard:false,force:1-.4*u},!a.connected)
  }
}
function groundUnder({s,rig}){
  if(rig){
    const p=rig.contacts.weapon.now[0].clone()
    p.y=rig.world.soil(p.x,p.z)+.03
    return p
  }
  const {x,z,yaw}=s.hero
  return {x:x+sin(yaw)*1.45,y:.03,z:z+cos(yaw)*1.45}
}
function strike(ctx) {
  const {s,emit,complete,rig}=ctx
  const a=s.action
  if(!a?.stroke || a.closed)return
  const dt=(s.time-a.start-a.hit)*a.stroke.speed
  const burst=a.id==='burst',finish=a.id==='finish',w=arsenal[s.weapon]
  const early=rig?lead(s.weapon,burst):0
  const late=!rig&&!burst?0:s.weapon==='mace'?.137:burst?.174:.114
  if(a.pair&&s.time<a.pair.swap){checkBind(ctx,a);return}
  // The head passes everyone on each turn of the whirlwind. Give every
  // turn its own set of targets, split half way between two passes.
  const age=s.time-a.start,passes=a.form?.passes??[]
  const turning=passes.length>0&&dt < -early
  if(turning){
    if(age<gadaAge(a,passes[0])-.15)return
    const turn=passes.filter(t=>age>gadaAge(a,t)+.3).length
    if(turn!==(a.turn??0)){a.turn=turn;a.touched=new Set()}
  }else if(passes.length&&!a.last){a.last=true;a.touched=new Set()}
  else if(dt < -early)return
  const arc=burst?PI:(a.id==='thrust'?.64:a.heavy?1.45:1.31)*w.arc
  const range=burst&&!rig?a.reach+.469:2.38+w.reach+(a.heavy?.21:0)
  const targets=opponents(s).sort((x,y)=>(y===a.target)-(x===a.target))
  for(const p of targets){
    if(a.touched.has(p.i)||gap(s,p)>range+(p.cart?.873:0)||facing(s,p)>arc||finish&&p!==a.target)continue
    const touch=rig?rig.contacts.strike(s,p):{}
    if(!touch)continue
    if(turning)touch.turning=true
    const first=!a.connected
    a.touched.add(p.i)
    if(first){
      a.landed=true;a.impact=s.time
      if(a.pair)a.pair.blow=touch.point
      if(!a.stroke.endChain)s.previous={id:a.form?.shield?'ram':a.id,until:s.time+.68}
    }
    impact(ctx,p,a,touch,first)
    if(burst&&first&&!turning)radiate(ctx,a,touch)
    if(first&&a.form?.splash?.radius&&touch.point&&!a.quaked)quake(ctx,a,touch.point)
    if(a.closed)break
  }
  if(burst&&!turning)radiate(ctx,a)
  if(a.form?.ground&&!a.quaked&&age>=gadaAge(a,a.form.ground))quake(ctx,a,groundUnder(ctx))
  if(!s.relief.length&&!opponents(s).length){
    a.closed=true
    complete(finish?1.92:1.568)
  }else if(!turning&&(dt>=late || finish&&a.connected)){
    a.closed=a.landed=true
    if(!burst&&!a.connected)emit('miss',{weapon:s.weapon,action:a.id})
  }
}
// A late dodge or another input cannot erase an outward-moving wave.
// Its first pass shares the weapon's hit set, so a target never pays twice.
function pressureWave(ctx){
  const {s}=ctx
  if(s.clearAt&&s.action?.id==='burst')radiate(ctx,s.action)
  const wave=expand(s)
  if(!wave)return
  const {a}=wave
  if(!s.clearAt){
    for(const p of opponents(s)){
      if(a.touched.has(p.i))continue
      const touch=edgeHit(ctx,wave,p)
      if(!touch)continue
      a.touched.add(p.i)
      if(!a.connected)a.impact=s.time
      impact(ctx,p,a,touch,!a.connected)
    }
    if(!s.relief.length&&!opponents(s).length)ctx.complete(1.568)
  }
  if(wave.fraction>=1){
    if(!a.connected)ctx.emit('miss',{weapon:s.weapon,action:a.id})
    s.wave=null
  }
}
function trample(ctx,event,p,across){
  const {s,emit,meter,note,shock}=ctx
  const damage=min(p.hp,168)
  p.hp-=damage;p.push=12.74
  p.pushYaw=event.yaw+(across<0?-1:1)*.873
  cancel(p)
  pose(s,p,p.hp?'Hit':'Fall')
  p.stun=s.time+1.09;p.delay=p.stun+.15
  if(!p.hp)p.deadAt=s.time
  if(p.guard){
    p.guard=0;p.broken=true
    emit('shatter',{i:p.i})
  }
  emit('trampled',{i:p.i,damage,yaw:event.yaw})
  meter(21)
  note('Trampled',.68)
  shock(.72,.048,across<0?-1:1)
  if(!s.relief.length&&!opponents(s).length)ctx.complete(1.79)
}
function resolve(ctx,event,p,touch) {
  const {s,emit,rules,meter,note,spend,shock,hurt}=ctx
  const {red,kind}=event
  const a=s.action
  const bull=kind==='elephant',ranged=kind==='bolt'||kind==='rain'
  const out=p?!touch||gap(s,p)>event.reach||abs(wrap(bearing(p,s.hero)-event.yaw))>(kind==='sweep'?1.85:1.08):outOfReach(event,s.hero)
  if(p){
    p.attack=null; p.recover=s.time+event.recovery
    p.delay=p.recover+.05
    if(p.style==='mace')returnStroke(s,p,event)
  }else{
    event.done=true
    emit('fieldHit',{kind,x:event.x,z:event.z,yaw:event.yaw})
  }
  const dodged=a?.id==='dodge'&&s.time-a.start<.436
  if(dodged || out){
    event.outcome=out?'wide':'evade'
    if(dodged){
      s.exertion=null;s.stamina=min(100,s.stamina+10)
      s.stats.dodges++; s.counter=s.time+.71; s.counterType='dodge';meter(13)
      if(s.time-a.start<.18){s.stats.perfect++;meter(9);note('Perfect evade',.54);shock(.45,.045)}
    }
    emit('evaded');return
  }
  if(a?.id==='burst'||a?.id==='finish'||s.immune>s.time){
    event.outcome='immune'
    if(a?.id==='burst'&&touch?.point)emit('sunGuard',{i:event.from,point:touch.point})
    return
  }
  const braced=a?.id==='guard'
  const catches=s.weapon==='wheel'&&ranged
  const perfect=s.time-s.guardTime<=rules().window
  const cost=perfect?0:(p?.style==='mace'?19:13)*arsenal[s.weapon].guard
  // A lifted shield, rim or shaft must actually intercept a melee
  // swing. A body hit during a late raise cannot count as a parry.
  const intercepted=!p||touch?.guard!==false
  if(braced&&intercepted&&(!red||catches)&&s.stamina>=cost){
    if(p?.weapon==='sword')p.rebuff=s.time
    event.outcome=catches?'caught':perfect?'parry':'blocked'
    if(catches){
      s.stored=min(3,s.stored+1)
      note('Volley blocked  ·  '+s.stored+' / 3',.86);meter(12)
    }
    if(perfect){
      s.exertion=null;s.stats.parries++
      s.counter=s.time+.835;s.counterType='parry';s.lastPerfect=s.time
      if(p){
        if(p.style==='mace')parryClub(ctx,p)
        else{
          breakLine(p);pose(s,p,'Hit');p.pushYaw=radial(s,p);p.push=2.31
          p.stun=s.time+.99;p.delay=p.stun+.22;p.openUntil=p.delay
        }
        if(!s.locked){s.foe=p;s.targetUntil=s.time+.73}
      }
      meter(26);s.stamina=min(100,s.stamina+19)
      if(!catches)note('Deflected',.54)
      s.immune=s.time+.24
      shock(1.12,.097,-1)
    }else{
      spend(cost)
      a.contactYaw=s.hero.yaw
      shock(.48,.042,-1)
    }
    a.received=s.time;a.deflected=perfect
    if(perfect&&a.lift!=null)a.span=s.time-a.start+.425
    a.blade=!!touch?.blades
    s.defensive=s.time
    emit(perfect?'parry':'blocked',{i:event.from,catches,blades:a.blade,lever:touch?.arm,gap:touch?.gap,point:touch?.point,error:touch?.error,offset:s.time-event.at})
  }else{
    if(braced&&!red){
      if(!intercepted)note('Late guard',.51)
      else if(s.stamina<cost)note('Guard broken')
    }
    event.outcome='hit'
    if(hurt(event.dmg,kind,false,touch?.point)&&bull&&s.action){
      const across=coordinate(event,s.hero).across
      const side=abs(across)<.47?event.side:Math.sign(across)
      s.action.knock=event.yaw+side*1.197
    }
  }
}
function threats(ctx){
  const {s,rig}=ctx
  sweepField(ctx,settleThreat,trample)
  if(s.mode!=='play'||s.clearAt)return
  let nearest
  function watch(event){
    if(!event.done&&(!nearest||event.at<nearest.at))nearest=event
  }
  for(const event of s.hazards)watch(event)
  for(const p of s.men){
    const e=p.attack
    if(!p.hp||!e)continue
    const left=e.at-s.time,spear=p.weapon==='spear'
    if(left<=(rig&&!spear?.094:0)){
      const touch=rig?rig.contacts.defend(s,p):{}
      // A cut can meet a guard before it reaches the torso. A whiff
      // spends the rest of its arc without seeking a hit.
      if(touch||left<=(rig&&!spear?-.091:0))settleThreat(ctx,e,p,touch)
    }
    if(s.mode!=='play')return
    if(p.attack===e)watch(e)
  }
  s.danger=nearest??null
}
export function fightStep(ctx,dt) {
  const {s}=ctx
  if(s.stand){
    endure(ctx,dt)
    if(s.stand.ending){finalApproach(s,dt);return}
  }
  if(s.clearAt&&s.scene.final)return
  s.radius=max(s.scene.radius,s.radius-dt*.872)
  if(!s.clearAt){refill(ctx);lock(ctx)}
  const p=s.foe
  s.canFinish=s.action?.id!=='finish'&&canExecute(s,p)
  moveHero(ctx,dt)
  tactics(ctx,dt)
  ctx.rig?.sample(s)
  if(!s.clearAt&&(s.action?.id==='spear'||s.spears.some(p=>p.flight&&!p.flight.landed))){
    flySpears(ctx,opponents(s),impact)
    if(!s.relief.length&&!opponents(s).length)ctx.complete(1.57)
  }
  if(!s.clearAt)strike(ctx)
  pressureWave(ctx)
  if(!s.clearAt)threats(ctx)
  if(s.scene.wardOnly){
    // Turn the wheel toward the shooting flank. Only a real interception
    // advances the stand. Stepping clear buys time but does not count.
    if(s.stored===3)ctx.complete(.82)
    else if(s.danger)s.cameraYaw=approach(s.cameraYaw,radial(s,stations(s)[s.danger.shooter]),dt*2.3)
  }else if(!s.clearAt&&!s.action?.groupSweep){
    // A single Solar Arc can hand the lock to several soldiers. Keep
    // the viewing axis through the sweep, then follow the surviving foe.
    const yaw=radial(s,s.foe)
    s.cameraYaw=approach(s.cameraYaw,yaw,dt*(s.locked||s.targetUntil>s.time?5.24:3.52))
  }
}
