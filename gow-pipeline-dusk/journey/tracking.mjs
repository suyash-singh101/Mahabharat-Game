import {vec,quat} from '../native-rig/anatomy.mjs'
import {railData} from '../native-rig/boarding-motion.mjs'
import {clamp,mix,smooth} from './math.mjs'
const {sin,cos,max,min,abs,PI}=Math

// The capture stores relative camera motion. Apply it in subject space,
// around the real heads and contact line on the carriage. The lift and
// swing are limited separately to protect the action on narrow screens.
export function track(name,frame){
 const row=railData[name],t=clamp(frame,0,row.length/7-1.00001)
 const i=Math.floor(t),k=t-i
 const [x,h,d,pitch,yaw,roll,lens]=Array.from({length:7},(_,j)=>mix(row[7*i+j],row[7*i+7+j],k))
 return {d,h,x,roll,yaw:-yaw,pitch,lens}
}

export function carriageShot(camera,cast,frame,blend,s,chase,options){
 const {q,head,mask,clasp,target,knee,point,hilt}=cast.raid.targets.contest
 const {t,d,brace,heave,effort,contact,fly,pressure,cut,won,lost,crush,shove,frame:index}=q
 if(contact>=2.22)return chase
 const deck=cast.world.prince.cart
 const axis=deck.getWorldQuaternion(quat())
 const forward=vec(0,0,-1).applyQuaternion(axis)
 const across=vec(1,0,0).applyQuaternion(axis)
 const up=vec(0,1,0).applyQuaternion(axis)
 const narrow=max(0,1.61-camera.aspect)
 const steady=options.steady
 const at=(near,height,side)=>cast.hero.position.clone().addScaledVector(forward,-near).addScaledVector(up,height).addScaledVector(across,side)
 const shift=(p,near,height,side)=>p.clone().addScaledVector(forward,-near).addScaledVector(up,height).addScaledVector(across,side)
 const mid=head.clone().lerp(mask,.5)
 const a=track(cut?'miss':'catch',q.shot.catch)
 const lock=track('lock',index)
 const strain=track('strain',q.shot.strain)
 const counter=track(lost?'fail':'push',q.shot.counter)
 const tip=mask.clone().lerp(point,.238)
 const approach=frame(at(2.977,1.81,.42),mid.clone().lerp(tip,.125),42,2.156,.883,mid,-.018)
 const threat=frame(at(1.053+.19*narrow,1.691,-.623),shift(mask.clone().lerp(head,.193),0,-.117,0),
   33.5+8*narrow,1.38,.474,mask,-.061)
 const parry=frame(at(2.338+.901*a.d+narrow*.44,1.752+.539*a.h,.588-.653*a.x),shift(mid.clone().lerp(point,.12),0,-.062,0),
   56-1.03*(a.lens-24)+8*narrow,1.393,.784,clasp,-.027+.199*a.roll-.084*a.pitch)
 const enemy=frame(shift(mid,.903+.318*lock.d+.28*narrow,.149+.249*lock.h,-.636-.218*lock.x),
   shift(mid,0,.018+.019*lock.pitch,.087),31.1+7*narrow,1.293,.284,mask,-.012+.318*lock.roll)
 const both=frame(shift(mid,1.159+.38*lock.d+.285*narrow,-.034+lock.h,.112+.285*lock.yaw),
   shift(mid,0,-.106,0),35.7+6*narrow,1.228,.341,mid,.041)
 const face=frame(shift(mid,.777+.102*strain.d+.26*narrow,.054+.161*strain.h,.437-.171*strain.x),
    shift(head.clone().lerp(mask,.382),0,-.014+.031*strain.pitch,.028),33.31-.463*(strain.lens-45.88)+narrow*10,1.218,.211,head,.035+.16*strain.roll-.076*strain.pitch)
 const press=lost?smooth(heave,.008,.392)*(1-smooth(heave,.52,.907)):0
 const seize=frame(shift(mid,.908+counter.d*.52+.37*narrow-.129*press,-.093+counter.h+.182*press,.369+.56*counter.x+.193*press),
   shift(mid.clone().lerp(head,.623*press),0,-.099-.127*crush+.14*press,0),
   39.6+10*narrow-4.4*press,1.313,.529-.234*press,mid.clone().lerp(head,press),.173*counter.roll)
 const contactAt=knee.clone().lerp(mask,.426)
 const out=frame(at(2.264+counter.d*.423+.599*narrow,1.527+.228*counter.h,.795+.238*counter.x),
   head.clone().lerp(contactAt,.716),47.38+7*narrow,1.669,.801,contactAt,.088-.206*counter.roll)
 const travel=smooth(fly,.091,.733)
 const spilled=shift(mask,0,-.238*(1-travel),0)
 const past=at(.269,1.227,1.131)
 const follow=spilled.clone().lerp(past,smooth(fly,.581,1.152))
 const race=frame(at(2.482+(lost?4.576:3.47)*travel,1.837-.743*travel,1.189+.564*travel),
    past.lerp(follow,.687+.118*travel),53+6*narrow,2.862,1.47,follow,-.051+.079*travel)
 const recover=frame(at(.689,1.74,1.641),shift(head,0,-.067,.081),33.6+narrow*9,1.364,.522,head,-.027)
 let shot=blend(approach,threat,smooth(t,.183,1.04))
 shot=blend(shot,parry,smooth(d,-.533,-.107))
 shot=blend(shot,enemy,smooth(d,.093,.842))
 shot=blend(shot,both,smooth(t,2.735,3.363))
 shot=blend(shot,face,smooth(t,3.426,4.219))
 shot=blend(shot,seize,smooth(heave,.012,.348))
 shot=blend(shot,out,smooth(contact,-.334,-.002))
 shot=blend(shot,race,smooth(contact,.028,.427))
 shot=blend(shot,recover,smooth(contact,.636,1.421))
 shot=blend(shot,chase,smooth(contact,1.534,2.213))
 if(steady)shot.roll=0
 return shot
}

// Re-use the dolly, lean and recoil from the synchronized performances.
// New subject points are computed every frame from this road and these
// actors. Keep a positive standoff as the front ranks pass the camera.
export function passage(camera,cast,frame,blend,s,chase,at,c){
 const {t,guide,dir,right,narrow,evade,release}=c
 const {shot:index,u,crash,failed,impact}=evade
 const rail=track('swerve',index)
 const skid=track(failed?'miss':'catch',clamp(16+31*(u-impact),0,45))
 const face=cast.face(),hero=cast.hero.position
 const heads=vec(0,1,0)
 const threat=s.id==='bull'?guide.bull:guide.pikes
 const second=s.id==='bull'
 const chaseShot=track('chase',clamp(53+t*22,0,179))
 const pass=smooth(u,impact-.671,impact+.018)
 const tight=max(0,1.68-camera.aspect)
 const close=frame(at(-1.694+rail.x*.294,1.871+.367*rail.h+.25*tight,-.823+.169*rail.d),
   at(-.293,1.454,3.166).lerp(threat,second?.494:.613),37.97-.276*(rail.lens-24)+tight*9,2.697,1.94,threat,.44*rail.roll)
 const start=frame(at(-.642,1.899,-2.215),at(.398,1.807,5.862).lerp(threat,second?.429:.151),
   50+5*tight,2.124,1.467,threat,.394*rail.roll)
 // Before entering the gap, leave room beside the heads for the points.
 const target=second?threat:guide.wall??threat
 const spot=at(1.053,1.032,2.057)
 const inside=frame(at(-1.482+.184*skid.x,1.797+.41*pass,-1.687-.95*pass),
    spot.lerp(target,(second?.368:.551)*(1-smooth(u,impact-.062,impact+.382))),
    56.94+8*tight,2.733,2.486,spot,-.034+.54*skid.roll-.118*crash)
 const hurt=frame(at(-1.821+.426*skid.x,1.625+skid.h,-1.286+.21*skid.d),
    face.clone().lerp(at(.571,1.194,.483),.37),43+9*tight,1.8,.659,face,.182*skid.roll-.082)
 const railSide=frame(at(-2.343,1.093+.116*rail.h,.513),at(.434,1.163,.815),52.2+8*tight,
    1.88,1.411,face,-.021+.222*rail.roll)
 const swish=frame(at(-1.771,1.471,.877),face.clone().lerp(at(.093,1.117,.911),.237),35.8+tight*10,1.483,.716,face,-.059)
 let result=blend(start,close,smooth(u,-.889,-.086))
 result=blend(result,inside,smooth(u,.021,.479))
 if(failed)result=blend(result,hurt,smooth(u,impact-.322,impact-.031))
 result=blend(result,railSide,smooth(u,impact-.093,impact+.659))
 result=blend(result,swish,smooth(u,impact+.537,impact+1.102))
 if(!second)return blend(result,chase,smooth(u,impact+1.204,impact+2.508))
 const rider=guide.enemy
 const read=frame(at(-2.029+.31*chaseShot.x,1.481-.046*chaseShot.h,-.911-.288*chaseShot.d),
   face.clone().lerp(rider,.135),49+6*tight,2.153,.96,face,.037)
 const aim=frame(at(-.567,1.914,-1.782-.531*tight),at(.327,1.249,1.391).lerp(rider,.566),
    38.1+11*tight,2.833,2.117,rider,.021)
 const seat=rider.clone().addScaledVector(dir,-2.53).addScaledVector(right,-1.55-.91*tight).addScaledVector(heads,.324)
 const strike=frame(seat,rider.clone().addScaledVector(heads,.041),35.1+9*tight,1.87,.694,rider,-.065)
 const crest=frame(at(-1.247,3.752,-1.756),at(.612,1.799,2.512),55.3,2.464,2.597)
 const success=s.taken.mahout?.good
 result=blend(result,read,smooth(t,2.869,3.649))
 result=blend(result,aim,smooth(t,3.461,4.073))
 if(success){
   result=blend(result,strike,smooth(release,.03,.314))
   result=blend(result,crest,smooth(release,.434,1.153))
 }else{
   const blow=frame(at(-1.685,1.433,-.156),face.clone().lerp(rider,.021),35+6*tight,1.84,.521,face,-.089)
   result=blend(result,blow,smooth(release,.127,.531))
   result=blend(result,crest,smooth(release,.908,1.564))
 }
 return blend(result,chase,smooth(t,5.711,7.271))
}
