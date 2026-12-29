import { background, dust } from './landscape.js'
import { princeBody, bhimaBody } from './costume.js'
import { reach } from './reach.js'
import { head } from './faces.js'
import { createStage, paintings, layer, node, joint, ease, curve, distance, sin, rad } from './stage.js'

export const duration = 6

// A self-contained Three.js shot. A cutscene host can render it with the
// game's renderer and score time. No frame history or video player required.
export async function createPromise() {
  const art = await paintings()
  const { scene, world, camera, dispose } = createStage()
  const landscape = background(world, art),
    flecks = dust(world)
  const bhima = node(layer(world, -115)),
    prince = node(layer(world, 56))
  const torso = joint(bhima, 0, 250)
  const upper = bhimaBody(torso.content, art)
  const drape = princeBody(prince, art)
  const elder = head(bhima, art, false),
    young = head(prince, art, true)
  const hand = reach(world, prince, art)
  function pose(time, locked = false) {
    const t = Math.min(duration, Math.max(0, time))
    const lean = ease(t, 0.15, 1.98)
    const tighten = curve(t, 0, 0, 2.1, 0, 2.34, 0.58, 2.78, 0, 3.89, 0, 4.17, 1, 4.65, 0)
    const weight = curve(t, 0, 0, 2.08, 0, 2.29, 1, 2.95, 0.08, 3.72, 0, 4.23, 0.26, 4.8, 0)
    const bx = -131 * (1 - lean) + 3 * sin(t * 1.85)
    const by = -41 * (1 - lean) + 3.8 * sin(t * 1.65)
    const ax = curve(t, 0, 27, 1.64, 17, 2.28, 24, 3.52, 0, 4.6, -2, 5.68, 7)
    const ay = curve(t, 0, 8, 1.32, 16, 1.95, 3, 3.31, -4, 3.7, 0, 4.94, 6, 5.72, -10) + 14 * weight
    bhima.position.set(bx, by, 0)
    torso.pivot.scale.y = 1 + Math.max(0, 5 - by) / 670
    prince.position.set(ax, ay, 0)
    const attention = curve(t, 0, 0.22, 0.65, 0, 2.27, 0, 2.6, 0.97, 2.87, 0.92, 3.18, 1)
    const resolve = ease(t, 4.64, 4.955)
    upper.rotation.z = rad(curve(t, 0, 1.2, 0.82, 2, 1.62, -2.3, 2.23, 0))
    landscape(t)
    drape(t, weight)
    elder(t, attention, resolve)
    young(t, attention, resolve)
    hand(t, bx, by, ax, ay, tighten)
    flecks(t)
    const push = locked ? 0 : ease(t, 0, 6.25)
    camera.position.set(28 * push, -21 * push, distance - 365 * push)
  }
  pose(0)
  return { scene, camera, pose, dispose }
}
