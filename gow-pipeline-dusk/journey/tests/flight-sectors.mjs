import {strict as assert} from 'node:assert'
import {InstancedBufferGeometry,InstancedBufferAttribute,PerspectiveCamera,Frustum,Matrix4,Vector3,Sphere} from 'three'
import {flightSectors} from '../../akasha/flight-sectors.mjs'

const g=new InstancedBufferGeometry(),count=1536
const add=key=>g.setAttribute(key,new InstancedBufferAttribute(new Float32Array(count*4),4))
add('aRelease');add('aShot')
const {start:r,velocity:v,rebuild,select}=flightSectors(g)
const {aRelease,aShot}=g.attributes
const camera=new PerspectiveCamera(51,1.79,.1,800)
const frustum=new Frustum(),vp=new Matrix4()
const ball=new Sphere(),point=new Vector3()
const present=new Uint8Array(count)
let tests=0,submitted=0,total=0,elided=0

// Include inward, turning and high arcing shots. Check the entire arc
// against the exact raster, including the shaft and its pixel footprint.
for(let set=0;set<2;set++){
 for(let i=0;i<count;i++){
   const a=i*.7621+set,b=24+(i*119)%230,d=a+.53*Math.cos(i)+(i%7?0:Math.PI)
   r.setXYZW(i,Math.cos(a)*b,1+6*Math.sin(i),Math.sin(a)*b,i)
   v.setXYZW(i,50*Math.cos(d),.1+(i%53),50*Math.sin(d),4.5)
 }
 rebuild()
 for(let j=0;j<15;j++){
   camera.position.set(23*Math.sin(j),2+(j%4)*3,17*Math.cos(j*.625))
   camera.lookAt(Math.cos(j*3)*240,20+18*(j%5),Math.sin(j*3)*240)
   camera.setViewOffset(640,360,Math.cos(j)*.5,Math.sin(j)*.5,640,360)
   camera.updateMatrixWorld()
   frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   const pixel=2/(360*camera.projectionMatrix.elements[5])
   const eye=camera.position.length()
   select(frustum,eye,pixel)
   const version=aShot.version
   select(frustum,eye,pixel)
   assert.equal(aShot.version,version)
   let prev=-1
   present.fill(0)
   for(let n=0;n<g.instanceCount;n++){
     const i=aRelease.getW(n)
     assert(i>prev)
     prev=i
     present[i]=1
     for(let k=0;k<4;k++){
       assert.equal(aRelease.array[4*n+k],r.array[4*i+k])
       assert.equal(aShot.array[4*n+k],v.array[4*i+k])
     }
   }
   submitted+=g.instanceCount;total+=count
   for(let i=0;i<count;i++){
     if(present[i])continue
     for(let t=0;t<=16;t++){
       const age=t*v.getY(i)/(16*5.56)
       const travel=(1-Math.exp(-.112*age))/.112,wind=age-travel
       ball.center.set(r.getX(i)+v.getX(i)*travel-2.87*wind,
         r.getY(i)+v.getY(i)*travel-9.80665*wind/.112,r.getZ(i)+v.getZ(i)*travel+.36*wind)
       const depth=-point.copy(ball.center).applyMatrix4(camera.matrixWorldInverse).z
       ball.radius=.787+Math.max(.021,.585*pixel*Math.max(depth,.1))
       assert(!frustum.intersectsSphere(ball),'A visible projectile was culled')
       tests++
     }
   }
 }
 // Replay a step, a paused beat, a seek and a clock wrap. Reconstruct
 // the shader's float32 age, including the instant before release.
 const f=Math.fround
 for(const now of [0,.16,.32,4.47,7.98,77.134,192.49997,0,172.23]){
   select(frustum,camera.position.length(),.004)
   const full=g.instanceCount
   select(frustum,camera.position.length(),.004,now)
   const version=aShot.version
   elided+=full-g.instanceCount
   present.fill(0)
   let last=-1
   for(let n=0;n<g.instanceCount;n++){
     const i=aRelease.getW(n)
     assert(i>last)
     last=i;present[i]=1
   }
   for(const dt of [0,.002,.07,.15999]){
     select(frustum,camera.position.length(),.004,now+dt)
     assert.equal(aShot.version,version,'The time window uploaded the same cohort again')
     for(let i=0;i<count;i++){
       if(present[i])continue
       const period=v.getW(i)
       const phase=f(f(f(now+dt)-r.getW(i))/period)
       const age=f(f(phase-Math.floor(phase))*period)
       if(age>f(v.getY(i)/f(5.56)))continue
       const t=(1-Math.exp(-.112*age))/.112,wind=age-t
       ball.center.set(r.getX(i)+v.getX(i)*t-2.87*wind,
         r.getY(i)+v.getY(i)*t-9.80665*wind/.112,r.getZ(i)+v.getZ(i)*t+.36*wind)
       ball.radius=.787+.585*.004*ball.center.distanceTo(camera.position)
       assert(!frustum.intersectsSphere(ball),'Timed culling removed a flying arrow')
     }
   }
 }
 select(null)
 assert.equal(g.instanceCount,count)
 assert.deepEqual(aRelease.array,r.array)
 assert.deepEqual(aShot.array,v.array)
}
assert(submitted<total*.8)
assert(elided>count,'No reduction in submissions between releases')
console.log('Checked',tests,'projectile positions outside the view with stable blend order')
