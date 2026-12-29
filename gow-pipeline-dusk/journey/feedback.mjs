// Pick one physical accent per rendered frame. An impact on several
// shields is one stroke. A light bow pulse should never cut off a slam.
const impulses={
  parry:[5,91,.43,.99],blocked:[4,88,.41,.53],sunGuard:[5,103,.57,.98],
  hurt:[8,192,.88,.58],lockHurt:[8,184,.91,.51],lockImpact:[7,122,.74,.84],
  lockHit:[9,166,.98,.77],prise:[6,93,.68,.6],shatter:[7,124,.7,.95],
  crumple:[8,136,.86,.63],wrecked:[8,181,.99,.67],releaseSun:[8,217,.96,.7],
  evaded:[2,55,.09,.32],drawn:[3,49,.07,.48],
  haul:[2,68,.19,.125],settle:[3,84,.41,.13],
}
const blows={
  sword:[4,71,.32,.71],wheel:[4,111,.63,.41],mace:[5,133,.77,.33],
  finish:[9,170,.97,.83],block:[4,82,.33,.64],heavy:[6,119,.74,.86],
  arrow:[1,42,.05,.22],perfect:[3,74,.21,.61],arrowHit:[2,51,.19,.31],
  bowBreak:[7,135,.6,.94],collision:[6,112,.74,.44],bind:[5,88,.35,.88],
  lift:[4,131,.49,.16],kick:[7,121,.82,.64],land:[6,96,.72,.39],
}
function accent(e){
  if(e.type==='contact'){
    if(e.fallen)return blows.finish
    if(e.kind==='block')return blows.block
    if(e.kind==='heavy')return e.weapon==='mace'?impulses.crumple:blows.heavy
    return blows[e.weapon]
  }
  if(e.type==='loose')return e.charged||e.broadhead?blows.perfect:blows.arrow
  if(e.type==='pierced')return e.broadhead?blows.finish:e.blocked?blows.block:blows.arrowHit
  if(e.type==='beatContact'&&e.good){
    if(e.effect==='bind'||e.effect==='brace'||e.effect==='cover')return blows.bind
    if(e.effect==='throw')return blows.kick
    if(e.effect==='take'||e.effect==='lift')return blows.lift
    if(e.effect==='pennant'||e.effect==='mahout')return blows.perfect
  }
  if(e.type==='cue'){
    if(e.sound==='snap'||e.sound==='steelBreak'||e.sound==='shieldBreak'||e.sound==='wheelBreak')return blows.bowBreak
    if(e.sound==='crash'||e.sound==='lastBlow'||e.sound==='mutual')return blows.finish
    if(e.sound==='collision')return blows.collision
    if(e.sound==='ground')return blows.land
  }
  return impulses[e.type]
}

export function feedback(){
  let motor=null,priority=0,until=-1,then=-1,next=0
  function clear(){
    if(motor){
      try{motor.reset?.()?.catch?.(()=>{})}catch{}
    }
    priority=0;until=then=-1;next=0;motor=null
  }
  function update(pad,s,events){
    const h=pad?.vibrationActuator
    if(!h?.playEffect||s.mode!=='play'){
      if(motor)clear()
      return
    }
    const now=s.elapsed
    if(now<then)clear()
    then=now
    let pulse=null
    for(const e of events){
      const candidate=accent(e)
      if(candidate&&(!pulse||pulse[0]<candidate[0]))pulse=candidate
    }
    const p=s.prompt
    if(!pulse&&p?.holdTime>0&&now>=next){
      const strain=p.holdTime/p.hold
      pulse=[1,57,.063+.179*strain,.072]
      next=now+.148
    }
    if(!pulse||now<until&&priority>pulse[0])return
    const [rank,duration,strongMagnitude,weakMagnitude]=pulse
    motor=h;priority=rank;until=now+duration*.001
    try{
      h.playEffect('dual-rumble',{startDelay:0,duration,strongMagnitude,weakMagnitude})?.catch?.(()=>{})
    }catch{} // Unsupported devices still have all the visual and audio cues.
  }
  return {update,clear}
}
