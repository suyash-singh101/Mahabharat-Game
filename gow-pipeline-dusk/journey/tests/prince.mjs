import assert from 'node:assert/strict'
import {campaign} from '../game.mjs'

// This pass starts from a saved cart, so held inputs, changing frame
// rates and a completed or skipped film all use the real transitions.
export function playPrince({game,hz,defend,fire,difficulty='warrior',mode='mixed',charge=58,
  draw=()=>{},initial={},assisted=false,late=false}){
 const g=game??campaign({difficulty,study:true,interludes:true,assist:assisted})
 const {s}=g
 g.options.interludes=true
 g.start({version:1,id:'prince',hero:{x:0,z:0,yaw:0},hp:100,time:2,elapsed:2,charge,lane:0,meters:378,...initial})
 let next=-1,last,k=0,release=-1,held=false,entered=false,recovered=false
 const tap=key=>{g.press(key);g.press(key,false)}
 const beats=[],hits=[]
 let broadhead=false,atRelease=null,atImpact=null,entryHP
 for(let i=0;i<48*hz&&s.id==='prince'&&s.mode==='play';i++){
   if(release>=0&&(s.time>=release||s.challenge)){
     g.press('light',false)
     release=-1
   }
   if(s.challenge&&!entered){
     entered=true
     assert.equal(s.riders[0].hp,0)
     entryHP=s.hp
   }
   if(entered&&!s.challenge)recovered=true
   if(s.prompt){
     const p=s.prompt,age=p.limit-p.left
     if(!assisted){
       if(p.effect==='split'&&p.left<p.limit-(late?p.limit-.17:.336)&&defend)tap('guard')
       if(p.effect==='broadhead'&&age>.339){
         if(!held){g.press('light');held=true}
         else if(fire&&p.armed&&p.left<(late?.101:p.limit-1.243)){
           g.press('light',false)
           held=false
         }
       }
     }
   }else if(held){g.press('light',false);held=false}
   else if(!s.challenge){
     const d=s.danger,dt=d?.at-s.time
     if(d!==last&&dt>=0&&dt<.179){tap(d.red?'dodge':'guard');last=d}
     else if(release<0&&s.time>=next&&!s.freeze&&s.rider?.hp){
       const heavy=mode==='break'&&s.stamina>=19||k++%3===0||s.rider.guard>s.time
       if(mode==='heavy'||mode!=='light'&&heavy){
         g.press('light')
         release=s.time+(mode==='break'?.69:.42)
       }else tap('light')
       next=s.time+.145
     }
   }
   const events=g.advance(1/hz)
   for(const e of events){
     if(e.type==='beat')beats.push([e.effect,e.good])
     if(e.type==='hurt'&&entered)hits.push(e.source)
     if(e.type==='loose'&&e.broadhead)atRelease=e.time
     if(e.type==='pierced'&&e.broadhead){broadhead=true;atImpact=e.time}
   }
   if(s.id==='prince')draw(1/hz,events)
 }
 const key=[hz,defend,fire,difficulty,mode,charge].join(' ')
 assert(entered,'missing exchange '+key)
 assert.deepEqual(beats,[['split',defend],['broadhead',fire]],key)
 assert.equal(broadhead,fire,key)
 assert.equal(recovered,!fire,key)
 if(fire)assert(atRelease>0&&atImpact>atRelease+.121,key)
 const injuries=[...defend?[]:['triple'],...fire?[]:['arrow']]
 assert.deepEqual(hits.slice(0,injuries.length),injuries,key)
 if(fire)assert.equal(hits.length,injuries.length,key)
 assert.equal(s.mode,'film',key)
 assert.equal(s.film.id,'order')
 assert.equal(g.checkpoint.id,'six')
 const token=s.film.token
 assert(g.finishFilm(token,!fire))
 assert(!g.finishFilm(token,true))
 assert.equal(s.id,'six')
 assert.equal(s.prompt,null)
 assert.equal(s.challenge,null)
 assert.equal(s.action,null)
 assert.equal(s.mode,'play')
 assert(s.hp>0&&s.hp<=100&&entryHP>0)
}

export function checkPass(){
 let count=0
 for(const difficulty of ['story','warrior','heroic'])
   for(const hz of [15,30,60,120,144])
     for(const mode of ['break','mixed','light','heavy'])
       for(const charge of [0,58,100])
         for(const defend of [true,false])for(const fire of [true,false]){
           playPrince({difficulty,hz,mode,charge,defend,fire,late:hz===15})
           count++
         }
 playPrince({hz:15,defend:true,fire:true,assisted:true})
 console.log(count+' mounted exchanges plus assisted draw passed. Both outcomes, the order and the next checkpoint.')
}
