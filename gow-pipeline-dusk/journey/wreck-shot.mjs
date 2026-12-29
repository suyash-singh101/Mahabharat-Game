import {vec} from '../native-rig/anatomy.mjs'
import {axis} from './fragments.mjs'
import {track} from './tracking.mjs'
import {landingSite} from './gear.mjs'
import {clamp,smooth,mix} from './math.mjs'

const {sin,cos,max,min,PI,abs}=Math
const head=vec(0,1,0)
export function wreckShot(camera,cast,frame,blend,s,chase){
 const {age:t}=s
 const {marks,ground,weapons}=cast.raid.wreck
 const {aim,boss,point,driver,deck,where,shield,sword,bolt,strike}=marks
 const hero=cast.hero.position,face=cast.face(),chest=cast.chest()
 const land=weapons.landing,dir=axis(where.yaw),right=axis(where.yaw-PI/2)
 const above=(p,x,y,z)=>p.clone().addScaledVector(right,x).addScaledVector(head,y).addScaledVector(dir,z)
 const at=(x,y,z)=>above(deck,x,y,z)
 const tight=max(0,1.72-camera.aspect)
 const rail=track('chase',min(179,12+t*29))
 const arm=track('miss',clamp((t-5.248)*36,0,45))
 const hoist=track('swerve',clamp(12+(t-6.085)*29.67,0,95))
 const release=track('toss',clamp((t-7.81)*30,0,152))
 const pair=frame(at(1.982,3.056,-3.43),above(boss,-.769,-.108,.069),
   48+tight*10,3.01,2.076,boss,-.189*rail.roll)
 const counsel=frame(above(boss,-1.341-.181*tight-.178*rail.d,.13+rail.h*.34,-.217+.191*rail.x),
   above(boss,-.067,-.012,.022),32.267+9*tight,1.394,.508,boss,.59*rail.roll)
 const line=frame(at(-.538,3.752,2.521),at(-.716,2.024,-1.179),52.123+6*tight,2.498,2.763)
 const archer=frame(above(aim,1.328+.263*rail.d+.214*tight,.129+.571*rail.h,1.057+.242*rail.x),
   aim.clone().lerp(point,.381),30.494+7*tight,1.468,.581,aim,-.393*rail.roll)
 const behind=frame(at(-1.732,3.134,.756),above(aim,.254,-.094,.34).lerp(strike,.147),
    43.6+7*tight,2.113,1.552,aim,-.041)
 const cover=frame(above(strike,-1.273-.476*tight+.433*arm.x,.319+.246*arm.h,.984+.335*arm.d),
    strike.clone().lerp(face,.422),35.28+7*tight,1.21,.545,strike,.347*arm.roll)
 const shock=frame(above(face,-.284-.3*tight+.148*arm.x,.296+arm.h*.26,1.291+arm.d*.226),
   face.clone().lerp(above(chest,-.177,0,.297),.282),28.038+8*tight,1.272,.537,face,.543*arm.roll)
 let result=blend(chase,pair,smooth(t,.013,.778))
 result=blend(result,counsel,smooth(t,.699,1.418))
 result=blend(result,line,smooth(t,2.369,3.513))
 result=blend(result,archer,smooth(t,3.451,4.218))
 result=blend(result,behind,smooth(t,4.661,5.094))
 // Start following the point a beat before the fingers open. Coast
 // through the centre of the pan and decelerate onto the bow grip.
 const follow=clamp((t-5.113)/.447)
 const travel=smooth(follow)-3.6*follow*follow*(1-follow)*(1-follow)*(follow-.5)
 result=blend(result,cover,travel)
 result=blend(result,shock,smooth(t,5.644,6.037))
 const shaft=frame(at(-2.191,2.731,2.098),driver.clone().lerp(face,.432),
    42.19+9*tight,1.67,1.145,driver,.121*hoist.roll)
 const loss=frame(at(-2.317+.219*hoist.x,2.312+.23*hoist.h,.934),
    driver.clone().lerp(face,.262),37.59+tight*10,1.813,.984,driver,-.41*hoist.roll)
 const pointDown=at(-.917,.45,.024)
 if(t>=7.197)pointDown.lerp(marks.wheel,.396*smooth(t,7.197,7.437)*(1-smooth(t,7.721,8.342)))
 const axle=frame(at(-2.064,.615,-1.113-.228*hoist.d),pointDown,60.313+tight*8,2.118,1.119,pointDown,.128+.357*hoist.roll)
 const leap=frame(above(chest,-1.257-.22*tight+.162*hoist.x,.349+.214*hoist.h,1.445-.198*hoist.d),
   face.clone().lerp(driver,.206).addScaledVector(head,-.042),42.86+tight*8,1.388,.616,face,-.081+.316*hoist.roll)
 result=blend(result,shaft,smooth(t,6.071,6.723))
 result=blend(result,loss,smooth(t,6.595,7.067))
 result=blend(result,axle,smooth(t,7.162,7.684))
 result=blend(result,leap,smooth(t,7.627,8.554))
 const jump=s.taken.leap?t-s.taken.leap.age:-1
 const direction=axis(landingSite.yaw),side=axis(landingSite.yaw-PI/2)
 const pointOfView=(o,x,y,z)=>o.clone().addScaledVector(side,x).addScaledVector(head,y).addScaledVector(direction,z)
 const fall=clamp((t-9.595)/.968)
 const view=vec(where.south?-2.87:1.683,.837+(1-fall)*1.203,where.south?-1.427:-2.388)
 const look=chest.clone().lerp(hero,.177)
 const flight=frame(look.clone().add(view),
    look.clone().lerp(deck,.076),48.332+tight*10,2.64,1.495,look,-.044+.419*release.roll)
 const front=frame(pointOfView(land,-1.631,1.234,2.032),look.clone().lerp(land,.121),
   45.923+tight*8,2.19,1.477,look,-.087+.3*release.roll)
 const knuckles=frame(pointOfView(land,-1.116-.335*tight,.413,1.61),
   sword.clone().lerp(face,.445),36.43+9*tight,1.376,.72,sword,.058)
 const stand=frame(pointOfView(land,-1.565,1.136+.213*release.h,1.243),
   face.clone().lerp(shield,.32),34.29+9*tight,1.412,.711,face,.137*release.roll)
 const combat=frame(pointOfView(land,1.935,1.826,-2.957),pointOfView(land,0,1.082,1.038),
   43.785+tight*10,2.181,1.83)
 const open=smooth(jump,.018,1.061)
 const rising=result
 result=blend(result,flight,open)
 if(open>0&&open<1){
   result.target.copy(rising.target).lerp(flight.target,open)
   result.eye.y+=sin(open*PI)*.375
 }
 result=blend(result,front,smooth(t,9.861,10.625))
 result=blend(result,knuckles,smooth(t,10.491,10.844))
 result=blend(result,stand,smooth(t,11.151,11.968))
 const turn=frame(pointOfView(land,-1.853,1.963,-1.44),pointOfView(land,.051,1.179,.21),45,2.125,1.711,face)
 result=blend(result,turn,smooth(t,11.78,12.232))
 return blend(result,combat,smooth(t,12.141,12.748))
}
