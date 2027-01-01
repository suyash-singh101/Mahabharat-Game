import {settings,sceneById,checkpointId} from './story.mjs'
import {clamp} from './math.mjs'

const settingsKey='kurukshetra.preferences.1'
const progressKey='kurukshetra.campaign.1'
const read=(key)=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
const write=(key,data)=>{try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}}
const initial={
  difficulty:'warrior',quality:'balanced',assist:false,steady:false,hints:true,vibration:true,
  subtitles:true,volume:.85,music:.72,effects:1,muted:false,brightness:1
}
export function profile(params){
  const study=params.has('capture'),ui=!study||params.has('ui')
  const persist=!study||params.has('save')
  const saved=persist?read(settingsKey):null
  const flags={...initial,steady:matchMedia('(prefers-reduced-motion: reduce)').matches}
  for(const [key,value] of Object.entries(initial)){
    if(!saved||typeof saved[key]!==typeof value)continue
    flags[key]=typeof value==='number'?clamp(saved[key],key==='brightness'?.7:0,key==='brightness'?1.31:1):saved[key]
  }
  if(params.has('quality'))flags.quality=params.get('quality')
  if(!['fast','balanced','ultra'].includes(flags.quality))flags.quality=initial.quality
  if(!Object.hasOwn(settings,flags.difficulty))flags.difficulty=initial.difficulty
  Object.assign(flags,{study,ui,device:matchMedia('(pointer:coarse)').matches?'touch':'keys',
    interludes:ui||params.has('films'),sound:ui||params.has('sound')})
  const prefs=()=>Object.fromEntries(Object.keys(initial).map(k=>[k,flags[k]]))
  const progress=persist?read(progressKey):null
  const save=progress?.save
  if(save)save.id=checkpointId(save.id)
  const ok=save?.version===1&&sceneById[save.id]?.checkpoint&&save.hp>=1&&save.hp<=100&&
    [save.elapsed,save.time,save.hp,save.charge,save.meters,save.lane,save.hero?.x,save.hero?.z,save.hero?.yaw].every(Number.isFinite)
  return {
    flags,progress:ok?progress:null,available:true,
    update(){if(persist)this.available=write(settingsKey,prefs())},
    record(save,finished=null){
      this.progress={save,finished}
      if(persist)this.available=write(progressKey,this.progress)
    }
  }
}
