import * as T from 'three'
import {finishSteps} from './loading.mjs'
import {waitForGPU} from './warmup.mjs'

// A context restore still has a synchronous contract. At startup, separate
// the six views and the roughness filter with non-blocking driver fences.
export function fieldProbe(renderer,scene,stage,gi){
 return finishSteps(capture(renderer,scene,stage,gi,false))
}
export async function bakeFieldProbe(renderer,scene,stage,gi){
 const steps=capture(renderer,scene,stage,gi,true)
 try{
  while(!steps.next().done)await waitForGPU(renderer)
 }finally{steps.return()}
}

// Mirror the zero-blur path of PMREMGenerator.fromScene. Fill its original
// half-float source directly, with no extra resampling or second cubemap.
function* captureFaces(renderer,scene,generator,position){
 generator._setSize(512)
 const source=generator._getSourceTarget(true)
 const camera=new T.CubeCamera(.11,510,source)
 camera.position.copy(position)
 camera.updateMatrixWorld()
 camera.coordinateSystem=renderer.coordinateSystem
 camera.updateCoordinateSystem()
 const {autoClear,autoClearColor,autoClearDepth,autoClearStencil}=renderer
 const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
 const xr=renderer.xr.enabled,bg=scene.background
 const mipmaps=source.texture.mipmapsAutoUpdate
 try{
   renderer.xr.enabled=false
   renderer.autoClear=renderer.autoClearColor=renderer.autoClearDepth=renderer.autoClearStencil=true
   if(bg===null)scene.background=renderer.getClearColor(new T.Color())
   for(let i=0;i<6;i++){
     source.texture.mipmapsAutoUpdate=i===5&&mipmaps
     renderer.setRenderTarget(source,i,0)
     renderer.render(scene,camera.children[i])
     yield
   }
   source.texture.needsPMREMUpdate=true
 }finally{
   source.texture.mipmapsAutoUpdate=mipmaps
   renderer.setRenderTarget(target,face,level)
   renderer.xr.enabled=xr
   Object.assign(renderer,{autoClear,autoClearColor,autoClearDepth,autoClearStencil})
   scene.background=bg
 }
 const result=generator._allocateTarget()
 try{generator._applyPMREM(result)}
 catch(error){result.dispose();throw error}
 return result
}

// One bounce from the world the player sees. Capture from breastplate
// height on the combat line, using the open-sky probe for this first pass.
// Moving fighters must never leave frozen silhouettes in polished steel.
function* capture(renderer,scene,stage,gi,incremental){
 const generator=new T.PMREMGenerator(renderer)
 const {shadowMap}=renderer
 const hidden=[stage.hero?.root,stage.nativeHero.root,stage.silk.mesh,...(stage.hem?.meshes??[]),stage.car.cart,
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
  if(incremental&&generator._getSourceTarget&&generator._allocateTarget&&generator._applyPMREM&&generator._setSize){
    yield
    field=yield* captureFaces(renderer,scene,generator,position)
  }else field=generator.fromScene(scene,0,.11,510,{position,size:512})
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
