import assert from 'node:assert/strict'
import {nearbySpear} from '../spears.mjs'
import {s,cast,start,game,press,step,tick,v} from './field.mjs'

function throwAtLine(id,hz,miss=false){
  start(id)
  assert.equal(s.spears.length,3)
  const first=nearbySpear(s)
  const shaft=cast.rack.shafts[s.spears.indexOf(first)]
  assert(shaft.visible)
  const weapon=s.weapon,events=[]
  const p=s.foe,hp=p.hp
  game.target(p.i)
  if(miss){s.men=[p];s.relief=[]}
  press('spear')
  let grip=false,launched=false
  for(let i=0;i<1.83*hz;i++){
    events.push(...step(1/hz))
    if(s.action?.grabbed&&!s.action.released){
      grip=true
      assert(!cast.player.blade.visible&&!cast.mace.visible)
      assert(shaft.position.distanceTo(cast.body.world(cast.kit.grip(0)))<.001)
      const skull=shaft.worldToLocal(cast.body.head.localToWorld(v(0,.084,-.019)))
      assert(Math.hypot(skull.x,skull.z)*shaft.scale.x>.18,'Spear crossed his head')
    }
    if(!launched&&first.flight){
      launched=true
      if(miss){
        assert(!first.flight.landed)
        // Move after release. Tracking the live target would bend the
        // entire trajectory and hit him even at the other edge of the field.
        Object.assign(p,{x:6,z:0,clip:'Hit',stun:100})
      }
    }
  }
  assert(grip&&launched&&first.flight.landed)
  assert.equal(s.weapon,weapon)
  assert(weapon==='sword'?cast.player.blade.visible:cast.mace.visible)
  assert.equal(events.filter(e=>e.type==='pass'&&e.weapon==='spear').length,1)
  const hits=events.filter(e=>e.type==='contact'&&e.weapon==='spear')
  if(miss){
    assert.equal(hits.length,0)
    assert.equal(p.hp,hp)
    assert(events.some(e=>e.type==='miss'&&e.weapon==='spear'))
  }else{
    assert.equal(hits.length,1)
    assert.equal(hits[0].i,p.i)
    assert.equal(hits[0].damage,hp-p.hp)
    assert(hits[0].damage>0&&hits[0].time>first.flight.start)
  }
  assert(!nearbySpear(s))
  press('spear');step(tick)
  assert.notEqual(s.action?.id,'spear')
  game.retry()
  assert.deepEqual(s.spears[0],{x:first.x,z:first.z})
  assert(nearbySpear(s))
  return hits[0]?.time
}
export function throws(){
  for(const id of ['rain','chargeLane','kalikeya']){
    const t=throwAtLine(id,120)
    for(const hz of [15,30,60])assert.equal(throwAtLine(id,hz),t)
  }
  throwAtLine('rain',60,true)
  for(const id of ['vanguard','gada']){
    start(id)
    press('spear')
    const events=step(.81)
    assert(events.some(e=>e.type==='contact'&&e.weapon==='spear'))
  }
  for(const id of ['wheel','duel']){
    start(id)
    assert(!nearbySpear(s))
    assert(!cast.rack.shafts.some(mesh=>mesh.visible))
  }
  console.log('Battlefield spear grip, release, flight, impact, miss, rearming and checkpoint restore passed.')
}
