// Integration point. The only things written during playback are portrait
// buffers, facial channels, eye rotations and the lab's own material uniforms.
import {direct,temperament} from './acting.mjs'
import {arc,clamp,ease,mix} from './math.mjs'
import {prepareSkin} from './fields.mjs'
import {bindPortrait,preparePortrait,findPortrait,fittings,visible} from './rig.mjs'

function memory(){
 const clocks=new Map()
 let t=0,id
 function reset(){clocks.clear();id=undefined}
 function observe(s,events){
   if(s.id!==id||s.elapsed<t)reset()
   id=s.id;t=s.elapsed
   for(const e of events){
     if(e.id&&e.id!==id&&e.time!=null)continue
     const stamp=e.at??t
     const put=name=>clocks.set(name,stamp)
     const i=e.i??e.enemy
     switch(e.type){
       case 'contact':case 'arrowHit':case 'strike':case 'hit':
         put('out');put('struck'+(s.mounted?'archer':'guard')+i);break
       case 'blocked':case 'parry':case 'deflect':
         put('guard');put('deflected'+i);break
       case 'beatContact':put(e.good?'guard':'hurt');break
       case 'hurt':case 'damage':put('hurt');break
       case 'cue':put(e.sound);break
       default:put(e.type)
     }
   }
 }
 const since=name=>t-(clocks.get(name)??-99)
 const pulse=(name,b,c,d)=>arc(since(name),-.012,b,c,d)
 return {observe,since,pulse,reset}
}

function castList(cast){
 const portraits=[],used=new Set()
 function register(root,key,kind,i,id,role,face=findPortrait(root)){
   if(!face||used.has(face))return
   const actor=fittings(face,root)
   if(!actor)return
   used.add(face)
   const index=portraits.length
   portraits.push({...actor,...temperament(index),key,kind,i,id:id??face.material.userData.veteran??-1,role})
 }
 register(cast.actor.model,'hero','hero',-1,-1,'Abhimanyu')
 for(const [i,u] of cast.unit.entries())register(u.group,'unit'+i,'guard',i,i)
 for(const [i,o] of cast.foes.entries()){
   register(o.group,'foe'+i,i>=2&&i<4?'archer':'extra',i-2)
 }
 if(cast.world.prince)register(cast.world.prince.driver.root,'driver','driver',0,7,'Sumitra')
 for(const [i,o] of (cast.world.cars||[]).entries())register(o.driver.root,'cart'+i,'driver',i+1,7)
 // Register the rest of the foreground cast, including elephant crews.
 // Do not register the dormant film actor in a Journey scene.
 cast.world.stage.root.traverse(o=>{
   if(o.userData.portraitPiece!=='face'||o.isSkinnedMesh)return
   register(o.parent,'seat'+portraits.length,'extra',-1,undefined,undefined,o)
 })
 return portraits
}
function attention(actor,cast,s,hero){
 const {kind,i}=actor
 if(s.id==='boarding'){
   const contest=cast.raid?.targets?.contest
   if(!contest?.q)return null
   if(kind==='hero'){
     const q=contest.q
     const weight=1-ease(q.contact,.19,.8)
     if(weight===0)return null
     const mark=cast.performers.rivals[2].eye()
     const clasp=arc(q.d,-.343,-.171,.016,.241)*.78+arc(q.t,2.654,2.75,2.921,3.03)*.39
     return mark?.lerp(contest.clasp,clasp)
   }
   if(kind==='guard'&&i===2)return hero.position()
 }
 if(kind==='guard'&&s.men?.some(q=>q.i===i&&q.hp>0))return hero.position()
 if(kind==='archer'&&s.riders?.[i]?.hp)return hero.position()
 if(kind==='hero'&&s.foe?.hp&&cast.performers?.rivals?.[s.foe.i])return cast.performers.rivals[s.foe.i].eye()
 return null
}
export function attachFaces(cast,options={}){
 const actors=castList(cast)
 if(!actors.length||actors[0].kind!=='hero')throw Error('Abhimanyu portrait or eye fittings unavailable')
 const events=memory()
 // The original mixer iterates per mesh, including aliases. Give each
 // secondary writer scratch space for that call only. The primary array
 // contains exactly one blend, even for Blink which has no oral copy.
 const aliases=[]
 for(const actor of actors){
   const seen=new Set()
   for(const o of [actor.face,...actor.parts.filter(m=>m!==actor.face)]){
     const w=o.morphTargetInfluences
     if(!w)continue
     if(seen.has(w))aliases.push({o,w,scratch:w.slice()})
     seen.add(w)
   }
 }
 function mixOnce(mixer,s){
   if(!state.enabled)return mixer(s)
   for(const {o,w,scratch} of aliases){
     for(let i=0;i<w.length;i++)scratch[i]=w[i]
     o.morphTargetInfluences=scratch
   }
   try{return mixer(s)}finally{for(const {o,w} of aliases)o.morphTargetInfluences=w}
 }
 const hero=actors[0]
 const state={level:options.level||null,fitLids:options.fitLids,cpuDeform:options.cpuDeform!==false,subject:options.subject||'hero',simulation:options.simulation||{},enabled:options.enabled!==false,rendering:options.rendering!==false,acting:!!options.acting,probe:null,actors,mixOnce,prepare,prewarm,update,reset,dispose}
 // Fit foreground opponents before their first close-up. Binding
 // creates the contact fields and material variants, independent of pose.
 async function prewarm(s,yieldTask){
   await prepareSkin(hero)
   await yieldTask()
   hero.rig??=await preparePortrait(hero)
   const near=actors.filter(a=>['guard','archer','driver'].includes(a.kind))
   for(const a of near){
     await yieldTask()
     await prepareSkin(a)
     a.rig??=await preparePortrait(a)
     await yieldTask()
     a.rig.deform(s,state.rendering,null,state.simulation,false,false)
     a.rig.recover()
     a.tissue=null
   }
   if(!state.cpuDeform)return
   await yieldTask()
   await hero.rig.prepareDetails(state.simulation,yieldTask)
   // Exercise a blink and a braced jaw before combat. A resting face
   // doesn't touch the lid, cheek or oral contact paths. Use private
   // timing and restore every shared animation channel after sampling.
   const portraits=[hero,...near]
   function fit(a,sample,held,i=0){
     if(held&&(!visible(a.face)||!visible(a.socket)))return
     a.rig.recover()
     const {morphTargetInfluences:w,morphTargetDictionary:d}=a.face
     const saved=w.slice(),tissue=a.tissue
     try{
       a.tissue=null
       sample.elapsed=i/60
       if(d.Blink!=null)w[d.Blink]=.19*(i%5+1)
       if(d.Guard!=null)w[d.Guard]=i%2?.9:.22
       if(d.Cry!=null)w[d.Cry]=((i+1)%4)*.21
       if(d.Brace!=null)w[d.Brace]=(i%3)*.25
       a.rig.deform(sample,state.rendering,a===hero?'live':null,state.simulation,true,true)
     }finally{
       a.rig.recover()
       for(let i=0;i<w.length;i++)w[i]=saved[i]
       a.tissue=tissue
     }
   }
   function closeUps(held){
     const sample={...held}
     for(const a of portraits)fit(a,sample,true)
   }
   closeUps.prime=async()=>{
     const sample={...s}
     for(const a of portraits){
       const count=a===hero||a===near[0]?12:1
       for(let i=0;i<count;i++){
         await yieldTask()
         fit(a,sample,false,i)
       }
     }
   }
   return closeUps
 }
 function prepare(){
   for(const a of actors)a.rig?.recover()
 }
 // One shared idle slot for the hero and the closest approaching portrait.
 // Never put speculative work on the presentation path or queue a backlog.
 let idle=null,nextFace,nextHero,lastRead=0
 const idleOptions={timeout:22}
 // Some WebKit builds have no idle callbacks. Keep those reads outside
 // the frame loop too, with one pending timer and a short time budget.
 const idleAPI=typeof requestIdleCallback==='function'
 const timerSlice={timeRemaining:()=>0,didTimeout:true}
 function prefetch(deadline){
   idle=null
   if(!nextHero&&!nextFace)return
   const spare=deadline.timeRemaining()
   const start=performance.now()
   // On a busy display even a whole melee exchange can pass without a
   // usable idle deadline. Allow one short, bounded slice in that case.
   // Chrome can also fire a callback with almost no time left *before*
   // the timeout, so measure the gap between reads as well.
   const late=state.simulation.lateFrame
   const overdue=late?start-lastRead>=60:deadline.didTimeout||start-lastRead>=idleOptions.timeout
   if(spare<1.5&&!overdue)return
   lastRead=start
   const limit=!idleAPI?.35:late?(spare<1.5?.3:.65):1.8
   if(!nextHero){
     nextFace(start+Math.min(limit,.55))
     return
   }
   // A hidden hero's dense bank is several times the size of a driver's.
   // Give it a slice every available refresh. Both reads share a deadline
   // and leave at least a millisecond for browser work.
   const budget=Math.min(limit,spare<1.5?.9:spare-1)
   nextHero(start+budget*(nextFace ? .75 : 1),true)
   if(nextFace&&performance.now()<start+budget)nextFace(start+budget)
 }
 function reset(){
   if(idle!==null){if(idleAPI)cancelIdleCallback(idle);else clearTimeout(idle)}
   idle=null;nextHero=nextFace=null;lastRead=performance.now()
   events.reset()
   for(const a of actors){
     a.rig?.restore()
     a.rig?.solver?.reset()
     a.tissue=null
     a.current=null
   }
 }
 function update(s,frameEvents=[]){
   events.observe(s,frameEvents)
   const camPos=options.camera?.position
   let candidate,distance=25
   for(const a of actors){
     if(!state.enabled){a.rig?.restore();a.current=null;continue}
     if(!visible(a.face)||!visible(a.socket)){
       // A departing rider can stop receiving Vigil before his other
       // targets are reset. Keep his dormant oral copies coherent too.
       a.rig?.sync()
       continue
     }
     const isHero=a.kind==='hero'
     let distSq=0,head
     if(camPos&&!isHero){
       head=a.position()
       distSq=head.distanceToSquared(camPos)
       if(distSq>25){
         a.rig?.sync()
         continue
       }
     }
     const nearClose=!isHero&&(state.cpuDeform||state.closeCast)&&distSq<7.84&&(!head||!options.inView||options.inView(head))
     if(!isHero&&!nearClose&&!state.acting&&!state.probe){
       if(a.rig){
         // In a melee the closest head can be a fallen guard at the
         // camera's feet. Prepare the opponent in the next reverse shot.
         const score=a.kind==='guard'&&s.foe?.hp&&s.foe.i===a.i?-1:distSq
         if(score<distance&&a.rig.readAhead){distance=score;candidate=a.rig.readAhead}
         a.current=a.rig.deform(s,state.rendering,null,state.simulation,false,false)
         a.legacy=a.current.source
       }
       continue
     }
     a.rig??=bindPortrait(a)
     if(!state.acting&&!state.probe){
       const level=state.subject===a.key||state.subject==='all'?state.level:null
       const baseFit=state.fitLids!==undefined?Boolean(state.fitLids):!!state.level
       const fitLids=isHero?baseFit:((baseFit||state.closeCast)&&distSq<6.25)
       const useCpu=isHero?(!!level||fitLids||state.cpuDeform):nearClose
       a.current=a.rig.deform(s,state.rendering,level,state.simulation,fitLids,useCpu)
       a.legacy=a.current.source
       continue
     }
     a.current=direct(a,s,events,{contest:cast.raid?.targets?.contest?.q,sampler:options.sampleSpeech,probe:state.probe})
     a.legacy=a.rig.pose(a.current,attention(a,cast,s,hero),state.rendering)
   }
   // A live hero close-up can be followed by a reverse shot of the
   // driver or opponent. Keep preparing the nearest *inactive* actor
   // during that shot, even though the hero is already up to date.
   if(s.mode==='play'&&state.simulation.allowAhead!==false&&(idleAPI||typeof window!=='undefined')){
     const hidden=state.simulation.trackHidden&&hero.rig?.readAhead
     nextHero=hidden
     nextFace=(hidden||state.cpuDeform)&&candidate
     if(idle===null&&(nextHero||nextFace)){
       idle=idleAPI?requestIdleCallback(prefetch,idleOptions):setTimeout(prefetch,0,timerSlice)
     }
   }else nextHero=nextFace=null
 }
 function dispose(){
   reset()
   for(const a of actors)a.rig?.dispose()
 }
 return state
}
