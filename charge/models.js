import * as T from 'three'
import { blendPose } from './moves.mjs'
import { sculpt, paint, brass, bronze, gold, ink, steel, linen, red, tau, sin, cos, random } from '../duel3d/mesh.js'
import { warrior } from '../duel3d/fighter.js'
import { loadGoWAbhimanyu } from '../gow-showcase/hero-pbr.js'
import { ease, clamp } from './run.mjs'

// These models specify the number of lengthwise samples before the radial detail.
function model() {
  const b = sculpt(),
    tube = b.tube
  b.tube = (joint, color, points, radius, steps, segments, ...args) =>
    tube(joint, color, points, radius, segments, steps, ...args)
  return b
}
const hide = paint(0x482124),
  wood = paint(0x6e3323),
  ebony = paint(0x281626),
  white = paint(0xffe7b4)
const V = T.Vector3,
  pi = Math.PI
const up = new V(0, 1, 0)
export function colorGeometry(g) {
  const { surface: s, ao } = g.attributes
  const c = new T.Color(),
    a = new Float32Array(s.count * 3)
  for (let i = 0; i < s.count; i++) {
    c.setRGB(s.getX(i), s.getY(i), s.getZ(i), T.SRGBColorSpace)
    c.multiplyScalar(ao.getX(i) * (s.getW(i) === 1 ? 1.12 : 1)).toArray(a, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(a, 3))
  return g
}
export function finish(b, roughness = 0.5, metalness = 0.16) {
  const m = b.finish(
    gild(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness, metalness })),
  )
  colorGeometry(m.geometry)
  m.castShadow = m.receiveShadow = true
  return b.root
}
function horse(dark, seed) {
  const b = model(),
    { ell, lathe, band, tube } = b,
    rng = random(seed)
  const body = b.bone('barrel'),
    head = b.bone('poll', body),
    tail = b.bone('dock', body)
  const coat = paint(dark ? 0x914027 : 0xead8ba),
    mane = paint(dark ? 0x331922 : 0xd0ac7d)
  ell(body, coat, 0, 1.25, 0, 0.348, 0.385, 0.84, 0, 24)
  for (const s of [-1, 1]) {
    ell(body, coat, s * 0.125, 1.29, 0.445, 0.242, 0.345, 0.38, 0, 20)
    ell(body, coat, s * 0.12, 1.265, -0.47, 0.21, 0.36, 0.365, 0, 18)
    for (const z of [-0.44, 0.24, 0.51]) {
      const w = z > 0 ? 0.36 : 0.344,
        h = z > 0 ? 0.395 : 0.42
      const pts = Array.from({ length: 15 }, (_, i) => [
        s * sin(i * 0.18) * w,
        1.265 + h * cos(i * 0.18),
        z + 0.046 * sin(i * 0.18),
      ])
      tube(body, hide, pts, 0.038, 16, 8)
      for (const d of [-0.027, 0.027])
        tube(
          body,
          brass,
          pts.map(([x, y, z]) => [x, y + 0.005, z + d]),
          0.008,
          16,
          5,
        )
      for (let j = 2; j < 10; j += 2) ell(body, gold, ...pts[j], 0.049, 0.045, 0.03, 0, 8)
    }
    tube(
      body,
      bronze,
      [
        [s * 0.36, 1.31, -0.63],
        [s * 0.375, 1.39, 0.16],
        [s * 0.32, 1.51, 0.642],
        [0, 1.54, 0.756],
      ],
      0.019,
      14,
      8,
    )
  }
  for (const z of [-0.44, 0.24, 0.51]) {
    ell(body, brass, 0, 1.671, z, 0.088, 0.031, 0.088)
    ell(body, red, 0, 1.697, z, 0.052, 0.021, 0.052)
    for (let j = 0; j < 9; j++)
      ell(body, gold, 0.071 * cos(j * 0.698), 1.69, z + 0.071 * sin(j * 0.698), 0.014, 0.014, 0.014, 0, 6)
  }
  head.position.set(0, 1.32, -0.5)
  lathe(
    head,
    coat,
    [
      [-0.21, 0.199, 0.21],
      [0.12, 0.28, 0.34, 0, -0.085],
      [0.42, 0.203, 0.295, 0, -0.194],
      [0.67, 0.137, 0.183, 0, -0.37],
      [0.825, 0.112, 0.118, 0, -0.41],
    ],
    24,
  )
  ell(head, coat, 0, 0.707, -0.538, 0.171, 0.198, 0.203, 0, 20)
  lathe(
    head,
    coat,
    [
      [0.309, 0.085, 0.095, 0, -0.896],
      [0.39, 0.122, 0.163, 0, -0.849],
      [0.48, 0.124, 0.167, 0, -0.762],
      [0.688, 0.154, 0.208, 0, -0.613],
      [0.79, 0.131, 0.159, 0, -0.545],
    ],
    16,
  )
  ell(head, paint(dark ? 0x301417 : 0x726264), 0, 0.354, -0.902, 0.121, 0.084, 0.119)
  for (const s of [-1, 1]) {
    lathe(
      head,
      coat,
      [
        [0.8, 0.045, 0.068, s * 0.08, -0.47],
        [0.915, 0.044, 0.046, s * 0.112, -0.464],
        [1.039, 0.005, 0.006, s * 0.151, -0.479],
      ],
      10,
    )
    ell(head, ink, s * 0.144, 0.695, -0.661, 0.03, 0.04, 0.04)
    tube(
      head,
      hide,
      [
        [s * 0.15, 0.39, -0.864],
        [s * 0.178, 0.62, -0.589],
        [s * 0.142, 0.826, -0.457],
        [0, 0.871, -0.447],
      ],
      0.023,
      10,
      7,
    )
    tube(
      head,
      brass,
      [
        [s * 0.155, 0.398, -0.866],
        [s * 0.188, 0.62, -0.589],
        [s * 0.15, 0.838, -0.457],
        [0, 0.886, -0.447],
      ],
      0.011,
      10,
      7,
    )
    ell(head, gold, s * 0.164, 0.759, -0.512, 0.044, 0.043, 0.038)
    tube(
      head,
      hide,
      [
        [s * 0.142, 0.435, -0.865],
        [s * 0.298, 0.318, 0.016],
        [s * 0.355, 0.249, 0.47],
      ],
      0.016,
      12,
      6,
    )
  }
  band(head, brass, 0.49, 0.201, 0.299, 0.061, 0.01, 0, -0.263, 22)
  band(head, hide, 0.464, 0.216, 0.31, 0.067, 0.009, 0, -0.25, 22)
  for (let j = 0; j < (dark ? 19 : 42); j++) {
    const u = rng(),
      x = (rng() - 0.5) * 0.14,
      y = 0.89 - u * 0.6,
      z = -0.395 + u * 0.65
    const c = rng() > 0.45 ? mane : coat
    tube(
      head,
      c,
      [
        [x * 0.55, y, z - 0.07],
        [x, y + 0.07, z + 0.08],
        [x - 0.073, y + 0.013, z + 0.24],
        [x - 0.164, y - 0.068 + rng() * 0.116, z + 0.39 + rng() * 0.14],
      ],
      0.009 + 0.02 * rng(),
      9,
      5,
      (u) => 1 - u * 0.99,
    )
  }
  tail.position.set(0, 1.52, 0.703)
  for (let j = 0; j < 18; j++) {
    const x = (rng() - 0.5) * 0.17
    tube(
      tail,
      rng() > 0.6 ? coat : mane,
      [
        [0, 0, 0],
        [x, -0.008, 0.132],
        [x + 0.02, -0.105, 0.29],
        [x - 0.085, -0.444, 0.54],
        [x - 0.17, -0.62 + rng() * 0.26, 0.8],
      ],
      0.026,
      10,
      6,
      (v) => 1 - v * 0.99,
    )
  }
  const legs = []
  for (const s of [-1, 1])
    for (const f of [-1, 1]) {
      const leg = b.bone('leg', body),
        shin = b.bone('shin', leg)
      leg.position.set(0.191 * s, 1.26, 0.49 * f)
      shin.position.set(0, -0.592, 0)
      lathe(
        leg,
        coat,
        [
          [-0.67, 0.058],
          [-0.54, 0.083],
          [-0.36, 0.105],
          [-0.18, 0.145, 0.192],
          [0.045, 0.16, 0.22],
          [0.193, 0.08],
        ],
        10,
      )
      lathe(
        shin,
        coat,
        [
          [-0.515, 0.054],
          [-0.451, 0.069],
          [-0.369, 0.044],
          [-0.117, 0.046],
          [0, 0.081],
          [0.05, 0.057],
        ],
        10,
      )
      lathe(
        shin,
        ebony,
        [
          [-0.603, 0.089, 0.104, 0, -0.031],
          [-0.516, 0.067, 0.084, 0, -0.022],
          [-0.48, 0.061],
        ],
        10,
      )
      legs.push({ leg, shin, s, f })
    }
  const root = finish(b, 0.63, 0.04)
  return {
    root,
    update(t) {
      const a = t * 13.7 + seed
      body.position.y = 0.066 * sin(a) + 0.03 * cos(2 * a)
      body.rotation.x = 0.044 * cos(a)
      head.rotation.set(0.118 * sin(a - 0.9), 0.039 * sin(a * 0.48), 0.043 * sin(a * 0.94))
      tail.rotation.set(0.19 * sin(a - 0.32), 0.23 * sin(a * 0.56), 0)
      for (const { leg, shin, s, f } of legs) {
        const p = a + 0.56 * s + (f < 0 ? 0 : 2.35)
        leg.rotation.x = 0.79 * sin(p)
        shin.rotation.x = -f * (0.32 + 0.46 * cos(p))
      }
    },
  }
}

export function cart(enemy = false, withHorses = true) {
  const b = model(),
    { tube, ell, lathe, band } = b,
    o = b.bone('hull'),
    wheels = []
  lathe(
    o,
    wood,
    [
      [0.68, 0.75, 1.13],
      [0.8, 0.763, 1.14],
      [0.81, 0.006, 0.007],
    ],
    28,
  )
  for (const y of [0.759, 1, 1.208]) {
    const pts = Array.from({ length: 29 }, (_, i) => [
      0.785 * cos(((i - 4) * pi) / 20),
      y,
      -1.151 * sin(((i - 4) * pi) / 20),
    ])
    tube(o, bronze, pts, 0.047, 36, 8)
    tube(
      o,
      gold,
      pts.map(([x, y, z]) => [x, y + 0.036, z]),
      0.016,
      36,
      6,
    )
  }
  b.grid(
    o,
    (u, v) => (v < 0.1 || v > 0.88 ? brass : hide),
    36,
    10,
    (u, v) => [0.78 * cos(pi * (1.4 * u - 0.2)), 0.775 + 0.425 * v, -1.142 * sin(pi * (1.4 * u - 0.2))],
  )
  for (let i = -5; i <= 25; i++) {
    const a = (i * pi) / 20,
      x = 0.795 * cos(a),
      z = -1.17 * sin(a)
    ell(o, brass, x, 1.111, z, 0.055, 0.079, 0.063, 0, 8)
    ell(o, gold, x * 1.025, 1.125, z * 1.025, 0.043, 0.049, 0.045, 0, 8)
  }
  for (const s of [-1, 1]) {
    const wheel = b.bone('wheel', o)
    wheel.position.set(0.907 * s, 0.745, 0)
    wheels.push(wheel)
    for (const [r, w, c] of [
      [0.69, 0.078, wood],
      [0.735, 0.026, bronze],
      [0.633, 0.022, gold],
      [0.435, 0.014, bronze],
    ]) {
      tube(
        wheel,
        c,
        Array.from({ length: 41 }, (_, i) => [0, r * sin((i * tau) / 40), r * cos((i * tau) / 40)]),
        w,
        52,
        8,
      )
    }
    for (let j = 0; j < 16; j++) {
      tube(
        wheel,
        brass,
        [
          [0, 0, 0],
          [0, 0.67 * sin((j * tau) / 16), 0.67 * cos((j * tau) / 16)],
        ],
        0.024,
        2,
        7,
      )
      ell(wheel, gold, 0.069 * s, 0.686 * sin((j * tau) / 16), 0.686 * cos((j * tau) / 16), 0.026, 0.031, 0.031, 0, 6)
    }
    ell(wheel, bronze, 0, 0, 0, 0.17, 0.163, 0.163)
    ell(wheel, gold, 0.113 * s, 0, 0, 0.095, 0.109, 0.109)
    if (withHorses)
      tube(
        o,
        wood,
        [
          [s * 0.475, 0.746, -0.764],
          [s * 0.91, 1.121, -2.75],
          [s * 0.91, 1.28, -4.43],
        ],
        0.044,
        12,
        8,
      )
  }
  const root = finish(b, 0.37, 0.48)
  const team = withHorses
    ? [-1, 1].map((s) => {
        const h = horse(enemy, (s === 1 ? 2 : 1) + (enemy ? 5 : 0))
        h.root.position.set(s * 0.465, 0, -3.36)
        root.add(h.root)
        return h
      })
    : []
  return {
    root,
    update(t, distance) {
      for (const wheel of wheels) wheel.rotation.x = -distance / 0.758
      o.position.y = 0.014 * sin(t * 34) + 0.007 * cos(t * 57)
      team.forEach((h) => h.update(t))
    },
  }
}

export function driver() {
  const b = model(),
    { ell, tube, lathe } = b,
    body = b.bone('Sumitra'),
    head = b.bone('turban', body),
    skin = paint(0x9c512c)
  body.position.set(0.058, 0.795, -0.653)
  lathe(
    body,
    white,
    [
      [0, 0.26, 0.17],
      [0.289, 0.194, 0.15, 0, -0.03],
      [0.47, 0.279, 0.179, 0, -0.107],
      [0.542, 0.195, 0.135, 0, -0.12],
      [0.604, 0.078, 0.081, 0, -0.143],
    ],
    24,
  )
  for (let k = 0; k < 12; k++)
    tube(
      body,
      k === 0 || k === 10 ? gold : red,
      [
        [0.19 - k * 0.014, 0.22, 0.095],
        [-0.026 - k * 0.016, 0.399, 0.051],
        [-0.123 - k * 0.014, 0.557, -0.083],
        [-0.157 - k * 0.009, 0.508, -0.21],
      ],
      0.019,
      12,
      6,
    )
  head.position.set(0, 0.642, -0.142)
  ell(head, skin, 0, 0.014, 0.003, 0.129, 0.115, 0.126)
  ell(head, ebony, 0, 0.065, 0.04, 0.142, 0.132, 0.126)
  for (let j = 0; j < 9; j++)
    ell(head, j % 2 ? linen : white, 0, 0.094 + j * 0.014, 0, 0.173 - j * 0.002, 0.061, 0.178, (j - 5) * 0.076, 22)
  for (const s of [-1, 1]) {
    ell(head, skin, s * 0.122, 0.021, -0.012, 0.026, 0.047, 0.033)
    ell(head, gold, s * 0.13, -0.017, -0.015, 0.017, 0.029, 0.015)
    tube(
      body,
      skin,
      [
        [s * 0.22, 0.435, -0.116],
        [s * 0.323, 0.239, -0.29],
        [s * 0.274, 0.397, -0.596],
      ],
      0.056,
      14,
      12,
    )
    ell(body, brass, s * 0.273, 0.354, -0.55, 0.069, 0.069, 0.061)
    ell(body, skin, s * 0.263, 0.406, -0.625, 0.058, 0.047, 0.077)
    for (let j = 0; j < 2; j++)
      tube(
        body,
        hide,
        [
          [s * 0.268, 0.41, -0.63],
          [s * 0.34, 0.47, -1.038],
          [s * (0.57 + 0.16 * j), 0.683, -2.47],
          [s * (0.452 + 0.16 * j), 0.93, -3.73],
        ],
        0.013,
        18,
        5,
      )
  }
  for (let j = 0; j < 6; j++)
    tube(
      head,
      linen,
      [
        [-0.089, 0.131, 0.128],
        [-0.122, 0.08, 0.162],
        [-0.194 + 0.011 * j, 0.063, 0.285],
        [-0.311 + j * 0.012, 0.071 - 0.021 * j, 0.47],
      ],
      0.019,
      10,
      6,
    )
  const root = finish(b)
  return {
    root,
    update(t, rear) {
      body.rotation.set(0.08 + 0.046 * sin(t * 13.7), -0.48 * rear, 0.03 * sin(t * 6))
      head.rotation.y = 0.084 * sin(t * 2.34) - rear * 1.07
    },
  }
}

const iconMaps = {}
function texture(name) {
  if (!iconMaps[name]) {
    const tex = new T.TextureLoader().load('./ring/' + name + '.webp')
    tex.colorSpace = T.SRGBColorSpace
    iconMaps[name] = tex
  }
  return iconMaps[name]
}
export function gild(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.face = { value: texture('captain') }
    shader.uniforms.shield = { value: texture('arms') }
    shader.vertexShader =
      'attribute vec4 surface; varying float kind; varying vec3 rest; varying vec2 st;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      kind=surface.w;
      st=uv;
      rest=position;
    `,
      )
    shader.fragmentShader =
      'uniform sampler2D face,shield; varying float kind; varying vec3 rest; varying vec2 st;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        if (kind>7.75)diffuseColor.rgb*=texture2D(shield,st).rgb;
        else if(kind>6.5) diffuseColor.rgb*=texture2D(face,st).rgb;
        vec2 grain=floor((rest.xy+rest.z*vec2(.72,.43))*vec2(183.,291.));
        float fleck=fract(52.982*fract(dot(grain,vec2(.06711056,.00583715))));
        diffuseColor.rgb*=.797+.22*fleck;
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor=kind==1.? .68:kind>7.75?.22:.048;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=kind==1.?.234+fleck*.15:.59;
      `,
        )
  }
  return material
}
export function rival(armed = true) {
  const actor = warrior({}, true, armed)
  colorGeometry(actor.mesh.geometry)
  actor.mesh.material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.446,
    metalness: 0.29,
  })
  gild(actor.mesh.material)
  actor.mesh.castShadow = actor.mesh.receiveShadow = true
  return actor
}

function bowModel() {
  const b = model(),
    o = b.bone('recurve'),
    { tube, band, ell } = b
  for (const s of [-1, 1]) {
    const path = [
      [0, 0, 0],
      [0, 0.197, 0.014],
      [0, 0.367, -0.006],
      [0, 0.592, -0.118],
      [0, 0.812, -0.197],
      [0, 0.886, -0.164],
    ]
    const limb = path.map(([x, y, z]) => [x, s * y, z])
    tube(o, wood, limb, 0.031, 32, 12, (u) => 1.06 - u * 0.69)
    for (const d of [-1, 1])
      tube(
        o,
        gold,
        limb.map(([x, y, z], i) => [x + d * (0.024 - 0.003 * i), y, z - 0.006]),
        0.0057,
        32,
        6,
      )
    for (let j = 0; j < 10; j++)
      band(o, j % 3 ? brass : gold, (0.128 + j * 0.015) * s, 0.036, 0.039, 0.015, 0.006, 0, 0.013, 14)
    for (let j = 0; j < 7; j++) ell(o, brass, 0, s * (0.758 + j * 0.015), -0.19, 0.024, 0.014, 0.023)
    ell(o, gold, 0, 0.886 * s, -0.164, 0.018, 0.034, 0.018)
  }
  for (let j = -8; j < 9; j++) band(o, j % 3 ? hide : bronze, j * 0.014, 0.031, 0.034, 0.015, 0.003)
  return finish(b, 0.335, 0.48)
}

export function arrowModel() {
  const b = model(),
    o = b.bone('arrow')
  b.lathe(
    o,
    wood,
    [
      [0, 0.007],
      [0.892, 0.008],
    ],
    8,
  )
  b.lathe(
    o,
    steel,
    [
      [0.842, 0.012],
      [0.866, 0.029],
      [0.959, 0.001],
    ],
    6,
  )
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3
    b.grid(o, linen, 1, 1, (u, v) => [u * 0.024 * sin(a), 0.023 + 0.137 * v - 0.021 * u, u * 0.024 * cos(a)])
  }
  return finish(b, 0.4, 0.28)
}
// Separate fitted pieces follow the solved joints, including the bent-elbow draw.
// The scan was bound with both arms hanging down. At an archer's full draw
// the underarm triangles pull across the chest. Keep the scan of the torso,
// then fit articulated sleeves and forearms under the joint-mounted armour.
function fitSleeves(hero) {
  const body = hero.root.getObjectByName('Abhimanyu_GoWBody')
  const geo = body.geometry.clone(),
    idx = geo.index.array
  const { position, skinIndex, skinWeight } = geo.attributes
  const keep = [],
    bones = body.skeleton.bones
  const chest = bones.findIndex((b) => b.name === 'Chest')
  const trim = (i) => {
    const x = Math.abs(position.getX(i)),
      y = position.getY(i)
    return y > 0.6 && x > 0.185 + Math.max(0, 1.121 - y) * 0.276
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      b = idx[i + 1],
      c = idx[i + 2]
    if (!trim(a) && !trim(b) && !trim(c)) keep.push(a, b, c)
  }
  for (let i = 0; i < position.count; i++)
    for (let k = 0; k < 4; k++) {
      if (!skinWeight.getComponent(i, k)) continue
      const name = bones[skinIndex.getComponent(i, k)].name
      if (/Arm|Hand/.test(name)) skinIndex.setComponent(i, k, chest)
    }
  geo.setIndex(keep)
  body.geometry = geo
}
function grasp(scene, side) {
  const b = model(),
    o = b.bone('archer’s glove'),
    { ell, tube, band } = b
  const palm = paint(0xb36b4b),
    skin = paint(0xbf734f)
  const s = side === 'R' ? -1 : 1
  ell(o, palm, s * 0.036, 0.001, -0.012, 0.039, 0.063, 0.043, 0, 16)
  for (let j = 0; j < 4; j++) {
    const y = 0.042 - j * 0.024
    tube(
      o,
      skin,
      [
        [s * 0.054, y - 0.009, -0.016],
        [s * 0.056, y, 0.027],
        [s * 0.029, y, 0.052],
        [-s * 0.021, y, 0.046],
        [-s * 0.039, y, 0.012],
      ],
      0.0135,
      10,
      8,
      (v) => 1 - 0.23 * v,
    )
    ell(o, palm, s * 0.047, y, 0.033, 0.016, 0.016, 0.017)
  }
  tube(
    o,
    palm,
    [
      [s * 0.045, -0.011, -0.042],
      [s * 0.027, 0.043, -0.046],
      [-s * 0.024, 0.055, -0.018],
      [-s * 0.04, 0.041, 0.017],
    ],
    0.016,
    12,
    8,
  )
  band(o, gold, 0.019, 0.061, 0.061, 0.005, 0.001, 0, 0.004)
  const root = finish(b, 0.55, 0.07)
  scene.add(root)
  return root
}

function kit(scene, hero) {
  fitSleeves(hero)
  const fittings = []
  const get = (n) => hero.root.getObjectByName(n)
  for (const side of ['L', 'R']) {
    const wrist = get('Hand' + side),
      elbow = get('ForeArm' + side),
      shoulder = get('UpperArm' + side)
    for (const lower of [true, false]) {
      const b = model(),
        o = b.bone('kavacha'),
        { lathe, band, ell } = b
      const skin = paint(0xab5b38)
      if (lower) {
        ell(o, skin, 0, 0.005, 0, 0.063, 0.064, 0.062, 0, 18)
        lathe(
          o,
          skin,
          [
            [-0.01, 0.051],
            [0.038, 0.065],
            [0.073, 0.066],
            [0.176, 0.051],
            [0.24, 0.043],
            [0.287, 0.04],
          ],
          22,
        )
        lathe(
          o,
          hide,
          [
            [0.028, 0.046],
            [0.049, 0.061],
            [0.083, 0.064],
            [0.195, 0.056],
            [0.249, 0.047],
            [0.264, 0.04],
          ],
          24,
        )
        for (let j = 0; j < 8; j++)
          band(
            o,
            j === 0 || j > 5 ? brass : bronze,
            0.072 + j * 0.021,
            0.069 - j * 0.0016,
            0.069 - j * 0.0016,
            0.019,
            0.004,
          )
        for (let j = 0; j < 12; j++) {
          const a = (tau * j) / 12
          ell(o, gold, 0.061 * sin(a), 0.137, 0.061 * cos(a), 0.009, 0.044, 0.008, 0, 8)
        }
        band(o, gold, 0.223, 0.057, 0.057, 0.007, 0.002)
      } else {
        ell(o, skin, 0, 0.192, 0, 0.077, 0.105, 0.081, 0, 24)
        lathe(
          o,
          skin,
          [
            [0.08, 0.073],
            [0.16, 0.078],
            [0.22, 0.07],
            [0.269, 0.064],
            [0.293, 0.055],
          ],
          22,
        )
        ell(o, paint(0x25162b), 0, 0.015, 0, 0.129, 0.115, 0.122, 0, 22)
        lathe(
          o,
          paint(0x302037),
          [
            [-0.079, 0.042],
            [-0.055, 0.102],
            [0.012, 0.115],
            [0.075, 0.112],
            [0.126, 0.094],
            [0.139, 0.077],
          ],
          24,
        )
        for (const [h, r, c] of [
          [-0.029, 0.113, bronze],
          [0.007, 0.121, brass],
          [0.035, 0.122, gold],
          [0.066, 0.116, bronze],
          [0.101, 0.11, gold],
          [0.134, 0.099, bronze],
        ]) {
          band(o, c, h, r, r, 0.022, 0.005)
        }
        for (let j = 0; j < 16; j++) {
          const a = (tau * j) / 16
          ell(o, gold, 0.118 * sin(a), 0.068, 0.118 * cos(a), 0.009, 0.013, 0.009, 0, 7)
        }
      }
      const armor = finish(b, 0.32, 0.55)
      armor.scale.set(0.92, 1, 0.92)
      scene.add(armor)
      fittings.push([armor, lower ? elbow : shoulder, lower ? wrist : elbow])
    }
  }
  const a = new V(),
    b = new V(),
    dir = new V()
  const cloth = new T.PlaneGeometry(1, 1, 30, 9)
  const colors = []
  for (let j = 0; j <= 9; j++)
    for (let i = 0; i <= 30; i++) {
      const c = new T.Color([1, 8].includes(j) ? 0xf6b341 : j === 0 || j === 9 ? 0x872511 : 0xde510e)
      colors.push(c.r, c.g, c.b)
    }
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mantle = new T.Mesh(
    cloth,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.89 }),
  )
  mantle.frustumCulled = false
  scene.add(mantle)
  const anchor = get('ClavicleR'),
    pos = cloth.attributes.position
  return (t) => {
    for (const [m, start, end] of fittings) {
      start.getWorldPosition(a)
      end.getWorldPosition(b)
      m.position.copy(a)
      m.quaternion.setFromUnitVectors(up, dir.subVectors(b, a).normalize())
    }
    anchor.getWorldPosition(a)
    for (let j = 0; j <= 9; j++)
      for (let i = 0; i <= 30; i++) {
        const v = j / 9,
          u = i / 30,
          fold = 0.032 * sin(21 * v + 9 * u - 5 * t) + 0.024 * cos(14 * u + 6 * v - 7 * t)
        const wind = sin(11 * u - 9 * t)
        pos.setXYZ(
          i + j * 31,
          a.x - 0.12 - 1.12 * u + 0.19 * v + 0.045 * u * wind,
          a.y + 0.023 - 0.25 * v - 0.113 * u + 0.124 * u * wind + fold,
          a.z + 0.055 + 0.99 * u + 0.14 * v + fold,
        )
      }
    pos.needsUpdate = true
    cloth.computeVertexNormals()
  }
}

export async function archer(scene) {
  const holder = new T.Group()
  scene.add(holder)
  const hero = await loadGoWAbhimanyu(holder, { metalNormal: null, clothNormal: null, steelNormal: null })
  for (const socket of [hero.guard, hero.weapon]) socket.children.forEach((c) => (c.visible = false))
  const dress = kit(scene, hero),
    gloveL = grasp(scene, 'L'),
    gloveR = grasp(scene, 'R')
  const bow = bowModel(),
    arrow = arrowModel()
  const cord = new T.Line(
    new T.BufferGeometry().setFromPoints([new V(), new V(), new V()]),
    new T.LineBasicMaterial({ color: 0xffde92 }),
  )
  scene.add(arrow, cord, bow)
  let yaw = 0
  const left = new V(),
    right = new V(),
    tip = new V(),
    direction = new V(),
    nock = new V(),
    release = new V()
  return {
    hero,
    bow,
    arrow,
    release,
    update(g, dt, point, y, turn, m) {
      const t = g.world,
        age = g.shotAge,
        heavy = g.wind === 'heavy' || g.wind === 'burst'
      const dodge = Math.sin(pi * clamp(g.dodgeAge / 0.66)),
        block = Math.sin(pi * clamp(g.blockAge / 0.52))
      const hurt = Math.sin(pi * clamp(g.hurtAge / 0.55)),
        force = heavy ? ease(g.draw, 0, 0.45) : 0
      const pull = 1 - ease(age, 0.017, 0.13) + ease(age, 0.25, 0.495),
        reach = ease(age, 0.008, 0.128) * (1 - ease(age, 0.139, 0.28))
      const kick = Math.exp(-age * 9) * (g.fireType === 'quick' ? 0.58 : 1)
      const x = -0.38 - 0.155 * dodge + turn * 0.88
      const desired = Math.atan2(point.x - x, -point.z)
      const oriented = desired + Math.atan2(sin(m.angle - desired), cos(m.angle - desired)) * m.lock
      const angle = oriented + Math.round((turn * pi - oriented) / tau) * tau
      yaw += Math.atan2(sin(angle - yaw), cos(angle - yaw)) * (1 - Math.exp(-dt * 16))
      hero.root.position.set(x + m.hx * m.lock, y, 0.071 + m.hz * m.lock)
      hero.root.rotation.y = pi - yaw
      const height = -dodge * 0.455 - 0.13 * hurt + 0.024 * sin(t * 13.7)
      const slope = clamp((point.y - y - 1.51 - height) / Math.max(1, Math.hypot(point.x - x, point.z)), -0.45, 0.5)
      const yHand = 1.52 + height + 0.017 * cos(t * 3) - 0.168 * (1 - pull)
      const stance = {
        hip: 0.902 + height * 0.7,
        hipYaw: -0.236 - 0.055 * pull + 0.11 * block,
        chestYaw: -0.274 - 0.211 * pull - 0.104 * force + 0.362 * block - 0.155 * reach,
        bend: 0.103 + dodge * 0.5 - 0.33 * hurt - 0.122 * kick + 0.045 * cos(t * 6),
        tilt: 0.265 * dodge - 0.19 * hurt - 0.105 * block,
        shift: 0.038 * sin(t * 4.8),
        forward: 0.047 * pull,
        look: -0.098,
        grip: [
          -0.138 - 0.174 * reach - 0.096 * block,
          yHand + 0.139 * reach - 0.16 * block,
          0.106 + 0.368 * (1 - pull) - 0.597 * reach - 0.073 * kick - 0.062 * force,
        ],
        gripPole: [-0.84, -0.052 - 0.36 * (1 - pull), -0.97],
        cover: [
          -0.109 + 0.12 * block,
          yHand + 0.68 * slope - 0.122 * block + 0.019 * kick,
          0.82 - 0.18 * (1 - pull) - 0.295 * block,
        ],
        coverPole: [0.85, -0.8, -0.32],
        blink: Math.max(hurt, kick, dodge),
        grit: 0.21 + force * 0.68,
        brow: 0.61,
      }
      blendPose(stance, m.hero, m.lock)
      hero.pose(t, stance)
      dress(t)
      hero.guard.getWorldPosition(left)
      hero.weapon.getWorldPosition(right)
      left.add(new V(-0.017, 0.012, 0.024).applyQuaternion(hero.root.quaternion))
      bow.position.copy(left)
      bow.rotation.set(-slope, pi - yaw, -0.132 - 0.98 * block - 0.3 * dodge, 'YXZ')
      gloveL.quaternion.copy(bow.quaternion)
      const stow = ease(m.lock, 0, 0.85)
      bow.position.lerp(new V(-0.63, 1.23, 0.46), stow)
      bow.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(0.15, -0.62, 1.44)), stow)
      bow.visible = cord.visible = stow < 0.995
      bow.updateMatrixWorld(true)
      gloveL.position.copy(left)
      gloveL.rotateZ(m.lock * (-0.95 * m.spear - 1.24 * m.wheel - 0.44 * m.board))
      gloveR.position.copy(right)
      gloveR.quaternion.copy(hero.root.quaternion)
      gloveR.rotateZ(-0.33 * reach - 1.17 * m.spear - 1.25 * m.wheel - 0.22 * m.board)
      nock.copy(left).add(new V(0, 0, -0.205).applyQuaternion(bow.quaternion))
      nock.lerp(right, (1 - stow) * (age < 0.2 ? 1 - ease(age, 0, 0.04) : ease(age, 0.205, 0.293)))
      nock.lerp(new V(0, 0, -0.205).applyMatrix4(bow.matrixWorld), stow)
      const line = cord.geometry.attributes.position
      for (let i = 0; i < 3; i++) {
        if (i === 1) tip.copy(nock)
        else tip.set(0, 0.886 * (1 - i), -0.164).applyMatrix4(bow.matrixWorld)
        line.setXYZ(i, tip.x, tip.y, tip.z)
      }
      line.needsUpdate = true
      cord.frustumCulled = false
      arrow.visible = age > 0.225 && block < 0.35 && stow < 0.24
      arrow.position.copy(nock)
      direction
        .subVectors(left, nock)
        .add(new V(0, 0.037, 0))
        .normalize()
      arrow.quaternion.setFromUnitVectors(up, direction)
      release.copy(left).addScaledVector(direction, 0.24)
    },
  }
}

// The bow line at the mouth of the formation. Feet stay planted as each file passes.
export function bowman() {
  const b = model(),
    o = b.bone('archer'),
    { tube, lathe, ell } = b,
    arm = b.bone('draw', o)
  lathe(
    o,
    red,
    [
      [0.46, 0.25],
      [1.02, 0.196],
      [1.41, 0.244],
      [1.5, 0.103],
    ],
    12,
  )
  lathe(
    o,
    bronze,
    [
      [0.9, 0.208],
      [1.03, 0.226],
      [1.29, 0.257],
      [1.442, 0.274],
      [1.461, 0.124],
    ],
    14,
  )
  for (let i = 0; i < 6; i++)
    b.band(o, i % 2 ? brass : hide, 1 + i * 0.079, 0.23 + i * 0.01, 0.232 + i * 0.01, 0.039, 0.006, 0, 0, 12)
  for (const s of [-1, 1]) {
    lathe(
      o,
      ebony,
      [
        [0, 0.09, 0.13, s * 0.18],
        [0.15, 0.068, 0.078, s * 0.18],
        [0.419, 0.092, 0.091, s * 0.127],
        [0.72, 0.112, 0.11, s * 0.096],
      ],
      9,
    )
    ell(o, gold, s * 0.217, 1.404, 0, 0.126, 0.081, 0.169, 0, 10)
  }
  ell(o, hide, 0, 1.562, 0, 0.133, 0.163, 0.135)
  lathe(
    o,
    brass,
    [
      [1.587, 0.152],
      [1.73, 0.123],
      [1.806, 0.05],
      [1.84, 0.01],
    ],
    16,
  )
  tube(
    o,
    red,
    [
      [0, 1.81, 0],
      [-0.02, 1.96, -0.14],
      [0.014, 1.895, -0.381],
    ],
    0.054,
    8,
    6,
  )
  tube(
    o,
    hide,
    [
      [0.228, 1.387, 0],
      [0.24, 1.37, 0.34],
      [0.15, 1.458, 0.71],
    ],
    0.061,
    7,
    7,
  )
  tube(
    arm,
    hide,
    [
      [-0.204, 1.39, 0],
      [-0.478, 1.44, -0.12],
      [-0.094, 1.483, 0.14],
    ],
    0.059,
    7,
    7,
  )
  tube(
    o,
    gold,
    [
      [0.15, 0.742, 0.398],
      [0.18, 1.061, 0.631],
      [0.15, 1.45, 0.71],
      [0.114, 1.86, 0.631],
      [0.11, 2.17, 0.36],
    ],
    0.023,
    14,
    6,
  )
  tube(
    o,
    linen,
    [
      [0.15, 0.742, 0.398],
      [-0.094, 1.483, 0.14],
      [0.11, 2.17, 0.36],
    ],
    0.007,
    5,
    4,
  )
  tube(
    o,
    steel,
    [
      [-0.094, 1.483, 0.14],
      [0.206, 1.45, 0.934],
    ],
    0.012,
    3,
    5,
  )
  lathe(
    o,
    wood,
    [
      [0, 0.033, 0.033, 0.534],
      [3.058, 0.023, 0.023, 0.534],
    ],
    8,
  )
  ell(o, gold, 0.534, 3.032, 0, 0.084, 0.113, 0.084)
  b.grid(o, red, 10, 4, (u, v) => [
    0.53 + u * 1.42 - 0.31 * u * sin(v * pi),
    2.99 - v * 0.638 - 0.172 * u,
    0.106 * sin(u * 8),
  ])
  return { root: finish(b), arm }
}
