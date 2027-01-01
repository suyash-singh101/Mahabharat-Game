import * as T from 'three'
import {road} from './ride.mjs'
import {closingFile} from './encircle.mjs'
import {clamp,smooth,mix,tau} from './math.mjs'
import {pitch,r0,theta0} from '../akasha/vyuha.mjs'

const {atan2,hypot,cos,sin,PI,abs,min,max,floor}=Math
const fract=x=>x-floor(x)
const noise=i=>fract(sin(i*37.235+12.12)*4924.1)

// The charge passes through four of the inter-file roads. Keep the
// elephants' howdahs and the points of the reserve files clear of both
// lanes. Do this before the static sun bake and the visibility packets.
export function roadClearance(stage,soil){
 const m=new T.Matrix4(),host=stage.army.formation.host
 for(const o of host.children){
   if(!o.isInstancedMesh)continue
   const beast=o.name.startsWith('Elephant'),shaft=o.name.startsWith('Guidons')
   const inner=beast?8.82:shaft?7.94:6.68,outer=beast?8.29:6.56
   for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,m)
     const a=m.elements,x=a[12],z=a[14],r=hypot(x,z)
     const angle=atan2(x,-z),u=(angle-theta0)/tau
     const t=u+Math.round((r-3-r0)/pitch-u)
     const low=r0+12.35+pitch*t+1.06*sin(3*angle+1.041*t)+.35*sin(7*angle-.58*t)
     const high=low-pitch+1.06*(sin(3*angle+1.041*(t-1))-sin(3*angle+1.041*t))
     const at=mix(high+outer,low-inner,clamp((r-high-5.36)/(low-high-10.88)))
     if(r<33||r>140)continue
     a[12]*=at/r;a[14]*=at/r
     a[13]+=soil(a[12],a[14])-soil(x,z)
     o.setMatrixAt(i,m)
   }
   o.instanceMatrix.needsUpdate=true
   o.computeBoundingSphere()
 }
}

// A live first file on either side of the running cart. The distant
// regiment remains in place behind it. Stable indices anchor each man's
// boots, orientation and motion phase to the road as the lens travels.
export function frontRank(stage,soil,camera,sun){
 const samples=new Map(),distant=new Map(),pool=[],second=[],third=[]
 const cone=new T.Frustum(),matrix=new T.Matrix4(),actor=new T.Sphere()
 const detail=new Set()
 let reach=6,skirt=0,far=Infinity
 stage.root.traverse(o=>{
   if(!o.isInstancedMesh||!o.name.startsWith('Kuru file'))return
   const id=Number(o.name.split(' ')[3])
   if(id>2)return
   const prev=samples.get(id)
   if(!prev||prev.geometry.index.count<o.geometry.index.count)samples.set(id,o)
   if(!distant.has(id)||distant.get(id).geometry.index.count>o.geometry.index.count)distant.set(id,o)
 })
 const obj=new T.Object3D(),count=66
 // The colour camera and the directional shadow see different sections
 // of the line. Give them independent instance lists over the same mesh
 // and pose atlas. Layer 9 is reserved for the field shadow camera.
 const casters=new Map()
 function copy(id,src,mesh=src,shadow=false){
   const g=new T.BufferGeometry()
   for(const [key,attr] of Object.entries(mesh.geometry.attributes)){
     if(!attr.isInstancedBufferAttribute)g.setAttribute(key,attr)
   }
   for(const [key,attr] of Object.entries(src.geometry.attributes)){
     if(attr.isInstancedBufferAttribute)g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(count*attr.itemSize),attr.itemSize))
   }
   g.setIndex(mesh.geometry.index)
   const draw=new T.InstancedMesh(g,mesh.material,count)
   draw.castShadow=shadow;draw.receiveShadow=!shadow
   draw.customDepthMaterial=src.customDepthMaterial
   draw.frustumCulled=false
   draw.name='Live road file '+id
   draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
   stage.root.add(draw)
   if(shadow)draw.layers.set(9)
   else casters.set(draw,copy(id,src,mesh,true))
   return draw
 }
 for(const [id,src] of samples){
   pool.push(copy(id,src))
   second.push(copy(id,distant.get(id)))
   const field=src.userData.fieldDetail
   third.push(field?.geometry?copy(id,src,field):null)
 }
 const all=pool.concat(second,third.filter(Boolean),[...casters.values()])
 let reflected=false
 // At the rim the camera can sit behind the front rank. Keep the line to
 // each fighter open without hiding an active opponent or his attack cue.
 let combat
 function between(x,y,z,p){
    const eye=camera.position,dx=p.x-eye.x,dz=p.z-eye.z
    const u=((x-eye.x)*dx+(z-eye.z)*dz)/max(.001,dx*dx+dz*dz)
    if(u<-.06||u>.96)return false
    const height=mix(eye.y,soil(p.x,p.z)+1.41,u)-y
    return height<2.56&&hypot(eye.x+dx*u-x,eye.z+dz*u-z)<1.02-.32*u
 }
 function put(n,seed,x,z,yaw,size){
    const id=floor(pool.length*noise(n+.15))
    const y=soil(x,z)
    if(combat&&(between(x,y,z,combat.hero)||combat.foe&&between(x,y,z,combat.foe)))return
    actor.center.set(x,y+.992,z)
    actor.radius=size*2.038
    const distance=actor.center.distanceTo(camera.position)
    const visible=cone.intersectsSphere(actor)
    // Keep a short apron outside the frame for shadows. The opposite
    // rank and distant soldiers use the lighter pose-compatible mesh.
    if(!visible&&distance>skirt){detail.delete(n);return}
    const sharp=visible&&distance<reach*(detail.has(n)?1.139:1)
    if(sharp)detail.add(n)
    else detail.delete(n)
    const draw=sharp?pool[id]:third[id]&&distance>far?third[id]:second[id]
    // Include the full sweep of a pike and the slope of the bank.
    actor.radius=size*2.66
    const casts=sun.shadow.getFrustum().intersectsSphere(actor)
    const seen=visible||reflected||cone.intersectsSphere(actor)
    if(!casts&&!seen)return
    obj.position.set(x,y-.014,z)
    obj.rotation.y=yaw
    obj.scale.setScalar(size)
    obj.updateMatrix()
    const c=.23*cos(yaw),a=.23*sin(yaw)
    const A=soil(x+c,z-a)-soil(x-c,z+a),B=soil(x+a,z+c)-soil(x-a,z-c)
    if(seen)append(draw,n,seed,A,B)
    if(casts)append(casters.get(draw),n,seed,A,B)
 }
 function append(draw,n,seed,A,B){
    if(draw.count>=count)return
    const j=draw.count++
    draw.setMatrixAt(j,obj.matrix)
    const {aCompany,aBank}=draw.geometry.attributes
    aCompany.setXYZW(j,25.959+seed*5,384*seed,noise(n+45),seed)
    aBank.setXYZ(j,clamp(A/.46,-.23,.23),clamp(B/.46,-.23,.23),0)
 }
 function update(s,toggles){
   if(!pool.length)return
   // The shadow camera follows the cart. Use this frame's sun target,
   // even for the very first frame after a checkpoint or film cut.
   sun.updateWorldMatrix(true,false)
   sun.target.updateWorldMatrix(true,false)
   sun.shadow.updateMatrices(sun)
   reflected=toggles.mirror
   combat=s.scene.kind==='fight'?s:null
   cone.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   reach=clamp(2.151/Math.tan(camera.fov*Math.PI/360),3.7,10.744)
   far=toggles.retinueMainLod?reach*1.87:Infinity
   skirt=s.mounted?9.13:7.39
   for(const draw of all)draw.count=0
   if(!s.mounted||s.id==='wreck')closingFile(s,put)
   else roadFile(s)
   for(const o of all){
     o.visible=o.count>0
     if(!o.count)continue
     o.instanceMatrix.needsUpdate=true
     o.geometry.attributes.aBank.needsUpdate=o.geometry.attributes.aCompany.needsUpdate=true
   }
 }
 function roadFile(s){
   const here=s.mode==='title'?0:s.meters
   const i0=floor(here/1.21)
   for(let i=i0-19;i<=i0+39;i++){
     for(const side of [-1,1]){
       const n=2*i+side*.5
       const seed=noise(n)
       if(noise(n*13)<.073)continue
       const d=i*1.21+.133*side+.177*seed
       const lead=road(d,0)
       if(abs(atan2(lead.x,-lead.z)-.301)<.036)continue
       const inset=5.26+.397*seed+.19*sin(i*.68+side*.98)
       const {x,z}=road(d,inset*side)
       const yaw=atan2(lead.x-x,lead.z-z)+.4*(seed-.5)
       put(n,seed,x,z,yaw,.92+.13*noise(n+87))
     }
   }
 }
 return {pool:all,update}
}
