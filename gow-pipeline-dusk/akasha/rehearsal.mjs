import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createCombat} from '../combat.mjs'
import {replayInputs} from '../native-rig/pilot.mjs'


const v=(...xyz)=>new T.Vector3(...xyz)
const decoder=new GLTFLoader().register(parser=>{
  parser.json.materials=parser.json.materials.map(({name})=>({name}))
  return {name:'GeometryOnly'}
})
const loader={async loadAsync(path){
  const data=readFileSync(new URL(path.replace(/^\/gow-pipeline-dusk\//,''),new URL('../',import.meta.url)))
  return decoder.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}}
import {forgeTalwar} from './talwar.mjs'
import {lineDhal} from './grip.mjs'

// Same geometry and construction order as the WebGL stage, without loading
// texture images. Advance inputs at 120 Hz and vary only presentation timing.
export async function rehearsal(soil=()=>0){
 const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(43,16/9,.1,260),target=v()
 const hero={root:new T.Group(),model:(await loader.loadAsync('assets/Abhimanyu.glb')).scene,features:{update(){}}}
 scene.add(root)
 hero.root.name='Abhimanyu'
 root.add(hero.root)
 hero.root.add(hero.model)
 const gl=await loader.loadAsync('assets/Abhimanyu-Grip.glb')
 const byId=[],initial=[]
 gl.scene.traverse(o=>{
  const i=gl.parser.associations.get(o)?.nodes
  if(i!=null)byId[i]=o
  if(o.isBone)initial.push([o,o.position.clone(),o.quaternion.clone()])
 })
 const nativeHero={model:gl.scene,root:new T.Group(),byId,clips:gl.animations,features:{update(){}},reset(){
  this.root.position.set(0,0,0);this.root.quaternion.identity();this.model.position.set(0,0,0)
  for(const [o,p,q] of initial){o.position.copy(p);o.quaternion.copy(q)}
 }}
 nativeHero.root.add(nativeHero.model);root.add(nativeHero.root);nativeHero.root.visible=false
 const N=n=>gl.scene.getObjectByName(n)
 const fight=await createCombat({hero,nativeHero,root,scene,soil,loader,portraits:true})
 forgeTalwar(nativeHero.model)
 lineDhal(nativeHero.model)
 fight.addEffects()
 const f=fight.boss
 const actions={j:'light',l:'heavy',k:'guard',' ':'dodge'}
 const inputs=new Map(replayInputs)
 function step(i,span=1,steady=false){
   const events=[]
   for(let j=0;j<span;j++){
     const key=actions[inputs.get((i+j)/2)]
     if(key){
       f.bout.input(key,true);f.bout.input(key,false)
     }
     events.push(...f.advance(1/120,camera,target,steady))
   }
   fight.update(f.bout.s.elapsed,camera,span/120)
   return events
 }
 return {scene,root,hero,nativeHero,fight,f,N,camera,target,step}
}
