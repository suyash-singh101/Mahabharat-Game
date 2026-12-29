// The hand bones are animation controls. The visible cuffs sit off those
// axes, particularly on the sword arm. Meet the glove with the arm while
// preserving the sampled transform of the hand, its weapon and its markers.
import * as T from 'three'
import {Forge,frame,metals} from './champions-forge.mjs'

const V = (...a) => new T.Vector3(...a)
const Q = () => new T.Quaternion()
const mm = metres => Math.round(metres * 1e6) / 1e3

// Palm centres and finger axes in the local coordinates of the two gloves
// (see the glove builder in gow-pipeline-yuva). The 105 mm mark is inside
// the glove's 134 mm sleeve, leaving leather tucked under the bronze lip.
const palms = {
  R: {weapon: 'Abhimanyu_Talwar', origin: V(0, -.050, -.026), forward: V(-.524, 0, .852).normalize()},
  L: {weapon: 'Abhimanyu_LotusShield', origin: V(-.044, .044, -.036), forward: V(-.555, -.45, .704).normalize()},
}

function fitArm(model, side) {
  const {weapon, origin, forward} = palms[side]
  const glove = model.getObjectByName('Gauntlet' + side)
  const prop = model.getObjectByName(weapon)
  const hand = glove.parent, fore = hand.parent, upper = fore.parent
  // Both accessories share the hand socket. Keep a single calibrated offset.
  glove.position.copy(prop.position)
  glove.quaternion.copy(prop.quaternion)
  glove.scale.copy(prop.scale)
  glove.updateMatrix()
  const sleeve = origin.clone().addScaledVector(forward, -.105)
  // Tuck the 32-sided glove's first leather ring under the bronze cuff.
  const edge = glove.children[0].geometry.attributes.position
  const inside = sleeve.clone().addScaledVector(forward, -.006)
  const seam = V()
  for (let i=0; i<33; i++) {
    seam.fromBufferAttribute(edge, i).lerp(inside, .98)
    edge.setXYZ(i, seam.x, seam.y, seam.z)
  }
  edge.needsUpdate = true
  const target = sleeve.clone().applyMatrix4(glove.matrix)
  // Centre of the last outer ring of "Kavacha • vambraces", measured
  // through the GLB's inverse bind matrix for the corresponding forearm.
  const rim = V(side === 'R' ? .006353 : -.006353, .270, -.042649)
  const rest = hand.position.clone()
  const a = fore.position.length(), b = rim.length()
  const elbow = V(), wrist = V(), goal = V(), axis = V(), pole = V()
  const oldDir = V(), newDir = V(), newElbow = V()
  const foreQ = Q(), handQ = Q(), delta = Q()
  const lastUpper = Q(), lastFore = Q(), lastHand = Q(), lastPosition = V()
  let fitted = false
  function restore() {
    hand.position.copy(rest)
    fitted = false
  }
  function fit() {
    if (fitted && lastUpper.equals(upper.quaternion) && lastFore.equals(fore.quaternion) &&
        lastHand.equals(hand.quaternion) && lastPosition.equals(hand.position)) return
    // Work relative to the shoulder, independent of root motion and scale.
    // Motion tracks author rotations only, so use the original translation
    // here, never the previous frame's compensated wrist.
    foreQ.multiplyQuaternions(upper.quaternion, fore.quaternion)
    handQ.multiplyQuaternions(foreQ, hand.quaternion)
    elbow.copy(fore.position).applyQuaternion(upper.quaternion)
    wrist.copy(rest).applyQuaternion(foreQ).add(elbow)
    goal.copy(target).applyQuaternion(handQ).add(wrist)

    // Two rigid segments. Use the authored elbow as the bend pole to keep
    // the same silhouette through wind-up, follow-through and guard.
    const d = T.MathUtils.clamp(goal.length(), Math.abs(a - b) + .001, a + b - .001)
    axis.copy(goal)
    if (axis.lengthSq() < 1e-12) axis.copy(elbow)
    axis.normalize()
    pole.copy(elbow).addScaledVector(axis, -elbow.dot(axis))
    if (pole.lengthSq() < 1e-12) {
      // A fully extended custom stroke may have no preferred bend plane.
      pole.set(0, 0, 1).applyQuaternion(upper.quaternion).projectOnPlane(axis)
    }
    pole.normalize()
    const along = (a*a + d*d - b*b) / (2*d)
    newElbow.copy(axis).multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a*a - along*along)))
    delta.setFromUnitVectors(elbow.normalize(), oldDir.copy(newElbow).normalize())
    upper.quaternion.premultiply(delta).normalize()
    oldDir.copy(rim).applyQuaternion(foreQ).normalize()
    newDir.copy(axis).multiplyScalar(d).sub(newElbow).normalize()
    foreQ.premultiply(delta.setFromUnitVectors(oldDir, newDir)).normalize()
    fore.quaternion.copy(upper.quaternion).invert().multiply(foreQ).normalize()
    foreQ.invert()
    hand.quaternion.copy(foreQ).multiply(handQ).normalize()
    hand.position.copy(wrist).sub(newElbow).applyQuaternion(foreQ)
    lastUpper.copy(upper.quaternion)
    lastFore.copy(fore.quaternion)
    lastHand.copy(hand.quaternion)
    lastPosition.copy(hand.position)
    fitted = true
  }
  function measure() {
    return {
      cuffErrorMm: mm(fore.localToWorld(rim.clone()).distanceTo(glove.localToWorld(sleeve.clone()))),
      socketErrorMm: mm(prop.localToWorld(origin.clone()).distanceTo(glove.localToWorld(origin.clone()))),
    }
  }
  return {restore, fit, measure}
}

// This mesh ends under the vambraces. Hand influences pull bare skin
// through the bronze at deep bends. The gloves have their own meshes.
function bindForearms(model) {
  const body = model.getObjectByName('Abhimanyu_GoWBody')
  const ids = body.geometry.attributes.skinIndex
  const remap = body.skeleton.bones.map((bone,i,bones) =>
    /^Hand[RL]$/.test(bone.name) ? bones.indexOf(bone.parent) : i)
  for (let i=0; i<ids.array.length; i++) ids.array[i] = remap[ids.array[i]]
  ids.needsUpdate = true
}

export function createWeaponRig({hero, foes}) {
  bindForearms(hero.model)
  const sword = fitArm(hero.model, 'R'), shield = fitArm(hero.model, 'L')
  const soldiers = foes.map(fitSoldier)
  return {
    // Call before sampling new joint rotations if the caller performs
    // world-space targeting between sampling and poseHero().
    restoreHero() { sword.restore(); shield.restore() },
    poseHero() { sword.fit(); shield.fit() },
    poseFoe(index, name, time) { soldiers[index]?.fit(name,time) },
    report() { return {sword: sword.measure(), shield: shield.measure(), foes:soldiers.map(s=>s?.measure())} },
  }
}

// The thrust feeds 273 mm of shaft through the fist. The grip belongs
// to the shaft and extends beyond both extremes of the fingers' travel.
function wrap(g,low,high,r,turns) {
  const {leather,bronze,gold,ash,wine}=metals
  g.loft([[low,r-4,r-4,ash],[low+4,r+2,r+2,bronze],[low+8,r+2,r+2,gold],
    [low+11,r,r,leather],[high-11,r,r,wine],[high-8,r+2,r+2,bronze],
    [high-4,r+2,r+2,gold],[high,r-4,r-4,ash]],12)
  g.tube(Array.from({length:turns*12+1},(_,i)=>{
    const a=i*Math.PI/6
    return [r*Math.sin(a),low+11+(high-low-22)*i/(turns*12),r*Math.cos(a)]
  }),metals.shadow,1.8,5)
}

export function fitSoldier(foe) {
  const shaft=foe.node('LanceGrip'),string=foe.node('String')
  if (!shaft && !string) return null
  const right=foe.node('HandR'),left=foe.node('HandL')
  let body
  foe.group.traverse(o=>{if(!body && o.isSkinnedMesh && o.skeleton.bones.includes(right))body=o})
  const g=new Forge(body)
  const at=bone=>V().setFromMatrixPosition(body.skeleton.boneInverses[
    body.skeleton.bones.indexOf(bone)].clone().invert()).multiplyScalar(1000)
  const {leather,bronze,gold,shadow}=metals
  if (shaft) {
    if(!shaft.userData.bound){
      const grip=new Forge(body)
      wrap(grip,-176,768,24,40)
      grip.attach(shaft,body,'Bound lance',false)
    }
    // Four fingers over the horizontal handle on the shield back.
    const red=foe.node('ShieldBoss').position.x<0
    const shield=frame(...at(left).toArray(),red?.11:-.102,red?-.106:.244,red?-.06:.17)
    g.bind('HandL',shield)
    for(const x of [-32,-11,10,31]){
      const r=53-x*x*.011
      g.tube([[x,44,-19],[x,24,-r+6],[x,0,-r],[x,-25,-r+6],[x,-38,-19]],leather,10,8)
      g.bead([x,18,-r-4],7,11,4,bronze)
    }
  } else {
    const rot=Q().setFromUnitVectors(V(0,1,0),V(.15,.982,-.108).normalize())
    const e=new T.Euler().setFromQuaternion(rot,'YXZ')
    g.bind('HandL',frame(...at(left).toArray(),e.x,e.y,e.z))
    wrap(g,-110,62,20,10)
  }
  // The thumb guard follows the knuckles independently of the sliding shaft.
  g.bind('HandR',frame(...at(right).toArray()))
  const s=shaft?1:.86
  for(let k=0;k<4;k++){
    const y=(31-22*k)*s,z=(54-Math.abs(y)*.15)*s
    g.tube([[-37,y,21],[-26,y,z-6],[2,y,z],[27,y,z-5],[42,y,16]],leather,8*s,8)
    g.bead([-15,y,z+4],11*s,7*s,4,k===0?gold:bronze)
  }
  g.tube([[35,-3,-11],[43,12,10],[40,29,28],[20,38,47],[6,31,51]],shadow,12,9)
  g.bead([40,27,34],9,12,9,gold)
  g.attach(body.parent,body,'Grip fittings')
  const temp=V()
  return {
    fit(name,t){
      // Seat the draw hand on the nock until release, then allow recoil.
      if(!string || name==='Fall' || (name==='Attack' && t>.6))return
      right.position.copy(right.parent.worldToLocal(string.getWorldPosition(temp)))
    },
    measure(){
      if(shaft){
        const p=shaft.worldToLocal(right.getWorldPosition(temp))
        return {shaftErrorMm:mm(Math.hypot(p.x,p.z)),travelMm:mm(p.y)}
      }
      return {stringDistanceMm:mm(right.getWorldPosition(temp).distanceTo(string.getWorldPosition(V())))}
    },
  }
}
