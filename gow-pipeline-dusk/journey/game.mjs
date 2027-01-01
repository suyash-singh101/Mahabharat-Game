import {scenes, sceneById, settings, checkpointId} from './story.mjs'
import {clamp, mix, smooth, decay} from './math.mjs'
import {beginRide, rideStep, road} from './ride.mjs'
import {beginFight, fightStep} from './fight.mjs'
import {blocking} from './blocking.mjs'
import {closeQuarters,contestStep} from './clinch.mjs'
import {lastEffort} from './duelist.mjs'
import {challengeRate} from './royal.mjs'

export const tick = 1 / 120
const {min, max} = Math
export const actions = ['light', 'heavy', 'guard', 'dodge', 'burst', 'finish', 'spear']
const valid = key => actions.includes(key) || ['forward','back','left','right','target','lock','walk','run'].includes(key)

function fresh() {
  return {
    film:null, mode:'title', state:'ready', time:0, elapsed:0, age:0, flow:0, freeze:0, rate:1, over:0,
    hero:{x:0, z:0, yaw:Math.PI, travel:0, vx:0, vz:0, walk:null}, cameraYaw:Math.PI,
    hp:100, stamina:100, charge:0, chain:0, recent:-100, spender:-20, immune:0,
    serial:0, action:null, foe:null, men:[], targetUntil:0, rider:null, riders:[], hazards:[], spears:[],
    meters:0, lane:0, speed:12.3, lean:0, mounted:true, bow:0, prompt:null, taken:{},
    message:null, line:null, stagger:0, danger:null, cleared:0, memory:null, impact:null, hurtAt:-20,
    stats:{hits:0, best:0, shots:0, parries:0, perfect:0, dodges:0, stuns:0, bursts:0, beats:0, retries:0},
  }
}

// Input lifetimes, stamina and decisions live on the combat clock. Presentation
// has a second clock so the camera, debris and sound move through an impact.
export function campaign(options={},s={}) {
  const pressed = new Set()
  let cutId=0, events=[], pending=null, carry=0, saved=null, axeX=0, axeY=0, checkpointAge=0
  const emit = (type, data={}) => events.push({type, at:s.elapsed, time:s.time, id:s.id, ...data})
  const note = (text, length=.94) => {s.message={text, until:s.time+length}}
  const meter = n => {s.charge=clamp(s.charge+n,0,100)}
  const rules = () => settings[options.difficulty] || settings.warrior
  function shock(power, length, side=1) {
    if(!s.impact || power>=s.impact.power || s.elapsed-s.impact.at>.042)
      s.impact={at:s.elapsed, power, side}
    s.freeze=max(length,s.freeze)
  }
  function spend(cost,advice='Catch your breath') {
    if(s.stamina+.001<cost){
      if(!s.message)note(advice,.76)
      return false
    }
    s.stamina=max(0,s.stamina-cost)
    s.spender=s.time
    return true
  }
  function hit(charge=12) {
    s.chain++
    s.stats.hits++
    s.stats.best=max(s.stats.best,s.chain)
    s.recent=s.time
    meter(charge)
  }
  function hurt(damage, source, guaranteed=false, point=null) {
    if(s.clearAt || s.mode!=='play' || (!guaranteed && s.immune>s.time))return false
    const before=s.hp
    // Once the gada is moving, a light blow cannot stop it while he has the
    // breath to follow through. He still pays for it, and unblockable or guaranteed hits break the swing as before.
    const a=s.action
    const poise=!!a?.form?.gada&&!a.closed&&!guaranteed&&damage<20&&s.stamina>30&&s.time-a.start>a.hit*.35
    s.hp=max(0, s.hp-Math.round(damage*rules().hurt*(poise?.75:1)))
    if(!poise)s.chain=0
    s.immune=s.time+.52; s.hurtAt=s.time
    if(!poise && !s.mounted && s.scene.kind==='fight'){
      s.action={id:'hurt',start:s.time,span:.34,clip:'0056',serial:++s.serial}
      s.previous=null
    }
    if(poise&&s.hp)shock(.42,.03,-1)
    else shock(1.07,.066,-1)
    emit('hurt',{source,damage:before-s.hp,point})
    if(!s.hp){
      if(s.stand){lastEffort(ctx);return true}
      s.mode='loss'; s.state='lost'; s.over=0; s.action=null; s.danger=null
      clearInput(); emit('loss')
    }
    return true
  }
  function complete(delay=1.12) {
    if(s.clearAt || s.mode!=='play')return
    s.clearAt=s.time+delay
    s.cleared=s.time
    s.danger=null
    s.hazards=s.hazards.filter(e=>e.kind==='elephant').map(e=>({...e,done:true}))
    s.immune=s.clearAt+.25
    pending=null
    emit('cleared')
  }
  function clearInput(){
    pressed.clear(); pending=null; axeX=axeY=0
  }
  function target(index, duration=3.5) {
    if(s.scene.kind==='ride'){
      const r=s.riders[index]
      if(r?.hp>0&&r.active){
        s.rider=r; s.targetUntil=s.time+duration
        const a=s.action
        if(a?.hit&&!a.unlatched&&a.start+a.hit-s.time>.104)a.target=r
      }
    } else if(s.scene.kind==='fight'){
      const p=s.cart?.i===index?s.cart:s.men.find(o=>o.i===index)
      if(!p?.hp)return
      if(p!==s.foe)s.canFinish=false
      s.foe=p; s.targetUntil=s.time+duration
    }
  }
  function cycle(side=1) {
    if(s.mode!=='play'||s.clearAt||s.challenge||s.scene.kind==='scene')return
    const active=s.mounted?s.riders.filter(o=>o.hp&&o.active):[...s.men,s.cart].filter(o=>o?.hp)
    if(!active.length)return
    const which=active.indexOf(s.mounted?s.rider:s.foe)
    target(active[which<0?0:(which+side+active.length)%active.length].i)
  }
  function press(key, down=true, cancelled=false) {
    if(!down){
      const p=s.prompt
      if(pressed.delete(key)&&!cancelled&&s.mode==='play'&&p?.release&&p.armed&&key===p.key)resolveBeat(true)
      return
    }
    if(s.mode!=='play' || pressed.has(key) || !valid(key))return
    pressed.add(key)
    if(s.prompt){
      if(s.prompt.key===key && !s.prompt.hold)resolveBeat(true)
      return
    }
    if(s.challenge){
      const q=s.challenge
      if(key==='guard'&&q.guardAt>s.time&&q.guardAt-s.time<.145)s.early=key
      return
    }
    if(s.scene.kind==='scene'){
      // A tap just ahead of the prompt is accepted. A held attack from
      // the preceding encounter cannot complete an entire cinematic.
      const next=s.scene.beats?.find(b=>b.at>s.age)
      if(next?.key===key && next.at-s.age<.145)s.early=key
      return
    }
    if(s.clearAt)return
    if(key==='spear'&&!s.spears.length)return
    if(s.mounted&&['heavy','burst','finish'].includes(key))return
    if(s.scene.wardOnly&&!['guard','dodge'].includes(key))return
    if(key==='target'){cycle();return}
    if(key==='lock'){
      if((s.mounted?s.rider:s.foe)?.hp){
        s.locked=!s.locked
        s.targetUntil=s.locked?0:s.time
        note(s.locked?'Target locked':'Auto target',.63)
      }
      return
    }
    if(!actions.includes(key)||key==='finish'&&s.action?.id==='finish')return
    if(key==='burst' && s.charge<100){note('Build the sun with strikes and deflections');return}
    const defence=key==='guard'||key==='dodge'
    if(!defence && pending?.defence)return
    const a=s.action
    let until=s.time+.155
    if(a?.id==='guard'&&s.mounted&&!defence)until=max(until,a.start+a.link+.035)
    if(a && !defence){
      const link=a.link??a.span
      if(s.time-a.start>=(a.form?a.run+.155:max(.06,(a.hit??link)-.17)))until=max(until,a.start+link+.03)
    }
    pending={key,at:s.time,until,defence}
  }
  function axes() {
    const x=clamp(axeX+Number(pressed.has('right'))-Number(pressed.has('left')),-1,1)
    const y=clamp(axeY+Number(pressed.has('forward'))-Number(pressed.has('back')),-1,1)
    const length=max(1,Math.hypot(x,y))
    return [x/length,y/length]
  }
  const ctx={s,emit,note,meter,spend,hit,hurt,shock,complete,pressed,axes,rules,openBeat,advanceBeat,
    get pending(){return pending}, consume(){const p=pending; pending=null; return p}}

  function snapshot() {
    const {id,time,meters,charge,lane,stats,hp,hero,elapsed,weapon,advantage}=s
    return {version:1,id,time,meters,lane,charge,stats:{...stats},hp,
      hero:{x:hero.x,z:hero.z,yaw:hero.yaw},elapsed,weapon,heading:s.cameraYaw,stored:s.stored??0,advantage:!!advantage}
  }
  function enter(id, resume=false, hold=false) {
    const scene=sceneById[id]
    s.scene=scene; s.id=id; s.ring=scene.ring; s.weapon=scene.weapon
    s.mounted=s.weapon==='bow'; s.state=scene.kind==='scene'?'movie':'fighting'
    s.age=scene.startAt??0; s.clearAt=0; s.cleared=0; s.action=null; s.previous=null
    s.foe=null; s.rider=null; s.hazards=[]; s.danger=null; s.targetUntil=0; s.locked=false
    const missed=Object.values(s.taken).some(q=>!q.good)
    s.prompt=null; s.early=null; s.taken={}; s.line=null; s.message=null; s.stamina=100
    s.counter=0; s.hurtAt=-20; s.immune=0; s.stagger=0; s.guardTime=-5; s.freeze=0
    s.startPose={...s.hero}
    s.blocking=null;s.clinch=null;s.challenge=null;s.wave=null;s.contested=false;s.incoming=null;s.relief=[];s.stand=null
    s.exertion=null;s.lastDraw=1
    s.entryLane=s.lane
    s.entryRoad=s.meters
    s.cameraTurn=0; s.cart=null; s.lastLane=s.lane; s.shots=[]; s.spears=[]
    pending=null
    if(!resume && scene.kind!=='scene' && !scene.final && !missed){
      const relief=scene.ring<=4||options.difficulty==='story'?1:scene.ring===5?.691:scene.ring===6?.49:.298
      s.hp=clamp(s.hp+Math.round(rules().heal*relief),rules().floor,100)
    }
    if(scene.kind==='ride')beginRide(ctx)
    if(scene.kind==='fight')beginFight(ctx)
    if(scene.kind==='scene'){
      s.sceneCues=0; s.beatIndex=0
      if(id!=='fall')s.men=[]
      if(id!=='boarding')s.riders=[]
      if(id==='wreck')s.advantage=false
      blocking(s)
    }
    s.lineIndex=0
    if(!hold)emit('scene',{resume})
    if(scene.checkpoint){
      checkpointAge=s.elapsed
      saved=snapshot()
      emit('save',{save:saved})
    }
  }
  function resetState(){
    for(const key of Object.keys(s))delete s[key]
    Object.assign(s,fresh())
  }
  function start(save=null,preview=null,opening=false) {
    clearInput(); carry=0; events=[]; saved=null
    resetState(); s.mode='play';checkpointAge=0
    if(save)save={...save,id:checkpointId(save.id)}
    const validSave=save?.version===1 && sceneById[save.id]?.checkpoint &&
      [save.time,save.elapsed,save.meters,save.hp,save.charge,save.lane,save.hero?.x,save.hero?.z,save.hero?.yaw].every(Number.isFinite)
    if(validSave){
      for(const key of ['time','elapsed','meters','lane','charge','advantage'])s[key]=save[key]
      Object.assign(s.hero,save.hero)
      s.cameraYaw=Number.isFinite(save.heading)?save.heading:s.hero.yaw
      s.stored=Number.isInteger(save.stored)?clamp(save.stored,0,3):0
      s.stats={...s.stats,...save.stats}
      s.hp=clamp(save.hp,1,100)
    }
    if(preview&&options.study&&sceneById[preview]){
      if(!validSave)s.meters=preview==='charge'?0:378
      enter(preview,!!validSave)
    }else if(opening&&!validSave)handoff('opening','charge')
    else enter(validSave?save.id:'charge',!!validSave)
    emit('start')
  }
  function retry(){
    if(!saved)return
    const count=s.stats.retries+1
    start({...saved, stats:{...saved.stats,retries:count}, hp:max(90,saved.hp)})
  }
  function end(){
    s.mode='end'; s.state='fallen'; s.over=0; clearInput(); emit('end')
  }
  // Save at the start of the next playable moment before giving control to
  // the film. No animation time, combat clock or input crosses the cut.
  function handoff(sequence,next){
    const [id,...rest]=Array.isArray(sequence)?sequence:[sequence]
    const from=id==='opening'?null:s.id
    clearInput()
    if(next)enter(next,false,true)
    playFilm(id,from,next,rest)
  }
  function playFilm(id,from,next,rest){
    s.mode='film';s.freeze=0; s.impact=null; s.rate=1
    s.film=Object.freeze({id,from,next,rest,token:++cutId})
    emit('film',{film:s.film})
    if(!options.interludes)finishFilm(cutId,true)
  }
  function finishFilm(token,skipped=false){
    const film=s.film
    if(s.mode!=='film'||film?.token!==token)return false
    clearInput()
    s.mode='play';s.film=null
    emit('return',{film,skipped})
    if(film.rest.length){
      const [id,...rest]=film.rest
      playFilm(id,film.from,film.next,rest)
    }else if(!film.next)end()
    else{
      if(film.id==='opening'&&!skipped)s.prologue=true
      emit('scene',{resume:false})
    }
    return true
  }
  function advanceScene(){
    const next=scenes[s.scene.index+1]
    if(s.scene.exit)handoff(s.scene.exit,next?.id??null)
    else if(next)enter(next.id)
    else end()
  }
  function resolveBeat(good) {
    const b=s.prompt
    if(!b)return
    const power=clamp(1-b.left/b.limit)
    const delay=(good?b.contactAt?b.contactAt-s.age:b.contact:b.missAt?b.missAt-s.age:b.miss)??0
    s.taken[b.effect]={good,age:s.age,at:s.elapsed,power,contact:s.age+delay,wait:b.wait,harmless:b.harmless}
    s.prompt=null
    s.beatIndex++
    if(good){
      if(!b.wait){s.stats.beats++;meter(12)}
      if(b.effect==='leap')s.advantage=true
    }
    emit('beat',{effect:b.effect,good})
    if(b.effect==='lift')s.weapon='wheel'
    if(b.effect==='take')s.weapon='mace'
  }
  function openBeat(b){
    const limit=b.duration*rules().timing
    s.prompt={...b,limit,left:limit,holdTime:0}
    emit('prompt',{key:b.key})
    if(b.key===s.early&&!b.hold)resolveBeat(true)
    s.early=null
  }
  function advanceBeat(){
    const p=s.prompt
    if(!p)return
    p.left=max(0,p.left-tick)
    const held=pressed.has(p.key)||options.assist&&(p.release||p.wait)&&p.limit-p.left>.168
    if(p.wait){
      // There is no lethal deadline for taking a fallen weapon. Let it
      // sink under its weight, and allow the next pull to catch it.
      p.fall=held?0:min(1.92,(p.fall??0)+tick*9.77)
      p.holdTime=clamp(p.holdTime+tick*(held?1:-p.fall),0,p.hold)
      if(!p.taut&&p.holdTime>=p.hold*.214){
        p.taut=true
        emit('haul',{effect:p.effect})
      }
      if(p.taut&&p.holdTime===0){
        p.taut=false
        emit('settle',{effect:p.effect})
      }
      if(p.holdTime>=p.hold)resolveBeat(true)
      return
    }
    if(p.hold)p.holdTime=clamp(p.holdTime+(held?tick:-tick*1.7),0,p.hold)
    if(p.release){
      if(!p.armed&&p.holdTime>=p.hold)emit('drawn')
      p.armed=p.holdTime>=p.hold
    }
    if(options.assist&&p.left<p.limit*.53||p.hold&&!p.release&&p.holdTime>=p.hold)resolveBeat(true)
    else if(p.left<=0)resolveBeat(false)
  }
  function movieStep(dt) {
    s.autoQte=!!options.assist
    const {scene,age}=s
    const b=scene.beats?.[s.beatIndex]
    if(b&&!s.prompt&&age>=b.at)openBeat(b)
    advanceBeat()
    if(s.clinch){contestStep(ctx);return}
    blocking(s)
    // Register the input immediately. Damage, the camera impulse and the
    // impact sound belong to the frame the point or boot actually arrives.
    for(const [effect,value] of Object.entries(s.taken)){
      if(value.landed || value.contact>age)continue
      value.landed=true
      if(value.good){
        if(effect!=='swerve'&&effect!=='leap')shock(value.wait?.62:1.23,value.wait?.046:.085)
      }else if(!value.harmless)hurt(15,effect,true)
      emit('beatContact',{effect,good:value.good})
      if(s.mode==='loss')return
    }
    while(scene.cues?.[s.sceneCues]?.[0]<=age){
      const [at,sound]=scene.cues[s.sceneCues++]
      emit('cue',{sound})
      if(['snap','crash','shieldBreak','steelBreak','wheelBreak','mutual','lastBlow','collision','gate'].includes(sound))
        shock(sound==='lastBlow'?1.7:1.24,.117)
      if(sound==='ground'&&s.id==='wreck'&&s.advantage)shock(1.17,.095)
      if(sound==='snap')s.weapon='none'
      if(sound==='land')s.weapon='sword'
      if(sound==='steelBreak')s.weapon='shield'
      if(sound==='shieldBreak'||sound==='wheelBreak')s.weapon='none'
    }
    if(s.id==='fall'&&age>=.394)s.weapon='none'
    if(s.mounted){
      s.lane=mix(s.entryLane,0,smooth(age,0,1.6))
      const turn=s.taken.swerve
      if(turn){
        const u=age-turn.age
        const pull=turn.good?-2.37:s.id==='bull'?-1.594*smooth(u,.375,.989):.641
        s.lane+=Math.sin(Math.PI*clamp(u/2.04))*pull
      }
      const struggle=s.taken.throw
      if(struggle&&!struggle.good){
        const heave=age-struggle.age
        s.lane-=1.467*smooth(heave,.98,1.588)*(1-smooth(heave,1.685,3.296))
      }
      s.lean+=((s.lane-s.lastLane||0)/max(.001,dt)*.24-s.lean)*decay(dt,9)
      s.lastLane=s.lane
      s.speed=s.id==='wreck'?13*(1-smooth(age,6,8.72)):12.3
      s.meters+=dt*s.speed
      s.flow+=dt
    }
    if(age>=scene.duration&&!s.prompt)advanceScene()
  }
  function step(){
    if(s.mode==='film')return
    if(s.mode==='title'){s.elapsed+=tick; return}
    s.elapsed+=tick
    if(s.freeze>0){s.freeze=max(0,s.freeze-tick);return}
    if(s.mode!=='play'){s.over+=tick;return}
    const {scene}=s
    const focus=scene.kind==='ride'&&axes()[1]<-.5&&s.stamina>1&&!s.exhausted
    const split=scene.kind==='ride'&&s.bowBlock?.perfect?s.time-s.bowBlock.t:1
    const counter=split<.219?mix(.375,1,smooth(split,.064,.219)):1
    // The enemies wait for the recovery. The field, cloth, breathing
    // and loose debris continue on the same clock, including on retries.
    const holding=s.prompt?.wait
    const slow=s.challenge?challengeRate(s):holding?.387:s.prompt?.112:min(counter,focus?.52:1)
    s.rate=slow
    const dt=tick*slow
    s.time+=dt
    if(!holding)s.age+=dt
    if(pending && s.time>pending.until)pending=null
    if(s.time-s.recent>2.65)s.chain=0
    if(!s.stand?.ending&&s.time-s.spender>.58)s.stamina=min(s.stand?84-39*s.stand.wear:100,s.stamina+dt*24)
    if(s.line && s.time>s.line.until)s.line=null
    if(s.message && s.time>s.message.until)s.message=null
    const line=scene.lines?.[s.lineIndex]
    if(line && line.at<=s.age&&!s.prologue){
      s.lineIndex++
      s.line={...line,until:s.time+line.duration}
      emit('line',{line})
    }
    if(scene.kind==='scene')movieStep(dt)
    else {
      if(scene.kind==='ride')rideStep(ctx,dt)
      else if(!closeQuarters(ctx))fightStep(ctx,dt)
      if(s.clearAt && s.time>=s.clearAt)advanceScene()
    }
  }
  function advance(delta,viewYaw) {
    // The rendered view can sit well off the combat focus (s.cameraYaw).
    ctx.viewYaw=viewYaw
    if(s.mode!=='film')carry+=delta
    while(carry>=tick-1e-10){
      carry-=tick
      step()
      if(s.mode==='film'){carry=0;break}
    }
    const out=events
    events=[]
    return out
  }
  function title(){
    resetState()
    Object.assign(s,{id:'title',ring:1,weapon:'bow',scene:{kind:'title'}})
    Object.assign(s.hero,road(0))
    clearInput(); events=[]; carry=0
  }
  title()
  return {s,options,press,clearInput,axes,target,cycle,start,retry,advance,title,finishFilm,
    connect(rig){ctx.rig=rig},
    stick(x,y){axeX=x;axeY=y},
    get checkpoint(){return saved}, get sinceCheckpoint(){return s.elapsed-checkpointAge}}
}
