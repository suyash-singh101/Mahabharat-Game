// No renderer or wall clock. All inputs use the same path as the controls.
import assert from 'node:assert/strict'
import {createBout} from './boss-bout.mjs'
import {openFieldRadius,clearPath} from './journey/arena.mjs'
import {strokes,chooseStroke} from './boss-moves.mjs'

const tap=(g,key)=>{g.input(key);g.input(key,false)}
function until(g,match,timeout=5){
  for(let i=0;i<timeout*120;i++){
    if(match(g.status()))return
    g.tick(1/120)
  }
  assert.fail('Timed out with '+JSON.stringify(g.status()))
}

// At starting measure a heavy can catch either melee guard's backstep.
for(const index of [0,1,2])for(const delay of [0,.2,.55]){
  const g=createBout(index)
  g.start()
  g.tick(delay)
  tap(g,'heavy')
  const events=g.tick(.42)
  assert.equal(g.s.action.id,'cleave')
  assert(events.some(e=>e.type===(index===2?'miss':'contact')))
}

for(const [inputs,last] of [
  ['JJJ','thrust'],['JJL','ram'],['JLJ','pursue'],['JLL','crush'],['JJ J','low'],
]){
  const g=createBout()
  g.start()
  for(const key of inputs){
    if(key===' '){g.tick(.418);continue}
    const before=g.s.total
    tap(g,key==='J'?'light':'heavy')
    until(g,x=>x.total>before)
  }
  assert.equal(g.status().action,last)
  if(last==='ram'){
    assert.equal(g.status().phase,2)
    assert.equal(g.s.guard,0)
    assert(g.s.broken)
    assert(g.s.freeze>=.13)
  }
}

{
  const g=createBout()
  g.tick(40)
  assert.equal(g.s.time,0)
  tap(g,'light')
  g.tick(.12)
  tap(g,'light')
  until(g,x=>x.freeze>0)
  const contact=g.s.time
  g.tick(.025)
  assert.equal(g.s.time,contact)
  assert.equal(g.s.total,1)
  until(g,x=>x.total===2)
  assert.equal(g.s.action.id,'return')
  assert.equal(g.s.stamina,84,'two opening cuts')
  tap(g,'dodge')
  until(g,x=>x.action==='dodge')
  assert.equal(g.s.stamina,68,'dodge after two cuts')
  assert.equal(g.s.total,2)
}

{
  const g=createBout()
  g.start()
  until(g,x=>x.incoming==='thrust'&&x.until<.17)
  tap(g,'guard')
  until(g,x=>x.defended===1)
  assert(g.s.freeze>=.09)
  assert.equal(g.s.hp,100)
  tap(g,'heavy')
  until(g,x=>x.total>0)
  assert.equal(g.s.action.id,'punish')
  assert.equal(g.s.life,g.s.boss.life-strokes.punish.damage)
}
{
  const g=createBout()
  g.start()
  g.input('guard')
  until(g,x=>x.outcome==='guard')
  assert.equal(g.s.hp,100)
  assert.equal(g.s.stamina,78)
  until(g,x=>x.incoming==='rush'&&x.outcome==='hurt')
  assert.equal(g.s.hp,76)
  assert.equal(g.s.defended,0)
}
{
  const g=createBout(1)
  g.start()
  until(g,x=>x.incoming==='slam'&&x.until<.16)
  tap(g,'dodge')
  until(g,x=>x.evaded===1)
  assert.equal(g.s.hp,100)
  tap(g,'heavy')
  until(g,x=>x.total===1)
  assert.equal(g.s.action.id,'flank')
}
{
  const g=createBout()
  g.input('back')
  g.tick(.8)
  g.input('back',false)
  tap(g,"dodge")
  g.tick(.52)
  tap(g,'light')
  const events=g.tick(g.s.action.stroke.hit+.05)
  assert(events.some(e=>e.type==='miss'))
  assert.equal(g.s.total,0)
  assert.equal(g.s.life,g.s.boss.life)
  assert.equal(g.s.freeze,0)
}

function run(index,hz,style){
  const g=createBout(index), moves=[], attacks=new Set()
  g.start()
  let next=0, step=0
  for(let i=0;i<90*hz && g.s.state==='fighting';i++){
    const x=g.status()
    if(style==='repeat'&&i%Math.round(hz*.15)===0)tap(g,'light')
    if(style==='counter'){
      if(x.until>0&&x.until<.175&&x.action!=='dodge'&&x.action!=='guard')tap(g,x.red?'dodge':'guard')
      else if(x.canFinish)tap(g,'finish')
      else if(x.time>=next && x.until<0 && (!x.action || x.age>=x.link-.07 || x.reply)){
        tap(g,x.charge===100?'burst':['light','light','heavy','light','heavy','heavy'][step++%6])
        next=x.time+.19
      }
    }
    const events=g.tick(1/hz)
    for(const e of events){
      if(e.type==='contact')moves.push(e.id)
      if(e.type==='wind')attacks.add(e.id)
    }
    const s=g.s
    assert(s.stamina>=0 && s.stamina<=100 && s.hp>=0 && s.charge<=100 && s.life>=0)
    assert(s.range>0 && s.range<=2*openFieldRadius+1e-6)
  }
  if(style==='counter'){
    assert.equal(g.s.state,'won')
    assert.equal(g.s.phase,2)
    assert.equal(g.s.hp,100)
    assert(g.s.best>=2 && g.s.defended && g.s.evaded)
    assert(moves.includes('burst'))
    assert.equal(moves.at(-1),'finish')
    if(index===1)assert(attacks.has('elephant'))
    else if(!index)assert(g.s.broken)
    else assert(['shot','volley','pair','fan'].every(id=>attacks.has(id)))
  }else assert.equal(g.s.state,'lost')
  const hp=g.s.hp,life=g.s.life
  tap(g,'light')
  g.tick(2)
  assert.equal(g.s.hp,hp)
  assert.equal(g.s.life,life)
  return {index,hz,style,state:g.s.state,life,hp}
}
for(const i of [0,1,2]){
  run(i,60,'repeat')
  for(const hz of [30,45,60,90,120,144]){
    run(i,hz,'idle')
    run(i,hz,'counter')
  }
}
assert.equal(chooseStroke('light','return',.31),'thrust')
assert.equal(chooseStroke('light','return',.33),'low')
// Probe the complete ring, including the case where pressure has pinned
// the Guard at the boundary before the charge. The player's original mark
// must be threatened, and both the default dodge and the Guard must clear it.
let lanes=0
const marks=Array.from({length:11},(_,i)=>({x:i*.365,z:0}))
for(let i=0;i<12;i++)for(const r of [4.25,6.25,7.5,openFieldRadius]){
  const a=i*Math.PI/6
  marks.push({x:r*Math.cos(a),z:r*Math.sin(a)})
}
for(const mark of marks)for(let j=0;j<72;j++)for(let k=0;k<6;k++){
  const angle=(j-36)*Math.PI/36,gap=1.35+k*.44
  const x=mark.x+Math.sin(angle)*gap,z=mark.z+Math.cos(angle)*gap
  if(Math.hypot(x,z)>openFieldRadius+1e-8||!clearPath(mark,mark)||!clearPath({x,z},{x,z}))continue
  const g=createBout(1),s=g.s
  s.phase=2
  g.start()
  g.tick(1.26)
  Object.assign(s.hero,mark)
  Object.assign(s.foe,{x,z})
  until(g,()=>!!s.lane)
  const l=s.lane,nx=Math.cos(l.angle),nz=-Math.sin(l.angle)
  const across=p=>(p.x-l.x)*nx+(p.z-l.z)*nz
  const along=p=>(p.z-l.z)*nx-(p.x-l.x)*nz-((s.time-l.at)*5.91-2.1)
  assert(Math.abs(across(s.hero))<1.06)
  let pressed=false
  for(let t=0;t<325;t++){
    if(!pressed&&l.at-s.time<.175){tap(g,'dodge');pressed=true}
    g.tick(1/120)
    if(Math.abs(along(s.foe))<1.94)assert(Math.abs(across(s.foe))>=1.5)
    if(Math.abs(along(s.hero))<1.94)assert(Math.abs(across(s.hero))>=1.2)
  }
  assert(s.evaded===1&&s.hp===100)
  lanes++
}
console.log('Elephant charge passed at',lanes,'arena positions')
console.log('Boss combat passed at 30, 45, 60, 90, 120 and 144 Hz')
