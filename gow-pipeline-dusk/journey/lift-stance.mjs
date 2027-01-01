import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,rotate} from './hold.mjs'
import {mix,smooth} from './math.mjs'

const {PI,sin}=Math
// Boot orientations with the soles flat and toes turned out 20 degrees.
const rightBoot=quat().set(-.145,.544,.821,.096).normalize()
const leftBoot=quat().set(.145,.544,.821,-.096).normalize()

// The rear heel can rise in a deep squat. Rotate about the ball of
// the boot so the heel comes down without sliding the foot backwards.
export function brace(b,s,u,heel,leadZ=.184,rearZ=-.264){
 const weight=1-smooth(u,.994,1.357)
 if(!weight)return
 const yaw=-.54
 const toe=vec(0,-.092,.149)
 const roll=rotate(toe,turn(0,yaw)).sub(rotate(toe,turn(heel,yaw)))
 const ankle=vec(-.263,.106,rearZ).add(roll)
 // Plant the trailing foot in the soil as he takes his last step.
 const lead=vec(.282,.106,leadZ)
 const {arrive,stance}=s.blocking
 if(s.age<arrive){
   const local=b.local(vec(stance.x,0,stance.z))
   local.y=0
   ankle.applyQuaternion(turn(0,stance.yaw-s.hero.yaw)).add(local)
 }
 const plant=weight*smooth(s.age,arrive-.523,arrive-.362)
 b.rear.to(ankle,vec(-.72,0,1),plant,turn(heel,yaw+.349).multiply(rightBoot))
 const step=smooth(s.age,arrive-.419,arrive)
 const forward=turn(0,.052).multiply(leftBoot)
 if(step<1){
   const {lead:leg}=b
   lead.lerp(b.at(leg.c),1-step)
   lead.y+=.195*sin(PI*step)
   forward.slerp(b.angle(leg.c),1-step)
 }
 b.lead.to(lead,vec(.84,0,1),plant,forward)
}

// Distribute the hinge along the spine and reach from the collarbones.
// The head can follow the load without dragging the shoulder plates up.
export function hinge({body:b,kit},weight,{fold,yaw,bank,look,gaze,reach}){
 const aim=(bone,x,y,z)=>b.orient(bone,b.angle(bone).slerp(turn(x,PI+y,z),weight))
 aim(b.pelvis,-.65*fold,.67*yaw,.12*bank)
 aim(b.low,-.86*fold,.81*yaw,.45*bank)
 aim(b.mid,-.963*fold,.94*yaw,.76*bank)
 aim(b.back,-fold,yaw,bank)
 aim(b.neck,mix(-fold,look,.53),yaw*.73,bank*.45)
 aim(b.head,look,gaze,bank*.16)
 for(const {arm:{clavicle,a},side} of kit.arms){
   const axis=b.at(a).sub(b.at(clavicle)).normalize()
   const toward=vec(side,-.14,reach).normalize().applyQuaternion(b.angle(b.back))
   const swing=quat().setFromUnitVectors(axis,toward)
   b.orient(clavicle,b.angle(clavicle).premultiply(quat().slerp(swing,weight)))
 }
}
