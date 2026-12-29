import * as T from 'three'
import { sculpt, paint, brass, gold, red, steel, tau } from '../duel3d/mesh.js'
import { finish } from './models.js'
import { wrecks, ramp } from './encounters.mjs'
const V = T.Vector3,
  wood = paint(0x5d2519),
  ash = paint(0x312021)
const { cos, sin, PI } = Math
// Upended axle, torn crimson standard, broken yoke and lance stakes.
function wreck() {
  const b = sculpt(),
    base = b.bone('axle'),
    wheel = b.bone('spokes', base)
  const { tube, ell, lathe } = b
  const beam = (bone, c, a, z, w) => tube(bone, c, [a, z], w, 8, 2)
  wheel.position.set(0.36, 0.69, 0)
  wheel.rotation.set(0.14, 0.27, -0.23)
  for (const [r, w, c] of [
    [0.726, 0.096, wood],
    [0.792, 0.045, brass],
    [0.65, 0.024, ash],
  ]) {
    tube(
      wheel,
      c,
      Array.from({ length: 33 }, (_, i) => [r * cos((tau * i) / 32), r * sin((tau * i) / 32), 0]),
      w,
      9,
      36,
    )
  }
  for (let i = 0; i < 14; i++)
    beam(wheel, i % 2 ? brass : wood, [0, 0, 0], [0.71 * cos((i * tau) / 14), 0.71 * sin((i * tau) / 14), 0], 0.039)
  ell(wheel, brass, 0, 0, 0, 0.176, 0.176, 0.24)
  for (let i = 0; i < 6; i++) {
    const x = -1 + i * 0.35,
      h = 0.58 + 0.69 * (i % 3)
    beam(base, i % 2 ? wood : ash, [x - 0.46, 0, -0.67], [x + 0.07, h, 0.16], 0.051)
    beam(base, steel, [x + 0.07, h, 0.16], [x + 0.142, h + 0.24, 0.26], 0.032)
    beam(base, wood, [-1.38, i * 0.11, 0.18], [1.12, i * 0.168, -0.36], 0.044)
  }
  beam(base, ash, [-1, 0.02, 0], [-0.34, 2.62, 0], 0.038)
  ell(base, gold, -0.34, 2.64, 0, 0.064, 0.113)
  b.grid(base, red, 14, 6, (u, v) => [
    -0.372 - 0.923 * u - 0.13 * v,
    2.58 - u * 0.29 - v * 0.71 - 0.136 * sin(u * 4),
    0.138 * sin(u * 6 - v * 0.4),
  ])
  return finish(b)
}
export function obstacles(scene) {
  const root = wreck()
  scene.add(root)
  return (g) => {
    const w = wrecks.find((w) => g.t > w.at - 4.7 && g.t < w.at + 1.52)
    root.visible = !!w
    if (!w) return
    const age = g.t - w.at
    root.position.set(-w.side * 1.44 - g.x, 0, age * 8.4 - 3.44)
    root.rotation.y = w.side < 0 ? PI : 0
    root.rotation.z = g.crashAge < 0.61 ? 1.26 * w.side * ramp(g.crashAge, 0, 0.61) : 0
    if (g.crashAge < 0.61) root.position.x -= w.side * 4.4 * g.crashAge
  }
}
function shaft(end) {
  const b = sculpt(),
    joint = b.bone('shaft')
  b.lathe(
    joint,
    wood,
    [
      [end ? 0.81 : -0.69, 0.024],
      [end ? 1.39 : 0.814, 0.025],
    ],
    14,
  )
  for (let i = 0; i < 8; i++)
    b.band(joint, i % 3 ? brass : gold, (end ? 1.13 : -0.23) + 0.029 * i, 0.032, 0.032, 0.018, 0.004)
  if (end) {
    b.lathe(
      joint,
      steel,
      [
        [1.35, 0.025],
        [1.456, 0.085, 0.024],
        [1.59, 0.056, 0.016],
        [1.865, 0.001],
      ],
      8,
    )
    for (let i = 0; i < 4; i++)
      b.tube(
        joint,
        red,
        [
          [0, 1.188, 0],
          [0.043 * i, 1.048, 0.071],
          [0.05 * i, 0.913, 0.142],
        ],
        0.014,
        5,
        8,
        (v) => 1 - v * 0.87,
      )
  }
  return finish(b, 0.33, 0.43)
}
export function lance(scene) {
  const haft = shaft(false),
    tip = shaft(true),
    up = new V(0, 1, 0),
    target = new V(),
    axis = new V()
  scene.add(haft, tip)
  return (m, captain, hero) => {
    const s = m.s
    haft.visible = tip.visible = captain.root.visible && (s < 39.4 || s >= 57)
    if (!haft.visible) return
    captain.weapon.getWorldPosition(haft.position)
    captain.weapon.getWorldQuaternion(haft.quaternion)
    const align = m.spear * ramp(s, 31.54, 32.71)
    if (align) {
      hero.hero.guard.getWorldPosition(target)
      target.y += 0.178 * (1 - m.lunging) * (1 - m.grab) + 0.007
      axis.subVectors(target, haft.position).normalize()
      haft.quaternion.slerp(new T.Quaternion().setFromUnitVectors(up, axis), align)
    }
    tip.quaternion.copy(haft.quaternion)
    tip.position.copy(haft.position)
    if (m.shatterAge > 0 && s < 46) {
      const k = m.shatterAge
      if (m.snap) {
        // Separate at the fracture, then let the head tumble clear of the rail.
        axis.set(0, 0.812, 0).applyQuaternion(haft.quaternion)
        tip.position.add(axis)
        tip.rotateX(-4.6 * k)
        tip.rotateZ(3.6 * k)
        tip.position.sub(axis.set(0, 0.812, 0).applyQuaternion(tip.quaternion))
        tip.position.add(new V(-0.63 * k, 1.41 * k - 4.91 * k * k, 1.1 * k))
        haft.position.add(new V(0.17 * k, -3.99 * k * k, 0.68 * k))
        haft.rotateX(1.78 * k)
      } else {
        haft.rotateX(-k * 2.55)
        haft.position.y -= 4.85 * k * k
        tip.quaternion.copy(haft.quaternion)
        tip.position.copy(haft.position)
      }
    }
  }
}
