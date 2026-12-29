import { PI, sin, cos, smooth, lerp, max, min, V, sat } from './mesh.js'
export const cueList = [
  [3.38, 'windup'],
  [4.1, 'roll'],
  [4.32, 'swing'],
  [5.43, 'windup'],
  [6.09, 'guard'],
  [6.46, 'parry'],
  [7.93, 'swing'],
  [8.29, 'strike'],
]
export const rise = (v, a, b) => smooth(v, a, b)
export const pulse = (v, a, b, c, d) => rise(v, a, b) * (1 - rise(v, c, d))
const hit = (v, t) => pulse(v, t - 0.018, t + 0.016, t + 0.045, t + 0.25)
export const mix = (a, b, u) => a.map((x, i) => lerp(x, b[i], u))

// Actions are expressed as foot, grip and guard targets. The same solver
// drives the ten-second shot and the player-controlled fight.
export function abhimanyu(H, t, A) {
  const { dodge = 0, guard = 0, attack = -1, hurt = 0, feet, sole, move = 0, phase = 0, ready = 1 } = A
  const high = pulse(attack, 0, 0.32, 0.34, 0.57)
  const follow = pulse(attack, 0.32, 0.65, 0.69, 1)
  const reach = pulse(attack, 0.33, 0.53, 0.56, 0.79)
  const arc = rise(attack, 0.31, 0.73)
  const wave = sin(t * 2.6)
  const lean = 0.069 + 0.24 * dodge + 0.23 * reach + 0.12 * guard - 0.29 * hurt
  let grip = [-0.402 + 0.026 * wave, 1.014 + 0.025 * wave + 0.029 * move * sin(phase), 0.264 + 0.12 * ready]
  let tip = [-0.25, 0.56 + 0.14 * ready, 0.79]
  grip = mix(grip, [-0.44, 0.89, 0.26], dodge)
  grip = mix(grip, [-0.089, 1.23, 0.536], guard)
  tip = mix(tip, [0.66, 0.73, 0.13], guard)
  grip = mix(grip, [-0.52, 1.814, 0.003], high)
  grip = mix(grip, [-0.49 + 0.91 * arc, 1.57 - 0.64 * arc, 0.255 + 0.63 * sin(PI * arc)], max(reach, follow))
  tip = mix(tip, [-0.53, 0.84, -0.51], high)
  tip = mix(tip, [-cos(PI * arc), 0.5 - arc * 1.24, sin(PI * arc)], max(reach, follow))
  let cover = mix([0.32, 1.13, 0.375], [0.276, 1.286, 0.519], ready)
  cover = mix(cover, [0.215, 0.965, 0.39], dodge)
  cover = mix(cover, [0.412, 1.159, 0.385], guard)
  cover = mix(cover, [0.523, 1.228, -0.126], follow)
  const normal = mix([0.62, 0.055, 1], [1, 0.05, 0.31], follow)
  H.pose(t, {
    hip:
      0.924 -
      0.046 * ready -
      0.229 * dodge -
      0.069 * guard -
      0.105 * reach -
      0.067 * hurt +
      move * 0.027 * cos(phase * 2),
    yaw: -0.32 - 0.35 * high + 1.16 * follow - 0.18 * guard,
    tilt: -0.069 + 0.32 * dodge + 0.18 * reach - 0.19 * hurt,
    bend: lean,
    forward: 0.052 * guard + 0.048 * reach,
    look: wave * 0.031 - 0.089 * dodge,
    grip,
    facing: tip,
    cover,
    normal,
    swing: -0.7 - 0.75 * arc,
    feet,
    sole,
    hit: hurt,
  })
}
export function spearman(C, t, A) {
  const { draw = 0, jab = 0, deflect = 0, stagger = 0, hurt = 0, recoil = 0, feet, sole, move = 0, phase = 0 } = A
  const wave = sin(t * 2.23)
  let grip = [-0.391, 1.02 + 0.021 * wave + 0.047 * sin(phase) * move, 0.294]
  let facing = [0.138, 0.58 + 0.074 * wave, 0.84]
  grip = mix(grip, [-0.451, 1.231, -0.21], draw)
  facing = mix(facing, [0.244, 0.035, 1], draw)
  grip = mix(grip, [-0.179, 1.194, 0.594], jab)
  facing = mix(facing, [0.101, 0.062, 1], jab)
  grip = mix(grip, [-0.568, 1.504, 0.122], deflect)
  facing = mix(facing, [-0.667, 0.83, 0.18], deflect)
  grip = mix(grip, [-0.557, 0.959, 0.106], stagger)
  facing = mix(facing, [-0.49, -0.279, 0.78], stagger)
  const cover = mix([0.45, 1.113, 0.321], [0.469, 1.159, 0.489], draw)
  C.pose(t, {
    hip: 0.873 - 0.072 * draw - 0.122 * jab - 0.078 * stagger - 0.152 * recoil + 0.026 * move * cos(phase * 2),
    yaw: -0.38 - 0.35 * draw + 0.94 * jab + 0.12 * stagger,
    tilt: 0.057 + 0.051 * draw - 0.17 * jab + 0.226 * recoil,
    bend: 0.079 + 0.208 * jab - 0.224 * deflect - 0.41 * recoil + 0.171 * stagger,
    forward: 0.071 * jab - 0.048 * recoil,
    grip,
    facing,
    cover: mix(cover, [0.636, 0.898, -0.22], max(jab, stagger, deflect, recoil)),
    normal: [0.52 + 0.51 * jab, 0.03, 1],
    hit: hurt,
    feet,
    sole,
  })
}
// Transfer weight before lifting the trailing foot. Hold the other sole
// in arena coordinates until that step is complete.
function strides(t, origin, steps, enemy = false) {
  const pos = origin.clone()
  const feet = [
      [-0.219, 0.101, -0.214],
      [0.216, 0.101, 0.236],
    ],
    sole = [0, 0]
  const sign = enemy ? -1 / 1.095 : 1
  let motion = 0
  for (const [a, b, x, z, lead, lift] of steps) {
    const u = sat((t - a) / (b - a)),
      travel = smooth(u, 0, 1)
    pos.x += travel * x
    pos.z += travel * z
    motion += sin(u * PI)
    for (let i = 0; i < 2; i++) {
      const v = i === lead ? sat(u / 0.62) : sat((u - 0.41) / 0.59)
      const d = sign * (smooth(v, 0, 1) - travel)
      feet[i][0] += x * d
      feet[i][2] += z * d
      feet[i][1] += lift * sin(PI * v)
      sole[i] += 0.26 * sin(PI * v) * cos(PI * v)
    }
  }
  return { pos, feet, sole, move: motion, phase: t * 8 }
}
const _heroOrigin = new V(0, 0, -1.43),
  _foeOrigin = new V(0.052, 0, 2.92),
  _look = new V(),
  _camOff = new V()
export function rehearse(t, H, C, camera) {
  const dodge = pulse(t, 4.03, 4.407, 4.6, 5.19)
  const parry = pulse(t, 6.043, 6.41, 6.59, 7.35)
  const attack = (t - 7.44) / 1.59
  const draw = pulse(t, 3.36, 3.94, 4.08, 4.47) + pulse(t, 5.43, 6.061, 6.125, 6.46)
  const jab = pulse(t, 4.058, 4.452, 4.634, 5.25) + pulse(t, 6.107, 6.46, 6.53, 6.912)
  const deflect = pulse(t, 6.481, 6.976, 7.155, 7.898)
  const stagger = pulse(t, 7.068, 7.53, 8.187, 8.33) + pulse(t, 8.71, 9.32, 9.45, 10.72)
  const recoil = pulse(t, 8.284, 8.544, 8.693, 9.33)
  const hero = strides(t, _heroOrigin, [
    [2.17, 3.14, 0, 0.36, 1, 0.099],
    [4.02, 4.716, -0.877, -0.216, 0, 0.156],
    [4.98, 5.91, 0.715, 0.244, 1, 0.093],
    [7.59, 8.562, 0.108, 0.726, 0, 0.135],
  ])
  const foe = strides(
    t,
    _foeOrigin,
    [
      [1.93, 2.632, 0, -0.632, 1, 0.1],
      [2.62, 3.36, 0, -0.541, 0, 0.081],
      [4.062, 4.687, 0, -0.624, 0, 0.107],
      [4.85, 5.48, -0.101, 0.974, 1, 0.086],
      [6.086, 6.712, 0.03, -0.231, 0, 0.117],
      [6.85, 7.56, 0, -0.462, 1, 0.065],
      [8.29, 8.93, 0.147, 0.777, 0, 0.153],
      [8.879, 9.422, 0.018, 0.31, 1, 0.078],
    ],
    true,
  )
  H.root.position.copy(hero.pos)
  H.root.rotation.y = 0.046 + 0.32 * dodge - 0.053 * parry
  C.root.position.copy(foe.pos)
  C.root.rotation.y = PI + 0.026 * parry + 0.055 * dodge
  abhimanyu(H, t, { ...hero, dodge, guard: parry, attack, ready: rise(t, 1.04, 3.19) })
  spearman(C, t, { ...foe, draw, jab, deflect, stagger, recoil, hurt: hit(t, 8.29) })
  const orbit = smooth(t, 0, 3.28)
  const angle =
    -0.336 -
    2.279 * orbit +
    0.712 * smooth(t, 3.311, 6.597) +
    0.362 * pulse(t, 6.67, 8.21, 8.49, 9.695) -
    0.445 * smooth(t, 8.46, 10)
  _look.lerpVectors(hero.pos, foe.pos, 0.46 * smooth(t, 1.38, 3.32))
  _look.y = 1.572 - 0.61 * smooth(t, 0.27, 3.12) + 0.019 * pulse(t, 5.58, 6.46, 6.84, 7.59)
  // Distinct camera impact feel: crisp tight metallic tick on parry (6.46), heavier directional thud on counter (8.29).
  const parryKick = pulse(t, 6.45, 6.475, 6.5, 6.62)
  const counterKick = pulse(t, 8.28, 8.315, 8.36, 8.56)
  const radius =
    1.219 +
    3.584 * smooth(t, 0.09, 3.169) -
    0.763 * pulse(t, 5.372, 6.461, 6.752, 7.636) -
    0.334 * pulse(t, 7.754, 8.228, 8.42, 9.511) -
    0.075 * parryKick +
    0.095 * counterKick
  const parryShakeY = parryKick * 0.024 * cos(118 * t)
  const parryShakeX = parryKick * 0.028 * sin(96 * t)
  const counterShakeY = counterKick * (-0.042 + 0.026 * cos(52 * t))
  const counterShakeX = counterKick * (0.048 * sin(44 * t))
  _camOff.set(sin(angle) * radius, 0, cos(angle) * radius)
  camera.position.copy(_look).add(_camOff)
  camera.position.y =
    1.461 -
    0.38 * pulse(t, 0.39, 1.68, 1.81, 2.718) +
    0.43 * orbit -
    0.57 * pulse(t, 5.172, 6.476, 6.71, 7.925) +
    parryShakeY +
    counterShakeY
  _look.x += parryShakeX + counterShakeX
  _look.y += counterShakeY * 0.45
  camera.fov = (35 + 3 * orbit) * min(1.79, max(1, (0.87 + 0.59 * orbit) / camera.aspect))
  camera.updateProjectionMatrix()
  camera.lookAt(_look)
}
