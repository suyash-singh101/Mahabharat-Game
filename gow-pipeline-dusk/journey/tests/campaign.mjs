import assert from 'node:assert/strict'
import {campaign,tick} from '../game.mjs'
import {scenes} from '../story.mjs'
import {checkPass} from './prince.mjs'
import './route.mjs'
import './lens.mjs'
import './movement.mjs'
import './spacing.mjs'
import './last-stand.mjs'

const state=s=>[s.id,s.time,s.elapsed,s.hero.x,s.hero.z,s.hero.yaw,s.meters,s.lane,
  s.hp,s.charge,s.weapon,s.stats.hits,s.stats.beats,s.stats.parries,s.stats.dodges]
const tap=(g,k)=>{g.press(k);g.press(k,false)}

// Simulate a complete campaign twice on the fixed clock. Exercise the
// actual scene entry, next checkpoint, timeline and input buffer, without
// depending on a film renderer, animations or a graphics card.
function play(skipped){
 const g=campaign({difficulty:'story',interludes:true,assist:true}),s=g.s
 const cuts=[],visits=[]
 let last,prior,release=-1,previousToken=0
 g.start(null,null,true)
 for(let i=0;i<30*720;i++){
   while(s.mode==='film'){
     const c=s.film,stamp=state(s)
     assert.equal(g.finishFilm(previousToken),false)
     if(c.next){
       assert.equal(g.checkpoint.id,c.next)
       const resumed=campaign({difficulty:'story'})
       resumed.start(JSON.parse(JSON.stringify(g.checkpoint)))
       assert.deepEqual(state(resumed.s),stamp,'resuming a handoff')
     }
     tap(g,'heavy')
     g.advance(30)
     assert.equal(s.mode,'film')
     assert(g.finishFilm(c.token,skipped))
     assert(!g.finishFilm(c.token))
     previousToken=c.token
     assert.deepEqual(state(s),stamp)
     cuts.push([c.id,...stamp])
   }
   if(s.mode!=='play')break
   if(s.id!==last){visits.push(s.id);last=s.id}
   if(s.scene.kind!=='scene'){
     const e=s.danger,dt=e?.at-s.time
     const ride=s.scene.kind==='ride'
     if(dt>0&&dt<(ride?.214:.168)){
       if(e!==prior){tap(g,e.red&&!s.scene.wardOnly?'dodge':'guard');prior=e}
     }else if(s.time>=release&&s.freeze<.01){
       const heavy=s.chain%3===2
       tap(g,ride?'light':s.canFinish?'finish':s.charge>=100?'burst':heavy?'heavy':'light')
       release=s.time+(ride?.153:.166)
     }
   }
   g.advance(1/30)
 }
 assert.equal(s.mode,'end',s.id)
 assert.deepEqual(visits,scenes.map(o=>o.id))
 assert.deepEqual(cuts.map(x=>x[0]),['opening','gate','order','counsel','wreck','disarm','silence','stand','lament'])
 return cuts
}

function exchange({id,beats},success,hz){
 const g=campaign({difficulty:'warrior',study:true,interludes:true}),s=g.s
 g.start(null,id)
 let held
 const received=[],injuries=[]
 for(let i=0;i<hz*31&&s.id===id&&s.mode==='play';i++){
   const p=s.prompt
   if(p&&(success||p.wait)&&p.left<p.limit-.193){held=p.key;g.press(p.key)}
   else if(held){g.press(held,false);held=null}
   for(const e of g.advance(1/hz)){
     if(e.type==='beat')received.push([e.effect,e.good])
     if(e.type==='hurt')injuries.push(e.source)
   }
 }
 assert.deepEqual(received,beats.map(b=>[b.effect,success||!!b.wait]),id+' at '+hz)
 assert.deepEqual(injuries,beats.filter(b=>!b.wait&&!b.harmless&&!success).map(b=>b.effect))
 assert.notEqual(id,s.id)
 return [s.id,s.weapon,s.hp]
}
function verifyExchanges(){
 for(const scene of scenes.filter(o=>o.kind==='scene')){
   for(const take of [false,true]){
     const first=exchange(scene,take,30)
     for(const hz of [15,45,60,90,120,144])assert.deepEqual(exchange(scene,take,hz),first)
   }
 }
}
function recovery(){
 const g=campaign({difficulty:'warrior',study:true}),s=g.s
 g.start(null,'vanguard')
 for(let i=0;i<55*30&&s.mode==='play';i++)g.advance(1/30)
 assert.equal(s.mode,'loss')
 g.retry()
 assert.equal(s.mode,'play')
 assert.equal(s.id,'vanguard')
 assert.equal(s.stats.retries,1)
 assert(s.hp>=90)
 g.start({version:1,id:'duel',time:NaN})
 assert.equal(s.id,'charge')
}
function controls(){
 const g=campaign({study:true}),s=g.s
 assert(!scenes.some(o=>['boarding','drona','fall','wreck'].includes(o.id)))
 for(const id of ['road','wheel']){
   g.start(null,id)
   s.charge=100
   for(const key of ['heavy','burst','finish','spear',...(id==='wheel'?['light']:[])]){
     tap(g,key)
     g.advance(tick)
     assert.equal(s.action,null)
     assert.equal(s.charge,100)
   }
 }
 assert(!s.men.length&&!s.relief.length)
 const hp=s.hp
 g.advance(2)
 assert(s.hp<hp&&s.stored===0)
 g.press('guard')
 const events=g.advance(8)
 assert.equal(events.filter(e=>e.catches).length,3)
 assert.equal(s.id,'splinter')
 assert(!events.some(e=>e.type==='wind'||e.type==='swing'))
 for(const [id,next] of [['wreck','vanguard'],['drona','wheel']]){
   g.start({...g.checkpoint,id})
   assert.equal(s.id,next)
   assert.equal(g.checkpoint.id,next)
 }
}
controls()
assert.deepEqual(play(false),play(true))
verifyExchanges()
recovery()
checkPass()
console.log('Campaign passed. All scenes, nine film handoffs, retry, success and failure at seven frame rates.')
