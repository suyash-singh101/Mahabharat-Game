import {hinges} from '../akasha/hinges.mjs'
import {kavacha} from '../akasha/kavacha.mjs'
import {refine} from '../akasha/curves.mjs'
import {throat} from '../akasha/neck.mjs'
import {tailor,collar} from '../akasha/drape.mjs'
import {trimGloves} from './leather.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {bindPortrait,blendCollar} from './portrait.js'

// The three bosses and the vanguard share a single actor, pose bank and GPU
// resources. Keep the film on its own skeleton so seeking still works.
export async function loadNative(parent,bridge,resources){
 const loader=new GLTFLoader()
 if(resources.portraits)loader.register(resources.portraits.plugin)
 const gltf=await loader.loadAsync('/gow-pipeline-dusk/assets/Abhimanyu-Grip.glb')
 const root=new T.Group(), model=gltf.scene, byId=[], rest=[]
 root.name='Abhimanyu • combat'
 parent.add(root);root.add(model);root.visible=false
 model.traverse(o=>{
  const i=gltf.parser.associations.get(o)?.nodes
  if(i!=null)byId[i]=o
  if(o.isBone)rest.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()])
  if(!o.isMesh)return
  o.castShadow=o.receiveShadow=true
  if(o.isSkinnedMesh)o.frustumCulled=false
  if(!o.material.transparent)o.renderOrder=-3
  resources.remember(o.material)
  if(o.material.name==='Kavacha leather gloves')trimGloves(o)
  if(o.material.map)o.material.map.anisotropy=8
 })
 tailor(model);collar(model);throat(model);refine(model);kavacha(model)
 const plates=hinges(model)
 const features=bindPortrait(model,bridge,resources,true,true)
 blendCollar(model)
 const reset=()=>{
  model.position.set(0,0,0);model.quaternion.identity();model.scale.setScalar(1)
  root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1)
  for(const [o,p,q,s] of rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s)}
  root.updateMatrixWorld(true)
 }
 return {root,model,clips:gltf.animations,features,byId,reset,plates}
}

