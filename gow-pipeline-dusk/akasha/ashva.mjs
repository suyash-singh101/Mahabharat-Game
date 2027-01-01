import {gameModel} from '../delivery/client.mjs'
import {yieldTask,buildSteps,finishSteps} from './loading.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {motionSource} from './arabian.mjs'
import {gpuFascia,fasciaSource} from './fascia.mjs'
import {coat,fibres} from './coat.mjs'
import {refinement} from './curves.mjs'
import {unfetter} from './withers.mjs'
import {harness,bitSocket,yokePin,terret} from './tack.mjs'
import {buildEquineFace} from './chanfron.mjs'
import {articulate,articulations} from './canter.mjs'
import {horn} from './horn.mjs'
import {fitHorse} from './gallop.mjs'
const V=(...p)=>new T.Vector3(...p)
let source
// The cart teams differ in coat, animation and equipment. Weld the scan,
// articulate, subdivide and carve the neutral head only once. Clone the
// finished rig, keeping geometry wrappers private for LOD and muscle state.
export async function prepareTeam({scene}){
 const mount=scene.getObjectByName('WarhorseMesh')
 await buildSteps(horseSteps(mount))
 const face=await buildEquineFace(mount)
 return function instantiate(){
   const model=clone(scene),body=model.getObjectByName(mount.name)
   const head=model.getObjectByName(face.mesh.name)
   for(const piece of [body,head]){
     piece.geometry=piece.geometry.clone()
     piece.geometry.userData={...piece.geometry.userData}
   }
   head.bind(body.skeleton,body.bindMatrix)
   return {model,mount:body,face:face.bind(head)}
 }
}
// Check the two local variants attribute by attribute. They share the
// complete skeleton, bind coordinates and topology, including UV seams.
// Keep one sculpt and create distinct coats at shading time.
export async function warhorse(seed,white,gi){
 if(!source){
   const loader=new GLTFLoader().register(parser=>{
    parser.json.materials=[{name:'Coat'}]
    return {name:'Ashva'}
   })
   source=gameModel(loader,'/charge-ultra/models/warhorse_bay.glb').then(prepareTeam)
 }
 const [instantiate,cache,motion]=await Promise.all([source,fasciaSource(),motionSource(),fibres()])
 await yieldTask()
 const {model,mount,face}=instantiate(),root=new T.Group()
 root.add(model)
 face.mesh.material=mount.material=coat(seed,white)
 await yieldTask()
 const gear=harness(mount)
 const flex=gpuFascia(mount,cache)
 face.mesh.geometry.setAttribute('coatBind',face.mesh.geometry.attributes.position)
 gi?.injectGI(gear.mesh.material,{bounceBoost:1.04,rimSpec:.061})
 gi?.injectGI(mount.material,{sss:.021,sssColor:[1.,.42,.21],bounceBoost:1.05,rimSpec:.048})
 mount.castShadow=mount.receiveShadow=true
 mount.frustumCulled=true
 mount.boundingSphere=new T.Sphere(V(0,1,.023),2.25)
 const socket=(label,boneName,p)=>{
   const h=new T.Group(),bone=mount.skeleton.getBoneByName(boneName)
   const inv=mount.skeleton.boneInverses[mount.skeleton.bones.indexOf(bone)]
   h.position.fromArray(p).multiplyScalar(.001).applyMatrix4(inv)
   h.name=label
   bone.add(h)
   return h
 }
 return {root,seed,face,gear,flex,motion,
   bridleL:socket('BitL','Head',bitSocket(-1)),bridleR:socket('BitR','Head',bitSocket(1)),
   ringL:socket('RingL','Barrel',terret(-1)),ringR:socket('RingR','Barrel',terret(1)),
   pivot:socket('Pin','Barrel',yokePin)
 }
}

export function prepareHorse(mount){
 finishSteps(horseSteps(mount))
}
function* horseSteps(mount){
 fitHorse(mount)
 yield
 const g=mount.geometry
 yield* unfetter(g)
 yield
 yield* refinement(g)
 yield
 horn(g,articulations)
 yield
 articulate(mount)
 g.userData.equine=true
 yield
}
