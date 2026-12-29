// Resolve a moving pole against a set of heads without sliding it out
// of the hand. As seen from the hand, each sphere occludes a cone of
// forbidden directions. The tangent of that cone is the minimum turn.
import * as T from 'three'
const V=(...a)=>new T.Vector3(...a)
const {min,max,sqrt,abs}=Math
const {smoothstep}=T.MathUtils
export function clearanceHeads(hero,unit){
 const crowns=[
   {joint:hero.model.getObjectByName('JoHead1'),offset:V(0,.083,.012),r:.159},
   ...unit.map(owner=>({joint:owner.node('Head'),owner,offset:V(0,.109,.004),r:.184}))
 ]
 const axis=V(),side=V(),carry=V(),c=V(),d=V()
 const twist=new T.Quaternion(),pose=new T.Quaternion(),prev=V(),normal=V()
 const inner=crowns.map(({joint,owner,offset,r})=>({joint,owner,offset,r,point:V()}))
 function sample(){
   for(const h of inner)h.joint.localToWorld(h.point.copy(h.offset))
   return resolve
 }
 function resolve(f,p,origin,direction,prior,slide,weight){
   for(let i=0;i<inner.length;i++){
     const {joint,owner,offset,r,point}=inner[i]
     const own=owner===f
     if(owner&&owner.group.userData.fallen>.02)continue
     const center=own?joint.localToWorld(c.copy(offset)):point
     axis.subVectors(center,origin)
     const radius=r+(own?.012:0)
     const length=axis.length()
     if(length<.035||length>2.48)continue
     axis.divideScalar(length)
     const dot=direction.dot(axis),sign=dot>0?1:-1
     const reach=p.scale*(sign>0?1.796+slide:1.078-slide)
     if(length>=reach+radius)continue
     const sine=min(.935,radius/length),cosine=sqrt(1-sine*sine)
     if(abs(dot)<cosine)continue
     side.copy(direction).addScaledVector(axis,-dot)
     carry.copy(prior).addScaledVector(axis,-prior.dot(axis))
     if(carry.lengthSq()>.0001)side.lerp(carry,.81*(1.-smoothstep(side.length(),.04,sine)))
     if(side.lengthSq()<1.e-7)side.set(-1,0,0).addScaledVector(axis,axis.x)
     d.copy(axis).multiplyScalar(cosine*sign).addScaledVector(side.normalize(),sine)
     direction.lerp(d,weight).normalize()
   }
 }
 // A thrust coming out of extension can carry the fist inside the
 // cone apex. Move the whole forearm at its elbow to make room first,
 // recomputing the weapon alignment in its new parent frame.
 resolve.bend=(f,elbow,grip)=>{
   const {joint,offset}=inner.find(h=>h.owner===f)
   joint.localToWorld(c.copy(offset))
   grip.getWorldPosition(d)
   const r=.243
   if(c.distanceToSquared(d)>r*r)return false
   elbow.getWorldPosition(prev)
   axis.subVectors(d,prev)
   side.subVectors(c,prev)
   const a=axis.length(),b=side.length()
   const cosine=T.MathUtils.clamp((a*a+b*b-r*r)/(2*a*b),-.99,.99)
   axis.normalize();side.normalize()
   normal.copy(axis).addScaledVector(side,-side.dot(axis)).normalize()
   const target=side.multiplyScalar(cosine).addScaledVector(normal,sqrt(1.-cosine*cosine))
   twist.setFromUnitVectors(axis,target)
   elbow.getWorldQuaternion(pose)
   elbow.quaternion.copy(elbow.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(twist).multiply(pose))
   return true
 }
 return sample
}
