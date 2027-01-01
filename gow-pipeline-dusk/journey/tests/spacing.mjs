import assert from 'node:assert/strict'
import {campaign,tick} from '../game.mjs'
import {stations} from '../hazards.mjs'
import {scenes} from '../story.mjs'
import {edge,closingFile} from '../encircle.mjs'

for(const scene of scenes.filter(q=>q.kind==='fight')){
  assert(scene.radius>=10,scene.id+' needs room to turn and evade')
  const g=campaign({study:true}),s=g.s
  g.start(null,scene.id)
  assert(edge({id:s.id,age:6})-scene.radius>5,'Spectators are too close in '+s.id)
  if(!s.cart&&['rain','cross'].includes(s.scene.hazard))for(const p of stations(s))
    assert(Math.hypot(p.x,p.z)-scene.radius>4.31,'An archer is within the last swing')
  for(let i=0;i<14*20&&s.mode==='play'&&s.id===scene.id;i++){
    let count=0
    closingFile(s,(key,seed,x,z)=>{
      count++
      assert(Math.hypot(x,z)-s.radius>=4.749,'A spectator stepped into reach in '+s.id)
    })
    assert(count>36)
    g.advance(.05)
  }
}
for(const difficulty of ['story','warrior','heroic']){
  const g=campaign({study:true,difficulty}),s=g.s
  g.start(null,'vanguard')
  g.press('forward')
  s.nextAttack=999
  g.advance(2.85,0)
  assert(s.radius>=11.5)
  assert(Math.abs(Math.hypot(s.hero.x,s.hero.z)-s.radius)<.001)
  g.retry()
  let attacks=0
  for(let i=0;i<7/tick&&s.regroupUntil<=s.time;i++){
    attacks+=g.advance(tick).filter(e=>e.type==='wind').length
  }
  assert.equal(attacks,2)
  const until=s.regroupUntil,positions=s.men.map(p=>p.z)
  assert(until-s.time>1.7)
  g.press('forward')
  const events=g.advance(1.35,0)
  g.press('forward',false)
  assert(s.hero.z>6&&s.men.every((p,i)=>p.z<=positions[i]+.01),'The line chased the retreat')
  assert(!events.some(e=>e.type==='wind'||e.type==='hurt'))
  const resumed=g.advance(4).find(e=>e.type==='wind')
  assert(resumed&&resumed.time>=until,'The line must resume after regrouping')
}
// A separate hazard clock must not fill the gaps between melee attacks.
for(const id of ['chargeLane','rain','gada','kalikeya']){
  const g=campaign({study:true,difficulty:'warrior'}),s=g.s
  g.start(null,id)
  let melee=false,warning=false
  for(let i=0;i<14/tick&&s.mode==='play';i++){
    for(const e of g.advance(tick)){
      if(e.type==='wind')melee=true
      if(e.type==='warning')warning=true
    }
    const threats=s.men.filter(p=>p.attack).length+s.hazards.filter(e=>!e.done).length
    assert(threats<=(s.time<s.regroupUntil?0:1),'Overlapping attack in '+id)
  }
  assert(melee&&warning,id+' lost a threat')
}
console.log('Field limits, regrouping, pursuit and hazard spacing passed.')
