import * as T from 'three'
export function handStudy(stage,camera,draw,composer) {
 const a=stage.nativeHero, root=a.root, anim=new T.AnimationMixer(a.model)
 for(const f of stage.fight.foes)f.group.visible=false
 stage.hero.root.visible=false
 root.visible=true;root.position.set(0,-.02,0);root.rotation.y=Math.PI/2
 const byName=k=>a.model.getObjectByName(k)
 return ({side='Right',time=.12,id=2,view=[.19,.09,.37],target=[0,0,0],fov=37})=>{
  anim.stopAllAction()
  const c=anim.clipAction(a.clips[id]).play()
  c.time=time;c.paused=true;anim.update(0)
  const wrist=byName('JO'+side+'Wrist1')
  const p=wrist.localToWorld(new T.Vector3(side==='Right'?.03:-.03,.101,.007))
  const eye=p.clone().add(new T.Vector3(...view))
  camera.position.copy(eye);camera.lookAt(p.add(new T.Vector3(...target)))
  camera.near=.025;camera.fov=fov;camera.updateProjectionMatrix()
  a.features.update(time,camera,{})
  composer.resetHistory()
  for(let i=0;i<9;i++)draw(0)
  return {focus:p.toArray(),fore:byName('JO'+side+'LowerArm1').getWorldPosition(new T.Vector3()).toArray()}
 }
}

