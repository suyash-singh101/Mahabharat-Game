import * as T from 'three'
import { finish } from './shading.js'
import { V, sin, cos, smooth } from './mesh.js'

// A constrained spine carries the folds. The attachment is transformed by
// the same spine bone as the orange sash so cloth inertia stays in world space.
export function scarf(scene, hero, U) {
  const cols = 30,
    rows = 8,
    h = 1 / 120,
    link = 0.048
  const geo = new T.PlaneGeometry(1, 1, cols, rows)
  const p = geo.attributes.position
  const values = [],
    occ = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows
      values.push(0.98, 0.34 + 0.14 * v + 0.04 * cos(u * 8 + v * 7), 0.055, 3.5)
      occ.push(0.72 + 0.28 * smooth(u, 0, 0.16))
    }
  geo.setAttribute('surface', new T.Float32BufferAttribute(values, 4))
  geo.setAttribute('ao', new T.Float32BufferAttribute(occ, 1))
  const cloth = new T.Mesh(geo, finish(U))
  cloth.layers.enable(1)
  cloth.frustumCulled = false
  scene.add(cloth)
  const line = Array.from({ length: cols + 1 }, () => new V())
  const old = line.map((v) => v.clone()),
    start = new V(),
    delta = new V(),
    pin = new V(),
    side = new V(),
    prevPin = new V(),
    scratch = new V()
  let time = -2,
    remainder = 0
  function solve(t) {
    line[0].copy(pin)
    for (let i = 1; i <= cols; i++) {
      const x = line[i],
        u = i / cols
      delta.subVectors(x, old[i]).multiplyScalar(0.972)
      old[i].copy(x)
      const wind = 5.5 + sin(t * 4 - u * 8) * 2
      x.add(delta)
      x.x += h * h * (wind * 2.6 + 2 * cos(t * 6 - i * 0.18))
      x.z -= h * h * (7 + sin(t * 3 - u * 11) * 4)
      x.y += h * h * (11 * sin(t * 5 - u * 8) + 0.5 - 3 * u)
      if (i <= 5) {
        x.z = Math.min(x.z, pin.z - 0.029 * i)
        x.x = Math.max(x.x, pin.x + 0.017 * i)
      }
    }
    for (let j = 0; j < 12; j++) {
      for (let i = 1; i <= cols; i++) {
        delta.subVectors(line[i], line[i - 1])
        delta.multiplyScalar((1 - link / Math.max(0.0001, delta.length())) * (i === 1 ? 1 : 0.5))
        line[i].sub(delta)
        if (i > 1) line[i - 1].add(delta)
      }
    }
  }
  return (t) => {
    start.set(0.159, 0.435, -0.118).applyMatrix4(hero.chest.matrixWorld)
    if (time < 0 || t < time || Math.abs(t - time) > 0.2) {
      pin.copy(start)
      for (let i = 0; i <= cols; i++) {
        line[i].copy(pin).add(scratch.set(i * 0.039, -0.03 * sin(0.24 * i), -i * 0.028))
        old[i].copy(line[i])
      }
      for (let i = 0; i < 85; i++) solve(t - (85 - i) * h)
      time = t
      remainder = 0
    }
    prevPin.copy(pin)
    const span = t - time + remainder
    for (remainder = span; remainder >= h; remainder -= h) {
      pin.lerpVectors(prevPin, start, 1 - (remainder - h) / span)
      solve(t - remainder + h)
    }
    time = t
    line[0].copy(start)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        twist = 0.46 * sin(8 * u - 4 * t)
      const tangent = delta.subVectors(line[Math.min(cols, i + 1)], line[Math.max(0, i - 1)]).normalize()
      side
        .set(0.32, 1, 0.22)
        .addScaledVector(tangent, -side.dot(tangent))
        .normalize()
        .applyAxisAngle(tangent, twist)
      for (let j = 0; j <= rows; j++) {
        const v = j / rows - 0.5,
          w = 0.182 * (0.53 + 0.47 * smooth(u, 0, 0.14))
        scratch
          .copy(line[i])
          .addScaledVector(side, v * w)
          .addScaledVector(tangent, smooth(u, 0.84, 1) * (0.06 * sin(v * 6) + 0.031 * cos(v * 14)))
        scratch.y += 0.029 * sin(10 * u - t * 5 + v)
        scratch.z += 0.017 * cos(v * 10 + u * 8 - t * 4)
        p.setXYZ(j * (cols + 1) + i, scratch.x, scratch.y, scratch.z)
      }
    }
    p.needsUpdate = true
    geo.computeVertexNormals()
  }
}
