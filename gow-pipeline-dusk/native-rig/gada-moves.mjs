// Pose the three gada strokes on Abhimanyu. Both hands stay closed on the
// haft: the butt hand is authored and the leading hand slides along the
// wood to meet it through the strike. Elbows, wrists and the length of the
// grip were fitted offline to keep the weapon clear of the dressed body.
import * as T from 'three'
import {vec as v,quat,fittedFrame} from './anatomy.mjs'
import {scores} from './gada-scores.mjs'
import {tracks} from './gada-polish.mjs'
import {gadaFeet} from './gada-forms.mjs'
const {lerp,clamp,smoothstep}=T.MathUtils
const {sin,cos,PI,max,min,sqrt}=Math
const deg=PI/180
const UP=v(0,1,0)
const rotate=(a,q)=>a.clone().applyQuaternion(q)
const turn=(x=0,y=0,z=0)=>quat().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const Q=(x,y=0,z=0)=>turn(x*deg,y*deg,z*deg)
const pivot=v(.234,0,.32)
const footAxis=fittedFrame(UP,v(0,0,-1)).invert()
// Actor-space bone frames of the rest pose in Abhimanyu-Grip.glb.
const neutral=[[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,.987688,.156434,0],[0,1,0,0],
  [.719442,-.64411,.193603,-.173331],[.719442,.64411,-.193603,-.173331]].map(q=>quat().fromArray(q).normalize())
const ankles=[[-.144809,.543551,.821216,.095847],[.144809,.543551,.821216,-.095847]]
  .map((q,i)=>quat().fromArray(q).normalize().premultiply(Q(0,i?-20:20)))

// All four long chains use +Y down the bone and -X as the hinge.
function bend(b,limb,goal,pole,rotation){
  const {a,b:mid,c}=limb
  const start=b.at(a),line=goal.clone().sub(start),d=line.length()
  const l=b.at(mid).distanceTo(start),r=b.at(c).distanceTo(b.at(mid))
  line.normalize()
  const length=clamp(d,Math.abs(l-r)+.001,l+r-.0015)
  const along=(length*length+l*l-r*r)/(2*length)
  const side=pole.clone().addScaledVector(line,-line.dot(pole)).normalize()
  const arm=side.multiplyScalar(sqrt(max(0,l*l-along*along))).addScaledVector(line,along)
  const fore=line.multiplyScalar(length).sub(arm)
  b.orient(a,fittedFrame(arm,fore).multiply(footAxis))
  const lower=fittedFrame(fore,arm.clone().negate()).multiply(footAxis)
  if(limb.clavicle){
    // Spread pronation along the bracer. Axial rotation leaves both ends
    // of the forearm exactly where the two-link solve put them.
    const relative=lower.clone().invert().multiply(rotation)
    const twist=2*Math.atan2(relative.y,relative.w)
    lower.multiply(turn(0,.67*Math.atan2(sin(twist),cos(twist))))
  }
  b.orient(mid,lower)
  b.orient(c,rotation)
}
// When the heel peels, the ball of the boot stays on its original spot.
function sole([x,z,heading,pitch,air],i){
  const base=(i?6:-36)*deg,yaw=heading*deg
  const pad=.149,toe=pad*cos(pitch)-.092*sin(pitch)
  const h=.0965+.129*pitch+.057*pitch*pitch-.038*pitch**3+.0082*smoothstep(pitch,.038,.61)
  return {goal:v(x+pad*sin(base)-toe*sin(yaw),h+air-.001,z+pad*cos(base)-toe*cos(yaw)),yaw,pitch}
}
function plant(b,feet,belt){
  const base=b.at(b.pelvis),legs=[b.rear,b.lead]
  const soles=[sole(feet.right,0),sole(feet.left,1)]
  let y=base.y
  for(const [i,leg] of legs.entries()){
    const a=b.at(leg.a),d=soles[i].goal
    const dy=sqrt(max(0,.953**2-(d.x-a.x)**2-(d.z-a.z)**2))
    y=min(y,d.y+dy+base.y-a.y)
  }
  b.hip(base.x,max(y,.6),base.z)
  for(const [i,leg] of legs.entries()){
    const {goal,pitch,yaw}=soles[i]
    const a=yaw+.31*Math.atan2(sin(belt-yaw),cos(belt-yaw))+(i?.17:-.14)
    bend(b,leg,goal,v(sin(a),0,cos(a)),turn(pitch,yaw).multiply(ankles[i]))
  }
}
// Move the haft as one rigid piece until both arms can hold it.
function hold(b,out,arms){
  for(let k=0;k<12;k++){
    let ok=true
    for(const {arm,delta} of arms){
      const origin=b.at(arm.a).sub(delta),d=out.clone().sub(origin)
      if(d.lengthSq()>.565**2){out.copy(origin).add(d.setLength(.565));ok=false}
    }
    if(ok)break
  }
  return out
}
const mix=(a,b,w)=>a.map((x,i)=>lerp(x,b[i],w))

export function gadaMoves(kit,mace){
  const b=kit.body
  const spine=[b.pelvis,b.low,b.mid,b.back,b.neck,b.head,b.right.clavicle,b.left.clavicle]
  const limbs=[b.rear,b.lead,b.right,b.left].flatMap(l=>[l.a,l.b,l.c])
  const chain=[...spine,...limbs]
  const orient=(i,q)=>b.orient(spine[i],q.clone().multiply(neutral[i]))

  // Both recoveries share the action's clock. The struck version stops at
  // the body and the empty one carries through.
  function read(form,t,hit){
    const score=scores[form.index][hit]
    const c=form.contact+.3
    const time=t<c?t:c+(t-c)*(score.end-c)/(form.end-c)
    const {body,hands,feet,yaw=0}=score.at(time)
    const track=tracks[form.index*2+hit]
    const f=clamp(time/score.end,0,1)*(track.length-1),j=min(track.length-2,Math.floor(f))
    return {body,hands,feet,yaw,fit:mix(track[j],track[j+1],f-j)}
  }
  function pose({form,frame,struck=0,span=0,travel=0}){
    const m=struck<1?read(form,frame,0):null,h=struck>0?read(form,frame,1):null
    const s=!h?m:!m?h:{body:mix(m.body,h.body,struck),hands:mix(m.hands,h.hands,struck),
      yaw:lerp(m.yaw,h.yaw,struck),fit:mix(m.fit,h.fit,struck),
      feet:{left:mix(m.feet.left,h.feet.left,struck),right:mix(m.feet.right,h.feet.right,struck)}}
    const [x,y,z,belt,chest,fold,bank,look,nod]=s.body
    const [hx,hy,hz,pitch,sweep,cant,,,,lift]=s.hands,{yaw,fit}=s
    const basis=Q(0,yaw)
    const point=(x,y,z)=>v(x,y,z).sub(pivot).applyQuaternion(basis).add(pivot)
    const hips=point(x,y,z)
    b.hip(hips.x,hips.y,hips.z)
    const torso=Q(fold,chest+yaw,bank),pelvis=Q(fold*.23,belt+yaw,bank*.21)
    orient(0,pelvis)
    orient(1,pelvis.clone().slerp(torso,.4))
    orient(2,pelvis.clone().slerp(torso,.75))
    orient(3,torso)
    const gaze=Q(nod,look+yaw,bank*.23)
    orient(4,torso.clone().slerp(gaze,.5))
    orient(5,gaze)
    for(let i=0;i<2;i++){
      const sign=i?-1:1
      orient(i+6,torso.clone().multiply(Q(0,sign*(19+lift*7),-sign*(2+lift*20))))
    }
    const step=gadaFeet(form,frame,span,travel)
    const right=[...s.feet.right],left=[...s.feet.left]
    right[1]+=step.rear;right[3]+=step.peel;right[4]+=step.air
    left[1]+=step.lead
    plant(b,{right,left},(belt+yaw)*deg)
    const q=Q(pitch,sweep+yaw,cant),up=rotate(UP,q)
    const p=point(hx,hy,hz).addScaledVector(up,.143).add(v(fit[0],fit[1],fit[2]))
    const contacts=[v(0,fit[3]-.143,0),v(0,-.143,0)]
    const arms=kit.arms.map(({arm,fit:align,palm},i)=>{
      const r=fit[4+i]*deg
      const wrist=align(up,rotate(v(sin(r),0,cos(r)),q))
      return {arm,wrist,delta:rotate(contacts[i],q).sub(rotate(palm,wrist)),pole:v().fromArray(fit,6+3*i)}
    })
    hold(b,p,arms)
    mace.position.copy(p);mace.quaternion.copy(q)
    mace.userData.pads=contacts
    for(const {arm,delta,wrist,pole} of arms)bend(b,arm,p.clone().add(delta),pole,wrist)
  }

  // Blend any two complete stances. The weapon travels between them and
  // both hands are closed on it again after the body has moved.
  function capture(){
    const inv=mace.quaternion.clone().invert()
    return {hip:b.at(b.pelvis),bones:chain.map(o=>b.angle(o)),
      p:mace.position.clone(),q:mace.quaternion.clone(),
      hands:kit.arms.map(({arm},i)=>({
        wrist:inv.clone().multiply(b.angle(arm.c)),
        contact:kit.grip(i).sub(mace.position).applyQuaternion(inv)}))}
  }
  function blend(from,w){
    const to=capture()
    const hip=from.hip.clone().lerp(to.hip,w)
    b.hip(hip.x,hip.y,hip.z)
    chain.forEach((o,i)=>b.orient(o,from.bones[i].clone().slerp(to.bones[i],w)))
    const p=from.p.clone().lerp(to.p,w),q=from.q.clone().slerp(to.q,w)
    const arms=kit.arms.map(({arm,palm},i)=>{
      const wrist=q.clone().multiply(from.hands[i].wrist.clone().slerp(to.hands[i].wrist,w))
      const contact=from.hands[i].contact.clone().lerp(to.hands[i].contact,w)
      const pole=b.at(arm.b).sub(b.at(arm.a).lerp(b.at(arm.c),.5)).normalize()
      return {arm,wrist,contact,pole,delta:rotate(contact,q).sub(rotate(palm,wrist))}
    })
    hold(b,p,arms)
    mace.position.copy(p);mace.quaternion.copy(q)
    mace.userData.pads=arms.map(a=>a.contact)
    for(const {arm,delta,wrist,pole} of arms)bend(b,arm,p.clone().add(delta),pole,wrist)
  }
  return {pose,capture,blend}
}
