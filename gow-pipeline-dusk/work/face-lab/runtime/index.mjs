// Integration point. The only things written during playback are portrait
// buffers, facial channels, eye rotations and the lab's own material uniforms.
import {direct,temperament} from './acting.mjs'
import {arc,clamp,ease,mix} from './math.mjs'
import {bindPortrait,findPortrait,fittings,visible} from './rig.mjs'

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
 const state={level:options.level||null,fitLids:options.fitLids,cpuDeform:options.cpuDeform!==false,subject:options.subject||'hero',simulation:options.simulation||{},enabled:options.enabled!==false,rendering:options.rendering!==false,acting:!!options.acting,probe:null,actors,mixOnce,prepare,update,reset,dispose}
 function prepare(){
   for(const a of actors)a.rig?.recover()
 }
 function reset(){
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
   for(const a of actors){
     if(!state.enabled){a.rig?.restore();a.current=null;continue}
     if(!visible(a.face)||!visible(a.socket)){
       // A departing rider can stop receiving Vigil before his other
       // targets are reset. Keep his dormant oral copies coherent too.
       a.rig?.sync()
       continue
     }
     const isHero=a.kind==='hero'
     let distSq=0
     if(camPos&&!isHero){
       distSq=a.position().distanceToSquared(camPos)
       if(distSq>25){
         a.rig?.sync()
         continue
       }
     }
     const nearClose=!isHero&&state.cpuDeform&&distSq<7.84
     if(!isHero&&!nearClose&&!state.acting&&!state.probe){
       if(a.rig){
         a.current=a.rig.deform(s,state.rendering,null,state.simulation,false,false)
         a.legacy=a.current.source
       }
       continue
     }
     a.rig??=bindPortrait(a)
     if(!state.acting&&!state.probe){
       const level=state.subject===a.key||state.subject==='all'?state.level:null
       const baseFit=state.fitLids!==undefined?Boolean(state.fitLids):!!state.level
       const fitLids=isHero?baseFit:(baseFit&&distSq<6.25)
       const useCpu=isHero?(!!level||fitLids||state.cpuDeform):nearClose
       a.current=a.rig.deform(s,state.rendering,level,state.simulation,fitLids,useCpu)
       a.legacy=a.current.source
       continue
     }
     a.current=direct(a,s,events,{contest:cast.raid?.targets?.contest?.q,sampler:options.sampleSpeech,probe:state.probe})
     a.legacy=a.rig.pose(a.current,attention(a,cast,s,hero),state.rendering)
   }
 }
 function dispose(){
   reset()
   for(const a of actors)a.rig?.dispose()
 }
 return state
}
