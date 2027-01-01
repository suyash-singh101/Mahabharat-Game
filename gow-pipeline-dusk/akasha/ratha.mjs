import {gameModel} from '../delivery/client.mjs'
import {yieldTask} from './loading.mjs'
// Reunite the local carved Kaurava cart, the bay pair, the driver and an
// archer from the shield line. Their swept track is outside the live duel.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {dressWheels} from './chakra.mjs'
import {dressCar} from './rathakara.mjs'
import {drawbar} from './yuga.mjs'
import {warhorse} from './ashva.mjs'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {loadUltraHumanoid,loadLinearTex} from '../../charge-ultra/ultra-assets.js'
import {soldier} from '../combat.mjs'
import {equipDriver,loadHand,grasp} from './charioteer.mjs'
import {chariotFrame,rolling,onDeck} from './axle.mjs'
import {matchTeam} from './patina.mjs'
import {hair} from './mane.mjs'
import {team} from './hoof-road.mjs'
import {cutSilk} from './vyuha.mjs'
import {clothNormals} from './cloth-grid.mjs'

const {sin,cos,PI}=Math
const V=(...args)=>new T.Vector3(...args)
const src='/charge-ultra/models/',plate=name=>src+name+'.glb'
const radius=20.45,omega=.433,velocity=radius*omega
// The opening performance drives a bull through the ring. Let it clear
// the lane before the team crosses. The arena runs on its own clock.
const path=(t,crossing)=> (crossing?-2.048:-.731)+omega*t
const x=a=>sin(a)*radius,z=a=>-cos(a)*radius

function reins(cart,driver,horses){
 const mats=new T.MeshStandardMaterial({name:'Rein • plaited hide',color:0x41221b,roughness:.695,side:T.DoubleSide})
 const geometry=new T.BufferGeometry()
 const n=56,guide=35,bands=8,stride=n+1
 const position=new T.BufferAttribute(new Float32Array(stride*bands*3*4),3).setUsage(T.DynamicDrawUsage)
 const normal=new T.BufferAttribute(new Float32Array(stride*bands*3*4),3).setUsage(T.DynamicDrawUsage)
 const indices=[]
 geometry.setAttribute('position',position)
 geometry.setAttribute('normal',normal)
 for(let j=0;j<4;j++)for(let i=0;i<n;i++)for(let k=0;k<bands;k++){
  const u=(j*stride+i)*bands+k,w=(j*stride+i)*bands+(k+1)%bands
  indices.push(u,u+bands,w,w,u+bands,w+bands)
 }
 geometry.setIndex(indices)
 const cords=new T.Mesh(geometry,mats)
 cords.name='Four plaited reins';cords.frustumCulled=false;cords.castShadow=cords.receiveShadow=true
 cart.add(cords)
 const a=V(),b=V(),p=V(),eye=V()
 const posArr=position.array
 const sinK=new Float32Array(bands),cosK=new Float32Array(bands)
 for(let k=0;k<bands;k++){
  const angle=k*2*PI/bands
  sinK[k]=.0061*sin(angle);cosK[k]=.0081*cos(angle)
 }
 let lastT=-1e9
 return t=>{
  let root=cart;while(root.parent)root=root.parent
  const cam=root.userData?.cameraPos
  const distSq=cam?cart.position.distanceToSquared(cam):0
  if(cam&&distSq>256&&t>lastT&&t-lastT<.05)return
  lastT=t
  for(let j=0;j<4;j++){
   const horse=horses[j>>1]
   cart.worldToLocal((j<2?driver.guard:driver.weapon).getWorldPosition(a))
   cart.worldToLocal((j%2?horse.bridleR:horse.bridleL).getWorldPosition(b))
   cart.worldToLocal((j%2?horse.ringR:horse.ringL).getWorldPosition(eye))
   const side=j%2?1:-1
   for(let i=0;i<=n;i++){
    const start=i<guide
    const u=start?i/guide:(i-guide)/(n-guide)
    p.lerpVectors(start?a:eye,start?eye:b,u)
    const length=sin(PI*u)
    const pulse=sin(t*10.04-i*.152+j*.71)
    p.y-=length*(start?.044+.031*pulse:.096+.039*pulse)
    p.x+=side*length*(start?.116:.109+.024*pulse)
    const base=((j*stride+i)*bands)*3
    for(let k=0;k<bands;k++){
     const idx=base+k*3
     posArr[idx]=p.x+sinK[k];posArr[idx+1]=p.y+cosK[k];posArr[idx+2]=p.z
    }
   }
  }
  position.needsUpdate=true
  if(!cam||distSq<=169)clothNormals(geometry)
 }
}

function colour(cart){
 const staff=new T.Mesh(new T.CylinderGeometry(.021,.028,3.19,9),new T.MeshStandardMaterial({color:0x45281a,roughness:.61}))
 staff.position.set(.69,2.34,.26)
 const finial=new T.Mesh(new T.OctahedronGeometry(.11),new T.MeshStandardMaterial({name:'MAT_Metal_Standard',color:0xd18c49,roughness:.35,metalness:.72}))
 finial.scale.set(.78,2.51,.78)
 finial.position.set(.69,3.98,.26)
 const flag=new T.Mesh(cutSilk(1),new T.MeshStandardMaterial({name:'MAT_Banner_Car',color:0xb3120d,roughness:.71}))
 flag.scale.set(.87,.89,.82);flag.position.set(.69,3.74,.26)
 flag.rotation.y=PI*.5
 for(const o of [staff,finial,flag]){o.castShadow=o.receiveShadow=true;cart.add(o)}
}

// Clone the driver and share the texture data across all three teams.
export function roadSources(){
 const files=new Map(),maps=new Map(),loader=new GLTFLoader()
 function linear(url){
   if(!maps.has(url))maps.set(url,loadLinearTex(url))
   return maps.get(url)
 }
 async function loadAsync(url){
   if(!files.has(url))files.set(url,gameModel(loader,url))
   const template=await files.get(url)
   await yieldTask()
   const scene=clone(template.scene)
   // Fitting sleeves and injecting light into the materials mutate their
   // inputs. Only share immutable image data and the original animations.
   const copies=new Map()
   function duplicate(m){
     if(!copies.has(m))copies.set(m,m.clone())
     return copies.get(m)
   }
   scene.traverse(o=>{
     if(!o.isMesh)return
     o.geometry=o.geometry.clone()
     o.material=Array.isArray(o.material)?o.material.map(duplicate):duplicate(o.material)
   })
   return {scene,animations:template.animations}
 }
 return {loader:{loadAsync},linear,clear(){files.clear();maps.clear()}}
}

// Standalone fights have one team and no shared campaign pool. They
// must still read the packed driver through the local media loader.
export async function ratha(parent,soil,gi,role='road',sources=roadSources()){
 const prince=role==='prince'
 const cart=new T.Group()
 cart.name='Ratha • the chariot road'
 parent.add(cart)
 const loader=new GLTFLoader()
 const [hands,driver,archer,...horses]=await Promise.all([
  loadHand(),
  loadUltraHumanoid(null,gi,{
   loader:sources.loader,linear:sources.linear,
   glbUrl:plate('sumitra_ultra'),name:'Charioteer',
   bodyOrmUrl:src+'sumitra_body_orm.png',bodyBumpUrl:src+'sumitra_body_bump.png'
  }),
  prince?null:soldier(role==='reserve'?'Archer-B':'Archer-A',cart,loader,-1,role==='road'),
  ...[0,1].map(i=>warhorse(i,prince,gi))
 ])
 await yieldTask()
 const vehicle=chariotFrame()
 dressCar(vehicle,prince,gi)
 dressWheels(vehicle,gi)
 await yieldTask()
 equipDriver(driver.root,hands)
 const hold=grasp(driver.root)
 const roll=rolling(vehicle),brace=onDeck(driver.root,true)
 const stand=archer&&onDeck(archer.group)
 cart.add(vehicle.root)
 vehicle.root.add(driver.root)
 for(const h of horses){await yieldTask();h.groom=hair(h,prince,gi)}
 await yieldTask()
 const advance=team(cart,horses,soil,roll,1/radius)
 const bar=drawbar(cart,vehicle.root,horses,gi)
 const strings=reins(cart,{guard:driver.root.getObjectByName('ReinL'),weapon:driver.root.getObjectByName('ReinR')},horses)
 driver.root.position.set(.098,.79,-.63);driver.root.rotation.y=PI
 if(archer){
  archer.group.position.set(-.167,.79,.133)
  archer.group.rotation.y=1.94
  colour(cart)
 }
 await yieldTask()
 if(role!=='road')await parent.userData.attachDriver?.(driver,role)
 matchTeam(parent,cart)
 function drive(t,travel,cx,cz,yaw,lean=0,crash=0,curvature=0,duck=0){
  advance(t,travel,cx,cz,yaw,lean,crash,curvature)
  cart.updateMatrixWorld(true)
  driver.pose(t,{hip:.846+.017*cos(t*12.5)-.19*crash-.249*duck,
   bend:.19+.04*sin(t*12.5)+.71*crash+.312*duck,tilt:.052+.03*sin(t*6.2)+.19*lean+.137*duck,
   look:.08*cos(t*1.3)+lean*.25,headPitch:-.128*duck,
   grip:[-.216,1.21+.031*cos(t*12.5)-.226*duck,.52+.138*duck],
   cover:[.237,1.25+.033*sin(t*12.5)-.226*duck,.505+.138*duck]})
  brace()
  hold()
  bar()
  strings(t)
 }
 function update(t,crossing=false){
  const a=path(t,crossing)
  // drive measures heading clockwise from +Z. The road tangent is
  // (cos(a), sin(a)) in the XZ plane.
  drive(t,t*velocity,x(a),z(a),PI/2-a,0,0,1/radius)
  archer.group.rotation.y=1.82+.247*sin(t*2.17)
  archer.play('Guard',t%4,null,t)
  stand()
 }
 return {update,drive,cart,driver,archer,horses,vehicle,speed:velocity}
}

