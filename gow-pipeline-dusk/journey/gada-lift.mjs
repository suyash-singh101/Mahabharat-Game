import {brace,hinge} from './lift-stance.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {turn,rotate} from './hold.mjs'
import {maceHead} from './weapons.mjs'
import {smooth} from './math.mjs'

const {PI,sin,cos}=Math

// The prompt stops the scene clock. Only the player's hold can tip
// the haft. Letting go retraces the load without moving the iron head.
export function gadaLift(cast,s,ground,root){
 const {body:b}=cast
 const {stand,load}=s.blocking
 const u=s.age-stand
 const crouch=smooth(u,-1.036,-.122)
 const tension=smooth(load)
 const drive=smooth(u,.003,.607)
 const straighten=smooth(u,.044,.66)
 const catchWeight=smooth(u,.68,1.011)*(1-smooth(u,1.011,1.39))
 const recover=smooth(u,1.033,1.682)
 const breath=sin(s.elapsed*4.172)*crouch*(1-tension)
 const weight=crouch*(1-recover)
 if(weight){
   // Hinge into a wide stance. The loaded shoulder reaches down and
   // forward while the other elbow draws the pommel to the belt.
   const hips=b.at(b.pelvis).lerp(vec(
     -.044-.038*tension+.095*drive,
     .505+.091*tension+.36*drive-.049*catchWeight+.007*breath,
     -.038-.029*tension+.072*drive),weight)
   b.hip(hips.x,hips.y,hips.z)
   const fold=1.048-.152*tension-.789*straighten+.084*catchWeight+.018*breath
   const yaw=-.114-.156*tension-.18*straighten
   const bank=-.084-.243*tension+.349*straighten
   const look=-.81+.453*tension+.359*straighten-.088*catchWeight
   hinge(cast,weight,{fold,yaw,bank,look,gaze:-.19+.156*straighten+.024*breath,reach:-.30+.34*straighten})
 }
 brace(b,s,u,.49*crouch*(1-.59*tension-.41*drive))

 // Raise the handle around the planted head. After the push from the
 // legs, the heavy end lags behind the hands, swings past horizontal,
 // then loses speed as both elbows bend to catch it beside the shoulder.
 const head=vec(0,maceHead,0)
 const q=turn(0,.092*tension).multiply(root).multiply(turn(.405*tension))
 const position=ground.add(rotate(head,root)).sub(rotate(head,q))
 const pull=smooth(u,.008,.781)
 const swing=smooth(u,.219,.965)
 const seat=smooth(u,.898,1.237)
 const height=1.146-.084*seat+.035*smooth(u,1.147,1.54)
 position.lerp(vec(.039,height,.371),pull)
 position.x-=.177*smooth(u,.483,1.061)
 position.z-=.093*sin(PI*pull)
 position.z+=.071*catchWeight
 const elevation=-.302+1.385*swing-.189*seat
 const heading=.296+.121*sin(PI*swing)-.097*swing
 const roll=1.487*smooth(u,.21,.916)
 const lifted=turn(PI/2-elevation,heading-PI/2).multiply(turn(0,roll))
 q.slerp(lifted,smooth(u,.012,.209))
 // The forward hand stays well up the shaft until the head has momentum.
 // Loosen the fingers during the slide, then close them in the combat grip.
 const slide=smooth(u,.57,1.008)
 const reach=smooth(u,-1.046,-.425)
 // Roll the hands around the shaft as the elbows come underneath.
 const radial=angle=>vec(sin(angle),0,cos(angle))
 const right=.99+.36*tension-.55*smooth(u,.074,.54)-.21*slide
 const left=.32+.43*tension-1.67*smooth(u,.094,.834)
 const grip={spread:.254*(1-slide),weight:1-smooth(u,.879,1.332),
   palms:[radial(right),radial(left)],poles:[vec(-.51,-.44,-1),vec(.46,-.21,-1)]}
 // Before contact, pass the hands over the knees and down to the shaft.
 if(u<0){
   position.y+=.71*(1-smooth(u,-.814,-.103))
   position.z+=.091*(1-smooth(u,-.611,-.118))
 }
 const fingers=1-smooth(u,-.154,.001)
 return {position,q,reach,grip,fingers,slide}
}
