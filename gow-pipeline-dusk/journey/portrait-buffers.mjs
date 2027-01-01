import {BufferAttribute,DynamicDrawUsage} from 'three'

// The solver owns one set of float arrays. Let WebGL read the previous
// frame's vertex buffers while the CPU sends the next pose to a second
// set. Both attributes view the very same data. No vertex copy, extra
// simulation step, fence wait or delay to the displayed expression.
const channels=['position','normal','faceStress','facePad']

export function portraitBuffers(actors){
 const states=new WeakMap(),swaps=[]
 function current(a){
   let state=states.get(a)
   if(!state){
     states.set(a,{version:a.version,spare:null,active:a})
     return a
   }
   if(state.version===a.version)return state.active
   state.version=a.version
   if(state.active!==a){state.active=a;return a}
   let spare=state.spare
   if(!spare||spare.array!==a.array){
     spare=state.spare=new BufferAttribute(a.array,a.itemSize,a.normalized)
     spare.setUsage(a.usage)
     spare.gpuType=a.gpuType
     spare.name=a.name
   }
   // The skin, tissue and cheek ranges include every possible write
   // since the rest pose, even after several frames outside the camera.
   spare.clearUpdateRanges()
   for(const range of a.updateRanges)spare.updateRanges.push(range)
   spare.needsUpdate=true
   state.active=spare
   return spare
 }
 function begin(){
   for(const actor of actors){
     const attrs=actor.face.geometry.attributes
     for(const key of channels){
       const a=attrs[key]
       if(a?.usage!==DynamicDrawUsage||a.count<2000||!a.isBufferAttribute)continue
       const draw=current(a)
       if(draw===a)continue
       swaps.push(attrs,key,a)
       attrs[key]=draw
     }
   }
 }
 function end(){
   // All shadow, reflection and motion passes see the same pose.
   // Restore the CPU bindings before the next animation tick.
   while(swaps.length){
     const a=swaps.pop(),key=swaps.pop(),attrs=swaps.pop()
     attrs[key]=a
   }
 }
 return {begin,end}
}
