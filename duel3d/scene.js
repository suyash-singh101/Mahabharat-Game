import * as T from 'three'
import { surfaces, shadowPass } from './shading.js'
import { field } from './field.js'
import { warrior } from './fighter.js'
import { rehearse } from './action.js'
import { lens, impacts } from './lens.js'
import { scarf } from './cloth.js'

// Reusable scratch vectors for weapon-derived impact geometry (zero per-frame allocations).
const _swA = new T.Vector3(),
  _swB = new T.Vector3(),
  _spA = new T.Vector3(),
  _spB = new T.Vector3(),
  _ab = new T.Vector3(),
  _chest = new T.Vector3(),
  _closest = new T.Vector3(),
  _mid = new T.Vector3(),
  _headPos = new T.Vector3(),
  _tmp = new T.Vector3(),
  _shield = new T.Vector3()

// Derive exact steel-on-steel parry contact point & upward deflection vector from moving weapons.
export function deriveParryContact(H, C, outPos, outDir) {
  _swA.set(0, 0.14, 0).applyMatrix4(H.weapon.matrixWorld)
  _swB.set(-0.11, 1.03, 0).applyMatrix4(H.weapon.matrixWorld)
  _spA.set(0, 1.16, 0).applyMatrix4(C.weapon.matrixWorld)
  _spB.set(0, 1.62, 0).applyMatrix4(C.weapon.matrixWorld)
  _ab.subVectors(_swB, _swA)
  const lenSq = Math.max(0.0001, _ab.lengthSq())
  const u = T.MathUtils.clamp(_tmp.subVectors(_spB, _swA).dot(_ab) / lenSq, 0.08, 0.92)
  _closest.copy(_swA).addScaledVector(_ab, u)
  outPos.copy(_closest).lerp(_spB, 0.45)
  // Deflection fan sprays upward & away from the blade edge along the sword axis.
  outDir.copy(_ab).normalize()
  outDir.y = Math.max(0.55, Math.abs(outDir.y))
  outDir.normalize()
}

// Derive counter-strike contact point & horizontal slash direction from moving blade + Captain torso.
export function deriveCounterContact(H, C, outPos, outDir, camera = null) {
  _swA.set(0, 0.20, 0).applyMatrix4(H.weapon.matrixWorld)
  _swB.set(-0.11, 1.03, 0).applyMatrix4(H.weapon.matrixWorld)
  _chest.set(0, 0.25, 0.17).applyMatrix4(C.chest.matrixWorld)
  _shield.set(0, 0, 0.13).applyMatrix4(C.guard.matrixWorld)
  _ab.subVectors(_swB, _swA)
  const lenSq = Math.max(0.0001, _ab.lengthSq())
  // Sample the moving blade where it cuts across the Captain's front flank / shield rim.
  const u = T.MathUtils.clamp(_tmp.subVectors(_chest, _swA).dot(_ab) / lenSq, 0.36, 0.62)
  _closest.copy(_swA).addScaledVector(_ab, u)
  // Anchor cleanly on the exterior impact seam (never occluded inside the torso behind the shield).
  outPos.copy(_closest).lerp(_shield, 0.44)
  outPos.y = T.MathUtils.lerp(_closest.y, _chest.y, 0.28)
  if (camera) {
    // Nudge 0.18m toward the camera side of the strike seam so sparks & slash clear the shield rim cleanly.
    _tmp.subVectors(camera.position, outPos).normalize()
    outPos.addScaledVector(_tmp, 0.18)
  }
  // Heavy slash sprays outward toward Abhimanyu / camera flank & slightly downward with decisive weight!
  outDir.subVectors(H.root.position, C.root.position).normalize()
  if (camera) {
    _tmp.subVectors(camera.position, outPos).setY(0).normalize()
    outDir.multiplyScalar(0.58).addScaledVector(_tmp, 0.78).setY(0.18).normalize()
  } else {
    _tmp.set(outDir.z, 0.18, -outDir.x)
    outDir.multiplyScalar(0.55).addScaledVector(_tmp, 0.82).normalize()
  }
}

export async function build(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false, // 4x MSAA runs on the HDR offscreen render target in lens.js
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.04, 120)
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, 1920 / w))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const u = await surfaces(renderer)
  const H = warrior(u),
    C = warrior(u, true)
  scene.add(H.root, C.root)
  const stage = field(scene, u),
    silk = scarf(scene, H, u),
    light = shadowPass(renderer, scene, u)
  const render = lens(renderer),
    fx = impacts(scene, u)

  // Pre-derive replay impact points from the live animated weapons (never hardcoded magic coordinates).
  const parryPos = new T.Vector3(),
    parryDir = new T.Vector3()
  const counterPos = new T.Vector3(),
    counterDir = new T.Vector3()
  rehearse(6.46, H, C, camera)
  deriveParryContact(H, C, parryPos, parryDir)
  rehearse(8.29, H, C, camera)
  deriveCounterContact(H, C, counterPos, counterDir, camera)
  rehearse(0, H, C, camera)

  const parryOpts = { kind: 'parry', direction: parryDir, scale: 1 }
  const counterOpts = { kind: 'counter', direction: counterDir, scale: 0.96 }
  const playOpts = { kind: 'parry', direction: new T.Vector3(0, 1, 0), scale: 1 }
  let prevRehearseT = -1

  const draw = (t, pose = rehearse) => {
    const collision = pose(t, H, C, camera)
    let impactBurst = 0
    if (pose === rehearse) {
      // Re-latch directly from live moving weapons when crossing impact moments sequentially.
      if (prevRehearseT >= 0 && prevRehearseT < 6.46 && t >= 6.46) {
        deriveParryContact(H, C, parryPos, parryDir)
        impactBurst = 1
      } else if (prevRehearseT >= 0 && prevRehearseT < 8.29 && t >= 8.29) {
        deriveCounterContact(H, C, counterPos, counterDir, camera)
        impactBurst = 1.4
      }
      prevRehearseT = t
    } else {
      prevRehearseT = -1
      if (collision && t - collision.time >= 0 && t - collision.time < 0.04) impactBurst = 1.1
    }

    silk(t)
    stage(t, H, C, impactBurst)
    _mid.lerpVectors(H.root.position, C.root.position, 0.5)
    light(_mid)

    if (pose === rehearse) {
      if (t < 8.29) fx(t - 6.46, parryPos, camera, parryOpts)
      else fx(t - 8.29, counterPos, camera, counterOpts)
    } else if (collision) {
      playOpts.kind = collision.kind || 'parry'
      if (collision.direction) playOpts.direction.copy(collision.direction)
      else playOpts.direction.set(0, 1, 0)
      playOpts.scale = playOpts.kind === 'counter' ? 0.96 : 1
      fx(t - collision.time, collision.location, camera, playOpts)
    } else {
      fx(-1, null, camera, playOpts)
    }

    H.head.getWorldPosition(_headPos)
    render(scene, camera, _headPos.distanceTo(camera.position))
  }

  // Warm up all shaders (including parry & counter FX + bloom) once at build time to eliminate mid-duel hitches.
  draw(6.48)
  draw(8.31)
  draw(0)
  prevRehearseT = -1

  const observer = new ResizeObserver(() => {
    resize()
    H.head.getWorldPosition(_headPos)
    render(scene, camera, _headPos.distanceTo(camera.position))
  })
  observer.observe(canvas)
  return { draw, H, C, camera, renderer, scene, lensMeta: render.meta }
}
