import {upperBody} from './poses.mjs'
import * as T from 'three'
import {soles} from './steps.mjs'
import {vec,quat} from './anatomy.mjs'

const {sin,cos,PI,atan2,abs,floor}=Math
const {smoothstep:ease,lerp}=T.MathUtils
const wrap=a=>atan2(sin(a),cos(a))
const turn=(x,y,z)=>quat().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const jog=new Set(['1199','1198','1200','1202','1207','1209'])
const slip=new Set(['0758','0760','0761','0763'])
const pulse=(age,peak,end)=>ease(age,0,peak)*(1-ease(age,peak,end))

// Translate a planted foot by exactly the portion of the stride the
// pelvis has covered. Take two short steps per cycle under a raised
// guard. The back heel comes up to feed the shield on a parry.
export function guardStep(b,k){
 const {hip,angle,turn:twist,rear,lead,pelvis}=b
 const {clock=0,walk,travel=0,press=0,give=0,weight=0}=k
 const moving=walk!=null
 const cycle=1.139-.107*weight
 const phase=travel/cycle
 const dy=sin(phase*PI*4)
 const dip=moving?.024*dy:.014*sin(clock*2.97)
 const forward=sin(phase*2*PI)
 const rx=moving?.056*forward:0
 const l=angle(lead.c),r=angle(rear.c)
 hip(.013+rx+.061*press-.033*give,.872+dip-.066*give+.019*press-.016*weight,.034+.148*press-.086*give)
 twist(pelvis,.011, .076*rx-.158*press+.082*give)
 const step=(limb,side,q)=>{
   const left=side===1
   const phaseStagger=phase+(left?.5:0)+.29
   const u=phaseStagger-floor(phaseStagger),v=ease(u,.588,1)
   const move=moving?cycle*(.294-u+v):0
   const lift=moving?.148*sin(PI*Math.max(0,u-.588)/.412):0
   const raise=left?0:.089*press
   const x=side*(.209+.037*weight)+sin(walk??0)*move
   const z=side*(moving?.183:.288)+.061+cos(walk??0)*move+(left?.088:.045)*press
   limb.to(vec(x,(left?.092:.096)+lift+raise,z),vec(side*.568,0,1),1,
     q.premultiply(turn(.486*press*Number(!left)-.793*lift,(left?.09:.344)*Number(moving),0)))
 }
 step(lead,1,l);step(rear,-1,r)
}

const up=vec(0,1,0)
function steerStride(b,drift){
 if(!drift||abs(drift)<.002)return
 const p=b.at(b.pelvis).applyAxisAngle(up,drift)
 b.hip(p.x,p.y,p.z)
 b.turn(b.pelvis,0,drift)
 b.turn(b.low,0,-drift*.57)
 b.turn(b.mid,0,-drift*.35)
}

export function gait(b,id,frame,drift){
  steerStride(b,drift)
  const sheet=soles[id]
  if(!sheet)return
  const u=Math.min(frame*2,sheet[0].length-1),i=floor(u)
  function land(leg,samples){
    const rise=lerp(samples[i],samples[i+1]??samples[i],u-i)
    if(rise<.1)return
    const p=b.at(leg.c)
    p.y+=rise*.001
    leg.to(p,null,1)
  }
  land(b.rear,sheet[0])
  land(b.lead,sheet[1])
}

export function travelling(h){
 const dir=wrap(h.walk-h.yaw),x=sin(dir),z=cos(dir)
 const clip=abs(z)>.707?(z>0?'1199':'1202'):(x>0?'1200':'1198')
 const axis=clip==='1199'?0:clip==='1202'?PI:clip==='1200'?PI/2:-PI/2
 const frame=h.travel*10%(clip==='1202'?45:44)
 return {clip,frame,drift:wrap(dir-axis)}
}

// The gait supplies the steps. Turn the ribs back towards the live
// threat and resolve two separate arms for the dhal and the talwar.
export function readySword(b,player,direct,mount,bridge,take){
 const {at,left,right,low,mid,back,face,turn:twist}=b
 const socket=left.c.worldToLocal(player.disc())
 function raise(centre,normal){
   const hand=normal.multiply(mount)
   const reach=centre.clone().sub(socket.clone().applyQuaternion(hand))
   left.to(reach,vec(.89,-1,-.22),1,hand)
 }
 function front(aim,lean,roll){
   const d=at(left.a).sub(at(right.a))
   const yaw=wrap(aim-atan2(-d.z,d.x))
   twist(low,.52*lean,yaw*.427,roll*.54)
   twist(mid,.35*lean,yaw*.369,roll*.34)
   twist(back,.13*lean,yaw*.204,roll*.12)
 }
 // The shield catches an ordinary thrust in the heavy reaction. On
 // a parry we meet the shaft early, then lift it out of the line.
 // Keep both legs from the same take unless the player is stepping.
 function brace(k){
   const {clock,impact=10,parry=false,cover}=k
   const high=cover==='high'||cover==='hook'
   const live=impact>=0&&impact<.375
   const moving=k.walk!=null
   const clip=parry&&live?5416:5529
   // A talwar thrust arrives below the ribs. Meet each cutting plane
   // on the corresponding part of the recorded shield lift.
   const edge=k.incoming==='sword'
   const lift=edge?(cover==='jab'?1.94:cover==='hook'?8.55:7.32):high?10.31:9.29
   const seat=lift+.177*sin(clock*2.08)
   const j=live?(parry?7.36:17.75)+30*impact:seat
   take(clip,j,1,moving?upperBody:null,!moving)
   if(moving)guardStep(b,k)
   if(k.blade){
     // Receive a cut obliquely with the strong of the talwar. Pull
     // the buckler against the left ribs to clear the blade. Separate
     // the elbow give from the later turn that sheds the other edge.
     const catchBlow=live?pulse(impact,.058,.204):0
     const liftOff=live?pulse(impact-.028,.154,.326):0
     front(.19-.132*catchBlow+.19*liftOff,.041-.057*catchBlow,-.031)
     face(-.026,.064,.927)
     raise(vec(.442,1.121,.265),turn(-.12,.781,.278))
     const z=.593-.081*catchBlow
     const hand=cover==='hook'?vec(-.29,1.564-.086*catchBlow,z):vec(-.234,1.018,z)
     const weapon=cover==='hook'?vec(.953,.159+.42*liftOff,.386):vec(.831,.479+.497*liftOff,.344)
     hand.x-=.194*liftOff
     direct(hand,weapon,cover==='hook'?vec(0,1,.24):vec(.51,-.88,.35))
   }else if(live&&k.incoming){
     const recoil=pulse(impact,.062,.206)
     const turnOut=parry?pulse(impact-.024,.161,.283):0
     twist(mid,-.051*recoil,.081*turnOut,.041*recoil)
     twist(back,-.038*recoil,.046*turnOut,0)
     twist(left.c,-.075*recoil,.131*turnOut,-.062*recoil)
   }
   return [clip,j]
 }
 function move(id,frame,k){
   if(id==='0569'){
     const j=k.clock*30%202
     take(6094,j,1,null,true)
     return [6094,j]
   }
   if(id==='0136'){
     take(5857,frame,1,null,true)
     return [5857,frame]
   }
   const running=jog.has(id),dodging=slip.has(id)
   const phase=frame*4*PI/(id==='1202'?45:44)
   const bounce=running?sin(phase):0
   const slipSide=id==='0761'?1:id==='0763'?-1:0
   const duck=dodging?pulse(frame,6.756,16.52):0
   const breath=sin(k.clock*2.433)
   if(running||dodging)gait(b,id,frame,k.drift)
   const bodyAim=-.636+.147*bounce+.257*slipSide*duck
   front(bodyAim,running?.013:-.025*duck,.043*bounce+.061*slipSide*duck)
   face(.079*slipSide*duck,-.023,.798)
   const shoulders=at(left.a).lerp(at(right.a),.5)
   // The guard stays outboard of the knee. Fold the weapon arm in
   // as the body lowers to pass below a straight pike.
   const low=shoulders.y-1.45
   const aim=vec(.328+.094*duck,1.036+low*.747-.052*bounce+.016*breath,
      .582+.075*bounce+.106*duck)
   aim.x+=shoulders.x*.75
   aim.z+=shoulders.z*.55
   raise(aim,turn(-.128+.04*bounce,.435+.211*slipSide*duck,.119-.173*bounce))
   const hand=vec(-.398+.81*shoulders.x-.069*duck,1.001+low*.652+.045*bounce+.011*breath,
     .097+.39*shoulders.z-.121*bounce-.281*duck)
   const direction=vec(-.109-.373*duck,.441+.149*bounce+.181*duck+.026*breath,.873-.064*bounce)
   direct(hand,direction,vec(.143,-1,-.021))
 }
 function carry(id,frame,key,clock,span,k={}){
   const covering=k.guard??['0052','0053','0056'].includes(id)
   const face=covering&&k.incoming==='sword'?key+'-edge-'+k.cover+(k.blade?'-bind':''):key
   const phase=covering&&k.walk!=null?face+'-step':face
   bridge.role=(id==='0136'||covering)?'protect':null
   let sample
   player.apply(id,frame,phase,clock,span,()=>{
     b.frame()
     if(covering)sample=brace({...k,clock})
     else sample=move(id,frame,{...k,clock})
   },bridge)
   const style=covering?k.parry?'Deflect':'Brace':slip.has(id)?'Evade':jog.has(id)?'Advance':id==='0136'?'Recoil':'Watch'
   player.pose.clip='Talwar / '+style
   Object.assign(player.root.userData,{technique:covering?'shield':'talwar',performance:sample?.[0],frame:sample?.[1]})
 }
 return carry
}
