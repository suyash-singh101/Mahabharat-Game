import * as T from 'three'
import {
  sculpt,
  V,
  paint,
  tint,
  polar,
  PI,
  tau,
  sin,
  cos,
  abs,
  exp,
  max,
  min,
  pow,
  random,
  smooth,
  lerp,
} from '../duel3d/mesh.js'
import { createCelGouacheMaterial, attachInkOutline } from './stylized-shader.js'

// Refined palette sampled strictly from art/abhimanyu.png & art/ring/abhimanyu.png
// (Antique matte bronze-gold instead of bright yellow, deep rich indigo, warm terracotta skin)
const pSkin = paint(0xc6744c, 2)
const pSkinShadow = paint(0x9e5336, 2)
const pIndigo = paint(0x2d244a, 3)
const pIndigoLight = paint(0x3e3363, 3)
const pSaffron = paint(0xe86416, 3)
const pBrass = paint(0xb67b36, 1)
const pGold = paint(0xd99e49, 1)
const pDarkGold = paint(0x714622, 1)
const pBronze = paint(0x965e29, 1)
const pLeather = paint(0x5c3426, 0)
const pLeatherDark = paint(0x3e221b, 0)
const pHair = paint(0x20161f, 4)
const pHairTip = paint(0x2f2027, 4)
const pLinen = paint(0xecd09e, 3)
const pSteel = paint(0x9ea5b8, 5)
const pSteelEdge = paint(0xd4dae8, 5)
const pInk = paint(0x211521, 0)

const down = new V(0, -1, 0)
const up = new V(0, 1, 0)
const front = new V(0, 0, 1)
const bell = (v, w) => exp(-((v / w) ** 2))

/**
 * Generates a curved, flat-tapered calligraphic hair ribbon lock (like stylized anime hair cards)
 * instead of chunky round cylinders!
 */
function hairRibbon(builder, b, color, points, width = 0.036, curlRoll = 0, arch = 0.009) {
  const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
  const steps = 14
  const frame = path.computeFrenetFrames(steps, false)
  let mid
  const nCross = 5
  builder.grid(
    b,
    color,
    nCross,
    steps,
    (u, v, i, j) => {
      if (!i) mid = path.getPointAt(v)
      // Taper sharply to a calligraphic point at the tip, fuller near mid-root
      const taper = pow(max(0.001, sin(0.28 + v * 2.86)), 0.72) * (1 - 0.88 * pow(v, 3.2))
      const w = width * taper
      const s = (u - 0.5) * 2 // -1..1 across ribbon width
      // Rotate ribbon cross-section smoothly around tangent
      const roll = curlRoll + v * 0.45
      const N = frame.normals[j]
      const B = frame.binormals[j]
      const across = N.clone().multiplyScalar(cos(roll)).addScaledVector(B, sin(roll))
      const thickDir = N.clone().multiplyScalar(-sin(roll)).addScaledVector(B, cos(roll))
      // Slightly V-cupped cross-section gives crisp catchlights & volume without looking tubular!
      const ridge = (1 - s * s) * arch * taper
      const p = mid.clone().addScaledVector(across, s * w).addScaledVector(thickDir, ridge)
      const shade = 0.84 + 0.22 * (1 - abs(s)) + 0.1 * v
      return [p.x, p.y, p.z, shade]
    },
    false,
  )
}

function sculptHeadV2(builder, head, eyelids, skin) {
  const { lathe, ell, tube, grid } = builder
  const rng = random(37)

  // Leaner, crisper animated-feature head profile matching art/abhimanyu.png & hero-shots.png
  const rows = [
    [-0.146, 0.011, 0.014, 0, 0.072],
    [-0.136, 0.032, 0.036, 0, 0.058],
    [-0.104, 0.064, 0.062, 0, 0.028],
    [-0.072, 0.079, 0.079, 0, 0.016],
    [-0.038, 0.088, 0.095, 0, 0.004],
    [-0.012, 0.095, 0.104, 0, -0.006],
    [0.012, 0.097, 0.108, 0, -0.01],
    [0.042, 0.099, 0.112, 0, -0.009],
    [0.078, 0.098, 0.106, 0, -0.01],
    [0.112, 0.082, 0.094, 0, -0.011],
    [0.140, 0.044, 0.050, 0, -0.012],
    [0.148, 0.001, 0.001, 0, 0],
  ]

  const shape = (p, a) => {
    const [x, y] = p
    const ca = max(cos(a), 0)
    const frontFace = ca ** 0.72
    // Subtle recessed eye orbits, straight noble nose bridge, soft cheekbone planes, defined chin
    const cheek = 0.009 * bell(abs(x) - 0.050, 0.027) * bell(y + 0.028, 0.024)
    const orbit = -0.010 * bell(abs(x) - 0.037, 0.021) * bell(y + 0.002, 0.014)
    const brow = 0.008 * bell(abs(x) - 0.032, 0.030) * bell(y - 0.025, 0.012)
    const noseBridge = 0.020 * bell(x, 0.011) * bell(y + 0.026, 0.038)
    const noseTip = 0.018 * bell(x, 0.012) * bell(y + 0.048, 0.011)
    const nostrils = 0.009 * bell(abs(x) - 0.013, 0.007) * bell(y + 0.053, 0.007)
    const lips = 0.007 * bell(x, 0.024) * bell(y + 0.082, 0.010)
    const chin = 0.006 * bell(x, 0.020) * bell(y + 0.122, 0.015)

    p[2] += frontFace * (cheek + orbit + brow + noseBridge + noseTip + nostrils + lips + chin) + (frontFace - ca) * 0.048
    // Clean sharp jaw taper toward ears
    p[1] += min(0.048, 0.025 * (1 - cos(a))) * smooth(-y, 0.045, 0.146)
    return p
  }

  // Back of head & jaw transition
  lathe(head, skin, rows, 36, shape, PI * 0.48, PI * 1.04, 3)

  // Front face textured cleanly from hero-shots.webp front panel with improved non-pinching UVs
  lathe(
    head,
    paint(0xffffff, 6),
    rows,
    72,
    (p, a) => {
      const [x, y, z] = shape(p, a)
      // Cylindrical-to-planar blend prevents stretching near cheeks & temples in 3/4 view!
      const dx = lerp(x, sin(a) * 0.089, 0.28) * (1 - 0.06 * smooth(abs(x), 0.065, 0.095))
      return [x, y, z, 1, (1321 + dx * 985) / 1672, 1 - (644 - y * 980) / 941]
    },
    -PI * 0.5,
    PI,
    5,
  )

  // Animated eyelid flaps (sit cleanly in orbital sockets, scale vertically on blink!)
  for (const s of [-1, 1]) {
    grid(eyelids, tint(skin, 0.92), 8, 4, (u, v) => {
      const ex = s * (0.018 + u * 0.037)
      const ey = 0.014 - v * 0.022
      const ez = 0.098 + 0.014 * sin(u * PI) - 0.006 * abs(v - 0.5)
      return [ex, ey, ez, 0.94]
    })
  }

  // Sculpted ears + antique gold circular stud earrings (art/abhimanyu.png)
  for (const s of [-1, 1]) {
    ell(head, skin, 0.096 * s, -0.024, -0.005, 0.019, 0.036, 0.017, -0.18 * s)
    ell(head, pSkinShadow, 0.104 * s, -0.023, 0.004, 0.010, 0.021, 0.010)
    ell(head, pBrass, 0.109 * s, -0.061, 0.002, 0.015, 0.016, 0.012)
    ell(head, pGold, 0.111 * s, -0.059, 0.008, 0.011, 0.011, 0.009)
  }

  // Cohesive sculpted dark hair crown volume (keeps silhouette clean without forehead gaps)
  ell(head, pHair, 0, 0.044, -0.022, 0.118, 0.122, 0.116, 0, 24)
  ell(head, pHair, 0, -0.032, -0.070, 0.096, 0.082, 0.072, 0, 20)

  // LAYER 1: Calligraphic sweeping back & side-crown curls (flat ribbons, not round worms!)
  for (let row = 0; row < 4; row++) {
    const count = 10 + row * 2
    for (let i = 0; i < count; i++) {
      const a = 1.18 + ((tau - 2.36) * (i + 0.25 * (rng() - 0.5))) / (count - 1)
      const y = 0.122 - row * 0.042 + (rng() - 0.5) * 0.024
      const rad = 0.118 - 0.008 * row
      const sweep = 0.34 + 0.24 * rng()
      const sign = a > PI ? -1 : 1
      const pt = (turn, k, h) => polar(a + sign * turn, rad * k, (rad + 0.012) * k, y + h, 0, -0.032)
      hairRibbon(
        builder,
        head,
        tint(row === 0 ? pHairTip : pHair, 0.85 + 0.35 * rng()),
        [
          pt(-0.14, 0.72, 0.018),
          pt(0.06, 1.02, -0.006),
          pt(sweep * 0.75, 1.12, -0.048),
          pt(sweep, 1.24, -0.056),
          pt(sweep + 0.08, 1.38, -0.024 + 0.028 * rng()),
        ],
        0.034 + rng() * 0.016,
        sign * (0.4 + rng() * 0.5),
        0.011,
      )
    }
  }

  // LAYER 2: Iconic wind-tousled upper-left & top silhouette curls (matches art/abhimanyu.png)
  const heroLocks = [
    // Sweeping forehead bangs framing the tilak without blocking it
    [
      [0.035, 0.148, 0.032],
      [-0.018, 0.126, 0.082],
      [-0.068, 0.074, 0.094],
      [-0.112, 0.054, 0.062],
      [-0.155, 0.034, 0.024],
    ],
    [
      [0.012, 0.142, 0.056],
      [0.054, 0.112, 0.088],
      [0.078, 0.074, 0.094],
      [0.062, 0.048, 0.104],
      [0.042, 0.052, 0.098],
    ],
    [
      [-0.008, 0.148, 0.048],
      [-0.052, 0.136, 0.078],
      [-0.118, 0.118, 0.066],
      [-0.168, 0.136, 0.034],
      [-0.194, 0.162, -0.005],
    ],
    // Wind-flicked upper-left amber-catching curls
    [
      [-0.022, 0.155, 0.018],
      [-0.084, 0.162, 0.032],
      [-0.148, 0.142, 0.015],
      [-0.196, 0.168, -0.018],
      [-0.214, 0.196, -0.038],
    ],
    [
      [-0.038, 0.142, -0.012],
      [-0.105, 0.126, 0.008],
      [-0.165, 0.092, -0.015],
      [-0.205, 0.112, -0.046],
    ],
    // Right temple & crown curls
    [
      [0.028, 0.154, 0.012],
      [0.088, 0.152, 0.026],
      [0.144, 0.112, 0.012],
      [0.184, 0.118, -0.024],
      [0.202, 0.138, -0.052],
    ],
    [
      [0.042, 0.140, -0.018],
      [0.110, 0.120, -0.008],
      [0.162, 0.074, -0.028],
      [0.186, 0.084, -0.062],
    ],
    // Sideburn wisps framing the ears/earrings cleanly
    [
      [-0.082, 0.088, 0.062],
      [-0.108, 0.038, 0.052],
      [-0.098, -0.004, 0.046],
      [-0.096, -0.034, 0.042],
    ],
    [
      [0.082, 0.088, 0.062],
      [0.108, 0.038, 0.052],
      [0.098, -0.004, 0.046],
      [0.096, -0.034, 0.042],
    ],
  ]
  heroLocks.forEach((pts, idx) => {
    hairRibbon(builder, head, idx < 5 ? pHairTip : pHair, pts, idx >= 7 ? 0.020 : 0.036, (idx % 2 ? 1 : -1) * 0.35, 0.010)
  })

  // Crown sweeping waves across the top so top-down & 3/4 views look rich and layered
  for (let i = 0; i < 9; i++) {
    const z = 0.075 - i * 0.028
    const y = 0.128 + 0.024 * sin(i * 0.55)
    hairRibbon(
      builder,
      head,
      tint(pHair, 0.92 + rng() * 0.25),
      [
        [0.082, y - 0.026, z],
        [0.015, y + 0.020, z + 0.012],
        [-0.072, y + 0.004, z],
        [-0.132, y - 0.014, z - 0.024],
        [-0.168, y + 0.018 * cos(i * 2.2), z - 0.054],
      ],
      0.038,
      0.25 * sin(i),
      0.012,
    )
  }
}

function buildTorsoAndOutfitV2(builder, pelvis, chest, skin) {
  const { grid, lathe, ell, tube, band, bone } = builder

  // Lean 7-head athletic V-taper torso matching art/ring/abhimanyu.png
  lathe(
    chest,
    pIndigo,
    [
      [-0.075, 0.132, 0.108],
      [0.0, 0.134, 0.106],
      [0.088, 0.140, 0.110],
      [0.190, 0.164, 0.120],
      [0.285, 0.205, 0.134],
      [0.372, 0.222, 0.132],
      [0.428, 0.206, 0.114],
      [0.464, 0.172, 0.088],
      [0.496, 0.078, 0.076],
    ],
    40,
    (p, a, v) => {
      // Subtle cloth tension & diagonal drape creases
      const fold = sin(a * 6 + v * 16) * 0.06 + cos(a * 11 - v * 10) * 0.03
      p[3] = (0.86 + fold) * (0.78 + 0.22 * sin(v * PI))
      return p
    },
  )

  // Sculpted neck with sternocleidomastoid taper
  lathe(
    chest,
    skin,
    [
      [0.428, 0.102, 0.086],
      [0.486, 0.072, 0.068],
      [0.552, 0.062, 0.059],
      [0.635, 0.064, 0.061],
    ],
    26,
  )

  // Deep indigo wrapped collar folds
  for (let j = 0; j < 2; j++) {
    band(chest, j ? pIndigoLight : pIndigo, 0.466 + j * 0.015, 0.110 - j * 0.010, 0.094 - j * 0.007, 0.022)
  }

  // ICONIC FRONT CHESTPLATE YOKE & GOLD HARNESS (from art/abhimanyu.png & turnaround!)
  grid(chest, pBrass, 22, 10, (u, v) => {
    const a = (u - 0.5) * 1.48 // wraps cleanly across upper chest
    const yTop = 0.448 - 0.025 * cos(a * 2)
    const yBot = 0.305 - 0.038 * cos(a * 1.6)
    const y = lerp(yBot, yTop, v)
    const w = 0.195 + 0.034 * v
    const d = 0.138 + 0.008 * sin(v * PI)
    const rib = 0.004 * sin(u * PI * 6)
    return [...polar(a, w + rib, d + rib, y), 0.82 + 0.16 * sin(v * PI) + 0.08 * cos(u * PI * 6)]
  })
  // Gold raised border trim around the chestplate yoke
  for (const edgeV of [0.06, 0.94]) {
    grid(chest, pGold, 22, 2, (u, v) => {
      const a = (u - 0.5) * 1.50
      const vv = edgeV + (v - 0.5) * 0.08
      const y = lerp(0.305 - 0.038 * cos(a * 1.6), 0.448 - 0.025 * cos(a * 2), vv)
      return [...polar(a, 0.199 + 0.034 * vv, 0.143 + 0.008 * sin(vv * PI), y), 1.05]
    })
  }

  // Snug pleated saffron-orange silk sash (left shoulder -> right hip, matching turnaround!)
  for (const side of [-1, 1]) {
    grid(chest, pSaffron, 18, 28, (u, v) => {
      const x = lerp(-0.132, 0.155, v) + (u - 0.5) * 0.105
      const y = 0.065 + v * 0.405 - (u - 0.5) * 0.068
      const curve = max(0.05, 1 - (x / (0.168 + 0.062 * v)) ** 2)
      const fold = sin(16 * u + v * 4) + 0.48 * sin(31 * u - 5 * v)
      return [
        x,
        y,
        side * (0.132 * curve ** 0.44 + 0.024 + 0.024 * sin(PI * v) + 0.006 * fold),
        0.88 + 0.13 * fold,
      ]
    })
    // Leather quiver baldric strap crossing opposite diagonal
    tube(
      chest,
      pLeather,
      [
        [0.112, 0.040, 0.072 * side],
        [0.032, 0.175, 0.122 * side],
        [-0.072, 0.312, 0.146 * side],
        [-0.134, 0.440, 0.106 * side],
      ],
      0.019,
      8,
      12,
      () => 1,
      0.45,
    )
  }

  // Wrapped saffron knot over left shoulder
  for (let i = 0; i < 4; i++) {
    tube(
      chest,
      tint(pSaffron, 0.88 + i * 0.045),
      [
        [0.110 + i * 0.015, 0.442, -0.110],
        [0.126 + i * 0.016, 0.486, -0.056],
        [0.122 + i * 0.016, 0.494, 0.040],
        [0.108 + i * 0.013, 0.452, 0.106],
      ],
      0.021,
    )
  }

  // Quiver with engraved bronze cuff & crisp feathered arrows
  const quiver = bone('Quiver', chest)
  lathe(
    quiver,
    pLeather,
    [
      [0, 0.01],
      [0.01, 0.049],
      [0.435, 0.062],
      [0.478, 0.068],
      [0.479, 0.058],
      [0.458, 0.001],
    ],
    24,
  )
  for (const y of [0.024, 0.345, 0.422, 0.458, 0.478]) {
    band(quiver, y === 0.458 ? pBronze : pGold, y, y < 0.05 ? 0.050 : 0.069, y < 0.05 ? 0.050 : 0.069, 0.011)
  }
  for (let k = 0; k < 6; k++) {
    const a = (k * tau) / 6
    const x = 0.032 * sin(a)
    const z = 0.032 * cos(a)
    const h = 0.69 + 0.03 * cos(k * 4)
    tube(
      quiver,
      pLeatherDark,
      [
        [x, 0.455, z],
        [x * 1.28, h - 0.125, z],
        [x * 1.62, h, z * 1.50],
      ],
      0.0045,
      6,
      5,
    )
    for (const side of [-1, 1]) {
      grid(quiver, pLinen, 3, 9, (u, v) => {
        const w = side * (0.017 + 0.002 * sin(v * 20)) * u
        return [
          x * (1.28 + 0.34 * v) + w,
          h - 0.122 + 0.112 * v + u * 0.017,
          z * (1 + 0.50 * v) + w * sin(a) * 0.55,
          0.90 + 0.12 * sin(v * 26),
        ]
      })
    }
  }

  // Ornate antique leather-and-gold waist belt with front & back lotus medallions
  const r = 0.148
  band(pelvis, pLeather, 0.070, r, 0.118, 0.098)
  for (const y of [0.021, 0.118]) band(pelvis, pBrass, y, r + 0.005, 0.123, 0.016)
  for (let i = 0; i < 16; i++) ell(pelvis, pGold, ...polar((tau * i) / 16, r + 0.002, 0.121, 0.070), 0.011, 0.011)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      ell(
        pelvis,
        [pDarkGold, pGold, pBrass][j],
        0,
        0.070,
        (0.122 + 0.008 * j) * side,
        0.056 - j * 0.01,
        0.056 - j * 0.01,
        0.011,
        0,
        24,
      )
    }
    for (let j = 0; j < 10; j++) {
      const ang = (j * tau) / 10
      ell(pelvis, pGold, 0.024 * sin(ang), 0.070 + 0.024 * cos(ang), 0.148 * side, 0.0045, 0.010, 0.004, -ang)
    }
  }
}

function buildPauldronV2(builder, b, s) {
  const { grid } = builder
  const width = 0.132
  const deep = 0.126
  // 3 sculpted matte antique bronze-gold overlapping tiers with dark undersides & engraved panel grooves
  for (let k = 0; k < 3; k++) {
    const dy = 0.104 - k * 0.048
    const shell = (u, v, extra = 0) => {
      const a = (u - 0.5) * PI * 1.38
      const rad = sin(0.06 + 1.38 * v)
      const x = s * ((width + k * 0.009 + extra) * rad * cos(a) + k * 0.008)
      const y = dy - 0.075 * (1 - cos(1.48 * v)) - 0.048 * cos(a) * v + extra
      const z = (deep + 0.009 * k + extra) * sin(a) * rad
      const groove = abs(((u * 4) % 1) - 0.5) > 0.44 ? 0.78 : 1.0
      return [x, y, z, (0.78 + 0.22 * sin(PI * v)) * groove]
    }
    grid(b, pBrass, 28, 10, (u, v) => shell(u, v))
    grid(b, pGold, 28, 3, (u, v) => shell(u, 0.89 + v * 0.11, 0.0025))
    // Recessed dark bronze plate thickness lip underneath each tier
    grid(b, pDarkGold, 28, 2, (u, v) => {
      const p = shell(u, 1)
      p[1] -= 0.013 * v
      p[0] *= 1 - 0.03 * v
      return p
    })
  }
}

function buildSkirtPanelV2(builder, b, k) {
  const { grid } = builder
  const n = 7
  const center = (k * tau) / n
  const arc = tau / n
  // Wider overlap (1.28x arc) + pointed central front apron matching art/abhimanyu-turnaround.png!
  const isFront = k === 0
  const point = (u, v) => {
    const a = center + (u - 0.5) * arc * (isFront ? 1.18 : 1.28)
    const f = sin(u * PI)
    const r = 0.150 + v * 0.132
    const drop = isFront ? 0.375 : 0.345
    const peak = isFront ? 0.065 * (1 - abs(2 * u - 1)) : 0.030 * (1 - abs(2 * u - 1))
    const pleat = 0.007 * cos(3 * PI * u + 0.4 * k) * v
    return [
      ...polar(a, r + pleat, 0.122 + v * (0.090 + pleat), 0.028 - v * (drop + peak)),
      0.74 + 0.24 * f + pleat * 14,
    ]
  }
  grid(b, tint(pIndigo, isFront ? 1.06 : 0.90 + 0.09 * cos(k * 1.28)), 14, 10, point)
  // Crisp antique gold border piping along bottom & vertical split hems
  for (let j = 0; j < 3; j++) {
    grid(b, pBrass, 12, 2, (u, v) => {
      const p = j === 0 ? point(u, 0.94 + 0.06 * v) : point(j === 1 ? 0.055 * v : 1 - 0.055 * v, u)
      p[0] *= 1.012
      p[2] *= 1.016
      p[3] = 0.92 + 0.15 * v
      return p
    })
  }
}

function buildTalwarV2(builder, b) {
  const { tube, ell, lathe, band, grid } = builder
  // Wrapped dark-maroon leather grip with bronze cord rings
  band(b, pLeatherDark, 0, 0.019, 0.022, 0.21)
  for (let j = 0; j < 8; j++) band(b, pBronze, -0.082 + 0.023 * j, 0.021, 0.023, 0.008)
  // Circular antique gold lotus disc pommel (matching art/ring/arms.png)
  ell(b, pBrass, 0, -0.128, 0, 0.044, 0.044, 0.022, 0, 18)
  ell(b, pGold, 0, -0.128, 0, 0.032, 0.032, 0.026, 0, 16)
  // Crossguard & sweeping engraved knuckle-bow
  ell(b, pGold, 0, 0.105, 0, 0.088, 0.024, 0.024)
  tube(
    b,
    pBrass,
    [
      [0.015, -0.125, 0],
      [0.082, -0.072, 0],
      [0.086, 0.078, 0],
      [0.015, 0.128, 0],
      [-0.098, 0.132, 0],
    ],
    0.011,
  )
  // Engraved gold lotus ricasso collar at base of blade
  lathe(
    b,
    pBrass,
    [
      [0.105, 0.052, 0.022],
      [0.165, 0.046, 0.017],
      [0.228, 0.040, 0.012],
    ],
    10,
  )
  // Iconic gracefully curved Indian talwar blade with fuller & keen edge bevel
  for (const side of [-1, 1]) {
    grid(b, (u, v) => (u < 0.22 ? pSteelEdge : pSteel), 6, 30, (u, v) => {
      const w = 0.048 * (1 - 0.16 * v - 0.84 * pow(v, 9))
      // Sweeping talwar belly curve matching art/ring/arms.png
      const curveX = 0.058 * sin(3.15 * v) - 0.135 * pow(v, 2.8)
      const thick = (0.002 + 0.010 * sin(PI * pow(u, 0.85))) * (1 - 0.88 * v)
      const bevelShade = u < 0.22 ? 1.28 : 0.78 + 0.22 * sin(PI * u)
      return [curveX + w * (2 * u - 1), 0.12 + v * 0.93, side * thick, bevelShade]
    })
  }
}

function buildLotusShieldV2(builder, b) {
  const { grid, ell, tube } = builder
  const r = 0.268
  const z = (t) => 0.064 + 0.082 * (1 - t * t)
  // Direct painted Lotus Shield face UV-mapped from public/ring/arms.webp
  grid(
    b,
    paint(0xffffff, 8),
    64,
    16,
    (u, v) => {
      const a = tau * u
      const rad = r * v
      return [sin(a) * rad, cos(a) * rad, z(v), 1, (938 + sin(a) * v * 277) / 1254, 1 - (838 - cos(a) * v * 277) / 1254]
    },
    true,
  )
  grid(
    b,
    pLeatherDark,
    48,
    9,
    (u, v) => [r * sin(u * tau) * v, r * cos(u * tau) * v, z(v) - 0.022, 0.68 + 0.18 * cos(tau * 12 * u)],
    true,
  )
  grid(
    b,
    pBrass,
    56,
    6,
    (u, v) => {
      const rad = r + 0.013 * cos(tau * v)
      return [rad * sin(tau * u), rad * cos(tau * u), 0.054 + 0.016 * sin(tau * v)]
    },
    true,
  )
  for (let i = 0; i < 20; i++) {
    ell(b, pGold, r * 0.94 * sin((i * tau) / 20), r * 0.94 * cos((i * tau) / 20), z(0.94), 0.0075, 0.0075)
  }
  tube(
    b,
    pLeather,
    [
      [0, -0.11, 0.106],
      [0, -0.075, 0],
      [0, 0.075, 0],
      [0, 0.11, 0.106],
    ],
    0.016,
  )
}

function limbChainV2(builder, leg, s, skin) {
  const { lathe, grid, band, tube, ell, bone } = builder
  const label = (s < 0 ? 'Right ' : 'Left ') + (leg ? 'leg' : 'arm')
  const upper = bone(label)
  const lower = bone(label + ' lower')
  const end = bone(label + (leg ? ' foot' : ' fist'))
  const skinJoint = bone(label + ' skin')
  const a = leg ? 0.448 : 0.312
  const b = leg ? 0.442 : 0.332
  let plate

  if (leg) {
    // Pleated baggy indigo dhoti trousers tapering sharply into shin wraps (art/ring/abhimanyu.png)
    lathe(
      [upper, skinJoint],
      pIndigo,
      [
        [-0.545, 0.062, 0.065],
        [-0.495, 0.074, 0.078],
        [-0.455, 0.094, 0.095],
        [-0.405, 0.112, 0.118],
        [-0.335, 0.122, 0.125],
        [-0.250, 0.114, 0.116],
        [-0.140, 0.112, 0.114],
        [0, 0.104, 0.102],
        [0.056, 0.078, 0.070],
      ],
      28,
      (p, A, v) => {
        const pleat = cos(32 * v + 3.2 * sin(A + 0.35) + 2.2 * cos(A * 4 + v * 5))
        const drape = sin(7 * A + v * 6)
        const scale = 1 + 0.062 * pleat + 0.048 * drape
        p[0] *= scale
        p[2] *= scale
        p[3] = 0.85 + 0.11 * pleat + 0.09 * drape
        p[6] = smooth(-p[1], 0.34, 0.50)
        return p
      },
      0,
      tau,
      4,
    )
    // Dark leather shin wrap underneath greaves
    lathe(
      lower,
      pLeather,
      [
        [-0.472, 0.049, 0.048],
        [-0.388, 0.045, 0.054],
        [-0.285, 0.052, 0.061],
        [-0.135, 0.080, 0.088],
        [-0.045, 0.072, 0.072],
      ],
      20,
    )
    for (let i = 0; i < 9; i++) {
      const y = -0.436 + 0.041 * i
      const r = 0.049 + 0.032 * smooth(y, -0.36, -0.11)
      band(lower, i % 2 ? tint(pLeather, 1.15) : pLeatherDark, y, r, r + 0.009, 0.028, 0.004)
    }
    // SCULPTED SCALLOPED ANTIQUE GOLD GREAVES with leaf-pointed knee crest (art/ring/abhimanyu.png!)
    const greave = (u, v) => {
      const A = (u - 0.5) * 3.75
      const centerCrest = pow(max(0, cos(A * 0.72)), 2.2)
      const r = 0.056 + 0.028 * v + 0.009 * sin(PI * v) + 0.008 * centerCrest
      const topY = -0.392 + v * (0.285 + 0.082 * centerCrest)
      return [...polar(A, r, r + 0.016, topY), 0.84 + 0.16 * centerCrest]
    }
    grid(lower, pBrass, 18, 12, greave)
    for (const edge of [0, 0.90]) {
      grid(lower, pGold, 18, 3, (u, v) => {
        const p = greave(u, v * 0.095 + edge)
        p[0] *= 1.032
        p[2] *= 1.040
        return p
      })
    }
    tube(
      lower,
      pGold,
      [
        [0, -0.395, 0.074],
        [0, -0.230, 0.101],
        [0, -0.042, 0.108],
      ],
      0.0055,
    )
    // Tapered wrapped leather combat boots (cleaner silhouette than blocky cylinders!)
    lathe(
      end,
      pLeatherDark,
      [
        [-0.094, 0.046, 0.118, 0, 0.054],
        [-0.068, 0.056, 0.136, 0, 0.066],
        [-0.042, 0.053, 0.130, 0, 0.062],
        [-0.015, 0.050, 0.092, 0, 0.028],
        [0.026, 0.049, 0.056],
        [0.086, 0.046, 0.049],
      ],
      24,
    )
    band(end, pInk, -0.090, 0.054, 0.136, 0.020, 0.005, 0, 0.066)
    for (let i = 0; i < 4; i++) {
      const z = 0.054 + i * 0.029
      tube(
        end,
        pLeather,
        [
          [-0.048, -0.058, z],
          [0, 0.008 - i * 0.013, z + 0.008],
          [0.048, -0.058, z + 0.017],
        ],
        0.0085,
        6,
        9,
      )
    }
  } else {
    // Lean muscular archer arms (deltoid -> bicep/tricep -> tapered forearm/wrist)
    lathe(
      [upper, skinJoint],
      skin,
      [
        [-0.612, 0.033, 0.037],
        [-0.542, 0.042, 0.044],
        [-0.422, 0.061, 0.069],
        [-0.370, 0.062, 0.066],
        [-0.332, 0.050, 0.051],
        [-0.308, 0.049, 0.048],
        [-0.278, 0.052, 0.053],
        [-0.220, 0.067, 0.075],
        [-0.155, 0.077, 0.074],
        [-0.082, 0.080, 0.089],
        [0, 0.088, 0.084],
        [0.062, 0.036, 0.036],
      ],
      24,
      (p, A, v) => {
        const muscle = 1 + 0.052 * sin(3 * A + v * 8)
        p[0] *= muscle
        p[2] *= muscle
        p[3] = 0.96 + 0.05 * sin(4 * A + v * 7)
        p[6] = smooth(-p[1], 0.235, 0.388)
        return p
      },
      0,
      tau,
      2,
    )
    // Short indigo tunic sleeve with subtle hem band
    lathe(
      upper,
      pIndigo,
      [
        [-0.158, 0.078],
        [-0.144, 0.087],
        [-0.080, 0.095],
        [0, 0.095],
        [0.066, 0.066],
      ],
      24,
    )
    band(upper, pIndigoLight, -0.147, 0.088, 0.090, 0.022)

    // Sculpted antique gold forearm bracers
    lathe(
      lower,
      pBrass,
      [
        [-0.276, 0.043, 0.046],
        [-0.236, 0.049, 0.051],
        [-0.135, 0.063, 0.069],
        [-0.106, 0.070, 0.074],
      ],
      18,
    )
    for (let i = 0; i < 4; i++) {
      const r = [0.049, 0.052, 0.067, 0.072][i]
      band(lower, i === 1 ? pBronze : pGold, [-0.271, -0.246, -0.136, -0.110][i], r, r + 0.005, 0.014)
    }

    // Cleaner sculpted gripping hand: palm block + curved finger knuckle block + thumb wrap
    ell(end, skin, 0, 0.002, -0.014, 0.044, 0.058, 0.036)
    for (let j = 0; j < 4; j++) {
      const y = (j - 1.5) * 0.026
      tube(
        end,
        tint(skin, 0.98 - j * 0.025),
        [
          [0.010 * s, y, -0.018],
          [0.038 * s, y, 0.008],
          [0.022 * s, y, 0.034],
          [-0.006 * s, y, 0.026],
        ],
        0.0135,
        7,
        8,
        () => 1,
        0.85,
      )
    }
    tube(
      end,
      skin,
      [
        [-0.026 * s, 0.036, -0.010],
        [-0.038 * s, 0.032, 0.022],
        [-0.008 * s, 0.018, 0.036],
      ],
      0.015,
      7,
      7,
    )

    plate = bone(label + ' shoulder')
    buildPauldronV2(builder, plate, s)
  }

  function reach(start, target, pole) {
    const axis = target.clone().sub(start)
    const d = T.MathUtils.clamp(axis.length(), 0.044, a + b - 0.0001)
    axis.normalize()
    const extend = (a * a - b * b + d * d) / (2 * d)
    const hinge = start.clone().addScaledVector(axis, extend)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    hinge.addScaledVector(pole, Math.sqrt(max(0, a * a - extend * extend)))
    const finish = start.clone().addScaledVector(axis, d)
    upper.position.copy(start)
    upper.quaternion.setFromUnitVectors(down, hinge.clone().sub(start).normalize())
    lower.position.copy(hinge)
    lower.quaternion.setFromUnitVectors(down, finish.clone().sub(hinge).normalize())
    skinJoint.quaternion.copy(lower.quaternion)
    skinJoint.position.copy(down).multiplyScalar(-a).applyQuaternion(lower.quaternion).add(hinge)
    end.position.copy(finish)
    if (leg) end.rotation.set(0, s * 0.22, 0)
    if (plate) {
      plate.position.copy(start)
      plate.quaternion.identity().slerp(upper.quaternion, 0.48)
    }
  }
  return { reach, end, upper, lower, plate }
}

/**
 * Contender 1: Pure Procedural Three.js Overhaul (Code-Only, Zero External Meshes)
 */
export function buildAbhimanyuProceduralV2(U, options = {}) {
  const builder = sculpt()
  const { bone, root } = builder
  const pelvis = bone('Hips')
  const chest = bone('Spine', pelvis)
  const head = bone('Head', chest)
  const eyelids = bone('Eyelids', head)

  sculptHeadV2(builder, head, eyelids, pSkin)
  buildTorsoAndOutfitV2(builder, pelvis, chest, pSkin)

  const panels = Array.from({ length: 7 }, (_, k) => {
    const b = bone('Skirt ' + k, pelvis)
    buildSkirtPanelV2(builder, b, k)
    return b
  })

  const legs = [-1, 1].map((s) => limbChainV2(builder, true, s, pSkin))
  const arms = [-1, 1].map((s) => limbChainV2(builder, false, s, pSkin))
  const weapon = arms[0].end
  const guard = arms[1].end
  buildTalwarV2(builder, weapon)
  buildLotusShieldV2(builder, guard)

  const mat = createCelGouacheMaterial(U, {
    useVertexSurface: true,
    skinned: true,
    faceSmoothWeight: 0, // portrait branch handles face radial smoothing cleanly in local space
  })
  const mesh = builder.finish(mat)
  mesh.name = 'Abhimanyu_ProceduralV2'
  mesh.layers.enable(1)

  // Subtle dark-umber painted silhouette ink outline!
  const outline = attachInkOutline(mesh, { thickness: options.outlineThickness ?? 0.0029 })

  const quiver = root.getObjectByName('Quiver')
  if (quiver) {
    quiver.position.set(0.022, 0.056, -0.178)
    quiver.rotation.z = 0.46
  }
  head.position.set(0, 0.654, 0.015)

  function pose(t, P = {}) {
    const {
      hip = 0.916,
      yaw = 0.34,
      hipYaw = null,
      chestYaw = null,
      bend = 0.08,
      tilt = 0,
      clavicleLift = 0,
      shift = 0,
      forward = 0,
      look = 0,
      feet = [
        [-0.232, 0.104, -0.218],
        [0.228, 0.104, 0.232],
      ],
      sole = [0, 0],
      grip = [-0.388, 1.032, 0.346],
      facing = [-0.22, 0.82, 0.65],
      cover = [0.296, 1.24, 0.486],
      normal = [0.36, 0.04, 1],
      swing = 0,
      hit = 0,
      blink = 0,
    } = P

    mat.uniforms.heat.value = hit
    const breath = 0.0085 * sin(t * 2.85)
    const pYaw = hipYaw !== null ? hipYaw : yaw * 0.52
    const cYaw = chestYaw !== null ? chestYaw : yaw * 0.48

    pelvis.position.set(shift, hip, forward)
    pelvis.rotation.set(0, pYaw, 0)
    chest.position.set(0, 0.074 + breath, 0)
    chest.rotation.set(bend + breath, cYaw, tilt, 'YXZ')
    head.rotation.set(-bend * 0.62 - 0.03, look - (pYaw + cYaw) * 0.92, tilt * -0.58, 'YXZ')

    // Subtle animated blink by scaling eyelid bone vertically
    eyelids.position.set(0, 0.014, 0)
    eyelids.scale.set(1, 0.04 + blink * 0.96, 1)

    const upperQ = pelvis.quaternion.clone().multiply(chest.quaternion)
    const rib = chest.position.clone().applyQuaternion(pelvis.quaternion).add(pelvis.position)

    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1
      const h = new V(s * 0.098, 0, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      legs[i].reach(h, new V(...feet[i]), new V(s * 0.55, 0, 1))
      legs[i].end.rotation.x = sole[i]
      // Right clavicle lifts on high windup coil!
      const shoulderLift = i === 0 ? clavicleLift : clavicleLift * 0.25
      const a = new V(s * 0.218, 0.398 + shoulderLift, 0).applyQuaternion(upperQ).add(rib)
      arms[i].reach(a, new V(...(i ? cover : grip)), new V(s * 0.84, -1, -0.52))
    }

    weapon.quaternion.setFromUnitVectors(up, new V(...facing).normalize())
    weapon.rotateY(swing)
    guard.quaternion.setFromUnitVectors(front, new V(...normal).normalize())

    panels.forEach((b, i) => {
      const a = (tau * i) / panels.length
      const side = sin(a) > 0 ? 1 : 0
      const thigh = down
        .clone()
        .applyQuaternion(legs[side].upper.quaternion)
        .applyQuaternion(pelvis.quaternion.clone().invert())
      const swingAmt = max(0, thigh.x * sin(a) + thigh.z * cos(a))
      b.rotation.set(-swingAmt * cos(a) * 0.78 - 0.032 * sin(4.2 * t + i), 0, swingAmt * sin(a) * 0.56)
    })

    // Subtle quiver recoil jiggle when moving/striking
    if (quiver) {
      quiver.rotation.z = 0.46 + 0.025 * sin(t * 7.2) * (abs(tilt) + abs(cYaw) * 0.3)
    }

    root.updateMatrixWorld(true)
  }

  pose(0)
  return {
    id: 'procedural',
    label: 'Procedural v2 (Code-Only)',
    mesh,
    outline,
    mat,
    root,
    head,
    chest,
    weapon,
    guard,
    legs,
    size: 1,
    pose,
    setOutlineVisible(v) {
      if (outline) outline.visible = v
    },
  }
}
