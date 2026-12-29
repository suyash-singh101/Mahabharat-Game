import { sculpt, paint, bronze, brass, ink, gold, linen, red, indigo, tau } from '../duel3d/mesh.js'

// One instanced silhouette for the elephant guard. +Z points towards the arena.
export function elephant() {
  const b = sculpt(),
    o = b.bone('Gaja')
  const hide = paint(0x62565b),
    leather = paint(0x683234)
  const { ell, lathe, tube, band } = b
  ell(o, hide, 0, 1.96, 0, 1.01, 1.14, 1.79, 0, 18)
  ell(o, red, 0, 2.45, -0.15, 1.05, 0.72, 1.5, 0, 18)
  ell(o, hide, 0, 2.45, 1.36, 0.78, 0.89, 0.78, 0, 18)
  for (const s of [-1, 1]) {
    for (const z of [-0.98, 0.96]) {
      const x = s * 0.54
      lathe(
        o,
        hide,
        [
          [0, 0.29, 0.34, x, z],
          [0.28, 0.25, 0.28, x, z],
          [0.78, 0.24, 0.26, x, z + 0.035],
          [1.62, 0.39, 0.42, x, z],
          [2, 0.37, 0.37, x, z],
        ],
        10,
      )
      band(o, bronze, 0.46, 0.28, 0.32, 0.13, 0.02, x, z, 12)
    }
    ell(o, hide, s * 0.73, 2.33, 1.27, 0.48, 0.81, 0.31, s * 0.28, 14)
    ell(o, ink, s * 0.48, 2.5, 1.95, 0.065, 0.056, 0.05)
    ell(o, bronze, s * 0.54, 2.62, 1.82, 0.12, 0.16, 0.13)
    tube(
      o,
      linen,
      [
        [s * 0.33, 2.08, 1.91],
        [s * 0.5, 1.8, 2.39],
        [s * 0.65, 1.78, 2.9],
        [s * 0.69, 2, 3.3],
      ],
      0.115,
      8,
      12,
      (v) => 1.1 - v,
    )
    tube(
      o,
      brass,
      [
        [s * 0.67, 2.08, 1.69],
        [s * 0.49, 1.63, 1.75],
        [0, 1.49, 1.78],
      ],
      0.04,
    )
    for (const z of [-0.7, 0.47]) {
      lathe(
        o,
        brass,
        [
          [3, 0.048, 0.048, s * 0.56, z],
          [4.22, 0.036, 0.036, s * 0.56, z],
        ],
        7,
      )
      ell(o, gold, s * 0.56, 4.24, z, 0.065, 0.12)
    }
    tube(
      o,
      red,
      [
        [s * 0.56, 4.2, -0.7],
        [s * 0.67, 4.08, -0.16],
        [s * 0.56, 4.2, 0.47],
      ],
      0.08,
    )
  }
  tube(
    o,
    hide,
    [
      [0, 2.55, 1.8],
      [0, 1.91, 2.06],
      [-0.13, 0.92, 2.22],
      [0.1, 0.52, 2.48],
      [0.38, 0.73, 2.55],
    ],
    0.32,
    12,
    18,
    (v) => 1 - 0.7 * v,
  )
  ell(o, brass, 0, 2.75, 2.04, 0.34, 0.45, 0.12)
  ell(o, red, 0, 2.73, 2.15, 0.19, 0.28, 0.06)
  ell(o, gold, 0, 2.73, 2.2, 0.083, 0.12, 0.04)
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9
    ell(o, bronze, 0.28 * Math.sin(a), 2.75 + 0.36 * Math.cos(a), 2.14, 0.041, 0.048)
  }
  band(o, leather, 3.16, 0.9, 1.08, 0.32, 0.04, 0, -0.13, 8)
  band(o, brass, 3.34, 0.92, 1.1, 0.05, 0.01, 0, -0.13, 8)
  ell(o, indigo, 0, 3.57, 0, 0.26, 0.37, 0.18)
  ell(o, bronze, 0, 3.93, 0.04, 0.16, 0.19, 0.15)
  lathe(
    o,
    red,
    [
      [4.19, 1, 1.24, 0, -0.13],
      [4.28, 0.91, 1.14, 0, -0.13],
      [4.48, 0.51, 0.73, 0, -0.13],
      [4.66, 0.08, 0.08, 0, -0.13],
    ],
    12,
  )
  band(o, brass, 4.19, 1.01, 1.25, 0.06, 0.01, 0, -0.13, 12)
  ell(o, gold, 0, 4.69, -0.13, 0.075, 0.16)
  return b.finish(null).geometry
}
