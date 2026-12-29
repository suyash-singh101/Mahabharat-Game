import * as T from 'three'
export const { sin, cos, PI, abs, pow, sqrt, exp, max, min } = Math
export const tau = PI * 2,
  V = T.Vector3,
  sat = (v) => min(1, max(0, v)),
  smooth = T.MathUtils.smoothstep,
  lerp = T.MathUtils.lerp
export function random(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
export const polar = (a, w, d, y, x = 0, z = 0) => [x + w * sin(a), y, z + d * cos(a)]
const normalizeColor = (c) => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]
export const paint = (hex, kind = 0) => [...normalizeColor(hex), kind]
export const tint = ([r, g, b, k], v) => [r * v, g * v, b * v, k]
export const brass = paint(0xcf873e, 1),
  gold = paint(0xf7b756, 1),
  darkGold = paint(0x85502c, 1),
  bronze = paint(0xb56b2f, 1)
export const ink = paint(0x291927),
  leather = paint(0x64362a),
  hair = paint(0x251a23, 4),
  linen = paint(0xf5c989),
  red = paint(0x9a2530, 3),
  indigo = paint(0x33284f, 3),
  orange = paint(0xfb6410, 3.5),
  steel = paint(0xc2c5d6, 5)

// Cross sections are authored in metres in each bone's bind space.
export function section(rows, v) {
  const k = sat(v) * (rows.length - 1),
    i = min(rows.length - 2, Math.floor(k))
  return rows[i].map((n, j) => lerp(n, rows[i + 1][j], k - i))
}
export function sculpt() {
  const bones = [],
    pos = [],
    col = [],
    ao = [],
    uv = [],
    idx = [],
    joints = [],
    weights = [],
    seams = []
  const root = new T.Group()
  function bone(name, parent = root) {
    const b = new T.Bone()
    b.name = name
    b.userData.id = bones.length
    bones.push(b)
    parent.add(b)
    return b
  }
  function grid(b, c, n, m, fn, loop = false) {
    const start = pos.length / 3
    for (let j = 0; j <= m; j++) {
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / m,
          p = fn(u, v, i, j)
        const [x, y, z, shade = 1, s = u, t = v, blend = 0, occ = 1] = p
        const [r, g, blue, kind] = typeof c === 'function' ? c(u, v) : c
        pos.push(x, y, z)
        col.push(r * shade, g * shade, blue * shade, kind)
        ao.push(occ)
        uv.push(s, t)
        joints.push((b[0] || b).userData.id, b[1]?.userData.id || 0, 0, 0)
        weights.push(1 - blend, blend, 0, 0)
        if (i && j) {
          const k = start + i + j * (n + 1)
          idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
        }
      }
      if (loop) seams.push([start + j * (n + 1), start + j * (n + 1) + n])
    }
  }
  function lathe(b, c, rows, n = 24, warp = null, from = 0, arc = tau, detail = 1) {
    rows = rows.map(([y, w, d = w, x = 0, z = 0, v = 1]) => [y, w, d, x, z, v])
    grid(
      b,
      c,
      n,
      (rows.length - 1) * detail,
      (u, v) => {
        let [y, w, d = w, x = 0, z = 0, val = 1] = section(rows, v)
        const a = from + u * arc
        const pt = [...polar(a, w, d, y, x, z), val, u, v]
        return warp ? warp(pt, a, v, u) : pt
      },
      arc === tau,
    )
  }
  function ell(b, c, x, y, z, w, h, d = w, roll = 0, n = 12) {
    grid(
      b,
      c,
      n,
      Math.max(6, (n / 2) | 0),
      (u, v) => {
        const a = tau * u,
          f = PI * (v - 0.5) * 0.999
        const dx = sin(a) * cos(f) * w,
          dy = h * sin(f)
        return [
          x + dx * cos(roll) - dy * sin(roll),
          y + dy * cos(roll) + dx * sin(roll),
          z + cos(a) * cos(f) * d,
          0.84 + 0.16 * v,
        ]
      },
      true,
    )
  }
  function tube(b, c, pts, r, n = 8, steps = 12, taper = () => 1, flatten = 1) {
    const path = new T.CatmullRomCurve3(pts.map((p) => new V(...p)))
    const frame = path.computeFrenetFrames(steps, false)
    let mid
    grid(
      b,
      c,
      n,
      steps,
      (u, v, i, j) => {
        if (!i) mid = path.getPointAt(v)
        const w = r * taper(v),
          p = mid
            .clone()
            .addScaledVector(frame.normals[j], w * cos(u * tau))
            .addScaledVector(frame.binormals[j], w * sin(u * tau) * flatten)
        return [p.x, p.y, p.z, 0.96 + 0.04 * cos(tau * u)]
      },
      true,
    )
  }
  function band(b, c, y, w, d, h, bev = 0.003, x = 0, z = 0, n = 24) {
    lathe(
      b,
      c,
      [
        [y - h / 2, w - bev, d - bev, x, z, 0.64],
        [y - h / 2 + bev, w, d, x, z],
        [y + h / 2 - bev, w, d, x, z],
        [y + h / 2, w - bev, d - bev, x, z, 1.15],
      ],
      n,
    )
  }
  function finish(material) {
    const geo = new T.BufferGeometry()
    const attribute = (n, a, size) => geo.setAttribute(n, new T.Float32BufferAttribute(a, size))
    attribute('position', pos, 3)
    attribute('surface', col, 4)
    attribute('ao', ao, 1)
    attribute('uv', uv, 2)
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const normals = geo.attributes.normal
    for (const [a, b] of seams) {
      const p = new V().fromBufferAttribute(normals, a).add(new V().fromBufferAttribute(normals, b)).normalize()
      normals.setXYZ(a, p.x, p.y, p.z)
      normals.setXYZ(b, p.x, p.y, p.z)
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
    attribute('skinWeight', weights, 4)
    const mesh = new T.SkinnedMesh(geo, material)
    mesh.frustumCulled = false
    root.add(mesh)
    mesh.bind(new T.Skeleton(bones))
    return mesh
  }
  return { root, bone, grid, lathe, ell, tube, band, finish }
}
