import * as T from 'three'
import {
  sculpt,
  V,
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
import { outfit, shoulder, skirt, shield, blade } from './gear.js'
import { sculptHead } from './head.js'
import { finish } from './shading.js'
const down = new V(0, -1, 0),
  up = new V(0, 1, 0),
  front = new V(0, 0, 1)
const _axis = new V(),
  _hinge = new V(),
  _finish = new V(),
  _dir = new V(),
  _pole = new V(),
  _h = new V(),
  _target = new V(),
  _rib = new V(),
  _thigh = new V(),
  _upperQ = new T.Quaternion(),
  _invPelvisQ = new T.Quaternion()
function chain(builder, leg, s, enemy, cloth, skin) {
  const { lathe, grid, band, tube, ell, bone } = builder
  const label = (s < 0 ? 'Right ' : 'Left ') + (leg ? 'leg' : 'arm')
  const upper = bone(label),
    lower = bone(label + ' lower'),
    end = bone(label + (leg ? ' foot' : ' fist'))
  const skinJoint = bone(label + ' skin')
  const a = leg ? 0.442 : 0.311,
    b = leg ? 0.439 : 0.334
  const width = enemy ? 1.18 : 1
  let plate
  if (leg) {
    const pants = enemy ? paint(0x532534) : indigo
    lathe(
      [upper, skinJoint],
      pants,
      [
        [-0.55, 0.069, 0.072],
        [-0.501, 0.078, 0.081],
        [-0.472, 0.091, 0.089],
        [-0.446, 0.085, 0.084],
        [-0.404, 0.1, 0.109],
        [-0.379, 0.098, 0.102],
        [-0.327, 0.117, 0.12],
        [-0.263, 0.108, 0.113],
        [-0.14, 0.112, 0.115],
        [0, 0.104, 0.102],
        [0.058, 0.079, 0.071],
      ],
      24,
      (p, A, v) => {
        const f = cos(38 * v + 3 * sin(A + 0.33) + 2 * cos(A * 3 + v * 4)),
          z = sin(9 * A + v * 6)
        const scale = width * (1 + 0.056 * f + 0.041 * z)
        p[0] *= scale
        p[2] *= scale
        p[3] = 0.89 + 0.09 * f + 0.08 * z
        p[6] = smooth(-p[1], 0.344, 0.508)
        return p
      },
      0,
      tau,
      4,
    )
    lathe(
      lower,
      leather,
      [
        [-0.475, 0.053, 0.05],
        [-0.394, 0.046, 0.056],
        [-0.291, 0.052, 0.061],
        [-0.14, 0.081, 0.09],
        [-0.05, 0.074, 0.074],
      ],
      20,
    )
    for (let i = 0; i < 10; i++) {
      const y = -0.438 + 0.038 * i,
        r = 0.052 + 0.031 * smooth(y, -0.36, -0.124)
      band(lower, i % 2 ? tint(leather, 1.17) : tint(leather, 0.85), y, r, r + 0.01, 0.03, 0.004)
    }
    const plate = (u, v) => {
      const A = (u - 0.5) * 3.91,
        r = 0.061 + 0.026 * v + 0.008 * sin(PI * v)
      return [...polar(A, r, r + 0.016, -0.382 + v * (0.266 + 0.062 * cos(A))), 0.85 + 0.14 * sin(A * 5)]
    }
    grid(lower, brass, 16, 11, plate)
    for (const edge of [0, 0.91])
      grid(lower, gold, 16, 3, (u, v) => {
        let p = plate(u, v * 0.084 + edge)
        p[0] *= 1.029
        p[2] *= 1.038
        return p
      })
    tube(
      lower,
      gold,
      [
        [0, -0.388, 0.078],
        [0, -0.235, 0.102],
        [0, -0.062, 0.107],
      ],
      0.005,
    )
    lathe(
      end,
      tint(leather, 0.84),
      [
        [-0.094, 0.056, 0.121, 0, 0.052],
        [-0.067, 0.065, 0.14, 0, 0.067],
        [-0.041, 0.062, 0.139, 0, 0.068],
        [-0.014, 0.057, 0.101, 0, 0.033],
        [0.025, 0.054, 0.062],
        [0.088, 0.051, 0.054],
      ],
      24,
    )
    band(end, ink, -0.089, 0.064, 0.14, 0.024, 0.006, 0, 0.068)
    for (let i = 0; i < 4; i++) {
      const z = 0.056 + i * 0.031
      tube(
        end,
        leather,
        [
          [-0.053, -0.057, z],
          [0, 0.012 - i * 0.013, z + 0.009],
          [0.053, -0.057, z + 0.019],
        ],
        0.009,
        6,
        9,
      )
    }
  } else {
    // The same vertices are shared across the elbow. The two sets of bone
    // weights roll the skin from the humerus to the forearm across the crease.
    lathe(
      [upper, skinJoint],
      skin,
      [
        [-0.61, 0.036, 0.041],
        [-0.54, 0.045, 0.048],
        [-0.423, 0.063, 0.073],
        [-0.372, 0.064, 0.07],
        [-0.335, 0.053, 0.053],
        [-0.31, 0.052, 0.05],
        [-0.281, 0.054, 0.055],
        [-0.226, 0.066, 0.077],
        [-0.16, 0.078, 0.076],
        [-0.086, 0.081, 0.092],
        [0, 0.089, 0.087],
        [0.065, 0.035, 0.037],
      ],
      24,
      (p, A, v) => {
        const flex = 1 + 0.045 * sin(3 * A + v * 9)
        p[0] *= width * flex
        p[2] *= width * flex
        p[3] = 0.98 + 0.044 * sin(4 * A + v * 7)
        p[6] = smooth(-p[1], 0.237, 0.391)
        const sleeveOcc = 0.72 + 0.28 * smooth(-p[1], 0.13, 0.24)
        const bracerOcc = 1 - 0.22 * exp(-(((-p[1] - 0.43) / 0.05) ** 2))
        p[7] = sleeveOcc * bracerOcc
        return p
      },
      0,
      tau,
      2,
    )
    lathe(
      upper,
      cloth,
      [
        [-0.159, 0.078 * width],
        [-0.146, 0.087 * width],
        [-0.08, 0.096 * width],
        [0, 0.096 * width],
        [0.069, 0.068 * width],
      ],
      24,
      (p) => {
        p[7] = 0.64 + 0.36 * smooth(-p[1], 0.02, 0.145)
        return p
      },
    )
    band(upper, tint(cloth, 1.34), -0.148, 0.088 * width, 0.09 * width, 0.023)
    lathe(
      lower,
      brass,
      [
        [-0.275, 0.046 * width, 0.049 * width],
        [-0.238, 0.051 * width, 0.053 * width],
        [-0.137, 0.064 * width, 0.072 * width],
        [-0.109, 0.072 * width, 0.077 * width],
      ],
      16,
    )
    for (let i = 0; i < 4; i++) {
      let r = [0.052, 0.054, 0.069, 0.074][i] * width
      band(lower, i === 1 ? bronze : gold, [-0.27, -0.247, -0.137, -0.112][i], r, r + 0.005, 0.015)
    }
    ell(end, skin, 0, 0, -0.016, 0.048 * width, 0.064 * width, 0.043 * width)
    for (let j = 0; j < 4; j++) {
      const y = (j - 1.5) * 0.029
      ell(end, tint(skin, 1 - j * 0.027), 0.012 * s, y, 0.013, 0.043 * width, 0.019, 0.031 * width, s * 0.04)
    }
    ell(end, skin, -0.027 * s, 0.029, 0.018, 0.023, 0.046, 0.024, 0.6 * s)
    plate = bone(label + ' shoulder')
    shoulder(builder, plate, enemy, s)
  }
  // Both bones have their bind transforms at the root. Offset lower by
  // the rotated bind length to put the shared crease exactly at the hinge.
  function reach(start, target, pole) {
    _axis.subVectors(target, start)
    const d = T.MathUtils.clamp(_axis.length(), 0.044, a + b - 0.0001)
    _axis.normalize()
    const extend = (a * a - b * b + d * d) / (2 * d)
    _hinge.copy(start).addScaledVector(_axis, extend)
    _pole.copy(pole).addScaledVector(_axis, -pole.dot(_axis)).normalize()
    _hinge.addScaledVector(_pole, Math.sqrt(max(0, a * a - extend * extend)))
    _finish.copy(start).addScaledVector(_axis, d)
    upper.position.copy(start)
    _dir.subVectors(_hinge, start).normalize()
    upper.quaternion.setFromUnitVectors(down, _dir)
    lower.position.copy(_hinge)
    _dir.subVectors(_finish, _hinge).normalize()
    lower.quaternion.setFromUnitVectors(down, _dir)
    skinJoint.quaternion.copy(lower.quaternion)
    skinJoint.position.copy(down).multiplyScalar(-a).applyQuaternion(lower.quaternion).add(_hinge)
    end.position.copy(_finish)
    if (leg) end.rotation.set(0, s * 0.24, 0)
    if (plate) {
      plate.position.copy(start)
      plate.quaternion.identity().slerp(upper.quaternion, 0.51)
    }
  }
  return { reach, end, upper, lower }
}
export function warrior(U, enemy = false, armed = true) {
  const builder = sculpt(),
    { bone, root } = builder
  const cloth = enemy ? red : indigo,
    skin = paint(enemy ? 0xa55533 : 0xc16a45, 2)
  const pelvis = bone('Hips'),
    chest = bone('Spine', pelvis),
    head = bone('Head', chest)
  sculptHead(builder, head, enemy, skin)
  outfit(builder, pelvis, chest, enemy, cloth, skin)
  const panels = Array.from({ length: enemy ? 9 : 7 }, (_, k) => {
    const b = bone('Skirt ' + k, pelvis)
    skirt(builder, b, k, enemy, cloth)
    return b
  })
  const legs = [-1, 1].map((s) => chain(builder, true, s, enemy, cloth, skin))
  const arms = [-1, 1].map((s) => chain(builder, false, s, enemy, cloth, skin))
  const weapon = arms[0].end,
    guard = arms[1].end
  if (armed) blade(builder, weapon, enemy)
  const dhal = bone('Dhal', guard)
  shield(builder, dhal, enemy)
  const mat = finish(U),
    mesh = builder.finish(mat)
  mesh.layers.enable(1)
  const quiver = root.getObjectByName('Quiver')
  if (quiver) {
    quiver.position.set(0.023, 0.054, -0.185)
    quiver.rotation.z = 0.458
  }
  head.position.set(0, 0.649, 0.016)
  const size = enemy ? 1.095 : 1
  root.scale.setScalar(size)
  function pose(t, P = {}) {
    const {
      hip = 0.912,
      yaw = enemy ? 0.31 : 0.38,
      bend = 0.08,
      tilt = 0,
      shift = 0,
      forward = 0,
      look = 0,
      feet = [
        [-0.238, 0.106, -0.221],
        [0.232, 0.106, 0.233],
      ],
      sole = [0, 0],
      grip = enemy ? [-0.345, 1.043, 0.247] : [-0.392, 1.035, 0.348],
      facing = enemy ? [-0.02, 0.36, 1] : [-0.22, 0.83, 0.64],
      cover = [0.298, 1.24, 0.489],
      normal = [0.36, 0.04, 1],
      swing = 0,
      hit = 0,
    } = P
    mat.uniforms.heat.value = hit
    const breath = 0.009 * sin(t * (enemy ? 2.45 : 2.91))
    pelvis.position.set(shift, hip, forward)
    pelvis.rotation.set(0, yaw * 0.55, 0)
    chest.position.set(0, 0.074 + breath, 0)
    chest.rotation.set(bend + breath, yaw * 0.45, tilt, 'YXZ')
    head.rotation.set(-bend * 0.64 - 0.04, look - yaw * 0.94, tilt * -0.59, 'YXZ')
    _upperQ.copy(pelvis.quaternion).multiply(chest.quaternion)
    _rib.copy(chest.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1
      _h.set(s * 0.102, 0, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      _target.set(feet[i][0], feet[i][1], feet[i][2])
      _dir.set(s * 0.55, 0, 1)
      legs[i].reach(_h, _target, _dir)
      legs[i].end.rotation.x = sole[i]
      _h.set(s * (enemy ? 0.255 : 0.223), 0.393, 0).applyQuaternion(_upperQ).add(_rib)
      const armT = i ? cover : grip
      _target.set(armT[0], armT[1], armT[2])
      _dir.set(s * 0.84, -1, -0.52)
      arms[i].reach(_h, _target, _dir)
    }
    _dir.set(facing[0], facing[1], facing[2]).normalize()
    weapon.quaternion.setFromUnitVectors(up, _dir)
    weapon.rotateY(swing)
    _dir.set(normal[0], normal[1], normal[2]).normalize()
    guard.quaternion.setFromUnitVectors(front, _dir)
    _invPelvisQ.copy(pelvis.quaternion).invert()
    for (let i = 0; i < panels.length; i++) {
      const b = panels[i]
      const a = (tau * i) / panels.length
      const side = sin(a) > 0 ? 1 : 0
      _thigh.copy(down).applyQuaternion(legs[side].upper.quaternion).applyQuaternion(_invPelvisQ)
      const swingAmt = max(0, _thigh.x * sin(a) + _thigh.z * cos(a))
      b.rotation.set(-swingAmt * cos(a) * 0.79 - 0.037 * sin(4 * t + i), 0, swingAmt * sin(a) * 0.58)
    }
    root.updateMatrixWorld(true)
  }
  pose(0)
  return { mesh, root, head, chest, weapon, guard, dhal, legs, size, pose }
}
