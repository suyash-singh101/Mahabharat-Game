import assert from 'node:assert/strict'
import {Scene,Group,Mesh,PerspectiveCamera,BoxGeometry,MeshBasicMaterial} from 'three'
import {motion} from '../../akasha/motion.mjs'

const scene=new Scene(),camera=new PerspectiveCamera()
const hero=new Group(),tree=new Mesh()
const body=new BoxGeometry(),skin=new MeshBasicMaterial()
scene.add(hero,tree)
hero.visible=false
let writes=0
for(let i=0;i<52;i++){
  const face=new Mesh(body,skin)
  // Portrait surface.mjs exposes a setter which also changes the live
  // material when called on an object inheriting from the mesh.
  Object.defineProperty(face,'material',{get:()=>skin,set:()=>{writes++}})
  hero.add(face)
}
const effect=motion(scene,{root:scene,nativeHero:{root:hero},silk:{},fight:{unit:[],foes:[]}})
let draws=0,calls=0
const renderer={
  shadowMap:{enabled:true},
  async compileAsync(group,view){
    assert.equal(renderer.shadowMap.enabled,false)
    assert.equal(view,camera)
    assert.ok(view.layers.isEnabled(8))
    calls++
    for(const proxy of group.children){
      assert.equal(proxy.material.name,'Previous pose')
      assert.equal(proxy.geometry,body)
      assert.equal(proxy.parent,hero)
      draws++
    }
  }
}
await effect.prewarm(renderer,camera)
assert.equal(draws,52)
assert.ok(calls>1)
assert.equal(writes,0)
assert.equal(camera.layers.mask,1)
assert.equal(hero.visible,false)
assert.equal(renderer.shadowMap.enabled,true)
renderer.compileAsync=()=>{throw Error('compile failed')}
await assert.rejects(effect.prewarm(renderer,camera),/compile failed/)
assert.equal(camera.layers.mask,1)
assert.equal(renderer.shadowMap.enabled,true)
assert.equal(writes,0)
effect.dispose()
console.log('Motion warm-up kept live materials, shadow settings and camera layers intact')
