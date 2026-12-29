import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** A fine layer of silhouette hairs grown from vertices on the crown and nape.
 * Each lock follows a tangent at the root with a curled, tapered return. */
export function groom(head, { density = 0.086, length = 1, curl = 1 } = {}) {
  let seed = 313
  const rand = () => (seed = (16807 * seed) % 2147483647) / 2147483647
  const g = head.geometry,
    pos = g.attributes.position,
    n = g.attributes.normal
  const vertices = [],
    colors = []
  const v = new T.Vector3(),
    normal = new T.Vector3(),
    tangent = new T.Vector3(),
    side = new T.Vector3()
  const end = new T.Vector3(),
    start = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const d = 686 - v.y,
      ax = Math.abs(v.x)
    if (!(d < 174 || (v.z < -93 && d < 542) || (d < 342 && ax > 185 && v.z < 111))) continue
    if (rand() > density) continue
    normal.fromBufferAttribute(n, i)
    if (normal.dot(new T.Vector3(v.x, v.y - 344, v.z)) < 45) continue
    tangent
      .set(v.x * 0.003 - 0.24, (d > 166 ? -0.93 : 0.12) + rand() * 0.4, -0.7 + 0.25 * rand())
      .projectOnPlane(normal)
      .normalize()
    side.crossVectors(normal, tangent).normalize()
    const len = (20 + rand() * 43) * length,
      height = 4 + rand() ** 3 * 16,
      twist = (rand() - 0.5) * 0.65 * curl,
      curve = (rand() * 2 - 1) * curl
    const strandCount = rand() < 0.2 ? 5 : 2
    for (let k = 0; k < strandCount; k++) {
      let off = rand() * 6,
        bright = 0.009 + rand() ** 4 * 0.066,
        arc = height * (0.7 + rand() * 0.5)
      for (let j = 0; j <= 10; j++) {
        const t = j / 10,
          wave = Math.sin(Math.PI * t)
        end
          .copy(v)
          .addScaledVector(tangent, len * (t - 0.5) + curve * 3 * wave)
          .addScaledVector(normal, arc * wave - 6 + curve * 7 * Math.sin(t * Math.PI * 2))
          .addScaledVector(side, off + len * (twist * wave + 0.22 * curve * Math.cos(t * 4)))
        if (j) {
          vertices.push(start.x, start.y, start.z, end.x, end.y, end.z)
          for (let l = 0; l < 2; l++) colors.push(bright, bright * 0.72, bright * 0.56)
        }
        start.copy(end)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const hairs = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false, vertexColors: true }),
  )
  hairs.name = 'Curls'
  hairs.userData.detail = true
  head.add(hairs)
}

export function earrings(head, x, y, z) {
  // Hinged gold loops with a red stone and grooved lower band.
  const gold = new T.MeshStandardMaterial({ color: 0xe4a04c, metalness: 0.86, roughness: 0.255 })
  const stones = new T.MeshStandardMaterial({ color: 0x7f1610, metalness: 0.25, roughness: 0.19 })
  const gems = [],
    metal = []
  for (const side of [-1, 1]) {
    const seat = new T.Matrix4().makeRotationY(1.05 * side).setPosition(side * x, y, z)
    metal.push(new T.TorusGeometry(20, 3.5, 10, 48).applyMatrix4(seat))
    metal.push(new T.SphereGeometry(6.2, 14, 10).scale(1, 1, 0.62).translate(0, 18, 1.8).applyMatrix4(seat))
    gems.push(new T.SphereGeometry(3.35, 12, 8).translate(0, 18, 5.1).applyMatrix4(seat))
    for (const a of [-0.46, -0.31, 0.31, 0.46]) {
      metal.push(
        new T.TorusGeometry(3.6, 0.85, 7, 12)
          .rotateY(Math.PI / 2)
          .translate(0, -20, 0)
          .rotateZ(a)
          .applyMatrix4(seat),
      )
    }
  }
  for (const [parts, material] of [
    [gems, stones],
    [metal, gold],
  ]) {
    const o = new T.Mesh(mergeGeometries(parts), material)
    o.name = 'Kundala'
    head.add(o)
    parts.forEach((g) => g.dispose())
  }
}
