import {
  cel,
  piece,
  shot,
  plate,
  paintFrom,
  panel,
  joint,
  glow,
  path,
  node,
  curve,
  sin,
  cos,
  PI,
  rad,
  ease,
  silk,
} from './tools.js'
export { formation, entrance } from './formation.js'

// Ballistic debris and a bank of dust are separate from the feet and wheels.
// The pebble paths are deterministic so a scrub has the same splash.
function spray(root, order, x, y, scale, continuous = false) {
  const dirt = cel(root, order, [x - 525, y - 252, 1050, 362], null, { dynamic: true, density: 1 })
  let seed = 51
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const particles = Array.from({ length: 157 }, () => [rand() * 2 - 1, rand(), rand(), rand()])
  return (time) =>
    dirt.redraw((c) => {
      if (time < 0) return
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      for (const [side, size, h, offset] of particles) {
        const f = continuous ? (time * 1.46 + offset) % 1 : time * 1.29 - offset * 0.14
        if (f < 0 || f >= 1) continue
        const px = side * (59 + 225 * f + 49 * h) - (continuous ? 80 * f : 0),
          py = -4 * f * (1 - f) * (18 + 84 * h) - h * 10
        if (size > 0.71) {
          const r = (19 + f * 62) * size
          const g = c.createRadialGradient(px, py, 0, px, py, r)
          g.addColorStop(0, '#ffba68db')
          g.addColorStop(1, '#ffd27c00')
          c.fillStyle = g
          c.globalAlpha = 0.75 * (1 - f)
          c.fillRect(px - r, py - r, r * 2, r * 2)
        } else {
          c.save()
          c.translate(px, py)
          c.rotate(f * side * 11)
          c.globalAlpha = 1 - f * f
          c.fillStyle = offset < 0.15 ? '#63302b' : offset < 0.5 ? '#ed924a' : '#ffd386'
          c.fillRect(-size, -size, 7 * size, 4 * size)
          c.restore()
        }
      }
      c.restore()
    })
}
export function elephant({ field, battle }) {
  return shot((world) => {
    plate(panel(world, -870), field, [2, 2, 830, 466])
    const unit = panel(world, 0)
    const body = joint(unit, 427, 69)
    const leg = (n, x, y, box, outline) => {
      const j = joint(body.content, x, y)
      piece(j.content, n, box, battle, outline)
      return j.pivot
    }
    const far = leg(2, 585, 54, [521, 1, 249, 365], 'M539 41 L650 1 L756 1 L700 116 L660 340 L571 302Z')
    const rear = leg(
      3,
      286,
      56,
      [70, 1, 282, 406],
      'M176 1 L349 1 L300 147 L222 269 Q216 395 132 384 L82 366 L94 321 L146 225Z',
    )
    piece(
      body.content,
      4,
      [70, 1, 705, 262],
      battle,
      'M87 112 Q87 77 147 78 L198 0 H723 L705 139 L567 185 Q320 269 281 198 L214 144 L134 173Z',
    )
    const foot = leg(
      5,
      499,
      41,
      [258, 0, 446, 431],
      'M447 0 H689 L662 131 L598 50 L548 257 Q588 331 581 402 L311 425 L271 391 Q294 311 332 257 L388 157Z',
    )
    const cloud = spray(unit, 10, 442, 402, 1.57)
    const small = spray(unit, 6, 159, 368, 0.69)
    return (t) => {
      const fall = curve(t, 19.69, 0.22, 20.03, 0, 20.38, 1, 20.51, 0.95, 20.92, 1)
      const k = ease(t, 19.6, 21.35)
      body.pivot.position.set(474 - 83 * k, 31 + 34 * fall, 0)
      foot.rotation.z = rad(-25 + 27 * fall)
      foot.position.y = -19 + 60 * fall
      far.rotation.z = rad(6 + 14 * k)
      rear.rotation.z = rad(-3 - 33 * ease(t, 20.41, 21.34))
      rear.position.y = 66 - 108 * ease(t, 20.47, 21.33)
      cloud(t - 20.34)
      small(t - 19.62)
      const shock = t < 20.38 ? 0 : sin(57 * (t - 20.38)) * 17 * Math.exp(-8 * (t - 20.38))
      return [1.19 + 0.066 * k, -7 + 42 * k, 38 + shock]
    }
  })
}

export function soldiers({ field, battle }) {
  return shot((world) => {
    plate(panel(world, -1150, 836), field, [838, 2, 830, 466])
    const ranks = []
    for (let i = 0; i < 3; i++) {
      const row = panel(world, (i - 2) * 475, 836)
      for (let j = 0; j < 7 - i; j++) {
        const a = joint(row, 1209, 404)
        const x = 743 + (173 - i * 14) * j,
          y = 402 + 7 * i + sin(5 * j + 2 * i) * 10
        a.pivot.scale.setScalar(0.67 + 0.24 * i + 0.093 * sin(j * 3.9 + i))
        piece(
          a.content,
          i + 3,
          [1100, 292, 247, 176],
          battle,
          'M1105 470 L1143 415 L1183 399 L1169 387 L1183 350 L1212 301 L1243 354 L1248 391 L1236 397 Q1328 406 1341 470 Z',
        )
        ranks.push({ joint: a.pivot, x, y, i, j })
      }
    }
    const near = panel(world, 503, 836)
    const first = joint(near, 900, 440),
      last = joint(near, 1601, 434)
    piece(
      first.content,
      10,
      [836, 190, 213, 280],
      battle,
      'M836 251 L865 200 L911 278 L898 339 Q996 349 1034 470 H836Z',
    )
    piece(
      last.content,
      10,
      [1482, 202, 190, 268],
      battle,
      'M1500 470 Q1525 368 1606 331 L1597 257 L1642 207 L1672 232 V470Z',
    )
    return (t) => {
      const k = ease(t, 21.15, 22.76)
      for (const r of ranks) {
        const step = r.i * 2 + r.j * 3 + t * 10
        r.joint.position.set(r.x + 27 * k * (1 + r.i) + 6 * sin(step), r.y + 7 * cos(step) + 16 * k, 0)
        r.joint.rotation.z = 0.064 * sin(0.5 * step)
      }
      first.pivot.position.x = 1001 - 107 * k
      first.pivot.rotation.z = sin(9 * t) * 0.08
      last.pivot.position.x = 1496 + 99 * k
      last.pivot.rotation.z = 0.092 * cos(9 * t)
      return [1.58 + 0.22 * k, -23 + 59 * k, 145 + 47 * k]
    }
  })
}

// Rotate a full painted wheel in axle space. The foreshortening belongs to
// the axle, so the view of the rim stays elliptical throughout the spin.
function axle(root, n, x, y, rx, ry, draw) {
  const hub = joint(root, x, y)
  hub.pivot.scale.x = rx / ry
  const spin = joint(hub.content, x, y)
  const face = joint(spin.content, x, y)
  face.pivot.scale.x = ry / rx
  cel(
    face.content,
    n,
    [x - rx - 1, y - ry - 1, 2 * rx + 2, 2 * ry + 2],
    (c) => {
      c.save()
      c.beginPath()
      c.ellipse(x, y, rx, ry, 0, 0, 2 * PI)
      c.clip()
      draw(c)
      c.restore()
    },
    { density: 1.45 },
  )
  return spin.pivot
}
export function wheel({ field, battle, story }) {
  return shot((world) => {
    plate(panel(world, -1135, 0, 470), field, [1, 473, 832, 464])
    const close = panel(world, 185, 0, 470)
    const legs = []
    for (const [i, offset] of [105, -92, 0].entries()) {
      const limb = joint(close, 560, 549)
      const knee = joint(limb.content, 644, 645)
      piece(
        limb.content,
        2 + i * 2,
        [463, 475, 202, 198],
        battle,
        'M468 488 L555 478 L587 550 L651 616 Q668 648 641 657 L547 622 L467 550Z',
      )
      piece(
        knee.content,
        3 + i * 2,
        [511, 589, 161, 208],
        battle,
        'M631 616 Q659 609 652 653 L612 719 L576 766 L529 779 Q520 747 543 712 L573 696 L608 629Z',
      )
      legs.push({ knee: knee.pivot, thigh: limb.pivot, offset })
    }
    piece(
      close,
      10,
      [392, 471, 369, 156],
      battle,
      'M395 471 H734 L760 541 L735 549 L731 566 L611 601 L562 574 L509 603 L409 600Z',
    )
    const cart = joint(close, 277, 649)
    piece(
      cart.content,
      11,
      [0, 471, 465, 450],
      battle,
      'M0 471 H412 L435 528 L429 698 Q401 900 303 889 Q143 912 11 812 L0 787Z',
    )
    const rim = axle(cart.content, 12, 300, 638, 149, 238, (c) => {
      c.fillStyle = '#472324'
      c.fillRect(144, 394, 324, 484)
      c.save()
      c.translate(600, 1276)
      c.rotate(PI)
      c.drawImage(battle, 145, 485, 310, 391, 145, 485, 310, 391)
      c.restore()
      c.drawImage(battle, 145, 472, 310, 401, 145, 472, 310, 401)
    })
    piece(
      cart.content,
      14,
      [238, 520, 143, 234],
      battle,
      'M249 626 Q247 556 302 529 Q378 518 378 634 Q375 716 319 737 Q252 735 249 626Z',
    )
    const sprayDust = spray(close, 16, 235, 890, 1.39, true)
    return (t) => {
      const a = t - 53.31
      const stride = a * 10.9
      legs.forEach(({ knee, thigh, offset }, i) => {
        const p = stride + 2.14 * i
        thigh.position.x = 562 + offset
        thigh.rotation.z = 0.42 * sin(p)
        knee.rotation.z = 0.45 * cos(p) - 0.34
      })
      cart.pivot.position.y = story ? 642 : 642 + 6 * sin(23 * a) + 2 * cos(43 * a)
      rim.rotation.z = 6.82 * a
      sprayDust(a)
      return [1.23, 38 + a * 35, story ? 19 : 19 + 6 * sin(stride)]
    }
  })
}

export function charge({ field, battle }) {
  return shot((world) => {
    const road = panel(world, -1360, 836, 470)
    plate(road, field, [839, 473, 830, 465])
    const glowSun = glow(road, 1, 1317, 628, 167, '#ffd77870')
    const gate = panel(world, 153, 836, 470)
    const soldiers = []
    const guards = [
      [
        836,
        842,
        200,
        'M836 472 H851 L846 543 Q886 571 875 607 L901 658 L910 634 L928 610 L942 639 L940 675 L998 716 L998 750 L1007 802 L986 846 L936 825 L922 867 L947 937 L836 937Z',
      ],
      [
        1671,
        1487,
        185,
        'M1670 473 L1641 506 L1640 589 L1650 626 L1641 640 L1639 618 L1624 590 L1603 623 L1599 654 L1585 616 L1572 644 L1577 675 Q1517 685 1516 742 L1533 782 L1515 810 L1546 817 L1515 871 L1543 905 L1553 940 H1671Z',
      ],
    ]
    // Outer edge of each file stays beyond the aperture as it opens.
    guards.forEach(([x, left, w, d], i) => {
      const guard = joint(gate, x, 758)
      piece(guard.content, 5, [i ? 1487 : 836, 471, i ? 184 : 200, 469], battle, d)
      soldiers.push({ guard: guard.pivot, side: i ? 1 : -1, x })
    })
    const moving = panel(world, 300, 836, 470)
    const cart = joint(moving, 1246, 787)
    const rider = joint(cart.content, 1228, 691)
    const flag = silk(
      rider.content,
      12,
      [1093, 625, 149, 78],
      battle,
      'M1096 658 Q1121 635 1161 643 Q1203 667 1237 649 L1240 655 Q1208 681 1182 679 Q1143 693 1126 675 L1146 670 Q1136 652 1096 658Z',
      { reverse: true, strength: 1.16 },
    )
    piece(
      rider.content,
      13,
      [1189, 608, 114, 112],
      battle,
      'M1198 695 L1216 661 L1222 642 Q1227 617 1248 630 L1244 652 L1265 668 L1288 700 L1282 709Z',
    )
    cel(
      rider.content,
      14,
      [1265, 605, 42, 116],
      (c) => {
        path(
          c,
          'M1282 711 Q1266 661 1287 641 Q1299 626 1293 621 L1291 626 Q1294 630 1280 645 Q1268 657 1279 711Z',
          '#65321d',
        )
        path(c, 'M1293 621 L1283 711 L1294 621Z', '#ffd790')
      },
      { density: 2 },
    )
    const team = []
    for (const off of [0, -41]) {
      const horse = joint(cart.content, 1330, 742)
      piece(
        horse.content,
        14,
        [1304, 663, 64, 110],
        battle,
        'M1312 748 L1326 694 L1347 675 L1351 706 L1343 715 L1350 764 L1316 755Z',
      )
      const hooves = []
      for (let j = 0; j < 2; j++) {
        const leg = joint(horse.content, 1334, 746)
        piece(leg.content, 15, [1318, 736, 36, 68], battle, 'M1323 742 L1343 744 L1336 764 L1334 790 L1326 781Z')
        hooves.push(leg.pivot)
      }
      team.push({ horse: horse.pivot, off, hooves })
    }
    piece(
      cart.content,
      16,
      [1141, 687, 180, 130],
      battle,
      'M1148 781 L1179 708 L1204 706 L1227 696 L1274 710 L1303 714 L1316 773 L1290 792 L1182 785Z',
    )
    const wheels = [1167, 1298].map((x, i) =>
      axle(cart.content, 18, x, 768, 12, 42, (c) => {
        c.drawImage(battle, x - 12, 726, 24, 84, x - 12, 726, 24, 84)
      }),
    )
    const sand = spray(moving, 23, 1237, 839, 1.24, true)
    const plume = cel(moving, 22, [899, 735, 670, 205], null, { dynamic: true, density: 1 })
    return (t) => {
      const a = t - 54.69
      const gap = ease(a, 0.07, 1.77)
      const travel = ease(a, -0.64, 4.9)
      for (const { guard, side, x } of soldiers) {
        guard.position.set(x + side * (gap * 156 - 14), 758 + 3 * cos(t * 11 + side), 0)
        guard.scale.setScalar(1.46 + gap * 0.19)
        guard.rotation.z = 0.013 * sin(t * 8 + side) - side * gap * 0.06
      }
      cart.pivot.scale.setScalar(1.54 - 1.49 * travel)
      cart.pivot.position.set(1233 + 22 * travel, 808 - 90 * travel + 3 * sin(t * 19), 0)
      rider.pivot.rotation.z = 0.068 * sin(16 * t) - 0.08
      flag(t, 1.24)
      for (const { horse, off, hooves } of team) {
        const p = a * 18 + off
        horse.position.set(1330 + off, 742 + 4 * sin(p), 0)
        hooves.forEach((hoof, j) => {
          hoof.position.set(1325 + j * 16, 746 + 6 * cos(p + 3 * j), 0)
          hoof.rotation.z = 0.16 * sin(p + j * 3)
          hoof.scale.y = 0.69 + 0.36 * sin(p + j * 3)
        })
      }
      wheels.forEach((w) => (w.rotation.z = 11 * t))
      sand(a)
      plume.redraw((c) => {
        for (let j = 0; j < 34; j++) {
          const q = (a * 0.81 + j * 0.134) % 1
          const px = 1237 + (j % 2 ? 1 : -1) * q * (102 + j * 6)
          const py = 805 - 58 * travel + 136 * q + 21 * sin(j)
          const r = 19 + q * 66
          const g = c.createRadialGradient(px, py, 0, px, py, r)
          g.addColorStop(0, '#ffbd7394')
          g.addColorStop(1, '#ffbc6200')
          c.fillStyle = g
          c.fillRect(px - r, py - r, r * 2, r * 2)
        }
      })
      glowSun.material.opacity = 0.49 + 0.47 * travel
      return [1.127 + 0.054 * travel, 5 + 48 * travel, 7 - 33 * travel]
    }
  })
}
