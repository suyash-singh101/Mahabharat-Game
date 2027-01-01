import {fileURLToPath} from 'node:url'
import {pack,inputs} from './pack.mjs'

const module=fileURLToPath(new URL('catalog.mjs',import.meta.url))

export function delivery(faceMedia,packed){
  let manifest
  return {
    name:'dusk-delivery',
    apply:'build',
    async buildStart(){
      const result=await pack(inputs(faceMedia),(fileName,source)=>{
        this.emitFile({type:'asset',fileName,source})
      })
      manifest=result.manifest
      packed.clear()
      for(const key of Object.keys(manifest))packed.add(key)
    },
    load(id){
      if(id!==module)return
      return [
        'export const catalog='+JSON.stringify(manifest),
        // Recreate the worker offline after WebGL loss, even when its
        // previous WASM heaps have been released to make room for play.
        "export {default as Decoder} from './worker.mjs?worker&inline'",
        "export const fallback=()=>import('./assemble.mjs')",
      ].join('\n')
    },
  }
}
