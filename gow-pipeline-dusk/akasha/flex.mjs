import {gameBytes} from '../delivery/client.mjs'
// Animation clips remain in the existing mixer. Only the seven rotation
// channels change. All local axes, translations, durations and gait events
// are untouched, including the first and last key of every loop.
import {DefaultLoadingManager} from 'three'
export async function loadFlex(){
 return new Float32Array(await gameBytes(DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Flex.bin')))
}
export function trunkKeys(clip){
 return Array.from({length:7},(_,j)=>clip.tracks.find(t=>t.name==='Trunk'+j+'.quaternion'))
}
export function applyFlex(animations,poses,raised){
 let first=raised?poses.length/2:0
 for(const clip of animations)for(const t of trunkKeys(clip)){
  const start=first
  first+=t.values.length
  t.values.set(poses.subarray(start,first))
 }
 if(first!==(raised?poses.length:poses.length/2))throw Error('Mismatched trunk motion')
}
