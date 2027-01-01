import * as T from 'three'
import {vec} from '../native-rig/anatomy.mjs'
import {ensign} from './banners.mjs'
import {at,axis,terrain} from './fragments.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {axle} from './cart.mjs'
import {bearing,clamp,smooth,wrap} from './math.mjs'

const {max,sin,cos,PI,exp}=Math
const pulse=(t,w)=>exp(-((t/w)**2))
const smoothTurn=(a,b,t)=>a+wrap(b-a)*t
const drop=[.845,1.434,2.053]
const steps=[[.016,.084],[1.389,2.079],[3.969,2.808],[6.394,4.401]]
const yaw=axle.yaw
const axisX=vec(cos(yaw),0,-sin(yaw)),axisZ=axis(yaw)
function route(soil){
  return steps.map(([x,z],i)=>{
    const p=vec(axle.x,0,axle.z).addScaledVector(axisX,x).addScaledVector(axisZ,z)
    p.y=i?soil(p.x,p.z)-.03:soil(axle.x,axle.z)+axle.deck
    return p
  })
}

// Compress against the deck, turn the hips, then take three strides
// through the air. Each landing transfers to the other foot. The bow stays
// in the left hand and the empty right arm counterbalances the next jump.
function escape(f,path,look,s,t){
  const {group:o,node}=f
  const j=t<drop[0]?0:t<drop[1]?1:2
  const a=j?drop[j-1]:.154,b=drop[j]
  const shift=smooth(t-a,0,.081)
  const dt=b-a
  const u=clamp((t-a)/dt)
  const flight=sin(PI*u)
  const impact=max(pulse(t-.116,.068),...drop.map(touch=>pulse(t-touch-.03,.067)))
  const lead=j%2?-1:1
  const start=path[j],goal=path[j+1]
  const motor=smooth(t,.024,.318)
  const twist=smooth(t,1.943,2.487)
  const ready=smooth(t,-.012,.144)
  const out=bearing(start,goal),inward=j?bearing(path[j-1],start):look
  const progress=u*(.865+.135*shift)
  const point=start.clone().lerp(goal,progress)
  point.y+=4.905*dt*dt*u*(1-u)
  const bodyYaw=smoothTurn(inward,out,smooth(t-a,-.12,.198))
  o.position.copy(point)
  const pan=smoothTurn(bodyYaw,look,twist)
  o.rotation.set(0,pan,0)
  f.play('Guard',(s.time+1.54)%2,null,s.time)
  const hips=node('Hips')
  const bound=ready*(1-twist)
  const bow=node('Arrow')
  if(bow)bow.scale.setScalar(twist>.95?1:1e-5)
  hips.position.y-=.219*impact+.077*bound
  hips.rotateY(lead*.516*flight)
  hips.rotateZ(lead*.076*bound)
  const back=node('Spine')
  back.rotateX(.34*bound+.385*impact)
  back.rotateY(-.53*lead*flight)
  node('Chest').rotateY(-.371*bound)
  node('Head').rotateY(-clamp(wrap(pan-look),-.721,.721)*motor*(1-twist))
  node('Head').rotateX(-.351*bound-.221*impact)
  for(const side of ['L','R']){
    const k=side==='L'?1:-1
    const forward=k===lead
    const thigh=node('Thigh'+side),shin=node('Shin'+side),foot=node('Foot'+side)
    thigh.rotateX(-.562*impact+(forward?-1.117:.239)*flight)
    shin.rotateX(1.21*impact+(forward?.898:1.224)*flight)
    foot.rotateX(-.651*impact+(forward?.127:.698)*flight)
    thigh.rotateZ(.188*k*bound)
  }
  const left=node('UpperArmL'),right=node('UpperArmR')
  left.rotateZ(.464*bound);left.rotateX(.316*bound-.365*lead*flight)
  right.rotateZ(-.779*bound);right.rotateX(.384*bound+.567*lead*flight)
  node('ForeArmR').rotateX(-.372*bound)
  f.expression={clip:'Guard',age:t,time:s.time}
  o.userData.jump=j+1
}

export function brokenAxle(cast,targets,debris){
  const {world,archers,material}=cast
  const {stage,soil,cars}=world
  const path=route(soil)
  const root=new T.Group()
  root.name='Ashwatthama’s car';stage.root.add(root)
  const cart=cars[0].vehicle.root.getObjectByName('ChariotRoot').clone()
  root.add(cart)
  const wheel=cart.getObjectByName('Wheel_L')
  wheel.removeFromParent();root.add(wheel)
  // Cloning loses the distance callbacks installed on the racing cart.
  // Restore them on the wreck and detached wheel before GPU warm-up.
  stage.detail?.mount(root)
  const far=cart.getObjectByName('Wheel_R')
  const flag=ensign(cart,material)
  flag.base.position.set(.614,.762,-.656)
  flag.base.rotation.y=1.063
  flag.base.scale.setScalar(.636)
  const rest=terrain(soil,axle)
  const weak=vec(),crown=vec(),head=vec()
  let event=null,left=null,leap=-1,grounded=false,course=null
  const f=archers[0]
  function reset(){
    root.visible=false;grounded=false;event=left=course=null;leap=-1
  }
  function chassis(s,broken){
    const cartAge=s.cart
    const t=broken?3.64:cartAge?.fallen!=null?s.time-cartAge.fallen:-2
    const knock=cartAge&&cartAge.damaged>0?s.time-cartAge.damaged:4
    const kick=sin(26*knock)*exp(-knock*9.1)
    // The axle gives at once. The car falls onto the bare hub, rocks back
    // off the ground twice, and slews round the wheel that is left.
    const falling=clamp((t-.015)/.235),sink=falling*falling
    const settle=max(0,t-.25)
    const bounce=t>.25?.17*Math.abs(sin(settle*9.6))*exp(-settle*4.3):0
    const lean=.452*sink-1.05*bounce
    const slide=1.05*(1-exp(-max(0,t)*4.6))
    cart.position.copy(rest).addScaledVector(axisX,slide+.127*kick).addScaledVector(axisZ,.716*slide)
    cart.position.y=soil(cart.position.x,cart.position.z)-.318*sink+bounce*.58
    cart.rotation.set(-.105*sink-.046*kick+.31*bounce,yaw+.36*slide,lean-.124*kick,'YXZ')
    far.rotation.x=slide*1.796
    // The mast snaps on the first landing. Its top falls freely and swings
    // from the splintered joint before it comes to rest.
    const loose=max(0,t-.24)
    const swing=loose<.62?2.18*(loose/.62)**2:2.18-.42*sin((loose-.62)*7.4)*exp(-(loose-.62)*2.6)
    flag.crown.rotation.z=swing+(t<.24?.29*kick:0)
    flag.wave(broken?0:s.time,kick,sink)
    if(t<0){
      course=null
      wheel.position.copy(cart.localToWorld(vec(-axle.hub,axle.height,0)))
      wheel.quaternion.copy(cart.quaternion)
    }else{
      // Knocked off its pin, the wheel leaves fast, comes down hard on the
      // rim twice, then loses its spin and wobbles flat.
      // It leaves on the side away from him and never drifts across him.
      if(!course){
        const x=s.hero.x-axle.x,z=s.hero.z-axle.z
        course={z:x*axisZ.x+z*axisZ.z<0?1:-1,x:x*axisX.x+z*axisX.z<0?.06:.75}
      }
      const time=max(0,t)
      const fall=clamp((time-.78)/.62)**2
      const ring=time>1.4?.13*Math.abs(sin((time-1.4)*13))*exp(-(time-1.4)*4.4):0
      const tilt=-1.534*fall+ring-.23*sin(PI*clamp(time/.52))-.11*sin(time*9.3)*(1-fall)*smooth(time,.3,.7)
      const roll=(1-exp(-1.55*time))*4.35
      wheel.position.copy(rest).addScaledVector(axisX,-axle.hub-course.x*(1-exp(-2.4*time))).addScaledVector(axisZ,course.z*roll)
      const floor=soil(wheel.position.x,wheel.position.z)
      const hop=(a,b,h)=>time>a&&time<b?h*4*(time-a)*(b-time)/(b-a)**2:0
      const arc=hop(0,.56,.42)+hop(.56,.86,.12)
      wheel.position.y=floor+.112*fall+axle.tyre*cos(tilt)+arc
      wheel.rotation.set(-course.z*roll/axle.tyre*1.25,yaw+.256*fall,tilt,'YZX')
    }
    weak.copy(wheel.position)
    crown.copy(cart.localToWorld(vec(0,1.494,0)))
  }
  function before(s){
    const approach=s.id==='splinter'&&s.age>=5.56
    const spent=s.id==='kalikeya'
    root.visible=approach||!!s.cart||spent
    if(!root.visible)return
    chassis(s,spent)
    if(spent)return
    const p=s.cart,t=p?.retreat!=null?s.time-p.retreat:-1
    const o=f.group
    const aimed=vec(s.hero.x,soil(s.hero.x,s.hero.z)+1.316,s.hero.z)
    o.visible=true;o.scale.setScalar(1.097)
    event=s.hazards.find(e=>!e.done||s.time-e.at<.36)
    if(t>=0){
      escape(f,path,bearing(path[0],s.hero),s,t)
    }else{
      o.position.copy(path[0])
      sight(f,aimed)
      const release=event?s.time-event.at+event.flight:-20
      const pose=archeryPose(f,s,aimed,{release,draw:event?event.wind-event.flight:1.2,seed:.574})
      if(event)targets.volley.push(pose.muzzle)
    }
    head.copy(at(f.node('Head')))
    if(s.cart){
      s.cart.focus=t<0?head:weak
      s.cart.label=t<0?head:crown
    }
    left=t
  }
  function update(s,events){
    if(!s.cart)return
    const {fx}=cast
    if(event&&left<0){
      const k=event.at-s.time-event.flight
      const shine=smooth(k,-.011,.092)*(1-smooth(k,.323,.821))
      fx.stars.glint(f.muzzle,shine,false,s.time)
    }
    for(let i=0;i<3;i++){
      if(i>leap&&left>=drop[i]){
        fx.flare('step',path[i+1],axis(yaw+PI),1.39)
        leap=i
      }
    }
    for(const e of events){
      if(e.type!=='contact'||e.i!==3||e.id!==s.id)continue
      const pos=e.point??weak
      const t=s.age-(s.time-e.time)
      debris.burst('rail'+e.serial,t,pos,axis(s.hero.yaw),e.fallen?'steel':'teak',e.fallen?1.28:.749,e.fallen?45:19)
      if(e.fallen){
        debris.burst('axle',t,weak,axis(s.hero.yaw),'teak',1.193,78)
        fx.flare('slam',weak,axis(s.hero.yaw),1.427)
      }
    }
    if(!grounded&&s.cart.fallen!=null&&s.time-s.cart.fallen>.245){
      grounded=true
      const at=cart.localToWorld(vec(-.579,.67,.19))
      fx.flare('slam',at,axis(yaw),1.55)
      debris.burst('deck',s.age,at,axis(yaw+PI*.5),'teak',1.34,64)
    }
  }
  reset()
  return {before,update,reset,cart,wheel,head,weak,root,path,flag}
}
