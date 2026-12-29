import * as T from 'three'

// One bounce from the world the player sees. Capture from breastplate
// height on the combat line, using the open-sky probe for this first pass.
// Moving fighters must never leave frozen silhouettes in polished steel.
export function fieldProbe(renderer,scene,stage,gi){
 const generator=new T.PMREMGenerator(renderer)
 const {shadowMap}=renderer
 const hidden=[stage.hero.root,stage.nativeHero.root,stage.silk.mesh,...(stage.hem?.meshes??[]),stage.car.cart,
  ...stage.fight.unit.map(f=>f.group),...stage.fight.foes.map(f=>f.group)]
 const exclude=hidden.filter(o=>o?.visible)
 const update=shadowMap.autoUpdate,target=renderer.getRenderTarget()
 const key=scene.getObjectByName('Bounce off the sand')
 const watt=key?.intensity
 const transport=gi.sharedUniforms.uGridControl.value
 const gains=transport.clone()
 let field
 try{
  transport.set(1,0,0,0)
  for(const o of exclude)o.visible=false
  if(key)key.intensity=0
  shadowMap.autoUpdate=false
  shadowMap.needsUpdate=true
  gi.skyMesh.material.uniforms.reflecting.value=1
  const position=new T.Vector3(-.28,1.38,.14)
  gi.skyMesh.userData.updateSky?.(renderer,position,true)
  field=generator.fromScene(scene,0,.11,510,{position,size:512})
  field.texture.name='Kurukshetra • first reflection'
 }finally{
  gi.skyMesh.material.uniforms.reflecting.value=0
  transport.copy(gains)
  generator.dispose()
  for(const o of exclude)o.visible=true
  if(key)key.intensity=watt
  renderer.setRenderTarget(target)
  shadowMap.autoUpdate=update
  shadowMap.needsUpdate=true
 }
 gi.setField(field)
}
