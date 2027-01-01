import {vec} from '../native-rig/anatomy.mjs'
import {turn,rotate,FORWARD} from './hold.mjs'
import {brace,hinge} from './lift-stance.mjs'
import {rimAxes,rimGrips,spokeCentre} from './heavy.mjs'
import {wheelRadius} from './weapons.mjs'
import {mix,smooth} from './math.mjs'

const {PI,sin,cos}=Math
export const firstBlock=2.162

// The wheel rests on its projecting hub. Rock it on the boss until
// the far tyre takes the weight. Keep the same two spokes in his hands.
function lever({hero,world},ground,root,tension){
 const q=turn(.341*tension).multiply(root)
 const boss=vec(0,0,.141)
 const position=ground.add(rotate(boss,root)).sub(rotate(boss,q))
 if(tension){
   const normal=rotate(FORWARD,q)
   const rim=hero.localToWorld(position.clone().add(vec(0,0,wheelRadius)))
   const floor=world.soil(rim.x,rim.z)-hero.position.y
   // Keep the rolled lip just clear of the uneven soil.
   const support=-wheelRadius*normal.z-.051*normal.y+.002
   position.y=Math.max(position.y,floor+support)
 }
 return {hands:position.add(rotate(spokeCentre,q)),q}
}

// As the near edge clears the ground, a nearly straight arm connects
// each shoulder to its spoke. Find how high the shoulders can rise
// before the arm locks out. The feet are solved after moving the hips.
function firstPull({kit,body:b},position,q,grip,weight,tension){
 if(!weight)return
 let lift=Infinity
 for(const [i,{arm,fit,palm}] of kit.arms.entries()){
   const hand=fit(rotate(rimAxes[i],q),rotate(grip.palms[i],q))
   const wrist=rotate(rimGrips[i],q).add(position).sub(rotate(palm,hand))
   const shoulder=b.at(arm.a),elbow=b.at(arm.b)
   const length=shoulder.distanceTo(elbow)+elbow.distanceTo(b.at(arm.c))
   const reach=length-mix(.014,.006,tension)
   const d=shoulder.sub(wrist)
   lift=Math.min(lift,Math.sqrt(Math.max(0,reach*reach-d.x*d.x-d.z*d.z))-d.y)
 }
 b.offset(b.pelvis,0,weight*lift,0)
}

export function wheelLift(cast,s,ground,root){
 const {body:b}=cast
 const {stand,load}=s.blocking
 const u=s.age-stand
 const crouch=smooth(u,-1.064,-.101)
 const tension=smooth(load)
 const drive=smooth(u,.004,.551)
 const straighten=smooth(u,.088,.683)
 const catchWeight=smooth(u,.682,1.032)*(1-smooth(u,1.032,1.413))
 const extension=smooth(u,.308,.649)*(1-smooth(u,.649,1.012))
 const weight=crouch*(1-smooth(u,1.03,1.742))
 const breath=sin(s.elapsed*4.172)*crouch*(1-tension)
 if(weight){
   // Shoulders over the spokes, hips back between the knees. Stand
   // through the legs first and soften the knees again under the catch.
   const hips=b.at(b.pelvis).lerp(vec(
     .008-.022*drive,
     .588+.142*tension+.213*drive+.076*extension-.061*catchWeight+.004*breath,
     .066+.059*tension-.114*drive+.005*breath),weight)
   b.hip(hips.x,hips.y,hips.z)
   hinge(cast,weight,{
     fold:1.081-.156*tension-.88*straighten+.102*catchWeight+.017*breath,
     yaw:.012-.146*straighten,
     bank:-.009+.019*straighten,
     look:-.924+.249*tension+.684*smooth(u,.026,.558)-.073*catchWeight+.011*breath,
     gaze:-.023-.118*straighten,reach:-.297-.121*tension+.352*straighten
   })
 }

 // The prompt controls the lever. Only the completed hold starts
 // the pull. Keep the near side close as the far side swings upward.
 const {hands,q}=lever(cast,ground,root,tension)
 const rise=smooth(u,.012,.868)
 const swing=smooth(u,.186,.918)
 const settle=smooth(u,.883,1.431)
 const guard=smooth(u,1.403,2.086)
 // Brace on the turn. Absorb the first arrow only after contact.
 const impact=u-firstBlock
 const hit=smooth(impact,0,.082)*(1-smooth(impact,.082,.34))
 hands.x=mix(hands.x,-.025,rise)-.041*guard
 hands.y=mix(hands.y,1.383,rise)-.173*settle-.111*guard-.038*hit
 hands.z=mix(hands.z,.627,rise)-.084*sin(PI*rise)-.044*hit
 q.slerp(turn(.082,-.038,.031),swing)
 q.slerp(turn(.287,.034,-.042),settle)
 q.slerp(turn(.076,-.13,.094),guard)
 const position=hands.sub(rotate(spokeCentre,q))
 const reach=smooth(u,-1.021,-.443)
 if(u<0){
   // Guide the open hands over the near rim before dipping between spokes.
   position.y+=.768*(1-smooth(u,-.845,-.097))+.18*(1-smooth(u,-.786,-.526))
   position.z-=.235*(1-smooth(u,-.869,-.477))
 }
 // Let the forearms turn with the spokes. The elbows stay wide for
 // the pull and fold underneath as the wheel arrives at chest height.
 const tuck=smooth(u,.183,.659)
 const pull=tension*(1-tuck)
 const reaching=1-smooth(u,-.51,-.164)
 // Turn the fingertips into the gaps before curling under the spokes.
 const entry=smooth(u,-.527,-.304)*(1-smooth(u,-.228,-.101))
 const palm=(side,angle)=>vec(side*sin(angle)*cos(PI/8),-sin(angle)*sin(PI/8),cos(angle))
 const grip={weight:1-smooth(u,1.323,1.869),
   forearmRoll:reach*(1-smooth(u,1.3,1.94)),
   palms:[palm(1,.41-.098*pull+.305*tuck-.315*entry),palm(-1,.391-.106*pull+.32*tuck-.303*entry)],
   poles:[rotate(vec(-.69-.31*tuck,-.54+.34*reaching-.01*tuck,-1),q),
          rotate(vec(.69+.31*tuck,-.49+.45*reaching+.087*tuck,-1),q)]}
 const loadArms=smooth(u,-.143,-.071)*(1-smooth(u,.164,.362))
 firstPull(cast,position,q,grip,loadArms,tension)
 brace(b,s,u,.047*crouch*(1-tension),.088,-.074)
 return {position,q,reach,grip,fingers:1-smooth(u,-.211,-.012)}
}
