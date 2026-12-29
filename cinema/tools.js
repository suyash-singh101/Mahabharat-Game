import {
  cel,
  createStage,
  layer,
  node,
  paintFrom,
  path,
  joint,
  sin,
  cos,
  ease,
  curve,
  mix,
  PI,
  rad,
  exp,
  distance,
  W,
  H,
} from '../promise/stage.js'
import { dust } from '../promise/landscape.js'
export { cel, layer, node, paintFrom, path, joint, sin, cos, ease, curve, mix, PI, rad, exp, distance, W, H }
export function shot(build, air = true) {
  const stage = createStage()
  const motes = air ? dust(stage.world) : null
  const animate = build(stage.world)
  function pose(t, voice) {
    const [zoom = 1, x = 0, y = 0] = animate(t, voice) ?? []
    stage.camera.position.set(x, -y, distance / zoom)
    motes?.(t)
  }
  return { ...stage, pose }
}
export function panel(world, z, x = 0, y = 0) {
  const group = node(layer(world, z))
  group.scale.setScalar(2)
  group.position.set(-x * 2, -y * 2, 0)
  return group
}
export const rect = [0, 0, W, H]
export function piece(root, n, box, img, outline, config = {}) {
  return cel(root, n, box, paintFrom(img, outline), { density: 1, ...config })
}
export function plate(root, img, box = rect, n = 0) {
  return piece(root, n, box, img)
}
export function glow(root, n, x, y, size, color) {
  const halo = cel(
    root,
    n,
    [-size, -size, size * 2, size * 2],
    (c) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, size)
      g.addColorStop(0, color)
      g.addColorStop(1, color.slice(0, 7) + '00')
      c.fillStyle = g
      c.fillRect(-size, -size, 2 * size, 2 * size)
    },
    { density: 0.45 },
  )
  halo.mesh.position.set(x, y, 0)
  return halo
}
export function ridge(x, y, w, h) {
  return (a, b) => exp(-(((a - x) / w) ** 2 + ((b - y) / h) ** 2))
}
// A cloth ribbon with a pinned end, variable curvature and distance-preserving
// segments. Move the spine in depth and rotate the transverse section.
export function silk(parent, n, box, img, mask, { reverse = false, strength = 1 } = {}) {
  const [x, y, w, h] = box,
    cols = 51,
    rows = 15
  const { points: v } = cel(parent, n, box, typeof img === 'function' ? img : paintFrom(img, mask), {
    density: 1,
    segments: [cols - 1, rows - 1],
  })
  const sign = reverse ? -1 : 1
  return (t, gust = 1) => {
    let tx = reverse ? x + w : x,
      ty = 0,
      z = 0
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1),
        k = reverse ? cols - i - 1 : i,
        phase = 5.36 * t - u * 5.22
      const amp = u * (2 - u) * strength * gust
      const tilt = (0.38 * sin(phase) + 0.12 * sin(phase * 1.81)) * amp,
        yaw = 0.27 * cos(phase) * amp
      if (i > 0) {
        const dl = w / (cols - 1)
        tx += sign * dl * cos(tilt) * cos(yaw)
        ty += dl * sin(tilt)
        z += dl * sin(yaw)
      }
      for (let j = 0; j < rows; j++) {
        const p = j / (rows - 1),
          fold = amp * (p - 0.53) * sin(phase + p * 0.9)
        v.setXYZ(
          j * cols + k,
          tx + w * sign * (0.14 * u ** 3 + 0.039 * fold),
          y + h * p + ty + h * 0.137 * fold,
          z + h * 0.32 * fold,
        )
      }
    }
    v.needsUpdate = true
  }
}
