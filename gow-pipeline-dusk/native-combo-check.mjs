// Exercise the actual three-soldier encounter and both weapons. No mock hits.
import assert from 'node:assert/strict'

export function checkTiming(f,tick,press){
 const report=[]
 function trial(keys,expected,{held=false,hz=60,spacing=.4,first=0,contact=true}={}){
  f.enter(3)
  let cursor=0
  const events=[],frames=Math.round(hz*(keys.length===1?4.6:2.85))
  for(let i=0;i<frames;i++){
   if(cursor<keys.length&&i>=Math.round((first+cursor*spacing)*hz)){
    const input=keys[cursor++]==='J'?'light':'heavy'
    if(held)f.bout.input(input,true)
    else press(input)
   }
   if(held&&i%4===0)f.bout.input(keys==='J'?'light':'heavy',true)
   events.push(...tick(1/hz))
  }
  const swings=events.filter(e=>e.type==='swing'),hits=events.filter(e=>e.type==='contact')
  const moves=swings.map(e=>e.id)
  assert.deepEqual(moves,expected,keys+' produced an unrequested or missing attack')
  assert.equal(new Set(hits.map(e=>e.serial+'-'+e.enemy)).size,hits.length,'Only one hit per enemy per strike')
  if(contact)for(const a of swings)assert(hits.some(h=>h.serial===a.serial),'No contact for '+keys+' / '+a.id)
  report.push({keys,held,hz,moves,hits:hits.map(h=>[h.id,h.enemy,h.damage])})
 }
 trial('J',['cut'])
 trial('L',['cleave'])
 trial('J',['cut'],{held:true})
 trial('L',['cleave'],{held:true})
 trial('JJ',['cut','return'])
 trial('JL',['cut','rise'])
 trial('LJ',['cleave','pursue'],{spacing:.58})
 trial('LL',['cleave','crush'],{spacing:.58})
 for(const hz of [30,45,60,90,120,144]){
  trial('JJJ',['cut','return','thrust'],{hz})
  trial('JJL',['cut','return','ram'],{hz})
 }
 trial('JJ',['cut','cut'],{spacing:1.1})
 // Key presses during impact freezes still go through the normal input queue.
 // Count each uninterrupted stop from the combat clock, independent of damage.
 function timed(keys,inputs,expected,targets,defense){
  f.enter(3)
  const events=[],pauses=[]
  let frozen=false
  for(let i=0;i<Math.max(210,Number(Object.keys(inputs).at(-1))+71);i++){
   if(inputs[i])press(inputs[i])
   const before=f.bout.s.time
   events.push(...tick(1/120))
   if(f.bout.s.time===before){
    if(!frozen)pauses.push(f.bout.s.action.serial)
    frozen=true
   }else frozen=false
  }
  const swings=events.filter(e=>e.type==='swing')
  const hits=events.filter(e=>e.type==='contact')
  const moves=swings.map(e=>e.id)
  assert.deepEqual(moves,expected)
  assert.deepEqual(hits.map(e=>[e.serial,e.enemy]),targets)
  assert.deepEqual(pauses,swings.map(e=>e.serial),'One hitstop per connected strike')
  if(defense)assert(events.some(e=>e.type===defense))
  const toContact=swings.map(s=>Math.round(120*(hits.find(h=>h.serial===s.serial).at-s.at)))
  report.push({keys,inputs,hz:120,moves,pauses,toContact,hits:hits.map(h=>[h.id,h.enemy,h.damage])})
  return toContact
 }
 // Compare against the previous physical contacts on the 120 Hz clock.
 // Pose timing is exact, but a moving target can shift a contact by a tick.
 const [cut,back]=timed('JJ',{0:'light',48:'light'},['cut','return'],[[1,0],[2,0]])
 timed('LJ',{0:'heavy',48:'light'},['cleave','pursue'],[[1,0],[2,0],[2,1]])
 const [cleave,crush]=timed('LL',{0:'heavy',72:'heavy'},['cleave','crush'],[[1,0],[2,0]])
 // The planted opening and return cross at source frames 11 and 11.
 // Test the measured first intercept on each sweep at 120 Hz.
 assert(Math.abs(cut-43)<=1&&Math.abs(back-41)<=1,'close cuts '+cut+' / '+back)
 for(const [id,now,prior] of [['cleave',cleave,63],['crush',crush,53]]){
  assert(Math.abs(now-prior/.75)<=1,id+' contact should follow the slower swing')
 }
 timed('JJ delayed J',{0:'light',48:'light',183:'light'},['cut','return','low'],[[1,0],[2,0],[3,0]])
 // A finisher only becomes available once the cleave actually hits.
 timed('LE early',{0:'heavy',72:'finish'},['cleave'],[[1,0]])
 timed('LE',{0:'heavy',90:'finish'},['cleave','finish'],[[1,0],[2,0]])
 for(const defense of ['guard','dodge']){
  timed('JJ '+defense,{0:'light',30:'light',31:defense},['cut'],[[1,0]],defense)
 }
 // Do not let exhausted cuts keep a spearman stunned indefinitely.
 for(const key of ['light','heavy']){
  f.enter(3)
  for(let i=0;i<45*40;i++){
   if(i%5===0)press(key)
   tick(1/45)
   if(f.bout.s.state==='lost'||f.bout.s.state==='won')break
  }
  assert.equal(f.bout.s.state,'lost',key+' mash defeated the Vanguard')
 }
 console.log('Passed',report.length,'attack sequences and both fatigue checks')
 return report
}

