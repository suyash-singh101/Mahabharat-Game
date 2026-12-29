// Run with node grip-check.mjs. Load the gameplay GLBs and measure the
// deformed brass rim and glove sleeve as well as the animation controls.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createWeaponRig} from './grip.mjs'

const V = (...args) => new T.Vector3(...args)
const Q = () => new T.Quaternion()
const read = file => readFileSync(new URL(file, import.meta.url))
const loader = new GLTFLoader().register(parser => {
  // The check runs without an image decoder or a WebGL context.
  parser.json.materials = parser.json.materials.map(({name}) => ({name}))
  return {name: 'GeometryOnly'}
})
async function load(asset) {
  const b = read('assets/' + asset + '.glb')
  return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}

const {fps, clips} = JSON.parse(read('motion/hero.json'))
const hero = {model: (await load('Abhimanyu')).scene}
const node = key => hero.model.getObjectByName(key)
const foes = await Promise.all(['Spearman-A', 'Spearman-B', 'Archer-A', 'Archer-B'].map(async name => {
  const {scene, animations} = await load('Enemies/' + name)
  return {group: scene, node: key => scene.getObjectByName(key), animations, name}
}))
const rig = createWeaponRig({hero, foes})
const blade = node('Abhimanyu_Talwar'), shield = node('Abhimanyu_LotusShield')
const tip = V(.28746042, .9298748, .00602594)
const upper = ['UpperArmR', 'UpperArmL', 'ForeArmR', 'ForeArmL'].map(node)
const gauntlets = [node('GauntletR_1'), node('GauntletL_1')]
const bracer = node('Kavacha_•_vambraces')
const point = V()

// These rings are part of the loaded meshes, independent of the fitting
// code. Skip the duplicate closing vertex of each ring. The glove sleeve
// starts with two rings at 134 mm and 107 mm behind the palm.
function ring(mesh, start, count) {
  const p = V()
  for (let i = 0; i < count; i++) {
    p.add(mesh.getVertexPosition(start + i, point).applyMatrix4(mesh.matrixWorld))
  }
  return p.divideScalar(count)
}
function gaps() {
  hero.model.updateMatrixWorld(true)
  bracer.skeleton.update()
  return gauntlets.map((mesh, i) => {
    const end = ring(bracer, i * 684 + 570, 56)
    const sleeve = ring(mesh, 33, 32)
    return 1000 * end.distanceTo(sleeve)
  })
}
function raw(clip, i) {
  rig.restoreHero()
  node('Hips').position.fromArray(clip.hips[i])
  for (const [name, samples] of Object.entries(clip.rotations)) {
    node(name.replaceAll('.', '')).quaternion.fromArray(samples[i]).normalize()
  }
}
function distance(before, after) {
  return Math.max(...before.elements.map((value, i) => Math.abs(value - after.elements[i])))
}
let frames = 0, peakStep = 0, maxDrift = 0
const before = [0, 0], after = [0, 0]
for (const [name, clip] of Object.entries(clips)) {
  let previous
  for (let i = 0; i < clip.hips.length; i++) {
    raw(clip, i)
    gaps().forEach((v, k) => before[k] = Math.max(before[k], v))
    const old = [blade.matrixWorld.clone(), shield.matrixWorld.clone()]
    rig.poseHero(name, i / fps)
    gaps().forEach((v, k) => after[k] = Math.max(after[k], v))
    for (const [k, prop] of [blade, shield].entries()) {
      maxDrift = Math.max(maxDrift, distance(prop.matrixWorld, old[k]))
    }
    const states = upper.map(joint => joint.quaternion.clone())
    if (previous) states.forEach((q, k) => {
      peakStep = Math.max(peakStep, T.MathUtils.radToDeg(q.angleTo(previous[k])))
    })
    previous = states
    const report = rig.report()
    for (const part of [report.sword, report.shield]) {
      assert(part.socketErrorMm < .001 && part.cuffErrorMm < .002, name + ' at ' + i)
    }
    rig.poseHero(name, i / fps)
    states.forEach((q, k) => assert(q.equals(upper[k].quaternion), 'Repeated sample moved the arm'))
    assert(blade.localToWorld(tip.clone()).distanceTo(V(...clip.tip[i])) < .00001)
    assert(shield.getWorldPosition(V()).distanceTo(V(...clip.shield[i])) < .00001)
    if (clip.edge && i === Math.round(clip.contact * fps)) {
      assert(blade.localToWorld(V(...clip.edge)).distanceTo(V(...clip.contactPoint)) < .00001)
    }
    frames++
  }
}
console.log({frames, beforeMm: before, afterMm: after, peakStepDegrees: peakStep, maxDrift})
assert(after.every(value => value < 2.01), 'Glove ring failed to sit inside the bracer')
assert(peakStep < 30, 'Elbow popped')
assert(maxDrift < 1e-6, 'Weapon transform drifted')

let samples=0, peakNock=0, correctedNock=0, travel=0
for (const [k, foe] of foes.entries()) {
  const mixer = new T.AnimationMixer(foe.group)
  const shaft = foe.node('LanceGrip')
  const end = foe.node(shaft ? 'SpearTip' : 'ArrowTip')
  const drawGap = () => foe.node('HandR').getWorldPosition(V()).distanceTo(foe.node('String').getWorldPosition(V()))
  for (const clip of foe.animations) {
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce,1).play()
    action.paused = action.clampWhenFinished = true
    for (let i=0; i<=Math.round(clip.duration*120); i++) {
      const t = i/120
      action.time = t
      mixer.update(0)
      const held = !shaft && clip.name!=='Fall' && (clip.name!=='Attack' || t<=.6)
      if (held) peakNock = Math.max(peakNock, drawGap())
      const target = end.getWorldPosition(V())
      rig.poseFoe(k,clip.name,t)
      assert(end.getWorldPosition(V()).distanceTo(target) < 1e-7)
      if (held) correctedNock = Math.max(correctedNock, drawGap())
      if (shaft) {
        const p = shaft.worldToLocal(foe.node('HandR').getWorldPosition(V()))
        assert(Math.hypot(p.x,p.z) < .0001)
        assert(p.y-.064 > -.176 && p.y+.064 < .382)
        travel = Math.max(travel,p.y)
      }
      samples++
    }
    action.stop()
  }
}
assert(correctedNock < .000001 && Math.abs(travel-.273)<1e-5)
console.log({samples, oldNockErrorMm: peakNock*1000, correctedNockMm: correctedNock*1000, travelMm: travel*1000})
