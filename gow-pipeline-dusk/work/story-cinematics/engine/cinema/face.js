import { cel, W, H, distance, ease, mix } from '../promise/stage.js'
import { articulation } from './dialogue.mjs'
import { acting, eyes, brows } from './expression.js'

// Registration in the original painted sheets. Each lip sample gives the
// upper and lower *inside* edges of the source mouth and the contact line
// when closed. This cuts the baked teeth out of the three speaking poses.
const mouths = {
  prince: {
    actor: 'Abhimanyu',
    left: 962,
    right: 1060,
    height: 32,
    chin: 532,
    turn: -0.43,
    top: [429, 421, 413, 410, 408, 406, 405.5, 406.3, 407, 409, 411],
    bottom: [429, 431, 427, 424, 421, 419, 417, 416, 415, 415, 411],
    rest: [429, 424.5, 420, 416.6, 414.2, 412.4, 411.1, 410.4, 410, 410.2, 411],
  },
  resolve: {
    actor: 'Abhimanyu',
    left: 1296,
    right: 1354,
    height: 18.3,
    chin: 790,
    turn: 0,
    top: [741, 736, 733, 732, 732, 732, 732, 731.5, 732.6, 735, 739],
    bottom: [741, 742, 742, 741, 741, 741, 741, 741, 741, 741, 739],
    rest: [741, 739.6, 738.5, 738, 737.8, 737.5, 737.1, 737, 737.4, 738, 739],
  },
  profile: {
    actor: 'Abhimanyu',
    left: 331,
    right: 367,
    height: 12,
    chin: 842,
    turn: -1,
    rest: [795.5, 794, 792, 790.1, 788.8, 787.5, 786.3, 785.5, 785, 785, 785.3],
  },
  witness: {
    actor: 'Sanjaya',
    left: 741,
    right: 868,
    height: 36,
    chin: 624,
    turn: 0.46,
    rest: [491.4, 488, 484.5, 481.9, 480.1, 478.9, 480.5, 482.3, 482.6, 485.5, 496],
  },
  king: {
    actor: 'Dhritarashtra',
    left: 1219,
    right: 1345,
    height: 34,
    chin: 921,
    turn: -0.22,
    rest: [783, 774.7, 768.8, 764.8, 762, 759.4, 758.6, 759, 762, 766, 772],
  },
  demand: {
    actor: 'Dhritarashtra',
    left: 587,
    right: 623,
    height: 11.4,
    chin: 683,
    turn: -0.36,
    top: [630, 622.5, 620, 619, 619.5, 621, 622, 624, 626, 630, 637],
    bottom: [630, 633, 631, 631, 632, 632.5, 633.5, 634.5, 636, 639, 637],
    rest: [630, 627, 625.6, 625, 625.5, 626, 626.9, 628, 630, 633, 637],
  },
}
const clamp = (x) => Math.max(0, Math.min(1, x))
function contour(samples, f) {
  const u = f * (samples.length - 1),
    i = Math.min(Math.floor(u), samples.length - 2)
  return mix(samples[i], samples[i + 1], u - i)
}

// The face has two rows at the lip seam. Vertices on either side have
// independent UVs. Use more columns around the lips than in hair and fabric.
export function skinMesh(root, order, bounds, paint, depth, model, angle) {
  const [x, y, w, h] = bounds
  const { left, right, rest, top = rest, bottom = rest, chin, turn } = model
  const span = right - left
  const step = model.step ?? Math.min(7, span * 0.1)
  const before = Math.ceil((left - x) / step),
    after = Math.ceil((x + w - right) / step)
  const upper = Math.ceil((rest[5] - y) / step) + 10,
    lower = Math.ceil((y + h - rest[5]) / step) + 10
  const cols = before + 40 + after,
    rows = upper + 1 + lower
  const { mesh, points } = cel(root, order, bounds, paint, {
    segments: [cols, rows],
    density: span < 70 ? 1.7 : 1.18,
  })
  const uv = mesh.geometry.attributes.uv
  const columns = [],
    count = points.count
  const base = new Float32Array(count * 3)
  const controls = model.controls ?? brows(angle)
  const muscles = []
  for (let col = 0; col <= cols; col++) {
    const f = clamp((col - before) / 40)
    const sx =
      col < before
        ? mix(x, left, col / before)
        : col > before + 40
          ? mix(right, x + w, (col - before - 40) / after)
          : mix(left, right, f)
    const edge = Math.abs(sx - mix(left, right, f))
    const lip = 1 - ease(edge, 0, span * 0.55)
    const line = contour(rest, f)
    const a = contour(top, f),
      b = contour(bottom, f)
    const strip = { sx, f, inMouth: col >= before && col <= before + 40, line, a, b, seam: [], under: [] }
    columns.push(strip)
    for (let row = 0; row <= rows; row++) {
      const idx = row * (cols + 1) + col,
        down = row > upper
      const u = down ? (row - upper - 1) / lower : (upper - row) / upper
      const src = down ? b : a
      const sy = mix(src, down ? y + h : y, 0.32 * u + 0.68 * u * u)
      uv.setXY(idx, (sx - x) / w, 1 - (sy - y) / h)
      const z = depth(sx, sy)
      const scale = 1 - z / (model.distance ?? distance)
      base[3 * idx] = sx - ((sx - (model.cx ?? W / 2)) * z) / (model.distance ?? distance)
      base[3 * idx + 1] = sy - ((sy - (model.cy ?? H / 2)) * z) / (model.distance ?? distance)
      base[3 * idx + 2] = z
      const dy = Math.abs(sy - src)
      const mouth = lip * (1 - ease(dy, 0, span * (down ? 0.52 : 0.4)))
      // Jaw rotates away from the upper face around the near ear. Fade
      // the influence over beard and neck, never through the outer hair.
      const joint = down
        ? (1 - ease(Math.abs(sx - left - span * 0.5), span * 0.36, span * 1.44)) *
          ease(sy, src, chin) *
          (1 - ease(sy, chin, chin + span * 0.74))
        : 0
      if (mouth || joint)
        (down ? strip.under : strip.seam).push({ idx: idx * 3, mouth: mouth * scale, joint: joint * scale })
      if (sy < line - 0.32 * span) {
        const weights = controls(sx, sy)
        if (weights) muscles.push({ idx: idx * 3, weights })
      }
    }
  }
  // The mouth interior gets its own painted surface instead of the
  // triangles that would stretch the painted teeth across the gap.
  const index = mesh.geometry.index.array
  index.fill(0, upper * cols * 6, (upper + 1) * cols * 6)
  // Bind later facial controls to the registered painting. The plane
  // returned by cel() still has uniform spacing, unlike the lip mesh.
  if (model.bindSeam) points.array.set(base)
  model.bindSeam?.(mesh, upper * (cols + 1) + before, cols + 1, 40)
  const v = points.array
  return (pose, sound, outline) => {
    v.set(base)
    const { jaw, round, width, press, tuck, open } = sound
    const jawAngle = 0.148 * jaw
    const drop = Math.sin(jawAngle) * span * 0.98
    const back = turn * (Math.cos(jawAngle) - 1) * span * 2.1
    for (const { sx, f, inMouth, line, a, b, seam, under } of columns) {
      const edge = 2 * f - 1
      const arc = Math.max(0, 1 - edge * edge)
      const belly = Math.pow(arc, 0.866 - 0.43 * round) * (1 - turn * 0.29 * edge)
      const dx = span * ((width - 1) * (f - 0.5 - turn * 0.26) + turn * round * 0.125)
      const height = model.height * open * belly
      const lift = model.height * (-0.174 * open + 0.053 * press - 0.054 * round - 0.041 * tuck) * arc
      const tilt = (rest.at(-1) - rest[0]) / span
      const corner = span * (0.048 * pose.frown * edge * edge + 0.021 * pose.skew * edge)
      const bow = (mix(rest[0], rest[10], f) - line) * round * 0.59
      const topY = line + lift + corner + tilt * dx + bow - model.height * 0.175 * round
      const lowerY = topY + height
      const lowerX = dx + arc * span * (-turn * 0.069 * tuck - turn * 0.036 * open)
      const pout = round * arc * span * 0.026
      for (const { idx, mouth } of seam) {
        v[idx] += dx * mouth
        v[idx + 1] += (topY - a) * mouth
        v[idx + 2] += pout * mouth
      }
      for (const { idx, mouth, joint } of under) {
        v[idx] += lowerX * mouth + back * joint
        v[idx + 1] += (lowerY - b) * mouth + drop * joint
        v[idx + 2] += pout * mouth - 0.19 * drop * joint
      }
      if (inMouth) outline.push([sx + dx, topY, sx + lowerX, lowerY])
    }
    for (const {
      idx,
      weights: [inner, outer, side, look, cheek],
    } of muscles) {
      v[idx] += span * (0.062 * pose.lookX * look + 0.028 * side * inner * pose.knit)
      v[idx + 1] +=
        span *
        (0.089 * pose.lookY * look -
          0.088 * inner * (pose.raise + pose.asym * side) -
          0.059 * outer * pose.arch -
          0.032 * cheek * pose.squint)
    }
    points.needsUpdate = true
  }
}

// Trace the open edges projected into the face's local coordinates. The
// teeth belong to the skull. Only the tongue and lower teeth follow the jaw.
export function mouthPaint(c, outline, model, sound) {
  const { left, right, actor, height, turn } = model
  const { open, teeth, tongue, tuck, press, round } = sound
  const w = right - left,
    stroke = w * (0.023 + 0.01 * press)
  const [x, y] = outline[20],
    tint = actor === 'Abhimanyu' ? '#51231f' : '#3d1a19'
  const inside = new Path2D()
  const upper = new Path2D()
  for (const [x, y] of outline) {
    inside.lineTo(x, y)
    upper.lineTo(x, y)
  }
  for (let i = outline.length - 1; i >= 0; i--) inside.lineTo(outline[i][2], outline[i][3])
  inside.closePath()
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const shade = c.createLinearGradient(x, y, x, y + height)
  shade.addColorStop(0, '#21121b')
  shade.addColorStop(0.68, '#491c20')
  shade.addColorStop(1, '#6e2c2a')
  c.fillStyle = shade
  c.fill(inside)
  c.strokeStyle = tint
  c.lineWidth = stroke
  c.stroke(inside)
  if (open > 0.035) {
    c.save()
    c.clip(inside)
    c.translate(x, y)
    c.rotate(Math.atan((model.rest[10] - model.rest[0]) / w))
    c.scale(w, height)
    c.beginPath()
    c.ellipse(
      turn * 0.07,
      open * (1.125 + round * 0.14 - tongue * 0.56),
      0.335,
      0.31 * open + 0.037 * tongue,
      0,
      0,
      Math.PI * 2,
    )
    c.fillStyle = '#8e3936'
    c.fill()
    if (teeth > 0.72) {
      c.globalAlpha = (teeth - 0.72) * 1.93 * (1 - tuck)
      c.fillStyle = '#ad7061'
      c.beginPath()
      c.ellipse(0, open + 0.13, 0.32, 0.2, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = Math.min(1, 0.4 + teeth) * (1 - 0.52 * round)
    const edge = 0.008 + teeth * (0.295 + 0.049 * tuck)
    const tooth = c.createLinearGradient(-0.425, 0, 0.425, 0)
    tooth.addColorStop(0, '#70382f')
    tooth.addColorStop(0.51 + turn * 0.155, actor === 'Abhimanyu' ? '#ffdab1' : '#edbf96')
    tooth.addColorStop(1, '#7f4032')
    c.fillStyle = tooth
    c.beginPath()
    c.moveTo(-0.397, -0.295)
    c.lineTo(-0.354, edge + 0.05)
    c.quadraticCurveTo(turn * 0.078, edge - 0.046, 0.372, edge + 0.053)
    c.lineTo(0.394, -0.293)
    c.fill()
    c.restore()
  }
  c.strokeStyle = tint
  c.lineWidth = 0.73 * stroke
  c.stroke(upper)
  c.restore()
}

export function faceRig(root, order, bounds, paint, depth, angle) {
  const model = mouths[angle]
  const animate = skinMesh(root, order, bounds, paint, depth, model, angle)
  const { left, right, rest } = model
  const w = right - left
  const oral = cel(root, order + 0.3, [left - w * 0.32, rest[5] - w * 0.48, 1.64 * w, 1.26 * w], null, {
    dynamic: true,
    depth,
    density: w < 70 ? 3 : 1.9,
    segments: [38, 22],
  })
  const lids = eyes(root, order + 0.2, depth, angle)
  return (time, voice) => {
    const sound = voice?.speech?.(model.actor) ?? articulation(model.actor, time, voice),
      pose = acting(angle, time)
    const outline = []
    animate(pose, sound, outline)
    oral.redraw((c) => mouthPaint(c, outline, model, sound))
    lids(pose)
    return pose
  }
}
