import {emptyRing} from './arena.mjs'
import {actionArt,actionShot} from './action.mjs'
import films from './films.json' with {type:'json'}
import {clash} from './impact.mjs'
import {asset,loadArt,sheet} from './assets.mjs'
import {tableau} from './blocking.mjs'
import {voice} from './performance.mjs'
import * as court from '../engine/cinema/court.js'
import * as field from '../engine/cinema/field.js'
import {createPromise} from '../engine/promise/shot.js'
import {createStage,ease,mix} from '../engine/promise/stage.js'
import * as opening from '../engine/cinema/sequence.js'

const grade={array:'chakravyuha',courtWide:'hastinapura',room:'palaceLayers',court:'court-shots',sage:'sanjaya',throne:'throne',palace:'palace',field:'fieldLayers',battle:'battle-shots'}
const props={...actionArt,formation:['array','plain'],duel2:['duel2','ember'],flame:['room','court'],grip:['room','court'],question:['room','court'],witness:['sage','palace'],courtWide:['courtWide','throne'],wheel:['field','battle'],soldiers:['field','battle'],elephant:['field','battle'],arena0:['homeward','arena']}
async function create(film){
 const {cuts,takes,duration}=film
 const keys=cuts.flatMap(([,name])=>props[name]||(/\d$/.test(name)?[sheet(name)]:[]))
 if(cuts.some(c=>c[8]==='shut'))keys.push('arms')
 if(cuts.some(c=>c[1]==='road2'))keys.push('pursuit')
 const art=await loadArt(keys.map(k=>grade[k]||k))
 for(const [k,name] of Object.entries(grade))art[k]=art[name]
 const memory=cuts.some(c=>c[1]==='promise')?await createPromise():null
 const cache=new Map()
 let index=-1,timer,dead=false
 function build(i){
  if(cache.has(i))return cache.get(i)
  const cut=cuts[i], [start,name,from,to]=cut
  const length=(cuts[i+1]?.[0]??duration)-start
  let current
  if(name==='black'){
   current=createStage();current.scene.background.set(0);current.pose=()=>{}
  }else if(name==='duel2')current=clash(art,length)
  else if(name==='arena0')current=emptyRing(art,cut,length,takes)
  else if(actionArt[name])current=actionShot(name,art,length)
  else if(props[name]||name==='promise'){
   const s=name==='promise'?memory:(court[name]||field[name])({...art,story:true})
   current={...s,pose(t){
    const u=Math.min(1,t/length)
    if(name==='promise'){
     s.pose(mix(from,to,u))
     s.camera.position.set(-161+74*u,-158,3390-170*u)
    }else s.pose(mix(from,to,u),voice(takes,start+t))
   },dispose(){if(s!==memory)s.dispose()}}
  }else current=tableau(art,cut,length,takes)
  cache.set(i,current)
  return current
 }
 const sequence={
  pose(seconds){
   if(dead)return
   const t=Math.max(0,Math.min(duration,seconds||0))
   const i=cuts.findLastIndex(c=>t>=c[0])
   if(index!==i){
    index=i
    clearTimeout(timer)
    for(const [j,s] of cache)if(i!==j&&j!==i+1){s.dispose();cache.delete(j)}
    if(i+1<cuts.length)timer=setTimeout(()=>{if(!dead)build(i+1)},75)
   }
   const p=build(i)
   p.pose(t-cuts[i][0])
   this.scene=p.scene;this.camera=p.camera
  },
  dispose(){
   if(dead)return
   dead=true;clearTimeout(timer)
   for(const shot of cache.values())shot.dispose()
   cache.clear();memory?.dispose()
  }
 }
 sequence.pose(0)
 return sequence
}
export function sequence(id,campaign=false){
 if(id==='opening')return {...opening,id,name:'The thirteenth day',game:true,ring:'Prologue',mixFor:()=>asset('prologue.m4a'),createSequence:opening.createOpening}
 const source=campaign&&films[id+'Game']?id+'Game':id
 let film=films[source]
 // In the campaign Sanjaya recalls the effort underneath his words.
 // The standalone version has just shown it in the previous chapter.
 if(campaign&&id==='lament')film={...film,cuts:[film.cuts[0],
  [4.06,'earth0',1.24,-63,33,1.055,0,0,'recall'],
  [8.03,'witness',11.16,15.03],...film.cuts.slice(2)]}
 if(!film)throw Error('Unknown sequence '+id)
 const {duration,cuts,game,ring,name,subtitles}=film
 return {id,duration,name,game,ring,cuts,createSequence:()=>create(film),
  cueAt:t=>subtitles.find(c=>t>=c.start&&t<c.end)||null,
  mixFor:()=>asset(source+'.m4a'),
  fade:t=>ease(t,0,id==='lament'?1.93:.16)*(1-ease(t,duration-(id==='lament'?2.27:id==='stand'?.41:.26),duration))}
}
export const library=['opening',...Object.keys(films).filter(id=>!id.endsWith('Game'))].map(id=>sequence(id))
export const campaign=library.filter(x=>x.game).map(x=>sequence(x.id,true))
