import {
  paint,
  tint,
  brass,
  bronze,
  gold,
  ink,
  hair,
  red,
  darkGold,
  indigo,
  orange,
  steel,
  leather,
  linen,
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
} from './mesh.js'
const scaleMetal = paint(0x493b4a, 5.5)
export function outfit(builder, pelvis, chest, enemy, cloth, skin) {
  const { grid, lathe, ell, tube, band, bone } = builder
  const w = enemy ? 1.15 : 1
  // Fitted tunic under the chest plates, extending into the hip belt.
  lathe(
    chest,
    enemy ? ink : cloth,
    [
      [-0.09, 0.147 * w, 0.121],
      [0, 0.146 * w, 0.116],
      [0.086, 0.149 * w, 0.119],
      [0.195, 0.168 * w, 0.125],
      [0.279, 0.207 * w, 0.14],
      [0.367, 0.225 * w, 0.139],
      [0.422, 0.214 * w, 0.122],
      [0.461, 0.182 * w, 0.091],
      [0.493, 0.08, 0.082],
    ],
    40,
    (p, a, v) => {
      p[3] = (0.88 + 0.11 * sin(a * 7 + v * 20)) * (0.75 + 0.26 * sin(v * PI))
      const beltOcc = 1 - 0.32 * exp(-(((p[1] - 0.065) / 0.075) ** 2))
      const collarOcc = 1 - 0.22 * smooth(p[1], 0.41, 0.485)
      const armPitOcc = 1 - 0.2 * exp(-(((p[1] - 0.34) / 0.08) ** 2)) * abs(sin(a)) ** 2
      p[7] = beltOcc * collarOcc * armPitOcc
      return p
    },
  )
  lathe(
    chest,
    skin,
    [
      [0.424, 0.11, 0.091],
      [0.484, 0.078, 0.072],
      [0.55, 0.068, 0.063],
      [0.632, 0.069, 0.065],
    ],
    26,
    (p, a, v) => {
      const collar = 0.72 + 0.28 * smooth(p[1], 0.46, 0.54)
      const jaw = 1 - 0.18 * smooth(p[1], 0.57, 0.635) * max(0, cos(a))
      p[7] = collar * jaw
      return p
    },
  )
  for (let j = 0; j < 3; j++)
    band(
      chest,
      enemy ? (j === 0 ? brass : ink) : tint(indigo, 1 + 0.16 * j),
      0.461 + j * 0.014,
      0.119 - j * 0.012,
      0.099 - j * 0.007,
      0.026,
    )
  if (enemy) {
    // Overlapping scale mail. Each scallop is a curved plate.
    for (let j = 0; j < 9; j++) {
      const y = 0.433 - j * 0.043,
        w = 0.169 + 0.092 * smooth(y, 0.06, 0.36),
        d = 0.12 + 0.028 * smooth(y, 0.06, 0.32),
        m = Math.round(w * 88)
      for (let k = 0; k < m; k++) {
        const a0 = (tau * (k + (j % 2) * 0.5)) / m
        grid(chest, tint(scaleMetal, 1 + 0.12 * cos(k * 6 + j * 8)), 7, 4, (u, v) => {
          const a = a0 + ((u - 0.5) * tau) / m
          const l = (0.023 * sin(PI * u) + 0.045) * (1 - v)
          return [
            ...polar(a, w + 0.006 - l * 0.03, d + 0.006 + l * 0.06, y - l),
            0.63 + 0.42 * sin(PI * v) + 0.13 * sin(u * PI),
            u,
            v,
            0,
            0.62 + 0.38 * smooth(v, 0.0, 0.55),
          ]
        })
      }
    }
    // Surya medallion
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12
      grid(chest, brass, 4, 8, (u, v) => {
        const r = 0.081 + v * 0.083,
          th = a + (u - 0.5) * 0.255 * pow(1 - v, 0.7) + sin(v * PI * 2) * 0.037
        return [
          sin(th) * r,
          0.267 + cos(th) * r,
          0.164 - 0.021 * v + 0.01 * sin(u * PI),
          0.76 + 0.28 * sin(u * PI),
        ]
      })
    }
    ell(chest, bronze, 0, 0.267, 0.154, 0.095, 0.095, 0.025, 0, 30)
    ell(chest, gold, 0, 0.267, 0.166, 0.085, 0.085, 0.025, 0, 30)
    ell(chest, brass, 0, 0.267, 0.181, 0.075, 0.075, 0.029, 0, 26)
  } else {
    // Wraps pass from Abhimanyu's left shoulder to the opposite hip.
    for (const side of [-1, 1]) {
      grid(chest, orange, 16, 28, (u, v) => {
        const x = lerp(-0.136, 0.16, v) + (u - 0.5) * 0.104
        const y = 0.07 + v * 0.404 - (u - 0.5) * 0.072
        const curve = max(0.05, 1 - (x / (0.173 + 0.065 * v)) ** 2)
        const fold = sin(14 * u + v * 4) + 0.51 * sin(29 * u - 6 * v)
        return [
          x,
          y,
          side * (0.134 * curve ** 0.43 + 0.024 + 0.028 * sin(PI * v) + 0.007 * fold),
          0.9 + 0.12 * fold,
        ]
      })
      tube(
        chest,
        leather,
        [
          [0.117, 0.041, 0.074 * side],
          [0.034, 0.179, 0.121 * side],
          [-0.073, 0.314, 0.145 * side],
          [-0.135, 0.443, 0.105 * side],
        ],
        0.024,
        10,
        12,
        () => 1,
        0.51,
      )
    }
    for (let i = 0; i < 4; i++)
      tube(
        chest,
        tint(orange, 0.89 + i * 0.045),
        [
          [0.113 + i * 0.016, 0.44, -0.114],
          [0.128 + i * 0.018, 0.487, -0.059],
          [0.123 + i * 0.018, 0.495, 0.042],
          [0.111 + i * 0.014, 0.455, 0.11],
        ],
        0.023,
      )
    // Quiver, arrow shafts, feather vanes and binding.
    const quiver = bone('Quiver', chest)
    lathe(
      quiver,
      leather,
      [
        [0, 0.01],
        [0.01, 0.052],
        [0.438, 0.065],
        [0.48, 0.07],
        [0.481, 0.061],
        [0.46, 0.001],
      ],
      24,
    )
    for (const y of [0.023, 0.34, 0.421, 0.46, 0.48])
      band(quiver, y === 0.46 ? bronze : gold, y, y < 0.05 ? 0.052 : 0.071, y < 0.05 ? 0.052 : 0.071, 0.012)
    for (let k = 0; k < 6; k++) {
      let a = (k * tau) / 6,
        x = 0.036 * sin(a),
        z = 0.036 * cos(a),
        h = 0.695 + 0.031 * cos(k * 4)
      tube(
        quiver,
        leather,
        [
          [x, 0.459, z],
          [x * 1.33, h - 0.126, z],
          [x * 1.68, h, z * 1.56],
        ],
        0.005,
        6,
        5,
      )
      for (const side of [-1, 1])
        grid(quiver, linen, 3, 9, (u, v) => {
          const w = side * (0.018 + 0.002 * sin(v * 20)) * u
          return [
            x * (1.33 + 0.35 * v) + w,
            h - 0.124 + 0.112 * v + u * 0.018,
            z * (1 + 0.56 * v) + w * sin(a) * 0.55,
            0.89 + 0.14 * sin(v * 26),
          ]
        })
    }
  }
  // Belt, gold trims, flower studs, matching buckle on the reverse.
  const r = 0.159 * w
  band(pelvis, enemy ? red : leather, 0.071, r, 0.128, 0.103)
  for (const y of [0.019, 0.122]) band(pelvis, brass, y, r + 0.005, 0.132, 0.018)
  for (let i = 0; i < 16; i++) ell(pelvis, gold, ...polar((tau * i) / 16, r, 0.129, 0.071), 0.012, 0.012)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      ell(
        pelvis,
        [bronze, gold, brass][j],
        0,
        0.07,
        (0.132 + 0.009 * j) * side,
        0.059 - j * 0.01,
        0.059 - j * 0.01,
        0.012,
        0,
        22,
      )
    for (let j = 0; j < 9; j++)
      ell(
        pelvis,
        gold,
        0.027 * sin(0.698 * j),
        0.071 + 0.027 * cos(0.698 * j),
        0.159 * side,
        0.005,
        0.011,
        0.004,
        -0.698 * j,
      )
  }
}
export function skirt(builder, b, k, enemy, cloth) {
  // Separate panels can swing out over each advancing thigh.
  const { grid, ell } = builder
  const n = enemy ? 9 : 7
  const center = (k * tau) / n,
    arc = tau / n
  const point = (u, v) => {
    const a = center + (u - 0.5) * arc * 1.07
    const f = sin(u * PI),
      r = (enemy ? 0.182 : 0.159) + v * (enemy ? 0.123 : 0.136)
    const h = enemy ? (k === 0 ? 0.417 : 0.355) : 0.335
    const wave = 0.005 * cos(4 * PI * u + 0.25 * k) * v
    return [
      ...polar(a, r + wave, 0.131 + v * (0.089 + wave), 0.025 - v * (h + 0.043 * (1 - abs(2 * u - 1)))),
      0.74 + 0.25 * f + wave * 15,
      u,
      v,
      0,
      0.66 + 0.34 * smooth(v, 0.0, 0.32),
    ]
  }
  grid(b, k === 0 && enemy ? tint(red, 1.32) : tint(cloth, 0.91 + 0.1 * cos(k * 1.28)), 14, 9, point)
  for (let j = 0; j < 3; j++) {
    if (!enemy && j === 1) continue
    grid(b, brass, 12, 2, (u, v) => {
      const p = j === 0 ? point(u, 0.944 + 0.056 * v) : point(j === 1 ? 0.056 * v : 1 - 0.056 * v, u)
      p[0] *= 1.012
      p[2] *= 1.016
      p[3] = 0.85 + 0.24 * v
      return p
    })
  }
  if (enemy && k === 0)
    for (let j = 1; j < 6; j++) {
      const [x, y, z] = point(0.877, j * 0.149)
      ell(b, gold, x, y, z, 0.006, 0.006)
    }
}
export function shoulder(builder, b, enemy, s) {
  const { lathe, ell, tube, grid } = builder
  const width = enemy ? 0.168 : 0.134,
    deep = enemy ? 0.174 : 0.127
  for (let k = 0; k < (enemy ? 2 : 3); k++) {
    const dy = (enemy ? 0.129 : 0.102) - k * (enemy ? 0.067 : 0.049)
    const shell = (u, v, extra = 0) => {
      const a = (u - 0.5) * PI * 1.36,
        rad = sin(0.064 + 1.38 * v)
      const x = s * ((width + k * 0.008 + extra) * rad * cos(a) + k * 0.009)
      const y = dy - (enemy ? 0.104 : 0.077) * (1 - cos(1.48 * v)) - 0.051 * cos(a) * v + extra
      const z = (deep + 0.009 * k + extra) * sin(a) * rad
      const occ = k > 0 ? 0.56 + 0.44 * smooth(v, 0.05, 0.52) : 0.86 + 0.14 * smooth(v, 0.0, 0.35)
      return [x, y, z, 0.79 + 0.22 * sin(PI * v) + 0.06 * cos(18 * a), u, v, 0, occ]
    }
    grid(b, enemy ? bronze : brass, 28, 10, (u, v) => shell(u, v))
    grid(b, gold, 28, 3, (u, v) => shell(u, 0.903 + v * 0.097, 0.002))
    grid(b, darkGold, 28, 2, (u, v) => {
      const p = shell(u, 1)
      p[1] -= 0.012 * v
      p[0] *= 1 - 0.026 * v
      p[7] = 0.58
      return p
    })
    for (const a of [0.012, 0.24, 0.5, 0.76, 0.988])
      grid(b, k ? bronze : gold, 2, 9, (u, v) => shell(a + 0.012 * (u - 0.5), v, 0.002))
    if (enemy) {
      for (let i = 1; i < 14; i++) ell(b, brass, ...shell(i / 14, 0.83).slice(0, 3), 0.005, 0.005)
    }
  }
}
export function shield(builder, b, enemy) {
  const { lathe, grid, ell, tube } = builder
  const r = enemy ? 0.319 : 0.264
  const z = (t) => 0.066 + 0.079 * (1 - t * t)
  grid(
    b,
    paint(0xffffff, 8),
    64,
    16,
    (u, v) => {
      const a = tau * u,
        rad = r * v,
        px = enemy ? 318 : 938,
        py = enemy ? 839 : 838,
        R = enemy ? 300 : 277
      return [sin(a) * rad, cos(a) * rad, z(v), 1, (px + sin(a) * v * R) / 1254, 1 - (py - cos(a) * v * R) / 1254]
    },
    true,
  )
  grid(
    b,
    leather,
    48,
    9,
    (u, v) => [r * sin(u * tau) * v, r * cos(u * tau) * v, z(v) - 0.024, 0.69 + 0.18 * cos(tau * 12 * u)],
    true,
  )
  grid(
    b,
    brass,
    56,
    6,
    (u, v) => {
      const rad = r + 0.013 * cos(tau * v)
      return [rad * sin(tau * u), rad * cos(tau * u), 0.055 + 0.017 * sin(tau * v)]
    },
    true,
  )
  for (let i = 0; i < 22; i++)
    ell(b, gold, r * 0.95 * sin((i * tau) / 22), r * 0.95 * cos((i * tau) / 22), z(0.95), 0.008, 0.008)
  tube(
    b,
    leather,
    [
      [0, -0.113, 0.11],
      [0, -0.077, 0],
      [0, 0.077, 0],
      [0, 0.113, 0.11],
    ],
    0.017,
  )
}
export function blade(builder, b, enemy) {
  const { tube, ell, lathe, band, grid } = builder
  // Both grips run along Y in the hand's local space.
  if (enemy) {
    lathe(
      b,
      leather,
      [
        [-0.774, 0.006],
        [-0.726, 0.017],
        [1.163, 0.021],
        [1.187, 0.004],
      ],
      14,
    )
    for (let i = 0; i < 12; i++)
      band(b, i % 2 ? gold : bronze, i < 3 ? -0.735 + i * 0.028 : 0.929 + (i - 3) * 0.024, 0.026, 0.026, 0.019)
    lathe(
      b,
      brass,
      [
        [-0.82, 0.001],
        [-0.772, 0.034],
        [-0.71, 0.017],
      ],
      12,
    )
    lathe(
      b,
      steel,
      [
        [1.135, 0.03, 0.023],
        [1.203, 0.069, 0.03],
        [1.291, 0.061, 0.024],
        [1.62, 0.0005, 0.001],
      ],
      6,
    )
    for (const s of [-1, 1])
      tube(
        b,
        red,
        [
          [0, 0.94, 0],
          [0.028 * s, 0.826, 0.04],
          [0.053 * s, 0.71, 0.013],
          [0.093 * s, 0.621, 0.043],
        ],
        0.021,
        7,
        12,
        (v) => 1 - v * 0.83,
        0.47,
      )
  } else {
    band(b, leather, 0, 0.02, 0.02, 0.23)
    for (let j = 0; j < 9; j++) band(b, bronze, -0.09 + 0.023 * j, 0.022, 0.022, 0.009)
    ell(b, brass, 0, -0.134, 0, 0.049, 0.042, 0.035)
    ell(b, gold, 0, 0.1, 0, 0.084, 0.027, 0.028)
    tube(
      b,
      brass,
      [
        [0, -0.138, 0],
        [0.084, -0.084, 0],
        [0.086, 0.087, 0],
        [0, 0.136, 0],
        [-0.104, 0.146, 0],
      ],
      0.012,
    )
    for (let side of [-1, 1])
      grid(b, steel, 5, 28, (u, v) => {
        const w = 0.045 * (1 - 0.19 * v - 0.8 * pow(v, 11))
        return [
          0.042 * sin(3.93 * v) - 0.096 * pow(v, 4) + w * (2 * u - 1),
          0.116 + v * 0.921,
          side * (0.003 + 0.009 * sin(PI * u)) * (1 - 0.9 * v),
          u < 0.2 ? 1.38 : 0.86 + 0.15 * u,
        ]
      })
    lathe(
      b,
      brass,
      [
        [0.109, 0.054, 0.025],
        [0.161, 0.046, 0.019],
        [0.214, 0.042, 0.014],
      ],
      8,
    )
  }
}
