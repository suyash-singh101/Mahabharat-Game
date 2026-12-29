import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2
const metal = (color, roughness = 0.4) => new T.MeshStandardMaterial({ color, metalness: 0.82, roughness })

function batch(parent, name, parts, mat) {
  const meshes = parts.map((p) => (p.index ? p.toNonIndexed() : p))
  const mesh = new T.Mesh(mergeGeometries(meshes), mat)
  mesh.name = name
  parent.add(mesh)
  for (const g of meshes) g.dispose()
  return mesh
}

export function studs(head) {
  const pieces = []
  for (const dir of [-1, 1]) {
    const m = new T.Matrix4()
      .makeRotationY(dir * 0.71)
      .setPosition(...(dir > 0 ? [171, 238, 43] : [-151, 245, 16]))
    pieces.push(new T.SphereGeometry(14.7, 40, 19).scale(1, 1, 0.54).applyMatrix4(m))
    pieces.push(new T.TorusGeometry(13.7, 1.72, 9, 44).translate(0, 0, 2).applyMatrix4(m))
    pieces.push(new T.TorusGeometry(11.6, 0.65, 7, 44).translate(0, 0, 4.68).applyMatrix4(m))
    for (let j = 0; j < 34; j++)
      pieces.push(
        new T.SphereGeometry(0.62, 6, 4)
          .translate(12.53, 0, 4.36)
          .rotateZ((tau * j) / 34)
          .applyMatrix4(m),
      )
  }
  batch(head, 'Gold discs', pieces, metal(0xf4b853, 0.31))
}

function fleche() {
  const verts = [],
    texture = [],
    index = []
  const rows = 50
  for (let j = 0; j <= rows; j++) {
    const u = j / rows
    const edge = Math.min(1, u * 7, (1 - u) * 14)
    const notch = [7, 14, 15, 29, 37, 45].includes(j) ? 0.64 : 1
    const width = 1.45 + Math.max(0, 6.4 * edge * (1.03 - u * 0.33) * notch)
    verts.push(1.3, 42 * u, 0, width, 42 * u + edge * 7, Math.sin(u * 3.14))
    texture.push(0, u, 1, u + edge * 0.16)
    const a = j * 2
    if (j) index.push(a - 2, a - 1, a, a, a - 1, a + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(texture, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function quiver(model) {
  const rig = new T.Group()
  rig.position.set(-32, 559, -80)
  rig.rotation.set(-0.072, 0, -0.339)
  model.add(rig)
  const leather = [],
    brass = [],
    cane = [],
    veins = [],
    bind = []
  // A hollow leather case with a flared mouth and two sets of chased bands.
  const profile = [
    [0.1, 0],
    [17, 0],
    [20, 4],
    [22, 37],
    [26, 277],
    [27.5, 288],
    [26, 289],
    [23.8, 286],
    [22, 245],
    [0.1, 244],
  ]
  const shell = new T.LatheGeometry(
    profile.map((a) => new T.Vector2(...a)),
    48,
  )
  leather.push(shell)
  const ring = (r, t, y) => new T.TorusGeometry(r, t, 8, 52).rotateX(1.571).translate(0, y, 0)
  for (const [r, y, h] of [
    [21, 7, 9],
    [22.2, 34, 9],
    [26.4, 257, 7],
    [27.8, 282, 12],
  ]) {
    brass.push(new T.CylinderGeometry(r + 0.3, r, h, 50, 1, true).translate(0, y, 0))
    for (const s of [-1, 1]) brass.push(ring(r + 0.18, 1.1, y + (s * h) / 2))
    brass.push(ring(r + 0.28, 0.42, y))
  }
  for (let i = 0; i < 16; i++) {
    brass.push(new T.SphereGeometry(1.23, 9, 6).translate(27.94, 282, 0).rotateY((i * tau) / 16))
    brass.push(
      new T.BoxGeometry(5, 5, 0.86)
        .rotateZ(0.785)
        .translate(0, 268, 26.44)
        .rotateY((i * tau) / 16),
    )
  }
  for (const i of [0, 1, 2, 3]) {
    bind.push(
      new T.CylinderGeometry(0.65, 0.68, 231, 6)
        .rotateX(0.016)
        .translate(0, 148, 24.5)
        .rotateY(-0.36 + 0.24 * i),
    )
  }
  // Hide retaining straps wrap around the case at the two anchor points.
  for (const y of [66, 221]) {
    const radius = 22.82 + (y - 66) * 0.017
    leather.push(new T.CylinderGeometry(radius + 0.36, radius, 12, 48, 1, true).translate(0, y, 0))
    for (const sign of [-1, 1]) brass.push(ring(radius + 0.13, 0.58, y + sign * 5.2))
    for (const x of [-5, 5]) brass.push(new T.SphereGeometry(1.28, 9, 8).translate(x, y, -radius + 0.15))
  }
  const vane = fleche()
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 4.25 * Math.sqrt(i + 1),
      h = 106 + Math.sin(17 * i) * 10
    const seat = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(Math.sin(a) * r * 0.011, a, -Math.cos(a) * r * 0.012, 'ZXY'))
      .setPosition(Math.cos(a) * r, 249, Math.sin(a) * r)
    cane.push(
      new T.CylinderGeometry(1.64, 1.8, h + 42, 12).translate(0, (h + 42) / 2, 0).applyMatrix4(seat),
    )
    for (let j = 0; j < 3; j++) {
      veins.push(
        vane
          .clone()
          .rotateY((tau * j) / 3)
          .translate(0, h - 11, 0)
          .applyMatrix4(seat),
      )
    }
    for (const k of [-14, -11, 31, 33, 35])
      bind.push(new T.CylinderGeometry(1.84, 1.84, 1.4, 10).translate(0, h + k, 0).applyMatrix4(seat))
  }
  const skin = new T.MeshStandardMaterial({ color: 0x4e2415, roughness: 0.67 })
  skin.onBeforeCompile = (s) =>
    (s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    float mottling=fract(sin(dot(floor(vViewPosition * 1.8),vec3(34.,51.,12.))) * 8736.);
    diffuseColor.rgb*=.8+.42*mottling;`,
    ))
  batch(rig, 'Hide', leather, skin)
  batch(rig, 'Rim', brass, metal(0xb47538))
  batch(rig, 'Arrow shafts', cane, new T.MeshStandardMaterial({ color: 0x85502d }))
  batch(rig, 'Bindings', bind, new T.MeshStandardMaterial({ color: 0xad7140 }))
  const ivory = new T.MeshStandardMaterial({ color: 0xede2cb, roughness: 0.77, side: T.DoubleSide })
  ivory.defines = { USE_UV: '' }
  ivory.onBeforeCompile = (s) =>
    (s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    float grain=(vUv.y-vUv.x*.17)*211.;
    diffuseColor.rgb *= (.68+.19*vUv.x+.12*cos(grain))*(1.-.34*smoothstep(.945,.987,vUv.y));`,
    ))
  batch(rig, 'Feathers', veins, ivory)
  return rig
}

// The cloth hangs from a pin on his right shoulder. Wind waves travel out
// from the pin and twist the selvedges together. Recompute the light normals
// after deformation so the same ripples appear in the live shadow.
export function sash(model) {
  const w = 94,
    h = 20,
    g = new T.PlaneGeometry(1, 1, w, h)
  const mat = new T.MeshStandardMaterial({ color: 0xe65b0a, side: T.DoubleSide, roughness: 0.84 })
  mat.defines = { USE_UV: '' }
  mat.onBeforeCompile = (s) =>
    (s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
  #include <color_fragment>
  float hem=min(vUv.y,1.-vUv.y);
  float border=1.-smoothstep(.007,.012,abs(hem-.046));
  float thread=sin(vUv.x*700.)*sin(vUv.y*391.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.44,.051),border*.92);
  diffuseColor.rgb*=(.78+.14*sin(vUv.y*4.)+.08*thread+.13*vUv.x);`,
    ))
  const drape = new T.Mesh(g, mat)
  const clasp = new T.Matrix4().makeRotationY(-2.82).setPosition(-58, 804, -61)
  batch(
    model,
    'Shoulder clasp',
    [
      new T.SphereGeometry(9, 22, 12).scale(1, 1, 0.61).applyMatrix4(clasp),
      new T.TorusGeometry(8.8, 1.1, 8, 30).translate(0, 0, 1.6).applyMatrix4(clasp),
      new T.TorusGeometry(6.3, 0.62, 8, 30).translate(0, 0, 4).applyMatrix4(clasp),
    ],
    metal(0xe2a658),
  )
  drape.name = 'Saffron uttariya'
  model.add(drape)
  const { sin, cos, sqrt } = Math
  const attr = g.attributes.position
  function wave(time) {
    const phase = time * 2.3
    for (let i = 0; i <= w; i++) {
      const u = i / w,
        q = sqrt(u),
        a = u * 9 - phase
      const x = -49 - u * 299 + 10 * u * u + 10 * u * sin(a * 0.82)
      const y = 798 + 38 * q - 52 * u * u + q * (18 * sin(a) + 5 * cos(17 * u - phase * 1.6))
      const z = -42 - 176 * u - 91 * q + u * (18 * cos(a * 0.7) + 6 * sin(13 * u + phase))
      const roll = 0.25 + 0.52 * sin(6 * u - phase * 0.72) + u * 0.31
      for (let j = 0; j <= h; j++) {
        const v = j / h - 0.5,
          span = v * (16 + 61 * q)
        const pleat =
          (2 + q * 7) * sin(9 * v + u * 5 + sin(a)) + 3.7 * q * sin(22 * v - u * 8 + phase * 0.42)
        attr.setXYZ(
          j * (w + 1) + i,
          x - pleat * 0.24 + span * sin(roll) * 0.22 + u * u * 8 * sin(7 * v + phase),
          y + span * cos(roll) + pleat * sin(roll),
          z + pleat * cos(roll) - span * sin(roll) * 0.82,
        )
      }
    }
    attr.needsUpdate = true
    g.computeVertexNormals()
  }
  wave(0)
  drape.frustumCulled = false
  return wave
}

// Articulated lames overlap from the shoulder socket to the arm. Each row
// has its own arc and rolled rim so the edge survives a side-on camera.
export function pauldrons(model) {
  const plates = [],
    rim = [],
    pins = []
  for (const dir of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const U = 28,
        V = 62
      const surf = new T.PlaneGeometry(1, 1, U, V)
      const point = (u, v, offset = 0) => {
        const l = row + u * 1.18
        const a = (v - 0.5) * 2.72
        const x = 70 + 18.6 * l + 2.8 * u + (5 - 2 * Math.sin(a) ** 2) * Math.sin(l * 0.89)
        const r = 57 - row * 5.25 - Math.abs(a) * 1.27 + u * 1.1
        const sy = 196 + 1.63 * l + 2.39 * l * l + row * 3.3
        const z = (r + offset) * Math.sin(a)
        const d = sy + r * 0.97 * (1 - Math.cos(a)) - offset * Math.cos(a)
        return new T.Vector3(dir * (x + offset * 0.38), 1015 - d, z - 14)
      }
      for (let j = 0; j <= V; j++)
        for (let i = 0; i <= U; i++) {
          const u = i / U,
            v = j / V
          const p = point(u, v, Math.sin(Math.PI * u) * 0.95)
          surf.attributes.position.setXYZ(j * (U + 1) + i, p.x, p.y, p.z)
        }
      surf.computeVertexNormals()
      plates.push(surf)
      for (let edge = 0; edge < 4; edge++) {
        const arc = Array.from({ length: 33 }, (_, i) =>
          edge <= 1 ? point(edge, i / 32) : point(i / 32, edge - 2),
        )
        rim.push(new T.TubeGeometry(new T.CatmullRomCurve3(arc), 40, edge === 1 ? 0.96 : 0.65, 8, false))
      }
      for (let v of [0.047, 0.953]) {
        const p = point(0.76, v, 1.15)
        pins.push(new T.SphereGeometry(1.59, 12, 9).translate(p.x, p.y, p.z))
      }
    }
  }
  const material = metal(0xc69759, 0.51)
  material.side = T.DoubleSide
  material.defines = { USE_UV: '' }
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
     #include <color_fragment>
     vec2 edge=min(vUv,1.-vUv)*vec2(26.,120.);
     float b=min(edge.x,edge.y);
     float border=smoothstep(1.9,2.2,b)-smoothstep(2.31,2.63,b);
     float p=fract(sin(dot(floor(vUv*vec2(122.,553.)),vec2(12.4,37.5)))*5872.);
     float mottled=cos(vUv.x*40.+sin(vUv.y*76.)*3.)*sin(vUv.y*198.);
     diffuseColor.rgb*=(.83+.24*p+.17*mottled)*(1.-.47*border)*mix(.59,1.,smoothstep(.03,.29,vUv.x));`,
    )
  }
  batch(model, 'Hammered bronze', plates, material)
  batch(model, 'Rolled edge', rim, metal(0xe6b474, 0.36))
  batch(model, 'Brass pins', pins, metal(0xefbf7f, 0.31))
}
