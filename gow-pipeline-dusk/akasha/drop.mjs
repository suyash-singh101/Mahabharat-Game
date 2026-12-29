// Integrate a spear and dhal independently of the hand after a fatal
// contact. The surviving rim of a broken shield is asymmetric. Measure
// actual drawn vertices and carry the contact points in the moving frame.
import * as T from 'three'
import {mountAngles} from './straps.mjs'
const {sin,cos,PI,floor,max,min,exp,atan2}=Math
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()
const up=V(0,1,0)
const step=1/240

function hull(object,mesh,disc){
 const {geometry:g}=mesh,{position:p,skinIndex:indices}=g.attributes
 const bind=new T.Matrix4()
 const bone=disc?mesh.skeleton.bones.indexOf(object):-1
 if(disc)bind.multiplyMatrices(mesh.skeleton.boneInverses[bone],mesh.bindMatrix)
 const axis=disc?V(0,0,1).applyEuler(new T.Euler(...mountAngles(disc>.31),'YXZ')):up.clone()
 const a=disc?up.clone().cross(axis).normalize():V(1,0,0)
 const b=axis.clone().cross(a)
 const bins=new Map(),seen=new Uint8Array(p.count),point=V()
 const start=g.drawRange.start,end=min(g.index.count,start+g.drawRange.count)
 const push=(k,w)=>{
   const old=bins.get(k)
   if(!old||w>old.w)bins.set(k,{w,i})
 }
 let i=0
 for(let j=start;j<end;j++){
   i=g.index.getX(j)
   if(seen[i]||disc&&indices.getX(i)!==bone)continue
   seen[i]=1
   point.fromBufferAttribute(p,i).applyMatrix4(bind)
   const x=point.dot(a),y=point.dot(b),z=point.dot(axis)
   const r2=x*x+y*y
   const sector=floor((.5+atan2(y,x)/(2*PI))*(disc?60:14))
   const offset=disc?sector*16:sector*256
   if(disc){
     const layer=r2>.039?0:r2>.011?1:2
     push(offset+layer*3,r2)
     push(offset+layer*3+1,z)
     push(offset+layer*3+2,-z)
     push(offset+(z>.08?9:10),r2)
     // An outer petal may be torn away while a single raised stud
     // remains. Keep the local depth extremes on either side of the rim.
     const key=4096+128*floor((x+.5)*58)+2*floor((y+.5)*58)
     push(key,z);push(key+1,-z)
   }else{
     push(offset+floor(10*(1.15+z)),r2)
     push(offset+128,z)
     push(offset+129,-z)
   }
 }
 const origin=axis.clone().multiplyScalar(disc?.092:.348)
 const ids=new Set([...bins.values()].map(d=>d.i))
 const points=[...ids].map(k=>V().fromBufferAttribute(p,k).applyMatrix4(bind).sub(origin))
 return {axis,origin,points}
}

export function rigid(object,shape,disc,soil){
 const {origin,points}=shape
 const scale=object.getWorldScale(V()).x
 const radius=disc*scale
 // Principal inertia per kilogram about the transverse and axial axes.
 const ia=disc?1/(radius*radius*.25+.002):1/(.69*scale*scale)
 const ib=disc?2/(radius*radius):1/(.00074*scale*scale)
 const direction=V(),spin=V(),vel=V(),center=V(),orientation=Q()
 const link=V(),dst=V(),delta=Q(),normal=V(),turn=V(),speed=V(),arm=V(),inertia=V()
 const samples=points.map(p=>p.clone().multiplyScalar(scale))
 let start=0,quiet=0
 function launch(velocity,rotation){
   start=quiet=0
   object.getWorldQuaternion(orientation)
   object.localToWorld(center.copy(origin))
   vel.copy(velocity)
   spin.copy(rotation)
 }
 function mass(axis){
   arm.crossVectors(link,axis)
   const along=direction.dot(arm)*(ib-ia)
   inertia.copy(arm).multiplyScalar(ia).addScaledVector(direction,along)
   return 1+inertia.dot(arm)
 }
 function apply(n,force){
   vel.addScaledVector(n,force)
   spin.addScaledVector(inertia,force)
 }
 function impulse(){
    // Normal restitution followed by a Coulomb friction disk. The second
    // response uses the slip velocity *after* the first impulse.
    speed.crossVectors(spin,link).add(vel)
    if(speed.y>=0)return
    const j=-speed.y*(speed.y<-.51?1+(disc?.164:.124):1)/mass(up)
    apply(up,j)
    speed.crossVectors(spin,link).add(vel)
    speed.y=0
    const slip=speed.length()
    if(slip>.00001){
      speed.divideScalar(slip)
      const friction=min(j*.64,slip/mass(speed))
      apply(speed,-friction)
    }
 }
 function tick(){
   vel.y-=9.81*step
   center.addScaledVector(vel,step)
   const s=spin.length()
   if(s>1.e-6){
     delta.setFromAxisAngle(normal.copy(spin).divideScalar(s),s*step)
     orientation.premultiply(delta).normalize()
   }
   direction.copy(shape.axis).applyQuaternion(orientation)
   let gap=-.002
   for(const local of samples){
     dst.copy(local).applyQuaternion(orientation)
     const y=center.y+dst.y
     if(y>.095)continue
     const h=y-soil(center.x+dst.x,center.z+dst.z)
     if(h<gap){gap=h;link.copy(dst)}
   }
   if(gap<-.002){
     if(disc&&!object.userData.landing&&vel.y<-.63){
       object.userData.landing={x:center.x+link.x,z:center.z+link.z,
         yaw:atan2(vel.x,-vel.z),force:min(1.73,-vel.y*.284)}
     }
     center.y-=gap+.002
     impulse()
     // Rolling resistance in soft earth. Arrest residual rocking when
     // consecutive load-bearing contacts have little kinetic energy.
     spin.multiplyScalar(exp(-step*(disc?3.93:2.8)))
     vel.multiplyScalar(exp(-step*2.07))
     if(vel.lengthSq()+spin.lengthSq()*(disc?.033:.081)<.0023)quiet++
     else quiet=0
   }
 }
 function pose(t){
   const last=Math.round(min(2.58,t)/step)
   while(start<last&&quiet<18){tick();start++}
   turn.copy(origin).multiplyScalar(-scale).applyQuaternion(orientation).add(center)
   object.position.copy(object.parent.worldToLocal(turn))
   object.quaternion.copy(object.parent.getWorldQuaternion(delta).invert().multiply(orientation))
 }
 return {pose,launch}
}

export function droppedWeapons(f,soil){
 const shield=f.node('HandL'),lance=f.node('LanceGrip')
 const held=shield.position.clone(),rest=shield.quaternion.clone()
 const mesh=f.group.getObjectByName('Kaurava regalia')
 const pole=lance.getObjectByName('Forged pike')
 const hulls=new Map()
 const get=(key,make)=>{
   if(!hulls.has(key))hulls.set(key,make())
   return hulls.get(key)
 }
 let disc,spear
 function reset(){
   shield.userData.landing=null
   shield.position.copy(held)
   shield.quaternion.copy(rest)
   lance.position.setScalar(0);lance.quaternion.identity()
   disc=spear=null
 }
 function loose(p){
   const shieldShape=get(p.broken?'broken':'intact',()=>hull(shield,mesh,f.shieldRadius))
   const pikeShape=get('pole',()=>hull(lance,pole,0))
   disc=rigid(shield,shieldShape,f.shieldRadius,soil)
   spear=rigid(lance,pikeShape,0,soil)
   const right=V(-cos(p.yaw),0,sin(p.yaw))
   const front=V(sin(p.yaw),0,cos(p.yaw))
   const impulse=V(sin(p.pushYaw),0,cos(p.pushYaw))
   const a=shield.getWorldQuaternion(Q())
   const face=shieldShape.axis.clone().applyQuaternion(a)
   const twist=face.clone().cross(up).normalize()
   disc.launch(right.clone().multiplyScalar([-1.99,-3.28,-1.75][p.i]).addScaledVector(up,.42)
      .addScaledVector(impulse,.56).addScaledVector(front,.29),
      twist.multiplyScalar([2.88,3.79,2.59][p.i]).addScaledVector(face,[3.34,-3.09,6.31][p.i]))
   const axis=pikeShape.axis.clone().applyQuaternion(lance.getWorldQuaternion(Q()))
   spear.launch(right.clone().multiplyScalar(.76).addScaledVector(up,.37).addScaledVector(impulse,.29),
     right.clone().multiplyScalar(-.47).addScaledVector(front,.39).addScaledVector(axis,-.87))
 }
 function pose(t){
   disc.pose(t);spear.pose(t)
 }
 return {reset,loose,pose}
}
