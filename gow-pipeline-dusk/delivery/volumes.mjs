// Once CPU-side setup has finished, the GPU is the sole reader of these
// static maps and volumes. Only compact in a renderer with an explicit
// recovery path. Sources remain in the tab and can be re-read offline.
const sources=new WeakMap()

// These buffers come from private decodes. Free their backing stores as
// soon as the last CPU consumer has finished, ahead of the first fight.
// Engines without transfer reclaim the unreachable arrays through GC.
export function releaseDecode(buffer){
  if(buffer?.byteLength>=1048576)buffer.transfer?.(0)
}

function dropPixels(t){
  releaseDecode(t.image.data?.buffer)
  t.image.data=null
}

export function restorable(texture,read){
  const state={read,uploaded:false,compact:false}
  sources.set(texture,state)
  texture.onUpdate=t=>{
    state.uploaded=true
    if(state.compact)dropPixels(t)
  }
}

export function compactTextures(...textures){
  const retained=textures.filter(t=>sources.has(t))
  for(const t of retained){
    const state=sources.get(t)
    state.compact=true
    if(state.uploaded)dropPixels(t)
  }
  return async()=>{
    for(const t of retained){
      if(t.image.data)continue
      const state=sources.get(t)
      t.image.data=await state.read()
      t.needsUpdate=true
    }
  }
}
