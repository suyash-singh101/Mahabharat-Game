import * as T from 'three'

// Once a fighter settles, keep the actual pose, helmet, broken shield
// and weapon on the ground. The next file can reuse all three live rigs.
// Frozen poses share vertex buffers and coarse indices. Each has its own
// bone palette and cloth, with no running animation or shadow re-render.
export function fallenFile(world){
  const {scene,stage}=world
  const fixed=new T.Group()
  fixed.name='After the charge'
  scene.add(fixed)
  const entries=[],byRange=new WeakMap()
  const camera=world.camera
  const project=new T.Matrix4(),frustum=new T.Frustum()
  const inverse=new T.Matrix4()
  function geometry(o,cloth){
    const g=o.geometry
    if(o.name.startsWith('Brocade')){
      const copy=g.clone()
      copy.computeBoundingSphere()
      cloth.push(copy)
      return copy
    }
    if(!g.index)return g
    const {start,count}=g.drawRange
    let ranges=byRange.get(g)
    if(!ranges){ranges=new Map();byRange.set(g,ranges)}
    const key=start+'-'+count
    if(ranges.has(key))return ranges.get(key)
    const level=g.userData.noShield?null:stage.detail?.snapshot?.(o,.00688)
    const from=level?.ends.get(start),to=level?.ends.get(Math.min(g.index.count,start+count))
    const coarse=from!=null&&to!=null
    const local=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(g.attributes))local.setAttribute(name,attribute)
    local.morphAttributes=g.morphAttributes
    local.morphTargetsRelative=g.morphTargetsRelative
    local.setIndex(coarse?level.index:g.index)
    local.setDrawRange(coarse?from:start,coarse?to-from:count)
    if(g.boundingSphere)local.boundingSphere=g.boundingSphere.clone()
    ranges.set(key,local)
    return local
  }
  function release(item){
    for(const sk of item.bones.values())sk.dispose()
    for(const g of item.cloth)g.dispose()
    fixed.remove(item.root)
    entries.splice(entries.indexOf(item),1)
  }
  function reset(){
    while(entries.length)release(entries[0])
  }
  function record(p,group){
    if(!stage.detail?.snapshot||entries.some(o=>o.source===p))return
    const root=new T.Group(),cloth=[],bones=new Map()
    const centre=new T.Vector3(p.x,world.soil(p.x,p.z)+.27,p.z)
    const bounds=new T.Sphere(centre,2.56)
    root.visible=false;root.name=p.name;root.userData.sleeping=true
    group.updateWorldMatrix(true,true)
    group.traverseVisible(o=>{
      if(!o.isMesh||o.isInstancedMesh||o.geometry.drawRange.count===0)return
      const g=geometry(o,cloth)
      const mesh=o.isSkinnedMesh?new T.SkinnedMesh(g,o.material):new T.Mesh(g,o.material)
      mesh.name='Fallen • '+o.name
      mesh.receiveShadow=o.receiveShadow
      mesh.renderOrder=o.renderOrder
      mesh.matrixAutoUpdate=false
      mesh.matrix.copy(o.matrixWorld)
      mesh.matrixWorld.copy(o.matrixWorld)
      mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale)
      if(o.isSkinnedMesh){
        if(!bones.has(o.skeleton)){
          const pose=o.skeleton.clone()
          pose.update()
          pose.update=()=>{}
          bones.set(o.skeleton,pose)
        }
        mesh.bindMode=o.bindMode
        mesh.bind(bones.get(o.skeleton),o.bindMatrix)
        mesh.boundingSphere=bounds.clone().applyMatrix4(inverse.copy(o.matrixWorld).invert())
      }
      if(o.morphTargetInfluences)mesh.morphTargetInfluences=o.morphTargetInfluences.slice()
      root.add(mesh)
    })
    fixed.add(root)
    entries.push({source:p,bones,root,cloth,bounds})
  }
  function update(s){
    if(!entries.length)return
    // Retire older bodies only outside the view. Do not disappear in
    // the middle of a turn, or show both the final live and saved pose.
    frustum.setFromProjectionMatrix(project.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(let i=0;i<entries.length;i++){
      const item=entries[i]
      const live=s.men.includes(item.source)
      const near=frustum.intersectsSphere(item.bounds)
      if(!live&&!near&&entries.length>6&&i<entries.length-4){
        release(item);i--;continue
      }
      item.root.visible=!s.mounted&&!live
    }
    if(entries.length>10){
      const old=entries.find(item=>!s.men.includes(item.source))
      if(old)release(old)
    }
  }
  return {record,reset,update,root:fixed}
}
