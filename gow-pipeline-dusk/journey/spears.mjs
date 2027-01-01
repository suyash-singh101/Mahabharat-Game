import {Mesh,Vector3} from 'three'
import {approach,bearing,distance,mix,shift,smooth} from './math.mjs'
import {keepOnField,clearPath} from './arena.mjs'
import {clearAxle,surface} from './cart.mjs'
import {wheelSite} from './blocking.mjs'
import {UP} from './hold.mjs'
import {ryseHero} from '../native-rig/ryse-motion.mjs'
import {performanceBank,upperBody} from '../native-rig/poses.mjs'

const {PI,sin,cos,max,min}=Math
const v=(...p)=>new Vector3(...p)
const scale=.79,blade=1.796*scale,reach=1.65,grasp=.27,release=.65
const ground=(soil,p)=>soil(p.x,p.z)
const grip=(soil,p)=>v(p.x,ground(soil,p)+.79,p.z)

// Plant one within reach on the open shoulder, two farther out in the
// fighting circle. Recreate the same set from the encounter checkpoint.
export function plantSpears(s){
  const list=[]
  if(s.scene.wardOnly||s.scene.final)return list
  const h=s.hero,yaw=bearing(h,s.foe)
  for(const [angle,radius] of [[-1.28,1.19],[1.25,3.83],[-1.69,4.31]]){
    for(let n=0;n<16;n++){
      const p=shift({x:h.x,z:h.z},yaw+angle+n*PI/8,radius)
      keepOnField(p,s.scene.radius)
      if(s.cart)clearAxle(s.cart,p,.67)
      const d=distance(h,p)
      if(d<radius*.62||d>radius+.42||!clearPath(h,p)||distance(p,wheelSite)<1.07||
        list.some(q=>distance(p,q)<2)||s.men.some(q=>distance(q,p)<.83))continue
      list.push(p)
      break
    }
  }
  return list
}
export function nearbySpear(s){
  let best,range=reach
  for(const p of s.spears){
    if(p.flight)continue
    const d=distance(s.hero,p)
    if(d<range&&clearPath(s.hero,p)){range=d;best=p}
  }
  return best
}
export function grabSpear({s,note}){
  const p=nearbySpear(s)
  if(!p){note('Move closer to a planted spear');return}
  const h=s.hero,target=s.foe,yaw=bearing(p,target)
  const step=shift(shift({x:p.x,z:p.z},yaw,-.38),yaw+PI/2,.34)
  keepOnField(step,s.radius)
  s.action={id:'spear',serial:++s.serial,start:s.time,hit:release,link:.89,span:1.06,
    spear:p,from:{x:h.x,z:h.z},step,target}
  s.previous=null;s.counter=0
}
export function throwStep({s,emit},a,age,dt){
  const h=s.hero,u=smooth(age,0,grasp)
  if(age<=grasp+dt){
    h.x=mix(a.from.x,a.step.x,u)
    h.z=mix(a.from.z,a.step.z,u)
  }
  if(age<release)h.yaw=approach(h.yaw,bearing(h,a.target),dt*15)
  if(!a.grabbed&&age>=grasp){a.grabbed=true;emit('gripSpear')}
}

// The last hand sample and the first projectile sample share one world
// position. After release the spear has a velocity, never a live target.
function launch({s,rig,emit},a,soil){
  const p=a.spear,h=s.hero,t=a.target
  const origin=rig?rig.body.world(rig.kit.grip(0)):
    v(h.x+.62*sin(h.yaw),ground(soil,h)+1.57,h.z+.62*cos(h.yaw))
  const aim=rig&&!t.cart?rig.guards[t.i].points[1].clone().lerp(rig.guards[t.i].points[2],.38):
    v(t.x,ground(soil,t)+(t.cart?.93:1.18),t.z)
  const time=max(.072,origin.distanceTo(aim)/18.6)
  const velocity=aim.sub(origin).divideScalar(time)
  velocity.y+=4.905*time
  const point=origin.clone().addScaledVector(velocity.clone().normalize(),min(blade,velocity.length()*time))
  a.released=true
  p.flight={point,velocity,prior:origin,start:s.time,serial:a.serial}
  emit('pass',{weapon:'spear',action:'spear',heavy:true,serial:a.serial})
}
function contact(rig,soil,t,point,prior){
  if(t.cart){
    const hit=surface(t,point.x,point.y-ground(soil,t),point.z,.055)
    return hit&&{...hit,point:point.clone(),guard:false}
  }
  if(rig)return rig.guards[t.i].contact(t,[point],[prior],false,.065)
  if(distance(t,point)<.37&&point.y>.28&&point.y<1.82)return {point:point.clone(),guard:!!t.guard}
}
export function flySpears(ctx,targets,impact){
  const {s,rig,emit}=ctx
  const soil=rig?.world.soil??(()=>0)
  const a=s.action
  if(a?.id==='spear'&&!a.released&&s.time-a.start>=release)launch(ctx,a,soil)
  for(const p of s.spears){
    const f=p.flight
    if(!f||f.landed)continue
    const {point,prior,velocity}=f
    const dt=s.time-(f.last??s.time)
    f.last=s.time
    point.addScaledVector(velocity,dt)
    point.y-=4.905*dt*dt
    velocity.y-=9.81*dt
    // Include the length already ahead of the hand on a close throw.
    const steps=max(1,Math.ceil(point.distanceTo(prior)/.12))
    const probe=v()
    for(let j=steps;j>0&&!f.landed;j--){
      probe.lerpVectors(prior,point,1/j)
      for(const t of targets){
        if(!t.hp||distance(probe,t)>(t.cart?1.8:1.26))continue
        const hit=contact(rig,soil,t,probe,prior)
        if(!hit)continue
        point.copy(hit.point)
        f.landed=s.time
        f.body=t
        f.offset=v(point.x-t.x,point.y,point.z-t.z)
        impact(ctx,t,{id:'spear',serial:f.serial,start:f.start,hit:0,heavy:true,
          stroke:{pressure:86}},hit,true)
        break
      }
      prior.copy(probe)
    }
    if(!f.landed&&(point.y<=ground(soil,point)||s.time-f.start>1.09)){
      f.landed=s.time
      emit('miss',{weapon:'spear',action:'spear',point:point.clone()})
    }
  }
}

// A planted step, high elbow and wrist snap. Keep the front arm out for
// balance until the spear passes the ear, then pull it into the ribs.
function spearPose(cast,take,a,age){
  const {body:b,kit,world}=cast
  b.frame()
  const pick=smooth(age,0,grasp),lift=smooth(age,grasp,.51)
  const releaseAt=smooth(age,.48,release),follow=smooth(age,release,.84)
  const weight=1-smooth(age,.81,a.span)
  const dip=pick*(1-lift),wind=lift*(1-releaseAt)
  const drive=releaseAt*(1-follow*.47)
  // Join the local forward pilum throw at the pickup. Frame 21 is
  // the release. Solve the longer shaft and planted feet after sampling.
  const frame=age<release?mix(6,21,max(0,(age-grasp)/(release-grasp))):
    mix(21,31,min(1,(age-release)/.33))
  const blend=smooth(age,grasp,.475)*weight
  const hips=take(5356,frame,blend,upperBody)
  const hip=b.at(b.pelvis)
  b.hip(hip.x-.058*dip+hips.x*blend,mix(hip.y,hips.y,blend)-.163*dip,hip.z+hips.z*blend)
  b.turn(b.low,.33*dip,0,0)
  b.turn(b.back,0,0,.115*dip)
  b.lead.to(v(.21,.1,.34+.196*releaseAt),v(.46,0,1),pick*weight,b.angle(b.lead.c))
  b.rear.to(v(-.22,.1+.077*drive,-.26),v(-.52,0,1),pick*weight,b.angle(b.rear.c))
  b.face(0,.41*dip,pick*weight)
  const hand=b.local(grip(world.soil,a.spear)).lerp(v(-.43,1.79,-.36),lift)
  hand.lerp(v(-.314,1.56,.74),releaseAt)
  hand.y+=.183*sin(PI*releaseAt)-.66*follow
  hand.x+=.38*follow
  const shaft=v(0,1,0).lerp(v(.06,.15,1),lift).lerp(v(.11,-.11,1),releaseAt).normalize()
  kit.place(0,hand,shaft,v(.66,.33,.53),v(-1,-.6+1.06*lift,-.41),pick*weight)
  kit.place(1,v(.33,1.17+.17*wind,.45+.24*wind-.29*drive),UP,v(-.66,0,1),v(1,-.58,-.34),pick*weight*(1-blend))
  kit.open('Right',smooth(age,release-.03,release+.038)*weight)
  return shaft.applyQuaternion(cast.hero.quaternion)
}

export function spearRack(cast,source){
  const {world,kit,body}=cast
  const take=performanceBank(body,ryseHero)
  let axis
  function pose(a,age){axis=spearPose(cast,take,a,age)}
  const shafts=Array.from({length:3},()=>{
    const mesh=new Mesh(source.geometry,source.material)
    mesh.name='Throwing spear'
    mesh.scale.setScalar(scale)
    mesh.visible=false
    mesh.castShadow=mesh.receiveShadow=true
    world.stage.root.add(mesh)
    // The rack is built after the first scene-wide detail pass.
    world.stage.detail?.mount(mesh)
    return mesh
  })
  function show(s){
    const a=s.action
    for(const [i,mesh] of shafts.entries()){
      const p=s.spears?.[i],f=p?.flight
      mesh.visible=!!p&&(!f?.landed||!f.body||s.time-f.landed<.21)
      if(!mesh.visible)continue
      const hand=a?.spear===p&&a.grabbed
      if(f){
        const axis=f.velocity.clone().normalize()
        mesh.position.copy(f.body?f.offset.clone().add(v(f.body.x,0,f.body.z)):f.point)
        mesh.position.addScaledVector(axis,-blade)
        mesh.quaternion.setFromUnitVectors(UP,axis)
      }else if(hand){
        mesh.position.copy(body.world(kit.grip(0)))
        mesh.quaternion.setFromUnitVectors(UP,axis)
      }else{
        mesh.position.copy(grip(world.soil,p))
        mesh.quaternion.identity()
      }
    }
  }
  // Don't frame a planted pickup between the two hands in a clash.
  // Keep the actual spear available and restore it outside the sightline.
  // Never cull the player's weapon or a projectile.
  const lensPoint=v(),hidden=new Set()
  function clearSight(s,camera){
    const eye=camera.position,h=s.hero,q=s.foe||h
    const subject=Math.hypot((q.x+h.x)*.5-eye.x,(q.z+h.z)*.5-eye.z)
    for(const [i,mesh] of shafts.entries()){
      const p=s.spears?.[i]
      if(!p||p.flight||p===s.action?.spear){hidden.delete(i);continue}
      const margin=hidden.has(i)?.12:0
      const depth=Math.hypot(p.x-eye.x,p.z-eye.z)
      const x=lensPoint.set(p.x,eye.y,p.z).project(camera).x
      const obscure=depth<.91+margin||depth<subject+.33+margin&&Math.abs(x)<.69+margin
      if(obscure)hidden.add(i)
      else hidden.delete(i)
      mesh.visible=!obscure
    }
  }
  return {pose,show,shafts,clearSight}
}
