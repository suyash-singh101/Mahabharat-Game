import {gameModel} from '../delivery/client.mjs'
import {yieldTask} from './loading.mjs'
// Fit the local sculpt to the existing articulated elephant. Charge,
// sweep, footfall effects and collision all keep the same joint hierarchy.
import {grasp} from './charioteer.mjs'
import {stance,padFit} from './pads.mjs'
import {applyFlex,loadFlex} from './flex.mjs'
import {subdivide} from './curves.mjs'
import {flankForm} from './jhool.mjs'
import {flankBull} from './deployment.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {hideNoise,hideFinish,hideMap,sampleHide} from './hide.mjs'
import {buildArmour} from './caparison.mjs'
import {soldier} from '../combat.mjs'

const {abs,sin,cos,PI}=Math,smooth=T.MathUtils.smoothstep
export async function gajaSource(){
 const [gltf,flex]=await Promise.all([gameModel(new GLTFLoader(),'/charge-ultra/models/elephant_ultra.glb'),loadFlex(),sampleHide()])
 return {...sculptBull(gltf.scene.getObjectByName('WarElephantMesh')),flex}
}
export function sculptBull(model){
 const m=model.material
 const material=new T.MeshStandardMaterial({
  name:'Gaja • hide and silk',map:m.map,bumpMap:m.normalMap,bumpScale:.0012,
  roughnessMap:m.roughnessMap,metalnessMap:m.metalnessMap,roughness:.957,metalness:.72,
  side:T.DoubleSide
 })
 if(material.map)material.map.anisotropy=8
 material.customProgramCacheKey=()=> 'gaja.1'
 material.onBeforeCompile=s=>{
  s.uniforms.uCallus=hideMap
  s.vertexShader='varying vec3 vGaja;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vGaja=position;
  `)
  s.fragmentShader=hideNoise+'varying vec3 vGaja;\n'+s.fragmentShader.replace('#include <lights_physical_fragment>',`
   ${hideFinish}
   #include <lights_physical_fragment>
  `)
 }
 const geometry=model.geometry.clone()
 geometry.scale(1.018,.875,1.036).translate(.656,0,.554)
 // The original baked tips are part of the capture. Cut behind the sockets
 // before attaching the full length ivory pair to the head joint.
 // Remove the fused base of the original howdah. Ease both flanks under
 // the padded cloth so it can move independently of the legs and blanket.
 const p=geometry.attributes.position,I=geometry.index,index=[]
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   // Turn the fused painted tusks and trunk back inside the mouth. The
   // hood closes the lower jaw, including when the head tips up to bellow.
   if(z>1.731&&y<2.08){
     const t=smooth(2.08-y,.025,.271)*smooth(z,1.731,1.978)
     p.setXYZ(i,x*(1-.439*t),y+(1.886-y)*t,z+(1.943-z)*t)
   }
   if(y>3.05&&z>.908&&z<1.845){
     const seat=smooth(y,3.05,3.256)*smooth(z,.908,1.135)*(1-smooth(z,1.423,1.845))
     p.setY(i,y-.087*seat)
   }
   if(z>1.107||z< -1.89)continue
   const pad=(1-smooth(z,.734,1.106))*smooth(y,1.306,1.55)*smooth(z,-1.88,-1.71)
   const span=flankForm(1000*y,1000*z)*.001-.119
   const r=Math.min(abs(x),Math.max(span,.566))
   // A shallow wedge under the rear drape replaces the hard painted ridge.
   const dz=.089*smooth(-z,1.503,1.717)*(1-smooth(-z,1.822,1.907))*smooth(abs(x),.26,.614)
   p.setXYZ(i,x+(Math.sign(x)*r-x)*pad,y,z+dz)
 }
 for(let i=0;i<I.count;i+=3){
  const tri=[I.getX(i),I.getX(i+1),I.getX(i+2)]
  if(tri.some(k=>p.getY(k)>3.249&&p.getZ(k)<.993))continue
  if(tri.every(k=>abs(p.getY(k)-1.886)<.0001&&abs(p.getZ(k)-1.943)<.0001))continue
  index.push(...tri)
 }
 geometry.setIndex(index)
 return {geometry,material}
}

export function riggedBull(foe,source,side,full=true){
 const old=foe.group.getObjectByProperty('isSkinnedMesh',true)
 const bones=Object.fromEntries(old.skeleton.bones.map((b,i)=>[b.name,i]))
 const g=source.geometry.clone()
 const p=g.attributes.position,sw=new T.Float32BufferAttribute(new Float32Array(4*p.count),4)
 const si=new T.Uint16BufferAttribute(new Uint16Array(4*p.count),4)
 const set=(i,a,b,t,c=a,w=0,d=a,v=0)=>{
   si.setXYZW(i,bones[a],bones[b],bones[c],bones[d])
   sw.setXYZW(i,(1-t)*(1-w-v),t*(1-w-v),w,v)
 }
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),a=abs(x),y=p.getY(i),z=p.getZ(i)
  const flare=smooth(a,.677,1.12)*smooth(z,.64,1.032)*smooth(y,1.674,2.408)
  if(flare>0){
   p.setXYZ(i,x*(1+flare*.148),y-flare*(.197+.067*sin(10*z+6*a)+.04*cos(7*y+z*18)),z+.092*flare*cos(13*a+3*y))
  }
  const horn=x<0?'R':'L'
  const leg=(z<-.18?'Hind':'Fore')+horn
  const body=smooth(y,1.128,2.224)
  const tail=smooth(-z,1.59,1.81)*(1-smooth(a,.115,.233))
  if(z>1.361||z>.641&&y>1.46){
   const neck=smooth(z,.585,1.19)*smooth(y,1.502,2.117)
   const head=smooth(z,.921,1.436)
   const ear=smooth(a,.58,.934)*(1-smooth(z,1.879,2.227))*smooth(y,1.7,2.24)*(1-smooth(y,2.75,3.332))
   // Compress the padding under the driver's thighs. During a charge the
   // skull pitches far enough to otherwise pass through the fixed seat.
   const pressure=smooth(y,2.969,3.258)*smooth(z,.721,1.06)*(1-smooth(z,1.308,1.657))*(1-smooth(a,.387,.589))
   if(pressure>0){
    const cap=3.295-.092*(a/.523)**2
    p.setY(i,y+pressure*Math.min(cap-y,0))
    set(i,'Neck','Skull',head,'Thorax',(1-neck)*(1-pressure),'Mahout',pressure)
   }else set(i,'Neck','Skull',head,'Thorax',1-neck,'Ear'+horn,ear*neck)
  }else if(z<-1.35&&tail>0){
   set(i,'Thorax','Tail',tail*(1-smooth(y,1.91,2.53)))
  }else{
   if(y<1.46)stance(old.skeleton,p,i,leg)
   const join=smooth(y,.73,1.24)
   const lower=1-smooth(y,.22,.595)
   const weight=1-(1-body)*smooth(abs(z+.166),.202,.67)
   set(i,'Lower'+leg,'Upper'+leg,join,'Thorax',weight,'Pad'+leg,lower*(1-weight))
  }
 }
 g.setAttribute('skinWeight',sw);g.setAttribute('skinIndex',si)
 if(full)subdivide(g)
 // A curved patch across an underside triangle can overshoot below the
 // support plane. Flatten the bottom before the terrain fitter samples it.
 const foot=g.attributes.position
 for(let i=0;i<foot.count;i++){
   const y=foot.getY(i)
   if(y<.078)foot.setY(i,Math.max(0,y)*smooth(y,.012,.078))
 }
 g.computeBoundingSphere()
 const bull=new T.SkinnedMesh(g,source.material)
 const {bones:original,boneInverses}=old.skeleton
 const all=original.slice(),bind=boneInverses.slice()
 // Extra bones for the two heavy panels. Inverses are expressed in the
 // elephant's original bind space, independent of its world placement.
 function joint(name,parent,x,y,z){
   const j=new T.Bone()
   j.name=name
   j.position.set(x,y,z).applyMatrix4(bind[bones[parent]])
   all[bones[parent]].add(j)
   bones[name]=all.length
   all.push(j)
   bind.push(new T.Matrix4().makeTranslation(-x,-y,-z))
 }
 for(const s of [-1,1]){
   const id=s<0?'R':'L'
   joint('Cloth'+id,'Thorax',s*.966,2.77,-.258)
   for(const k of ['Lid','Rim'])joint(k+id,'Skull',s*(.382-.019*sin(.872)),2.392,(s<0?1.895:1.944)-.019*cos(.872))
 }
 bull.bind(new T.Skeleton(all,bind),old.bindMatrix)
 bull.name='Gaja • war elephant'
 old.layers.disableAll();old.castShadow=false
 bull.castShadow=bull.receiveShadow=true
 bull.frustumCulled=true
 bull.boundingSphere=new T.Sphere(new T.Vector3(0,1.9,.39),4.38)
 old.parent.add(bull)
 return bull
}

export function kneel(rider){
 const v=()=>new T.Vector3(),rot=o=>o.getWorldQuaternion(new T.Quaternion())
 const pose=rot(rider.parent)
 function aim(from,to,x,y,z){
   const at=to.getWorldPosition(v()).sub(from.getWorldPosition(v())).normalize()
   const toWorld=v().set(x,y,z).normalize().applyQuaternion(pose)
   const align=new T.Quaternion().setFromUnitVectors(at,toWorld).multiply(rot(from))
   from.quaternion.copy(rot(from.parent).invert().multiply(align))
 }
 for(const s of [-1,1]){
  const side=s<0?'R':'L'
  const [hip,knee,ankle,toe]=['Thigh','Shin','Foot','Toe'].map(b=>rider.getObjectByName(b+side))
  if(!hip||!knee||!ankle||!toe)continue
  aim(hip,knee,s*.355,-.069,.144)
  aim(knee,ankle,s*.215,-.246,-.153)
  aim(ankle,toe,s*.036,-.078,.097)
 }
 return rider.getObjectByName('Head')
}

export async function elephants(root,source,fight,driver,soil){
 const loader=new GLTFLoader(),line=root.getObjectByName('Battleline 28 m'),guard=[]
 const matrix=new T.Matrix4()
 driver.pose(0,{hip:.88,bend:.145,grip:[-.229,1.16,.49],cover:[.187,1.11,.551]})
 // All six sentries are local actors too, since they can pass the lens on a
 // track alongside the chariot. Share the sculpt, high albedo and fabric.
 const herds=[]
 line.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('Kaurava Elephant'))herds.push(o)})
 for(const herd of herds){
  herd.visible=false
  for(let i=0;i<herd.count;i++){
   herd.getMatrixAt(i,matrix)
   guard.push({parent:herd.parent,variant:guard.length%2,m:matrix.clone()})
  }
 }
 const crew=[]
 const roles=[...fight.foes.slice(4).map((foe,i)=>({foe,variant:i})),...guard]
 await Promise.all(roles.map(async(role,i)=>{
  const {variant,parent,m}=role
  const f=role.foe||await soldier(variant?'Elephant-B':'Elephant-A',parent,loader)
  if(m){
   m.decompose(f.group.position,f.group.quaternion,f.group.scale)
   f.group.name='Gaja • guard '+i
  }
  await yieldTask()
  applyFlex(f.animations,source.flex,variant)
  role.actor=f
  const model=riggedBull(f,source,variant?1:-1,!m)
  await yieldTask()
  role.kit=await buildArmour(model,variant,i%3!==0,!m)
  await yieldTask()
  role.step=padFit(model,soil,i===0)
  if(i===0)for(const b of model.skeleton.bones)if(b.name.startsWith('Pad'))f.saveJoint(b)
  const sentinel=f.node('Thorax')
  const sentry=await soldier(variant?'Archer-B':'Archer-A',sentinel,loader,-1,!m)
  sentry.group.position.set(-.093,1.403,-.293)
  sentry.group.scale.setScalar(.956)
  sentry.group.rotation.y=variant?.276:-.474
  role.sentry=sentry
  const mahout=clone(driver.root)
  mahout.name='Mahout'
  mahout.scale.setScalar(.911)
  mahout.position.set(0,-.484,.238)
  mahout.rotation.set(0,0,0)
  f.node('Mahout').add(mahout)
  role.head=kneel(mahout)
  grasp(mahout)()
  if(!m){
    crew.push([variant?9:8,{group:mahout,node:k=>mahout.getObjectByName(k)}])
    crew.push([variant?6:5,sentry])
  }
  if(m)f.play('Guard',.618*i%4)
  sentry.play('Guard',i*.741%2)
 }))
 const tick=time=>{
  if(fight.boss?.active&&fight.boss.bout.s.index===3){
    const sentry=roles[1].actor,[x,z,yaw]=flankBull
    sentry.group.position.set(x,soil(x,z)-.009,z)
    sentry.group.rotation.y=yaw
    sentry.group.visible=true
    sentry.play('Guard',time%4)
  }
  for(const [i,{actor,sentry,head,m,kit,step}] of roles.entries()){
   if(!actor.group.visible)continue
   if(m)actor.play('Guard',(.76*time+.618*i)%4)
   step()
   kit.update(time,i)
   sentry.play('Guard',(.905*time+.741*i)%2,null,time)
   if(head)head.rotation.y=.273*sin(time*1.16+i*3.8)
  }
 }
 tick.crew=crew
 return tick
}
