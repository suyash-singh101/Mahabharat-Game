// Each move has a separate contact, link window and exit. The name identifies
// the motion, while finishers share the same timing rules as other cuts.
function move(label, motion, hit, link, end, damage, pressure, cost, extra = {}) {
  return {label, motion, hit, link, end, damage, pressure, cost, ...extra}
}

export const strokes = {
  cut:      move('Opening cut', 'slash', .215, .335, .56, 11, 14, 0),
  return:   move('Return cut', 'return', .19, .31, .57, 14, 18, 0),
  thrust:   move('Lotus thrust', 'thrust', .215, .58, .58, 24, 10, 0, {endChain:true}),
  low:      move('Low feint', 'low', .23, .57, .57, 28, 15, 0, {endChain:true, slip:true}),
  ram:      move('Shield ram', 'ram', .255, .64, .64, 21, 62, 16, {heavy:true, endChain:true}),
  rise:     move('Rising edge', 'rise', .285, .425, .66, 24, 33, 14, {heavy:true}),
  pursue:   move('Pursuit', 'thrust', .195, .55, .55, 30, 20, 0, {endChain:true, slip:true}),
  crush:    move('Earth splitter', 'chop', .38, .85, .85, 44, 47, 19, {heavy:true, endChain:true}),
  cleave:   move('Cleave', 'heavy', .405, .585, .82, 26, 36, 18, {heavy:true}),
  riposte:  move('Swift reply', 'slash', .165, .305, .53, 22, 21, 0, {slip:true}),
  punish:   move('Spear breaker', 'rise', .265, .415, .65, 35, 46, 12, {heavy:true, slip:true}),
  flank:    move('Flank cut', 'low', .23, .37, .60, 30, 26, 12, {heavy:true, slip:true}),
  dash:     move('Closing cut', 'return', .18, .30, .56, 18, 16, 0, {slip:true}),
  burst:    move('Solar arc', 'arc', .34, .77, .77, 44, 68, 0, {heavy:true, slip:true, endChain:true}),
  finish:   move('Last stroke', 'finish', .49, 1.22, 1.22, 999, 100, 0, {heavy:true, slip:true, endChain:true}),
}

// Cost is per committed swing, independent of input repeat and frame
// rate. Leave room for the opening combination. A counter, a reset of
// the feet after the link, or spending the Sun starts a fresh exchange.
export function attackEffort(s,id,opening){
  const m=strokes[id]
  if(opening||id==='burst'||id==='finish')return {cost:0,depth:0}
  const previous=s.exertion
  const depth=previous&&s.time<previous.reset?Math.min(6,previous.depth+1):1
  return {cost:(m.cost||8)+[0,0,0,4,14,21,25][depth],depth}
}
export function commitEffort(s,effort,link){
  s.exertion={depth:effort.depth,reset:s.time+link+.48}
  // A reply or a special uses an earned opening. For other strikes the
  // last of a long sequence loses leverage, especially on empty legs.
  if(!effort.depth||effort.depth<4&&s.stamina>=21)return 1
  return .31+.24*Math.min(1,s.stamina/21)
}
export function chooseStroke(input, previous, delay, opening) {
  if (input === 'burst' || input === 'finish') return input
  const light = input === 'light'
  if (opening === 'parry') return light ? 'riposte' : 'punish'
  if (opening === 'dodge') return light ? 'dash' : 'flank'
  switch (previous) {
    case 'cut': case 'riposte': case 'dash':
      return light ? 'return' : 'rise'
    case 'return':
      return light ? (delay >= .32 ? 'low' : 'thrust') : 'ram'
    case 'cleave': case 'rise': case 'punish': case 'flank':
      return light ? 'pursue' : 'crush'
    default:
      return light ? 'cut' : 'cleave'
  }
}

// Strikes sharing a weapon have different reads, travel, and exposed recovery.
// A double includes a second, independently defensible beat.
export const threats = {
  thrust:   {label:'Spear thrust', wind:.85, recovery:.89, damage:18},
  double:   {label:'Twin thrusts', wind:.68, recovery:.86, damage:14, follow:'jab'},
  jab:      {label:'Second thrust', wind:.46, recovery:1.12, damage:17},
  feint:    {label:'Delayed thrust', wind:1.13, recovery:.89, damage:22},
  rush:     {label:'Spear rush', wind:1.04, recovery:1.18, damage:24, red:true},
  sweep:    {label:'Low sweep', wind:.82, recovery:.95, damage:21, red:true},
  slam:     {label:'Thunder strike', wind:1.18, recovery:1.33, damage:29, red:true},
  elephant: {label:'Elephant charge', wind:1.85, recovery:1.75, damage:33, red:true},
  shot:     {label:'Bodkin arrow', wind:1.03, flight:.233, recovery:1.21, damage:20},
  pair:     {label:'Twin arrows', wind:.86, flight:.216, recovery:.85, damage:14, follow:'quick'},
  quick:    {label:'Second arrow', wind:.62, flight:.188, recovery:1.04, damage:17},
  fan:      {label:'Split shot', wind:.95, flight:.255, recovery:1.19, damage:24, red:true},
  volley:   {label:'High volley', wind:1.79, flight:1.08, recovery:1.28, damage:31, red:true},
}
