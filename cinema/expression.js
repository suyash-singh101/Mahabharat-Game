import { cel, curve, ease, mix } from '../promise/stage.js'

// Brow heads, tails, irises and cheekbones in painted coordinates. Positive
// inner-brow movement lifts the arch away from the bridge of the nose.
const landmarks = {
  prince: [
    [
      [929, 224, 49, 32],
      [873, 242, 44, 29],
      [902, 286, 29, 24],
      [919, 336, 45, 28],
    ],
    [
      [1011, 207, 48, 32],
      [1104, 192, 63, 33],
      [1064, 247, 34, 25],
      [1091, 294, 70, 31],
    ],
  ],
  witness: [
    [
      [800, 225, 55, 35],
      [694, 231, 68, 36],
      [738, 270, 42, 22],
      [706, 317, 65, 32],
    ],
    [
      [876, 235, 34, 37],
      [925, 250, 31, 32],
      [895, 288, 27, 22],
      [886, 330, 32, 28],
    ],
  ],
  king: [
    [[1202, 605, 44, 40], [1143, 604, 51, 34], [], [1172, 665, 48, 38]],
    [[1265, 575, 49, 36], [1343, 553, 58, 31], [], [1320, 618, 60, 34]],
  ],
  demand: [
    [
      [610, 563, 13, 12],
      [598, 559, 13, 12],
    ],
    [
      [636, 565, 16, 12],
      [656, 574, 15, 11],
    ],
  ],
  profile: [[[267, 671, 20, 22], [314, 644, 32, 15], [], [343, 687, 33, 27]]],
  resolve: [
    [
      [1294, 635, 18, 15],
      [1258, 623, 26, 14],
      [1272, 645, 20, 14],
      [1283, 673, 31, 19],
    ],
    [
      [1340, 632, 20, 14],
      [1390, 619, 24, 16],
      [1368, 640, 20, 14],
      [1362, 669, 28, 18],
    ],
  ],
}
export function brows(angle) {
  const pairs = landmarks[angle]
  return (x, y) => {
    const weight = ([a, b, w, h] = []) => {
      if (!w) return 0
      const r = ((x - a) / w) ** 2 + ((y - b) / h) ** 2
      return r > 6 ? 0 : Math.exp(-r)
    }
    let side = -1,
      w = 0,
      v
    for (let i = 0; i < pairs.length; i++) {
      const [head, tail, iris, cheek] = pairs[i]
      const a = weight(head),
        b = weight(tail),
        c = weight(iris),
        d = weight(cheek)
      if (Math.max(a, b, c, d) > w) {
        w = Math.max(a, b, c, d)
        side = i === 0 ? -1 : 1
        v = [a, b, side, c, d]
      }
    }
    return v
  }
}
function blink(t, ...times) {
  return Math.max(0, ...times.map((b) => curve(t, b - 0.079, 0, b, 1, b + 0.044, 1, b + 0.169, 0)))
}

// Saccades are quick, then held. The eyes lead the head turn. Keep small
// offsets between the lid, brow and jaw accents on the same spoken word.
export function acting(angle, t) {
  const beat = (...keys) => curve(t, ...keys)
  if (angle === 'witness') {
    const grief = beat(
      10,
      0.35,
      10.76,
      1,
      11.29,
      0.78,
      11.74,
      0.53,
      12.5,
      0.88,
      13.48,
      0.41,
      14.21,
      0.76,
      14.86,
      1,
    )
    const down = beat(
      10,
      1,
      10.32,
      0.87,
      10.445,
      -0.17,
      11.75,
      -0.17,
      11.827,
      0.09,
      12.91,
      0.09,
      13,
      -0.14,
      14.41,
      -0.14,
      14.55,
      0.87,
    )
    return {
      lookX: beat(
        10,
        -0.63,
        10.38,
        -0.63,
        10.483,
        0.27,
        11.7,
        0.27,
        11.81,
        0.06,
        13.36,
        0.06,
        13.437,
        0.32,
        14.5,
        0.32,
        14.65,
        -0.48,
      ),
      lookY: down,
      squint: grief * 0.51,
      shut: Math.max(1 - ease(t, 10.07, 10.455), blink(t, 11.24, 14.62)),
      raise: grief * 1.3 - 0.78,
      knit: grief * 0.46,
      arch: beat(10, 0.09, 10.68, 0.5, 11.24, -0.43, 12.34, 0.04, 13.91, 0.35, 15, -0.45),
      asym: -0.19,
      frown: grief * 0.53 - 0.14,
      skew: grief * 0.36,
    }
  }
  if (angle === 'prince') {
    const lowered = beat(
      31.3,
      0.51,
      31.65,
      0,
      34.2,
      0,
      34.3,
      0.14,
      35.97,
      0.14,
      36.13,
      0.85,
      39.92,
      0.86,
      40.17,
      0.75,
      40.269,
      -0.14,
      41.04,
      -0.14,
      41.13,
      0,
      41.91,
      0,
      42.043,
      0.63,
      42.66,
      0.63,
      42.77,
      0.98,
      43.5,
      1,
      49.48,
      0,
      50.53,
      0,
      50.64,
      0.12,
    )
    const uncertain = beat(
      31.3,
      0.15,
      32.35,
      0.57,
      32.97,
      0.86,
      33.38,
      0.28,
      34.29,
      0.62,
      35.5,
      0.08,
      36.55,
      0.47,
      39.91,
      0.58,
      40.62,
      1,
      41.24,
      0.6,
      41.62,
      0.92,
      42.12,
      0.71,
      42.85,
      0.32,
      43.5,
      0.13,
      49.48,
      0.04,
      49.91,
      -0.26,
      50.45,
      -0.57,
      51.13,
      -0.97,
    )
    const focus = ease(t, 49.5, 51.05)
    return {
      shut: Math.max(
        blink(t, 31.52, 33.304, 36.659, 40.045, 41.82),
        ease(t, 43.268, 43.56) * (1 - ease(t, 43.56, 44)),
      ),
      lookX: beat(
        31.29,
        0.69,
        31.58,
        0.57,
        31.677,
        -0.34,
        32.7,
        -0.34,
        32.782,
        -0.08,
        34.62,
        -0.08,
        34.727,
        -0.33,
        36.06,
        -0.33,
        36.174,
        0.33,
        39.92,
        0.38,
        40.23,
        -0.44,
        41.41,
        -0.44,
        41.501,
        -0.12,
        42.03,
        -0.12,
        42.126,
        0.36,
        43.5,
        0.54,
        49.49,
        -0.27,
        50.694,
        -0.27,
        50.854,
        1.15,
      ),
      lookY: lowered,
      squint: 0.17 + 0.86 * lowered + 0.47 * focus,
      raise: uncertain * 1.42 - 0.54 - focus * 0.77,
      knit: 0.68 * uncertain + 0.91 * focus,
      arch: beat(
        31.29,
        0,
        32.84,
        0.67,
        33.73,
        0.21,
        36.72,
        -0.38,
        40.69,
        0.18,
        41.67,
        0.43,
        42.84,
        -0.26,
        43.5,
        -0.51,
        49.5,
        0,
        51.13,
        0.73,
      ),
      asym: beat(
        31.29,
        0.02,
        32.86,
        0.29,
        35.5,
        -0.34,
        37,
        0,
        40.7,
        0.33,
        42.65,
        -0.33,
        43.5,
        -0.18,
        49.49,
        0.14,
        51.14,
        -0.12,
      ),
      frown: uncertain * 0.7 - 0.21,
      skew: -0.22 * uncertain,
    }
  }
  if (angle === 'resolve') {
    const aim = beat(51.13, 0, 51.48, 0.53, 51.84, 1, 52.04, 0.68, 52.38, 1, 52.95, 0.82, 53.31, 0.92)
    return {
      lookX: beat(51.12, -0.45, 51.29, -0.45, 51.37, 0.04, 52.9, 0.04, 53.01, -0.11),
      lookY: 0.31 - aim * 0.52,
      shut: blink(t, 51.46),
      squint: aim * 0.76,
      raise: 0.44 - aim * 0.72,
      knit: aim * 0.53,
      arch: 0.45 * aim,
      asym: 0.1,
      frown: 0.32 * aim,
      skew: -0.21 * aim,
    }
  }
  const lift =
    angle === 'king'
      ? beat(
          24.76,
          -0.14,
          25.31,
          0.68,
          25.75,
          0.89,
          26.27,
          0.1,
          26.71,
          -0.31,
          27.15,
          0.16,
          27.39,
          1.14,
          27.74,
          0.51,
          28.36,
          0.67,
        )
      : angle === 'demand'
        ? beat(5.62, 0.17, 6.42, 0.64, 7.39, 0.22, 8.08, 0.8, 8.67, -0.29, 9.15, 0.06, 9.85, -0.48)
        : beat(37, 0.28, 37.86, 0.71, 38.25, 0.24, 38.92, 0.93, 39.84, -0.15)
  // Dhritarashtra's eyes stay shut, as do the prince's in profile.
  return {
    lookX: 0,
    lookY: 0,
    squint: 0.41 - 0.31 * lift,
    raise: lift,
    knit: 0.28 + 0.49 * (1 - lift),
    arch: lift * 0.68,
    asym: lift * 0.37,
    frown: 0.26 - 0.32 * lift,
    skew: 0.28 * lift,
  }
}

// Separate upper and lower lid splines, registered at the tear duct and
// outer canthus. The original irises, catchlights and tear film stay visible.
const lids = {
  prince: [
    [
      [875, 302],
      [870, 256, 921, 238, 946, 285],
      [883, 325, 927, 295],
      [890, 316, 930, 302],
      6,
      '#83402b',
      '#b7613b',
    ],
    [
      [1036, 262],
      [1038, 210, 1103, 208, 1129, 247],
      [1052, 281, 1117, 265],
      [1054, 276, 1115, 267],
      7,
      '#71352a',
      '#bb613b',
    ],
  ],
  witness: [
    [
      [653, 278],
      [703, 251, 764, 234, 777, 293],
      [697, 295, 750, 298],
      [701, 295, 751, 292],
      6,
      '#5c2926',
      '#9a4d32',
    ],
    [
      [856, 292],
      [869, 257, 920, 257, 927, 297],
      [876, 306, 920, 320],
      [878, 303, 913, 312],
      5,
      '#562626',
      '#a55433',
    ],
  ],
  resolve: [
    [
      [1241, 641],
      [1255, 625, 1288, 626, 1296, 654],
      [1254, 664, 1280, 659],
      [1253, 657, 1280, 659],
      4,
      '#77372c',
      '#ae5334',
    ],
    [
      [1346, 652],
      [1356, 625, 1383, 622, 1399, 637],
      [1366, 660, 1391, 657],
      [1368, 654, 1387, 658],
      4,
      '#70342c',
      '#c36842',
    ],
  ],
}
export function eyes(root, n, depth, angle) {
  if (!lids[angle]) return () => {}
  const draw = lids[angle].map(([l, top, low, crease, weight, shadow, skin], i) => {
    const r = top.slice(4),
      a = top.slice(0, 4)
    const base = Math.min(a[1], a[3]) - weight * 2
    const lid = cel(root, n, [l[0] - 14, base, r[0] - l[0] + 28, Math.max(low[1], low[3]) + 12 - base], null, {
      dynamic: true,
      depth,
      density: 2,
      segments: [17, 10],
    })
    const lerp = (x, y, k) => x.map((v, i) => mix(v, y[i], k))
    return ({ shut, squint }) => {
      const s = clamp(shut * (i ? 1.047 : 1))
      const pressure = clamp((squint - 0.27) * 0.24)
      lid.mesh.visible = pressure + s > 0.01
      if (!lid.mesh.visible) return
      const hi = lerp(a, crease, Math.max(s, pressure))
      const lo = lerp(low, crease, Math.max(s, pressure))
      lid.redraw((c) => {
        c.save()
        c.globalAlpha = ease(pressure + s, 0.01, 0.22)
        const g = c.createLinearGradient(0, base + weight * 2, 0, Math.max(l[1], r[1]) + weight * 2)
        g.addColorStop(0, shadow)
        g.addColorStop(0.77, skin)
        g.addColorStop(1, shadow)
        c.fillStyle = g
        c.beginPath()
        c.moveTo(l[0] - weight * 0.48, l[1] + 2)
        const pad = angle === 'resolve' ? 0.34 : 1
        c.bezierCurveTo(
          a[0] - weight * 0.67,
          a[1] - weight * pad,
          a[2] + weight * 0.59,
          a[3] - weight * pad,
          r[0] + 0.52 * weight,
          r[1] + 1,
        )
        c.lineTo(...r)
        c.bezierCurveTo(hi[2], hi[3], hi[0], hi[1], ...l)
        c.fill()
        c.beginPath()
        c.moveTo(l[0] - 0.22 * weight, l[1] + 0.33 * weight)
        c.bezierCurveTo(
          low[0] - weight * 0.45,
          low[1] + weight,
          low[2] + 0.57 * weight,
          low[3] + weight * 0.94,
          r[0] + 0.13 * weight,
          r[1] + 0.16 * weight,
        )
        c.lineTo(...r)
        c.bezierCurveTo(lo[2], lo[3], lo[0], lo[1], ...l)
        c.fill()
        const w = weight * (1.07 - 0.08 * s)
        c.beginPath()
        c.moveTo(l[0] - weight * 0.48, l[1] + 0.45)
        c.bezierCurveTo(hi[0], hi[1] + w * 0.37, hi[2], hi[3] + w * 0.37, r[0] + weight * 0.37, r[1])
        c.bezierCurveTo(hi[2], hi[3] - w * 1.08, hi[0], hi[1] - w * 1.08, l[0] - weight * 0.48, l[1] + 0.45)
        c.fillStyle = '#241418'
        c.fill()
        if (s > 0.3) {
          c.globalAlpha = 0.28 * ease(s, 0.3, 1)
          c.strokeStyle = '#582219'
          c.lineWidth = 0.27 * weight
          c.beginPath()
          c.moveTo(mix(l[0], r[0], 0.09), l[1] - 0.61 * w)
          c.bezierCurveTo(a[0] + w, a[1] + w * 0.65, a[2] - w, a[3] + w * 0.65, r[0] - w, r[1] - w * 0.7)
          c.stroke()
        }
        c.restore()
      })
    }
  })
  return (pose) => draw.forEach((fn) => fn(pose))
}
function clamp(x) {
  return Math.max(0, Math.min(1, x))
}
