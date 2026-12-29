import { ink } from '../promise/stage.js'
import { W, H, cel, layer, plate, path, paintFrom, ease, curve, sin, cos, PI, shot } from './tools.js'

function sprite(sheet, bounds, shape) {
  return ink(bounds, paintFrom(sheet, shape), 1.4).canvas
}

// Each marching exposure has a planted foot and an opposite swinging spear.
// Reuse the painted shields, helmets and torsos from the aerial keyframe.
function soldier(sheet, pose, variant) {
  const c = ink([0, 0, 28, 72], null, 1.5)
  const a = sin((PI * pose) / 4),
    bounce = Math.abs(a) * 2
  c.fillStyle = '#34273b'
  for (const side of [-1, 1]) {
    const x = 14 + side * 3,
      ankle = x + side * a * 5,
      y = 70 - Math.max(0, side * a) * 3
    path(c, `M${x - 2} 49 L${x + 1} 49 L${ankle + 1} ${y - 1} h2 v1 h-5Z`, '#382638')
  }
  c.translate(0, -bounce)
  c.save()
  c.translate(21, 26)
  c.rotate(0.02 + variant * 0.018 + 0.06 * a)
  path(c, 'M-1 30 L-.6 -18 L-2 -18 L0 -24 L2 -18 L.7 -18 L1 30Z', '#31273a')
  c.restore()
  path(c, 'M7 54 Q8 35 4 36 L9 31 L11 31 L10 25 L13 21 L18 26 L16 32 Q24 32 21 53Z', '#392b3c')
  c.drawImage(sheet, variant % 2 ? 677 : 723, variant % 2 ? 768 : 755, 6, 14, 9, 22, 8, 16)
  if (variant === 2) c.drawImage(sheet, 672, 764, 8, 21, 9, 32, 12, 22)
  else {
    c.save()
    c.beginPath()
    c.ellipse(11, 46, 7.1, 9.4, 0.19, 0, PI * 2)
    c.clip()
    c.drawImage(sheet, variant ? 574 : 637, variant ? 773 : 781, 14, 19, 4, 36, 14, 20)
    c.restore()
  }
  return c.canvas
}
function muster(art) {
  const img = art.array
  const types = [0, 1, 2].map((v) => Array.from({ length: 8 }, (_, i) => soldier(img, i, v)))
  const elephant = sprite(
    img,
    [213, 559, 114, 114],
    'M217 634 L228 600 L261 577 L267 563 L284 571 L297 594 Q333 600 311 647 L324 656 L303 648 L303 668 L281 667 L278 635 L243 635 L239 656 L231 651 L231 616Z',
  )
  const wagon = sprite(
    img,
    [559, 487, 116, 86],
    'M566 558 L571 515 L585 501 L592 489 L600 500 L613 515 L606 518 L605 542 L628 542 L664 530 L669 541 L655 544 L644 557 L650 569 L644 569 L637 559 L629 568 L626 557 L607 557 Q582 584 566 558Z',
  )
  const vanguard = sprite(
    img,
    [794, 821, 74, 80],
    'M795 893 L797 871 L806 867 L810 850 L813 855 L818 850 L819 822 L861 835 L822 837 L822 852 L831 857 L834 890 L828 891 L824 883 L802 883 L801 895 Z',
  )
  const units = []
  let seed = 73
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // The levels are offset open arcs. The final four rows form the centre.
  for (let i = 0; i < 7; i++) {
    const r = [718, 572, 427, 311, 205, 107, 48][i]
    const files = i === 6 ? 4 : 3
    const n = Math.floor(r * 0.347)
    for (let j = 0; j < n; j++) {
      const fraction = j / n
      const role = j % Math.floor(n / 4.1) === 3 && i < 5 ? (j % 2 === 0 ? 'elephant' : 'cart') : 'guard'
      const special = role !== 'guard'
      for (let k = 0; k < (special ? 1 : files); k++) {
        const a =
          0.078 +
          (fraction + ((k % 2) * 0.37 + rand() * 0.27) / n) * (2 * PI - (i === 5 || i === 6 ? 0 : 0.15))
        const ra = r + (k - 1) * 14 + rand() * 4
        units.push({
          i,
          ra,
          a,
          role,
          flag: j % 17 === 8 && k === 1,
          shift: rand() * 6.3,
          size: 0.88 + rand() * 0.19,
          pose: types[k === 1 ? 2 : j % 2],
        })
      }
    }
  }
  units.push({ i: 6, ra: 0, a: 0, role: 'elephant', flag: true, shift: 0, size: 1 })
  const shade = ink(
    [0, 0, 110, 54],
    (c) => {
      const g = c.createLinearGradient(0, 0, 101, 44)
      g.addColorStop(0, '#502c3f89')
      g.addColorStop(1, '#693e4a00')
      path(c, 'M0 3 L14 1 L109 42 L99 48 L3 16 Z', g)
    },
    1,
  ).canvas
  return (c, t, near) => {
    const move = near ? t - 22.81 : t - 17.01
    const angles = [0, 0.78, 2.08, 1.99, 0.42, 1.1, 0].map(
      (off, i) => off + move * (i % 2 ? 1 : -1) * (near ? 0.34 : 0.225) * (1 + i * 0.23),
    )
    for (const u of units) {
      const a = angles[u.i] + u.a,
        k = cos(a)
      const z = k * u.ra
      const p = 1 + (0.123 * z) / 717
      u.x = 834 + sin(a) * u.ra * p
      u.y = 405 + z * 0.541 * p
      u.scale = (0.77 + z * 0.00032) * u.size
    }
    units.sort((a, b) => a.y - b.y)
    for (const u of units) {
      const r = u.scale * (u.role === 'guard' ? 1 : 1.68)
      c.drawImage(shade, u.x - 7 * r, u.y - 5 * r, 86 * r, 38 * r)
    }
    for (const u of units) {
      const x = u.x,
        y = u.y,
        s = u.scale
      const phase = t * 12 + u.shift
      if (u.role === 'guard') {
        const cell = u.pose[Math.floor(phase) % 8]
        c.drawImage(cell, x - 14 * s, y - 69 * s, 28 * s, 72 * s)
      } else {
        const large = u.role === 'elephant'
        const sprite = large ? elephant : wagon
        const w = s * 115,
          h = s * (large ? 111 : 89)
        c.drawImage(sprite, x - w * 0.5, y - h + s * 2 * sin(phase * 0.54), w, h)
      }
      if (u.flag || u.role !== 'guard') {
        const h = (u.role === 'guard' ? 84 : 120) * s
        c.fillStyle = '#583137'
        c.fillRect(x, y - h, 1.8 * s, h * 0.71)
        const bend = sin(phase * 0.55) * 3 * s
        c.fillStyle = '#a32d1f'
        c.beginPath()
        c.moveTo(x, y - h + 3)
        c.quadraticCurveTo(x + 19 * s, y - h - 6 * s + bend, x + 31 * s, y - h + 2 * s)
        c.lineTo(x + 24 * s, y - h + 6 * s)
        c.lineTo(x + 31 * s, y - h + 9 * s)
        c.quadraticCurveTo(x + 9 * s, y - h + 4 * s - bend, x, y - h + 13 * s)
        c.fill()
      }
    }
    const approach = near ? ease(t, 22.5, 24.85) : ease(t, 15, 20)
    c.drawImage(shade, 807, 903 - 53 * approach, 125, 57)
    c.drawImage(vanguard, 796, 837 - 53 * approach, 74, 80)
  }
}

function army(art, near) {
  return shot((world) => {
    const animate = muster(art)
    plate(layer(world, -110), art.plain)
    const company = cel(layer(world, 0), 2, [0, 0, W, H], null, { dynamic: true, density: near ? 1.2 : 1 })
    const banks = Array.from({ length: 8 }, (_, i) => {
      const bank = cel(
        layer(world, 95 + i * 9),
        4 + i,
        [-221, -75, 442, 150],
        (c) => {
          for (let j = 0; j < 8; j++) {
            const x = (j - 4) * 35,
              y = sin(8 * j) * 25
            const g = c.createRadialGradient(x, y, 0, x, y, 75)
            g.addColorStop(0, '#ffc27b5d')
            g.addColorStop(1, '#f8a46700')
            c.fillStyle = g
            c.fillRect(x - 75, y - 75, 150, 150)
          }
        },
        { density: 0.55 },
      )
      return bank.mesh
    })
    return (t) => {
      company.redraw((c) => animate(c, t, near))
      banks.forEach((m, i) => {
        m.position.set(
          48 + ((i * 311) % 1555) + 54 * sin(t * 0.56 + i),
          116 + i * 115 + 18 * sin(1.2 * t + i),
          0,
        )
        m.material.opacity = 0.48 + 0.24 * sin(i + t)
      })
      if (near) {
        const k = ease(t, 22.55, 24.84)
        return [2.08 + 0.45 * k, -99 + 289 * k, 221 - 64 * k]
      }
      const open = 1 - ease(t, 15.04, 17.05),
        push = ease(t, 17.49, 20.2)
      return [1.013 + 0.43 * open + 0.42 * push, 47 * open - 60 * push, -18 * open + 75 * push]
    }
  })
}
export const formation = (art) => army(art, false)
export const entrance = (art) => army(art, true)
