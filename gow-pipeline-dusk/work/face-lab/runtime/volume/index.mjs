import {takeKey} from './record.mjs'
import {body,resolutions,surfaceModel} from './model.mjs'
import {binding} from './binding.mjs'
import {atlas} from '../follicles.mjs'
// Local module only. No Emscripten loader or WebGPU initialisation.
let binary
const defaultWasm='./'+'tissue.wasm'
export async function loadVolume(url){
 if(binary)return binary
 const src=url??new URL(defaultWasm,import.meta.url)
 const res=await fetch(src)
 if(!res.ok)throw Error('Missing local tissue module '+res.status)
 binary=await WebAssembly.compile(await res.arrayBuffer())
 return binary
}
export function mountVolume(actor,level='live',options={},include){
 if(level==='baked')return playback(actor,options)
 const code=options.code||binary
 if(!resolutions[level])throw Error('Unknown tissue resolution '+level)
 if(!code)throw Error('Await loadVolume before enabling volumetric deformation')
 const start=performance.now()
 const head=atlas(actor.face),model=body(code,actor.face,level,{...options,socket:actor.socket})
 const layer=binding(model,actor,head,include)
 model.signature.totalMs=performance.now()-start
 let bakedModel=null,bakedLayer=null,activeModel=model
 return {get model(){return activeModel},level,reset(){model.reset();activeModel=model},get signature(){return activeModel.signature},stats:()=>activeModel.stats(),
   track(p,s,config){
     if(activeModel!==model){model.reset();activeModel=model}
     model.advance(p,s,config,true)
   },
   pose(p,s,config={}){
     const track=level==='live'&&!config.noBaked?config.takes?.get(takeKey(s.id,actor.key)):null
     const match=track?.match(actor,p,s)
     if(match){
       // The campaign takes share a topology with the live solver. Reuse
       // the embedding, keeping playback samples out of WASM solver state.
       const sig=track.info.signature
       if(!bakedModel||sig.level!==bakedModel.signature.level||sig.n!==bakedModel.n){
         if(sig.level===level&&sig.n===model.n){
           bakedModel={n:model.n,fit:model.fit,tbl:model.tbl,delta:new Float32Array(model.n*3),stress:new Float32Array(model.n*4),chrono:{}}
           bakedLayer=layer
         }else{
           bakedModel=surfaceModel(sig,actor.face)
           bakedLayer=binding(bakedModel,actor,head)
         }
       }
       bakedModel.signature=sig
       track.unpack(match,bakedModel)
       bakedLayer.resolve(p,config.gain??1,bakedModel)
       activeModel=bakedModel
       p.recorded=true
       return
     }
     if(activeModel!==model)model.reset()
     model.advance(p,s,config)
     layer.resolve(p,config.gain??1)
     activeModel=model
   }}
}

function playback(actor,options){
 let clip,layer,model,live,active
 return {level:'baked',get model(){return active},get signature(){return active?.signature},
   reset(){live?.reset();active=null},
   stats:()=>active?.stats(),
   pose(p,s,config={}){
     const track=config.takes?.get(takeKey(s.id,actor.key))
     const match=track?.match(actor,p,s)
     if(match){
       if(clip!==track){
         model=surfaceModel(track.info.signature,actor.face)
         layer=binding(model,actor,atlas(actor.face))
         clip=track
       }
       track.unpack(match,model)
       layer.resolve(p,config.gain??1)
       active=model
       p.recorded=true
       return
     }
     live??=mountVolume(actor,'live',options)
     if(active!==live.model)live.reset()
     live.pose(p,s,config)
     active=live.model
   }
 }
}
