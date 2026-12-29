import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {motionSource} from './arabian.mjs'
import {fascia,fasciaSource} from './fascia.mjs'
import {coat,fibres} from './coat.mjs'
import {subdivide} from './curves.mjs'
import {unfetter} from './withers.mjs'
import {harness,bitSocket,yokePin,terret} from './tack.mjs'
import {equineFace} from './chanfron.mjs'
import {articulate,articulations} from './canter.mjs'
import {horn} from './horn.mjs'
import {fitHorse} from './gallop.mjs'
const V=(...p)=>new T.Vector3(...p)
let source
// Check the two local variants attribute by attribute. They share the
// complete skeleton, bind coordinates and topology, including UV seams.
// Keep one sculpt and create distinct coats at shading time.
export async function warhorse(seed,white,gi){
 if(!source){
   const loader=new GLTFLoader().register(parser=>{
    parser.json.materials=[{name:'Coat'}]
    return {name:'Ashva'}
   })
   source=loader.loadAsync('/charge-ultra/models/warhorse_bay.glb')
 }
 const [gltf,cache,motion]=await Promise.all([source,fasciaSource(),motionSource(),fibres()])
 const model=clone(gltf.scene),root=new T.Group()
 root.add(model)
 const mount=root.getObjectByName('WarhorseMesh')
 mount.geometry=mount.geometry.clone()
 prepareHorse(mount)
 mount.material=coat(seed,white)
 const face=equineFace(mount),gear=harness(mount)
 const flex=fascia(mount,cache)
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
 fitHorse(mount)
 const g=mount.geometry
 unfetter(g)
 subdivide(g)
 horn(g,articulations)
 articulate(mount)
 g.userData.equine=true
}
