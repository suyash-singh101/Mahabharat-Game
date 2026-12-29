// Numeric contract with Journey's gear, contact and weapon systems.
import * as T from 'three'
import {cartWheel,dressWheels} from './chakra.mjs'
import assert from 'node:assert/strict'
const {abs,max,min,cos,sin,PI,hypot}=Math
const geo=cartWheel()
const {position,normal,finishFrame}=geo.attributes
const range=[]
const r=i=>hypot(position.getY(i),position.getZ(i))
let radius=0,outer=0,inner=0,faces=0,innerDot=0
for(let i=0;i<position.count;i++){
  const f=r(i),x=position.getX(i)
  assert(Number.isFinite(f+x+normal.getX(i)+normal.getY(i)+normal.getZ(i)+finishFrame.getZ(i)))
  radius=max(radius,f);outer=max(outer,x);inner=min(inner,x)
  if(f>.67&&f<.695&&abs(x)>.041&&abs(x)<.049&&position.getX(i)>0){
     innerDot+=normal.getX(i);faces++
  }
  if(f>.279&&f<.507)range.push(i)
}
assert(abs(radius-.748)<.000001)
assert(outer<=.235&&inner>=-.142)
const wheels=[-.907,.907].map(x=>{
 const o=new T.Group()
 o.position.set(x,.745,0)
 return o
})
const old=wheels.slice()
wheels[0].name='Wheel_L';wheels[1].name='Wheel_R'
const root=new T.Group()
root.add(...wheels)
const vehicle={root,wheels:[wheels[0],new T.Mesh(),wheels[1],new T.Mesh()]}
dressWheels(vehicle)
assert.equal(vehicle.wheels.length,2)
assert(vehicle.wheels.every((w,i)=>w===old[i]))
assert(innerDot/faces>.5)
for(let j=0;j<2;j++){
 assert.equal(wheels[j],old[j])
 const copy=wheels[j].clone()
 copy.position.set(0,0,0)
 copy.rotation.y=PI/2
 const object=copy.children[0]
 object.updateWorldMatrix(true,true)
 const at=new T.Vector3()
 const sections=Array.from({length:16},()=>[1,-1,1,-1])
 for(const i of range){
    at.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld)
    let k= Math.round(Math.atan2(at.x,at.y)*8/PI)
    const t=k*PI/8,w=at.x*cos(t)-at.y*sin(t)
    const p=sections[(k+16)%16]
    p[0]=min(w,p[0]);p[1]=max(w,p[1]);p[2]=min(at.z,p[2]);p[3]=max(at.z,p[3])
 }
 for(const [x,X,z,Z] of sections){
    assert(x<-.019&&X>.019&&z<-.019&&Z>.019)
    assert(x>=-.026&&X<=.026&&z>=-.026&&Z<=.026)
 }
}
console.log({vertices:position.count,triangles:geo.index.count/3,radius,inner,outer,faceAlignment:innerDot/faces})
import {bodyStock} from './rathakara.mjs'
for(const prince of [true,false]){
  const g=bodyStock(prince),p=g.attributes.position,n=g.attributes.normal
  const strip={n:"",lo:Infinity,hi:-Infinity}
  let gap=1,slots=0,lo=1
  for(let i=0;i<p.count;i++){
    const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i),r=hypot(y-.745,z)
    assert(Number.isFinite(x+y+z+n.getX(i)+n.getY(i)+n.getZ(i)))
    if(r>.617&&r<.75)gap=min(gap,.907-x-.06)
    if(r>.21&&r<.617)lo=min(lo,.907-x-.04)
    if(y>.786&&y<.792&&x<.61&&z>-.813&&z<.61)slots++
    strip.lo=min(strip.lo,z)
    strip.hi=max(strip.hi,y)
  }
  assert(slots>320)
  assert(lo>.01&&gap>.012)
  assert(strip.hi<1.365&&strip.lo> -1.218)
  console.log({prince,triangles:g.index.count/3,tyreClearance:gap,spokeClearance:lo})
}
