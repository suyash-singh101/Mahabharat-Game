import {releaseDecode} from './volumes.mjs'
import {sliceBudget,yieldTask} from '../akasha/loading.mjs'

// A single typed view can pin the entire decoded formation, including all
// its ink maps. Keep offsets into the compressed local source for recovery.
// Only register immutable source data. Instance streams, terrain placement,
// pose parameters and other simulation data have separate owners.
function track(owner,key,texture){
  const target=texture?owner.image:owner
  const {constructor:Type,byteOffset,length}=target[key]
  const slot={target,key,Type,byteOffset,length,uploaded:false,compact:false}
  function uploaded(){
    slot.uploaded=true
    if(slot.compact)target[key]=null
  }
  if(texture)owner.onUpdate=uploaded
  else owner.onUpload(uploaded)
  return slot
}

export function formationStorage(entries,read){
  const slots=[]
  for(const squad of entries){
    const source=squad.poses.image.data.buffer
    slots.push(track(squad.poses,'data',true))
    for(const g of squad.geometry){
      const map=g.userData.print
      if(map)slots.push(track(map,'data',true))
      for(const a of [g.index,...Object.values(g.attributes)]){
        // Browsers without native half floats expand these at decode time.
        if(a.array.buffer===source)slots.push(track(a,'array',false))
      }
    }
  }
  return {
    async compact(){
      if(!slots.length||slots[0].compact)return
      const buffer=slots[0].target.data.buffer
      const budget=sliceBudget()
      for(const slot of slots){
        slot.compact=true
        const {target,key}=slot
        // A rarely visible level may first be drawn after the warm-up.
        // Give it its own small view until its first successful upload.
        target[key]=slot.uploaded?null:target[key].slice()
        if(budget())await yieldTask()
      }
      releaseDecode(buffer)
    },
    async restore(){
      if(!slots.some(s=>!s.target[s.key]))return
      const bytes=await read(),budget=sliceBudget()
      for(const {target,key,Type,byteOffset,length} of slots){
        if(target[key])continue
        target[key]=new Type(bytes,byteOffset,length).slice()
        if(budget())await yieldTask()
      }
      releaseDecode(bytes)
    },
  }
}
