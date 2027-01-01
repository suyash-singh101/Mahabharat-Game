// Exercise both the pose atlas and every camera-dependent draw range
// without a GL context. Keep Journey and the four trials on one layout.
import * as T from 'three'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {decodeRetinue,retinue} from './retinue.mjs'
import {visibility} from './visibility.mjs'
import {spiral} from './vyuha.mjs'
import {windbreak} from './grove.mjs'
import {decodeTrunks} from './cortex.mjs'
import {breach,crashRoad} from '../journey/route.mjs'
import {roadClearance} from '../journey/ranks.mjs'
import {road} from '../journey/ride.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const scene=new T.Scene()
const sun=new T.Vector3(.294,.149,-.944).normalize()
const ground=(x,z)=>.16*Math.cos(x*.27+z*.32)
function unpack(k){
 const b=gunzipSync(readFileSync('assets/Akasha/'+k+'.bin'))
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
function verifyLibrary(name){
 const data=unpack(name)
 const offset=new DataView(data).getUint32(0,true)
 const lib=decodeRetinue(data)
 for(const e of lib)for(const [level,row] of e.levels.entries()){
   if(row.maps)continue
   for(const [key,field] of [['rest','aRest'],['local','aPattern']]){
     const [start,count]=row[key]
     const bits=new Uint16Array(data,offset+start,count)
     const values=e.geometry[level].attributes[field].array
     if(typeof Float16Array!=='undefined')assert.equal(values.buffer,data)
     assert.equal(values.length,count)
     for(let i=0;i<count;i++)assert.equal(values[i],T.DataUtils.fromHalfFloat(bits[i]))
   }
 }
 return lib
}
const lib=verifyLibrary('Retinue')
const herds=verifyLibrary('Yutha')
const uniforms=retinue(lib,{textures:new Set()},null,()=>{},herds)
const positions=new Map()
function formation(root,name,g,m,list){
 const o=new T.InstancedMesh(g??new T.BoxGeometry(),m??new T.MeshBasicMaterial(),list.length)
 const p=new T.Object3D()
 list.forEach(({x,y,z,yaw,size},i)=>{
   p.position.set(x,y,z);p.rotation.y=yaw;p.scale.setScalar(size);p.updateMatrix()
   o.setMatrixAt(i,p.matrix)
 })
 if(name.startsWith('Lances'))positions.set(o,list)
 o.computeBoundingSphere();o.name=name;root.add(o)
}
const array=spiral(scene,ground,{formation,distant:uniforms.distant,mounted:uniforms.mounted})
const {host,report,flights}=array
if(process.env.ROAD)roadClearance({army:{formation:array}},ground)
const seating=array.ground()
assert.equal(seating.unresolved,0)
assert.equal(seating.road,!!process.env.ROAD)
assert.equal(seating,array.ground())
assert.equal(report.bowmen,10000)
const beasts=host.children.filter(o=>o.userData.collect&&o.name.startsWith('Elephant company'))
assert.equal(beasts.reduce((n,o)=>n+o.count,0),159)
const hooves={samples:0,above:-Infinity,below:1}
for(const [h,o] of beasts.entries()){
 const {aBank,aTread}=o.geometry.attributes
 const m=new T.Matrix4(),p=new T.Vector3(),axis=new T.Vector3(0,1,0),q=new T.Quaternion()
 for(const g of herds[h].geometry){
    const pts=[],a=g.attributes.position
    for(let i=0;i<a.count;i++){
       if(a.getY(i)>.12)continue
       pts.push([new T.Vector3().fromBufferAttribute(a,i),(a.getX(i)<0?0:1)+(a.getZ(i)<0?0:2)])
    }
    for(let i=0;i<o.count;i++){
       const heights=[1,1,1,1]
       o.getMatrixAt(i,m)
       q.setFromUnitVectors(axis,p.set(-aBank.getX(i),1,-aBank.getY(i)).normalize())
       for(const [u,k] of pts){
          p.copy(u).applyQuaternion(q)
          p.y+=aBank.getZ(i)+aTread.getComponent(i,k)
          p.applyMatrix4(m)
          heights[k]=Math.min(heights[k],p.y-ground(p.x,p.z))
       }
       hooves.samples+=4
       hooves.above=Math.max(hooves.above,...heights)
       hooves.below=Math.min(hooves.below,...heights)
    }
 }
}
console.log(hooves)
assert.equal(hooves.samples,159*6*4)
assert(hooves.above<.024&&hooves.below>-.06)
for(const e of lib.slice(3)){
 const [a,b]=e.geometry,kit=e.levels[0].sections[0]
 assert.equal(kit.faces,e.levels[1].sections[0].faces)
 assert(a.index.array.subarray(0,kit.faces*3).every((v,i)=>v===b.index.array[i]))
 for(const [k,u] of Object.entries(a.attributes))assert(u.array.subarray(0,u.itemSize*kit.n).every((v,i)=>v===b.attributes[k].array[i]))
}
const sources=host.children.filter(o=>o.userData.collect&&o.name.startsWith('Lances'))
const launches={count:0,minRadius:Infinity,minOutward:Infinity,maxReach:0,minReach:Infinity,maxTimeError:0}
function trace(){
 for(const f of flights){
  f.place()
  const code=Number(f.mesh.name.split(' ').at(-1))
  const source=sources[code],e=lib[code]
  const {aRelease:r,aShot:s}=f.mesh.geometry.attributes,t=source.geometry.attributes.aCompany
  for(let i=0;i<source.count;i++){
    const sx=r.getX(i),sy=r.getY(i),sz=r.getZ(i)
    if(sy< -20)continue
    launches.count++
    const dx=s.getX(i),dy=s.getY(i),dz=s.getZ(i)
    const target=t.getX(i)*r.getW(i)+t.getY(i)
    launches.maxTimeError=Math.max(launches.maxTimeError,Math.abs(target-e.launch.release))
    const u=dy/5.56,tau=(1-Math.exp(-.112*u))/.112
    const endX=sx+dx*tau-2.87*(u-tau),endZ=sz+dz*tau+.36*(u-tau)
    const speed=(sx*dx+sz*dz)/Math.hypot(sx,sz)
    const far=Math.hypot(endX,endZ)
    launches.minRadius=Math.min(launches.minRadius,Math.hypot(sx,sz))
    launches.minOutward=Math.min(launches.minOutward,speed)
    launches.maxReach=Math.max(launches.maxReach,far)
    launches.minReach=Math.min(launches.minReach,far)
  }
 }
}
trace()
const n=sources.reduce((a,o)=>a+o.count,0)
assert.equal(n,25085)
await MeshoptDecoder.ready
const grove=new T.Group()
scene.add(grove)
await windbreak(grove,ground,sun,{value:0},null,null,()=>{},new T.DirectionalLight(),new T.Texture(),decodeTrunks(unpack('Banyan')),new T.Texture())
const draw=visibility(scene,sun)
const routes=breach({root:scene},ground)
const camera=new T.PerspectiveCamera(44,16/9,.075,2600),vp=new T.Matrix4(),frustum=new T.Frustum()
const place=new T.Vector3(),views=[]
const flux=new Map()
const saved=sources.concat(beasts).map(o=>o.instanceMatrix.array.slice())
const key=m=>m[12]+','+m[14]
let comparisons=0,hidden=0,trees=0
function inspect(pos,target,h,all=false){
 camera.position.fromArray(pos);camera.lookAt(...target);camera.updateMatrixWorld()
 vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 frustum.setFromProjectionMatrix(vp)
 const expected=new Set(),seen=new Set(),active=new Set()
 for(const o of sources){
   for(let j=0;j<o.count;j++){
     const m=o.instanceMatrix.array.subarray(16*j,16*j+16)
     if(m[13]<-22){hidden++;continue}
     active.add(key(m))
     place.set(m[12],m[13]+m[5]*1.25,m[14])
     if(frustum.containsPoint(place))expected.add(key(m))
   }
 }
 const counts=[]
 for(const [secondary,height] of [[false,h],[true,h*.5]]){
   let total=0
   seen.clear()
   const render=()=>{
     scene.traverseVisible(o=>{
       if(!o.isInstancedMesh)return
       if(o.userData.trunkBase){
        for(let j=0;j<o.count;j++)assert(o.instanceMatrix.array[j*16+13]>-22)
        return
       }
       if(o.userData.tier==null)return
       const k=o.userData.tier
       flux.set(k,(flux.get(k)||0)+o.count)
       counts[k]=(counts[k]||0)+o.count
       const m=o.instanceMatrix.array
       for(let j=0;j<o.count;j++){
         const id=key(m.subarray(j*16,j*16+16))
         assert(active.has(id),'Hidden soldier still drawn')
         assert(!seen.has(id),'Duplicate guard across detail levels')
         seen.add(id)
         const start=o.geometry.attributes.aCompany.getY(j)
         assert(Number.isFinite(start))
       }
       total+=o.count
     })
     for(const id of expected)assert(seen.has(id),'An in-frame guard vanished')
     if(all)assert.equal(total,n)
     comparisons+=total
   }
   draw({render,getRenderTarget:()=>({height})},camera,{},secondary)
 }
 views.push({pos,counts})
}
// Track the original soldier by his fitted position, including a rerouted
// road. Rotate the combat camera through a full turn. Every retained slot
// must keep the correct pose phase even when another camera needs all rows.
{
 const front=new Set()
 for(const o of sources){
   const a=o.instanceMatrix.array
   positions.get(o).forEach(({ring,row},i)=>{
     if(row<[2,2,1,1,0,0,0][ring])front.add(key(a.subarray(16*i,16*i+16)))
   })
 }
 function sample(options){
   const visible=new Map()
   draw({getRenderTarget:()=>({height:918}),render(){
     scene.traverseVisible(o=>{
       if(o.userData.tier==null)return
       const a=o.instanceMatrix.array
       for(let i=0;i<o.count;i++){
         const p=a.subarray(i*16,i*16+16)
         visible.set(key(p),o.geometry.attributes.aCompany.getY(i))
       }
     })
   }},camera,options)
   return visible
 }
 let full=0,reduced=0
 for(let j=0;j<12;j++){
   const yaw=j*Math.PI/6
   camera.position.set(0,1.65,2)
   camera.lookAt(50*Math.sin(yaw),1.4,-50*Math.cos(yaw))
   camera.updateMatrixWorld()
   const all=sample({}),arena=sample({innerArena:true})
   assert.deepEqual(arena,new Map([...all].filter(([id])=>front.has(id))))
   assert(arena.size>0&&arena.size<all.size*.25,'Unexpected crowd density')
   assert.deepEqual(sample({innerArena:true,rankLevel:2}),all,'Forced detail lost ranks')
   assert.deepEqual(sample({}),all,'The arena changed the next camera')
   full+=all.size;reduced+=arena.size
 }
 console.log('Arena infantry across twelve views',reduced,'of',full)
}
const at=sources[2].instanceMatrix.array
inspect([at[12]+2,at[13]+1.35,at[14]+1],[at[12],at[13]+1.3,at[14]],1080)
inspect([0,501,-1],[0,0,.2],1080,true)
for(const travel of [0,36,69,131,256,349,426,528,716]){
 const route=crashRoad(travel,Math.sin(travel)*1.73)
 routes.enter(route)
 trace()
 const crown=new Map()
 for(const o of grove.children){
   const a=o.userData.trunkBase
   if(!a||!o.visible)continue
   for(let j=0;j<o.count;j++){
     const id=a[3*j]+','+a[3*j+2]
     const on=o.instanceMatrix.array[j*16+13]>-22
     if(crown.has(id))assert.equal(on,crown.get(id),'Broken crown after route change')
     crown.set(id,on)
   }
 }
 trees+=crown.size
 const point=road(travel),offset=road(travel+14)
 const pos=[point.x,2.46,point.z]
 inspect(pos,[offset.x,1.8,offset.z],1080)
 routes.restore()
 for(const [i,src] of sources.concat(beasts).entries())assert.deepEqual(src.instanceMatrix.array,saved[i])
}
inspect([0,1.2,5],[2,1.4,-25],1440)
assert.equal(flux.size,6)
assert(hidden>0)
console.log({seating,n,trees,comparisons,hidden,levels:Object.fromEntries(flux),launches})
assert(launches.maxTimeError<.001)
assert(launches.minOutward>20)
assert(launches.minRadius>22)

