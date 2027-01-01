import {gameModel} from '../delivery/client.mjs'
import {yieldTask} from '../akasha/loading.mjs'
import {hinges} from '../akasha/hinges.mjs'
import {dressPrince} from '../akasha/kavacha.mjs'
import {refineAsync} from '../akasha/curves.mjs'
import {throat} from '../akasha/neck.mjs'
import {tailor,collar} from '../akasha/drape.mjs'
import {trimGloves} from './leather.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {bindPortrait,blendCollar} from './portrait.js'

// The three bosses and the vanguard share a single actor, pose bank and GPU
// resources. Keep the film on its own skeleton so seeking still works.
export async function loadNative(parent,bridge,resources,collectFace=null){
 const loader=new GLTFLoader()
 if(resources.portraits)loader.register(resources.portraits.plugin)
 // The reset closure lives for the whole game. Keep the resolved clips
 // and joints, without retaining the parser's original 69 MiB GLB body.
 const {scene:model,animations:clips,parser:{associations}}=await gameModel(loader,'/gow-pipeline-dusk/assets/Abhimanyu-Grip.glb')
 await yieldTask()
 const root=new T.Group(), byId=[], rest=[]
 root.name='Abhimanyu • combat'
 parent.add(root);root.add(model);root.visible=false
 model.traverse(o=>{
  const i=associations.get(o)?.nodes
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
 // Take the common face before the moving neck and collar are added.
 if(collectFace)model.traverse(o=>{
   if(o.userData.portraitPiece==='face')collectFace(o.geometry)
 })
 await yieldTask()
 tailor(model);collar(model)
 await yieldTask()
 throat(model)
 await yieldTask()
 await refineAsync(model)
 await yieldTask()
 await dressPrince(model)
 await yieldTask()
 const plates=hinges(model)
 await yieldTask()
 const features=bindPortrait(model,bridge,resources,true,true)
 await yieldTask()
 blendCollar(model)
 const reset=()=>{
  model.position.set(0,0,0);model.quaternion.identity();model.scale.setScalar(1)
  root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1)
  for(const [o,p,q,s] of rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s)}
  root.updateMatrixWorld(true)
 }
 return {root,model,clips,features,byId,reset,plates}
}

