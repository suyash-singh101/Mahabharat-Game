// A point on a planted hoof describes an arc in the turning cart frame.
// Solve it as a finite rotation, then fit a local support plane through
// the two sides and toe/heel of the horn on the rendered soil.
import * as T from 'three'
import {gallop} from './gallop.mjs'
const {sin,cos,abs,atan2,hypot}=Math
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
export function hoofRoad(cart,h,soil){
 const pos=V(),spot=V(),b=V(),n=V(),y=V(0,1,0),turn=Q(),rotation=Q(),tilt=Q(),inv=Q()
 const anchor=new WeakMap()
 const old=V(),back=Q(),d=V(),velocity=V()
 let rate=0,radius=0
 function begin(curvature){
   old.copy(pos);back.copy(rotation)
   const a=1.-curvature*h.position.x,d=curvature*h.position.z
   rate=curvature
   radius=abs(rate)>1e-7?hypot(a,d)/rate:0
   h.rotation.y=atan2(d,a)
   rotation.copy(cart.quaternion).multiply(h.quaternion)
   inv.copy(rotation).invert()
   pos.copy(h.position).applyQuaternion(cart.quaternion).add(cart.position)
   return support
 }
 function support(p,bank,contact,state){
   let lock=anchor.get(contact)
   if(!lock){
    lock={point:V(),carry:V(),live:false,release:0,step:0}
    anchor.set(contact,lock)
   }
   if(state.reset||!state.vehicle){lock.live=false;lock.release=0}
   if(p.y>.09){lock.live=false;lock.release=0}
   const enter=1.-T.MathUtils.smoothstep(p.y,.034,.284)
   if(enter<=0)return
   let angle=0
   if(radius){
     const dz=p.z-contact.target
     angle=rate*dz
     const x=p.x-radius
     const tx=p.x+x*(cos(angle)-1)+contact.target*sin(angle)
     const tz=contact.target*cos(angle)-x*sin(angle)
     p.x+=(tx-p.x)*enter;p.z+=(tz-p.z)*enter
   }
   spot.set(p.x,0,p.z).applyQuaternion(rotation).add(pos)
   // On the campaign road we also have lane changes, swerves and a
   // breaking axle. Predict the midpoint of the stance from the measured
   // lateral velocity, then retain it in world space through the plant.
   if(state.vehicle){
    const fixed=contact.grounded
    const dt=state.dt
    const amount=1.-T.MathUtils.smoothstep(p.y,.003,.095)
    if(!lock.live&&!lock.release&&dt>1e-5&&!state.reset&&contact.seconds<1.0){
     d.set(p.x,0,p.z-state.ds).applyQuaternion(back).add(old)
     velocity.subVectors(spot,d).divideScalar(dt)
     velocity.y=0
     const left=(.5-contact.support)*contact.seconds
     const time=fixed?left:contact.support>1.3?.5*contact.seconds:0
     velocity.multiplyScalar(time).clampLength(0,.124)
     spot.addScaledVector(velocity,amount)
    }
    if(!lock.release){
     if(fixed&&!lock.live){
       lock.point.copy(spot)
       lock.live=true
     }else if(lock.live){
       d.subVectors(lock.point,spot);d.y=0
       const reach=d.length()
       // Lift out of an overextended stance along a short free arc.
       if((reach>.196||(state.launch<1&&reach>.084))&&dt>0){
         lock.release=lock.step=state.launch<1?.076:.116
         lock.carry.copy(d).clampLength(0,.211)
         lock.live=false
       }else spot.addScaledVector(d,amount)
     }
    }
    if(lock.release>0){
     lock.release=Math.max(0,lock.release-Math.max(0,dt))
     const u=1.-lock.release/lock.step
     spot.addScaledVector(lock.carry,(1.-T.MathUtils.smoothstep(u,0,.92))*amount)
     p.y+=.074*sin(Math.PI*u)*(1.-T.MathUtils.smoothstep(p.y,.017,.091))
     contact.grounded=false
    }
   }
   const {x,z}=spot,s=.063
   const nx=soil(x-s,z)-soil(x+s,z),nz=soil(x,z-s)-soil(x,z+s)
   n.set(nx,2*s,nz).normalize()
   // Match the ground under the centre. Pitch is independent of the
   // hoof roll at toe-off. Fade out the terrain slope in free flight.
   spot.y=soil(x,z)
   b.subVectors(spot,pos).applyQuaternion(inv)
   p.addScaledVector(b.set(b.x-p.x,b.y,b.z-p.z),enter)
   const toe=tilt.setFromUnitVectors(y,n.applyQuaternion(inv))
   bank.identity().slerp(toe,enter).multiply(turn.setFromAxisAngle(y,enter*angle))
 }
 return begin
}

export function team(cart,horses,soil,roll,ring){
 const strides=horses.map((h,i)=>{
  cart.add(h.root)
  h.root.position.set(i?.504:-.504,0,-3.32)
  return gallop(h,.172+i*.231,i?4.423:4.604)
 })
 const road=horses.map(h=>hoofRoad(cart,h.root,soil))
 const across=V(),ahead=V(),up=V(0,1,0)
 const frame=new T.Matrix4(),localPoint=V()
 return function advance(t,travel,cx,cz,yaw,lean=0,crash=0,curvature=0){
  const cs=sin(yaw),sn=cos(yaw)
  // The two tyres independently sample the actual slope underneath them.
  const h0=soil(cx-sn*.91,cz+cs*.91),h1=soil(cx+sn*.91,cz-cs*.91)
  const ground=.5*(h0+h1)
  const h2=soil(cx+3.29*cs,cz+3.29*sn)
  cart.position.set(cx,ground-.005,cz)
  across.set(-sn,(h0-h1)/1.82,cs).normalize()
  ahead.set(-cs,(ground-h2)/3.29,-sn).normalize()
  up.crossVectors(ahead,across).normalize()
  ahead.crossVectors(across,up)
  cart.quaternion.setFromRotationMatrix(frame.makeBasis(across,up,ahead))
  roll(travel,lean,crash,curvature)
  for(let i=0;i<2;i++){
   const h=horses[i].root
   localPoint.set(h.position.x,0,h.position.z).applyQuaternion(cart.quaternion).add(cart.position)
   h.position.y=soil(localPoint.x,localPoint.z)-localPoint.y-.004
   strides[i](t,travel,road[i](curvature),Math.abs(curvature-ring)>.000001)
  }
 }
}
