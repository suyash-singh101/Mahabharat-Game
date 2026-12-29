import * as T from 'three'
import {rigid,droppedWeapons} from '../akasha/drop.mjs'
import {vec} from '../native-rig/anatomy.mjs'

// Retain the extremities of the curved steel, pommel, disc and crossguard
// in the grip's coordinate system. In the dirt the sword rocks on these
// points independently of the fallen arm and the shield.
function profile(sword){
  const axis=vec(.28746,.979875,.032).normalize(),origin=vec(.061,.307,0)
  const bins=new Map(),point=vec()
  const keep=(key,value)=>{
    if(!bins.has(key)||bins.get(key).value<value)bins.set(key,{value,point:point.clone()})
  }
  sword.updateWorldMatrix(true,true)
  const inv=sword.matrixWorld.clone().invert(),matrix=new T.Matrix4()
  sword.traverse(o=>{
    if(!o.isMesh)return
    const pos=o.geometry.attributes.position
    matrix.multiplyMatrices(inv,o.matrixWorld)
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(matrix).sub(origin)
      const n=Math.floor(point.dot(axis)*15)*4
      keep(n,point.x);keep(n+1,-point.x);keep(n+2,point.z);keep(n+3,-point.z)
    }
  })
  return {axis,origin,points:Array.from(bins.values(),x=>x.point)}
}

export function loosen(f,sword,soil){
  const gear=droppedWeapons(f,soil)
  let blade,shape,released
  function reset(){released=blade=null;gear.reset()}
  function launch(p){
    if(released===p)return
    released=p
    if(!p.broken)gear.loose(p)
    shape??=profile(sword)
    blade=rigid(sword,shape,0,soil)
    const side=vec(-Math.cos(p.yaw),0,Math.sin(p.yaw))
    const impulse=vec(Math.sin(p.pushYaw),.146,Math.cos(p.pushYaw))
    const spin=side.clone().multiplyScalar(1.47).addScaledVector(impulse,-2.22)
    spin.y=2.916
    const velocity=side.multiplyScalar(1.316).addScaledVector(impulse,.751)
    velocity.y=.475
    blade.launch(velocity,spin)
  }
  function pose(p,age){
    if(!p.broken)gear.pose(age)
    blade.pose(age)
  }
  return {reset,launch,pose}
}
