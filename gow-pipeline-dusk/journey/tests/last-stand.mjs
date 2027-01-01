// The story takes the same route when beaten, fighting well, or refusing
// the exchange. Do not require the player to lose a timed prompt to progress.
import assert from 'node:assert/strict'
import {campaign} from '../game.mjs'
import {finalApproach,lastEffort} from '../duelist.mjs'
import {closeQuarters,contestStep} from '../clinch.mjs'
import {clearPath,keepOnField,fightingRadius} from '../arena.mjs'
import {distance,shift,random,tau} from '../math.mjs'
const tap=(g,key)=>{g.press(key);g.press(key,false)}
function duel(difficulty,style,hz,interludes){
 const g=campaign({study:true,difficulty,interludes,assist:style==='reply'}),s=g.s
 g.start(null,'duel')
 const foe=s.foe,initial=s.hp,films=[],events=[]
 const before=JSON.parse(JSON.stringify(g.checkpoint))
 let last=null,ready=0,locks=0,stop=0
 for(let i=0;i<hz*70;i++){
   assert.ok(foe.hp>0&&foe.clip!=='Fall','Final opponent was killed')
   assert.ok(!s.canFinish&&s.action?.id!=='finish','Offered an execution')
   assert.notEqual(s.mode,'loss','Last stand opened the retry menu')
   if(s.mode==='end')break
   if(s.mode==='film'){
     const token=s.film.token
     assert.ok(g.finishFilm(token,true))
     assert.ok(!g.finishFilm(token,true))
   }
   if(s.mode==='play'){
     if(style==='withdraw')g.press('back')
     if(style==='mash'&&i%3===0)tap(g,i%6===0?'heavy':'light')
     if(style==='reply'&&!s.prompt){
       const d=s.danger
       if(d&&d!==last&&d.at-s.time<.151&&d.at>s.time){
         tap(g,d.red?'dodge':'guard');last=d
       }else if(s.time>ready&&!s.action?.stroke&&!s.danger){
         tap(g,s.charge>=100?'burst':'heavy');ready=s.time+.547
       }
     }
   }
   for(const e of g.advance(1/hz)){
     if(e.type==='film')films.push(e.film.id)
     if(e.type==='clinch')locks++
     if(e.type==='lastEffort')stop++
     events.push(e.type)
   }
 }
 assert.equal(s.mode,'end',difficulty+' '+style)
 // A final film skip queues the end event at the handoff.
 assert.deepEqual(films,['stand','lament'])
 assert.equal(stop,1)
 assert.equal(s.state,'fallen')
 assert.equal(s.hp,0)
 assert.ok(initial>0&&initial<100&&s.stats.stand>1)
 assert.ok(locks<=1)
 assert.ok(!events.includes('cleared')&&!events.includes('loss'))
 assert.ok(!s.danger&&!s.clinch&&!s.prompt)
 assert.deepEqual(g.checkpoint,before)
 g.start(before)
 assert.equal(s.hp,initial)
 assert.equal(s.stand.wear,0)
 assert.ok(!s.stand.ending&&!s.clearAt)
 g.start(null,'vanguard')
 assert.ok(!s.stand&&s.hp===100)
 return {locks,stop}
}
for(const difficulty of ['story','warrior','heroic'])for(const hz of [24,45,60,120]){
  for(const style of ['wait','mash','withdraw','reply'])duel(difficulty,style,hz,hz!==60)
}
const q=campaign({study:true,interludes:true}),s=q.s
q.start(null,'duel')
q.start({...q.checkpoint,hp:4})
q.advance(.88)
assert.equal(s.phase,1,'Starting wounded skipped the opening exchange')
assert.equal(s.hp,36)
assert.ok(!s.clinch)
s.foe.hp=1
s.foe.openUntil=s.time+20
for(let i=0;i<210;i++){
 tap(q,'finish')
 q.advance(1/60)
 assert.ok(s.foe.hp>0&&!s.canFinish,'Invoked a lethal finish on the last opponent')
}
console.log('Last stand passed. No execution, victory or restart across three difficulties, four rates and four play styles.')

// Sample all four releases near the boundary as well as in open ground.
// The lock can wait for clear footing. The final exchange must always
// reach the same mark, even on opposite sides of the burning wreck.
{
 const rnd=random(88129),r=fightingRadius('duel')
 let locks=0,approaches=0
 for(let i=0;i<960;i++){
   const radius=rnd()<.29?r:Math.sqrt(rnd())*r
   const h=shift({x:0,z:0,yaw:0},rnd()*tau,radius)
   keepOnField(h,r)
   const p=shift({...h,hp:400,travel:0,stun:-1,flurry:[]},rnd()*tau,1.3+rnd()*(i%3?2.14:12))
   keepOnField(p,r+.38)
   if(distance(h,p)<.97)continue
   const s={stand:{start:0,wear:0,spent:20},time:10,elapsed:10,age:10,radius:r,hero:h,foe:p,stats:{dodges:0},
     cameraYaw:0,scene:{final:true},immune:0,stamina:50,mode:'play',phase:3}
   const ctx={s,emit(){},hit(){},consume(){},meter(){},note(){},hurt(){},shock(){},spend(){}}
   if(i%3){
     if(!closeQuarters(ctx))continue
     locks++
     s.taken={resist:{good:i%4<2},reverse:{good:i%2===1}}
     for(let j=1;j<=240;j++){
       s.time=10+j/60
       contestStep(ctx)
       assert(clearPath(h,h)&&clearPath(p,p),'A release crossed the fire')
       assert(Math.hypot(h.x,h.z)<=r+.001&&Math.hypot(p.x,p.z)<=r+.38)
     }
   }else{
     approaches++
     lastEffort(ctx)
     for(let j=0;j<s.stand.ending.length*60;j++){
       s.time=10+(j+1)/60
       finalApproach(s,1/60)
       assert(p.speed<4.681&&clearPath(p,p),'Final approach jumped or crossed a barrier')
     }
     assert(clearPath(h,p)&&Math.abs(distance(h,p)-2.65)<.02,'No clear lane for the last blow')
   }
 }
 assert(locks>180&&approaches>220)
}
