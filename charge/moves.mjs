import { envelope, ramp } from './encounters.mjs'
const { sin, cos, PI } = Math
const mix = (x, y, f) => x + (y - x) * f
export function blendPose(pose, keys, w) {
  for (const [k, v] of Object.entries(keys)) {
    if (Array.isArray(v)) pose[k] = v.map((x, i) => mix(pose[k][i], x, w))
    else pose[k] = mix(pose[k] ?? 0, v, w)
  }
}

// Pose clocks are relative to the player's actual contact. The camera follows
// the wider scene, so rapid inputs and timeouts both rejoin the same track.
export function movement(g) {
  const s = g.t,
    r = g.results
  const age = (id) => s - (r[id]?.at ?? 1000)
  const done = (id, d = 0.29) => ramp(age(id), 0, d)
  const win = (id, d) => (r[id]?.ok ? done(id, d) : 0)
  const lose = (id, d) => (!r[id]?.ok ? done(id, d) : 0)
  const impact = (id, span = 0.72) => envelope(age(id), 0, 0.16, 0.22, span)
  const wheel = envelope(s, 19.15, 20.44, 22.46, 23.6)
  const spear = envelope(s, 31.4, 32.46, 38.56, 39.5)
  const board = envelope(s, 46.45, 47.46, 54.95, 56)
  const lock = wheel + spear + board
  const recoil = g.feedback?.ok === false ? impact(g.feedback.step.id) : 0
  const dive = ramp(s, 19.95, 20.74) * (1 - 0.38 * win('brace', 0.5))
  const drop = dive + 0.31 * lose('brace') + 0.04 * sin(16 * s)
  const grab = win('catch') + 0.44 * lose('catch')
  const strain = g.pressure + 0.046 * sin(s * 25) * g.pressure
  const snap = win('snap', 0.24)
  const shove = impact('snap')
  const lunging = ramp(s, 31.83, 33.79)
  const leap = ramp(s, 46.64, 47.65)
  const duck = win('duck', 0.25) * (1 - ramp(s, 49.04, 49.57))
  const trap = win('trap') * (1 - ramp(s, 52.59, 53.28))
  const punch = win('strike', 0.17) * (1 - ramp(age('strike'), 0.2, 0.61))
  const stagger = win('strike', 0.25) * (1 - ramp(age('strike'), 0.34, 0.95))
  const launch = win('throw', 0.35) + lose('throw', 0.53)
  const swing = impact('throw', 0.94)
  const hurl = win('throw', 0.33) * swing
  const fallTime = Math.max(0, age('throw') - 0.135)
  const fly = r.throw?.ok ? fallTime : Math.max(0, fallTime - 0.08)
  const fall = r.throw?.ok ? 1 : 0.54
  const reach = ramp(s, 47.25, 48.45) * (1 - ramp(s, 48.87, 49.58))
  const load = envelope(s, 52.15, 52.82, 53.14, 54.29) * (1 - launch)
  const jab = envelope(s, 48.34, 48.84, 49.02, 49.36)
  const wheelContact = envelope(s, 19.24, 20.18, 22.38, 23.74)
  const lockWheels = wheelContact + envelope(s, 31.25, 32.31, 37.65, 39.85) + envelope(s, 45.56, 46.63, 47.41, 49.41)
  let hero = {},
    captain = {},
    hx = 0,
    hz = 0,
    angle = 1.52
  if (wheel) {
    hx = 0.21 + 0.32 * drop
    hz = 0.142 * drop
    angle = 1.37
    hero = {
      hip: 0.838 - 0.296 * drop,
      hipYaw: -0.14,
      chestYaw: -0.16,
      bend: 0.37 + 0.59 * drop,
      tilt: -0.22 * drop - 0.28 * recoil,
      grip: [-0.19, 0.48 - 0.112 * drop, 0.604],
      cover: [0.206, 0.502 - 0.117 * drop, 0.556],
      gripPole: [-0.88, -0.16, -0.39],
      look: -0.21 + 0.18 * win('brace'),
      grit: 1,
    }
    captain = {
      yaw: 0.55,
      bend: 0.32 + 0.06 * sin(9 * s),
      cover: [0.29, 1.19, 0.62],
      grip: [-0.31, 1.22, 0.22],
      facing: [0, 0.51, 1],
    }
  }
  if (spear) {
    hx = 0.092 + 0.057 * grab - 0.13 * strain
    angle = 1.48
    const force = 0.054 * sin(s * 18) * grab
    const shaft = 1.324 + force - 0.061 * strain - 0.29 * shove
    const extend = 0.525 - 0.088 * strain + 0.051 * grab
    hero = {
      hip: 0.817 - 0.103 * strain + 0.023 * sin(14 * s),
      hipYaw: -0.184,
      chestYaw: -0.12 - 0.21 * strain + 0.36 * shove,
      bend: 0.18 + 0.275 * lunging - 0.47 * strain - 0.31 * recoil + 0.344 * shove,
      tilt: 0.11 * strain - 0.32 * shove,
      grip: [-0.017, shaft - 0.198 * (1 - grab) - 0.32 * snap, extend - 0.241 - 0.105 * snap],
      cover: [0.094, shaft + 0.046 * grab + 0.138 * snap, extend + 0.152 + 0.093 * snap],
      gripPole: [-0.88, -0.53, -0.12],
      look: -0.081,
      grit: 0.94,
      brow: 0.96,
    }
    captain = {
      hip: 0.839 - 0.161 * strain,
      yaw: 0.253 - 0.51 * lunging,
      forward: 0.106 + 0.125 * strain,
      bend: 0.118 + 0.185 * lunging + 0.28 * strain - 0.74 * shove,
      tilt: -0.231 * shove,
      grip: [0.145, 1.17 + 0.044 * sin(18 * s) - 0.16 * shove, 0.43 + 0.27 * lunging - 0.14 * shove],
      facing: [0, 0.015 + 0.32 * shove, 1],
      cover: [0.42, 0.94 - 0.21 * strain, 0.18],
    }
  }
  if (board) {
    angle = 1.47 + 0.31 * hurl
    hx = 0.053 + 0.115 * punch - 0.069 * trap + 0.16 * hurl
    hz = 0.155
    const push = 0.161 * trap + 0.275 * punch + 0.255 * hurl
    hero = {
      hip: 0.825 - 0.311 * duck - 0.12 * load + 0.084 * hurl,
      hipYaw: -0.18 + 0.3 * punch,
      chestYaw: -0.26 + 0.22 * trap + 0.59 * punch + 0.49 * hurl,
      bend: 0.13 + 0.801 * duck + 0.35 * load + 0.286 * punch - 0.39 * recoil + 0.46 * hurl,
      tilt: -0.334 * duck + 0.18 * trap - 0.12 * punch + 0.222 * swing,
      forward: push * 0.32,
      look: -0.15 + 0.22 * punch,
      grip: [
        -0.295 + 0.259 * punch,
        1.24 - 0.414 * duck + 0.235 * punch + 0.09 * hurl - 0.178 * load,
        0.242 + 0.5 * punch + 0.458 * hurl + 0.19 * load,
      ],
      cover: [
        0.149,
        1.346 - 0.383 * duck + 0.19 * trap - 0.216 * load + 0.124 * hurl,
        0.395 + 0.193 * trap + 0.31 * hurl + 0.08 * load,
      ],
      gripPole: [-0.85, -0.66, -0.113],
      grit: 0.95,
      brow: 1,
    }
    captain = {
      hip: 0.89 - 0.235 * sin(PI * leap) - 0.184 * load - 0.15 * trap,
      yaw: 0.31 - 0.55 * jab + 0.41 * trap - 0.53 * launch,
      bend: 0.19 + 0.235 * reach + 0.23 * jab - 0.63 * stagger + 0.37 * load - 0.72 * launch,
      tilt: 0.205 * trap - 0.268 * stagger - 0.178 * launch,
      forward: 0.086 * reach + 0.04 * trap - 0.086 * stagger,
      grip: [
        -0.196 + 0.208 * jab,
        1.58 + 0.389 * reach - 0.56 * jab - 0.27 * trap - 0.219 * load,
        0.26 + 0.435 * jab + 0.26 * trap + 0.33 * launch,
      ],
      cover: [0.232 + 0.187 * launch, 1.21 - 0.18 * load + 0.466 * launch, 0.484 - 0.231 * stagger],
      facing: [0, 0.2, 1],
      normal: [-0.16, 0.01, 1],
    }
  }
  return {
    s,
    wheel,
    spear,
    board,
    lock,
    hero,
    captain,
    hx,
    hz,
    angle,
    lockWheels,
    drop,
    launch,
    fly,
    fall,
    leap,
    lunging,
    grab,
    strain,
    snap,
    shove,
    duck,
    hurl,
    punch,
    trap,
    recoil,
    shatterAge: age('snap'),
    lift: sin(PI * leap),
    land: envelope(s, 47.32, 47.65, 47.7, 48.1),
  }
}

export function frameFight(m, position, look, fov, portrait) {
  if (!m.lock) return fov
  // Track the axle down, then move up the shaft into an eye-level two shot.
  const push = (w, x, y, z, lx, ly, lz, to) => {
    // Blend the two view axes at matching lengths to keep a constant pan speed.
    const radius = Math.hypot(look.x - position.x, look.y - position.y, look.z - position.z)
    const endZ = z + 2.42 * portrait
    const factor = Math.hypot(lx - x, ly - y, lz - endZ) / radius
    look.sub(position).multiplyScalar(factor).add(position)
    position.x = mix(position.x, x, w)
    position.y = mix(position.y, y, w)
    position.z = mix(position.z, z + 2.42 * portrait, w)
    look.x = mix(look.x, lx, w)
    look.y = mix(look.y, ly, w)
    look.z = mix(look.z, lz, w)
    fov = mix(fov, to + 21 * portrait, w)
  }
  if (m.wheel) {
    const dip = envelope(m.s, 19.4, 20.37, 21.23, 22.68)
    push(m.wheel, 0.68 + 0.29 * dip, 2.09 - 0.67 * dip, 2.08 - 0.18 * dip, 0.71, 1.68 - 0.38 * dip, -0.07, 53)
  }
  if (m.spear) {
    const pull = envelope(m.s, 32.2, 35.84, 36.95, 38.39)
    push(
      m.spear,
      0.37 + 0.57 * pull,
      2.29 - 0.19 * pull,
      2.22 - 0.134 * pull,
      0.568,
      2.066 + 0.03 * m.strain,
      -0.16,
      46 - 3 * pull + 5 * m.shove,
    )
  }
  if (m.board) {
    const chase = ramp(m.s, 46.5, 48.18)
    const follow = ramp(m.fly, 0, 0.68)
    push(
      m.board,
      1.11 - 0.99 * chase + 0.14 * m.hurl + 0.44 * follow,
      2.05 + 0.14 * chase - 0.145 * m.duck + 0.78 * follow,
      2.61 - 0.71 * chase + 0.98 * m.launch + 1.02 * follow,
      0.89 - 0.846 * chase + 0.67 * m.launch + 0.46 * follow,
      2.19 - 0.115 * m.duck - 0.14 * m.launch - 0.54 * follow,
      0.104 + 0.43 * follow,
      54 - 7 * chase + 13 * m.launch,
    )
  }
  return fov
}
