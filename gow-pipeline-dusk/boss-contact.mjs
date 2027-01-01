import * as T from 'three'
import {forms} from './native-rig/sword-forms.mjs'
import {swings,rootStep,strikeFrame} from './boss-strides.mjs'

const v=(...p)=>new T.Vector3(...p)
const q=()=>new T.Quaternion()
const pos=node=>node.getWorldPosition(v())
const {clamp,smoothstep}=T.MathUtils
const {max,min,sqrt,abs}=Math

// Capture the impact pose in actor space once. Fit this reference to the
// opponent, then apply the small change of aim to the entire passing swing.
// Fitting the current pose instead would pin the blade as it crossed the body.
function steelSamples(blade) {
  let steel
  blade.traverse(o=>{
    if(!o.isMesh)return
    o.geometry.computeBoundingBox()
    if(o.geometry.boundingBox.max.y>.8)steel=o
  })
  if(!steel)throw Error('Talwar edge missing')
  const {index,attributes}=steel.geometry,p=attributes.position
  const geometry=[]
  for(let j=0;j<index.count;j++){
    const i=index.getX(j),k=index.getX(j%3===2?j-2:j+1)
    if(i!==k)geometry.push([i,k])
  }
  return pivot=>{
    const vertices=Array.from({length:p.count},(_,i)=>
      steel.localToWorld(v().fromBufferAttribute(p,i)).sub(pivot))
    const segments=geometry.map(([i,k])=>{
      const start=vertices[i],dir=vertices[k].clone().sub(start)
      return {start,dir,r:start.lengthSq(),dot:start.dot(dir),len:dir.lengthSq(),
        x:p.getX(i),dx:p.getX(k)-p.getX(i)}
    }).filter(s=>s.len>1e-10)
    return goal=>{
      const r=goal.lengthSq()
      let best=Infinity,edge
      for(const s of segments){
        const {start,dir,dot,len}=s
        // Sphere/triangle-edge intersection, retaining partial segments at
        // either end of the curved blade when the target is at full reach.
        const t=clamp((sqrt(max(0,dot*dot+len*(r-s.r)))-dot)/len,0,1)
        const x=start.x+dir.x*t,y=start.y+dir.y*t,z=start.z+dir.z*t
        const cost=64*(x*x+y*y+z*z-r)**2+
          (goal.x-x)**2+(goal.y-y)**2+(goal.z-z)**2-.25*(s.x+s.dx*t)
        if(cost<best){edge={s,t};best=cost}
      }
      return edge.s.start.clone().addScaledVector(edge.s.dir,edge.t)
    }
  }
}

// Trace the sculpted lotus, including its raised centre and the petals. The
// first triangle along the normal is the part that can actually strike.
export function shieldFace(plate) {
  const ray=new T.Raycaster(),hits=[]
  return (local=v())=>{
    plate.updateWorldMatrix(true,true)
    ray.ray.origin.copy(local).setZ(.16).applyMatrix4(plate.matrixWorld)
    ray.ray.direction.set(0,0,-1).transformDirection(plate.matrixWorld)
    hits.length=0
    ray.intersectObject(plate,true,hits)
    if(!hits.length)throw Error('Missing lotus shield face')
    return plate.worldToLocal(hits[0].point)
  }
}

function shieldSample(plate,pivot,face) {
  plate.updateWorldMatrix(true,false)
  const matrix=plate.matrixWorld.clone(),inv=matrix.clone().invert()
  return goal=>{
    const local=goal.clone().add(pivot).applyMatrix4(inv).setZ(0)
    return face(local.clampLength(0,.235)).applyMatrix4(matrix).sub(pivot)
  }
}

export function makeContacts(player) {
  const samples=steelSamples(player.blade),poses={}
  player.reset()
  function capture(id,ram){
    const arm=ram?player.upper.shield:player.upper.sword
    const pivot=pos(arm),prop=ram?player.shield:player.blade
    const closest=ram?shieldSample(prop,pivot,player.face):samples(pivot)
    poses[id]={arm,pivot,prop,closest,inverse:prop.matrixWorld.clone().invert()}
  }
  for(const [id,[clip,,hit]] of Object.entries(swings)){
    if(['cut','return','thrust','low','riposte','punish'].includes(id))continue
    player.apply(clip,hit,id,0,0)
    capture(id,id==='ram')
  }
  for(const form of forms){
    player.perform({form,run:0,stroke:{hit:1},serial:form.clip},1,0,0)
    capture(form.clip,form.shield)
  }
  player.reset()
  const {root}=player
  return (s,enemy,point)=>{
    const a=s.action
    if(!a?.stroke||a.landed&&!a.connected)return
    const age=s.time-a.start
    const dt=age-a.stroke.hit
    const impact=a.connected&&s.time===a.impact
    const weight=impact?1:smoothstep(dt,-min(.146,a.stroke.hit*.87),-.008)*
      (1-smoothstep(dt,0,.166))*(1-smoothstep(s.range-a.reach,.245,.685))
    if(weight<=0)return
    const {arm,pivot,prop,closest,inverse}=poses[a.form?.clip??a.id]
    const target=root.worldToLocal(point.clone())
    // During anticipation use the projected distance at contact. No drag
    // toward an opponent still metres out of range.
    if(!a.landed){
      const remaining=a.form?a.measure:rootStep(a.clip,strikeFrame(a,age),swings[a.id][2]).z
      target.z-=min(max(0,s.range-a.reach),max(0,remaining),a.measure)
    }
    const goal=target.sub(pivot)
    const edge=closest(goal)
    const travel=sqrt(max(0,edge.lengthSq()-goal.x**2-goal.y**2))-goal.z
    const offset=v(0,0,travel*weight).applyQuaternion(root.quaternion)
    enemy.group.position.add(offset)
    point.add(offset)
    goal.z+=travel
    const correction=q().setFromUnitVectors(edge.clone().normalize(),goal.clone().normalize())
    const basis=arm.parent.getWorldQuaternion(q()).invert().multiply(root.quaternion)
    // The native wrist, elbow, finger and prop transforms remain untouched.
    // Aim at the shoulder in its parent's coordinates, then let the original
    // action carry the steel naturally through and beyond the contact.
    const aim=basis.clone().multiply(correction).multiply(basis.invert())
    arm.quaternion.premultiply(q().slerp(aim,weight)).normalize()
    const local=edge.add(pivot).applyMatrix4(inverse)
    return {contact:prop.localToWorld(local.clone()),local,travel,angle:2*Math.acos(min(1,abs(correction.w)))}
  }
}
