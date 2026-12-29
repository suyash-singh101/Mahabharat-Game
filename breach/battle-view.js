import * as T from 'three'
import {
  sculpt,
  paint,
  brass,
  gold,
  ink,
  steel,
  leather,
  bronze,
  V,
  PI,
  sin,
  cos,
  smooth,
} from '../duel3d/mesh.js'
import { pulse } from '../duel3d/action.js'
import { impacts } from '../duel3d/lens.js'

// Wingmen use their own low-poly articulated silhouettes. One skinned draw per
// soldier, sharing the selected art direction's bronze, fabric and steel shader.
function wingman(scene, C, slot) {
  const b = sculpt(),
    { root, ell, tube, lathe, band, bone } = b
  const coat = paint(slot < 0 ? 0x227675 : 0x424d89, 3),
    skin = paint(0xa15c3b, 2)
  const rib = bone('Mail'),
    head = bone('Helm', rib)
  head.position.y = 0.62
  lathe(
    rib,
    coat,
    [
      [-0.27, 0.3, 0.228],
      [-0.04, 0.19, 0.12],
      [0.1, 0.175, 0.122],
      [0.33, 0.25, 0.15],
      [0.46, 0.228, 0.112],
      [0.53, 0.073],
    ],
    14,
  )
  for (let i = 0; i < 5; i++)
    band(
      rib,
      i === 0 ? brass : bronze,
      0.066 + i * 0.071,
      0.2 + i * 0.015,
      0.135 + i * 0.006,
      0.056,
      0.009,
      0,
      0,
      12,
    )
  band(rib, brass, -0.255, 0.305, 0.234, 0.026)
  band(rib, leather, 0, 0.216, 0.146, 0.065)
  ell(rib, gold, 0, 0.012, 0.149, 0.054, 0.045, 0.018)
  ell(head, skin, 0, 0, 0, 0.118, 0.157, 0.114)
  ell(head, ink, 0, -0.095, 0.058, 0.108, 0.081, 0.075)
  ell(head, skin, 0, -0.032, 0.105, 0.089, 0.071, 0.043)
  ell(head, skin, 0, -0.036, 0.146, 0.022, 0.038, 0.024)
  for (const sign of [-1, 1]) {
    ell(head, bronze, sign * 0.111, -0.018, 0.059, 0.026, 0.095, 0.061, sign * -0.15, 8)
    ell(head, ink, sign * 0.04, -0.006, 0.141, 0.034, 0.008, 0.008, sign * 0.24, 8)
    ell(head, ink, sign * 0.034, -0.072, 0.141, 0.044, 0.012, 0.012, sign * -0.28, 8)
  }
  tube(
    head,
    coat,
    [
      [0, 0.19, 0],
      [0, 0.24, -0.04],
      [0, 0.206, -0.17],
      [0, 0.065, -0.262],
    ],
    0.048,
    6,
    9,
    (t) => 0.2 + sin(t * PI),
  )
  band(rib, brass, 0.407, 0.21, 0.14, 0.021)
  ell(rib, gold, 0, 0.333, 0.164, 0.062, 0.073, 0.013)
  ell(rib, coat, 0, 0.333, 0.177, 0.045, 0.051, 0.011)
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.33
    tube(
      rib,
      brass,
      [
        [0.202 * sin(a), -0.02, 0.152 * cos(a)],
        [0.25 * sin(a), -0.15, 0.192 * cos(a)],
        [0.298 * sin(a), -0.254, 0.23 * cos(a)],
      ],
      0.007,
      5,
      3,
    )
  }
  lathe(
    head,
    bronze,
    [
      [0.012, 0.149],
      [0.076, 0.138],
      [0.161, 0.092],
      [0.206, 0.018],
      [0.244, 0.006],
    ],
    12,
  )
  band(head, gold, 0.026, 0.154, 0.154, 0.034)
  ell(head, brass, 0, 0.072, 0.132, 0.024, 0.075, 0.025)
  const legs = [],
    arms = []
  for (const sign of [-1, 1]) {
    const leg = bone('Leg'),
      knee = bone('Greave', leg)
    legs.push({ leg, knee, sign })
    leg.position.set(sign * 0.129, 0.89, 0)
    knee.position.y = -0.415
    lathe(
      leg,
      ink,
      [
        [-0.473, 0.068],
        [-0.418, 0.098],
        [-0.2, 0.123],
        [0, 0.092],
      ],
      10,
    )
    lathe(
      knee,
      leather,
      [
        [-0.405, 0.056],
        [-0.32, 0.061],
        [-0.11, 0.086],
        [0.01, 0.068],
      ],
      10,
    )
    band(knee, bronze, -0.165, 0.088, 0.097, 0.218, 0.012, 0, 0, 10)
    ell(knee, leather, 0, -0.397, 0.059, 0.086, 0.079, 0.146)
    const shoulder = bone('Arm', rib),
      elbow = bone('Forearm', shoulder)
    shoulder.position.set(sign * 0.244, 0.378, 0)
    elbow.position.y = -0.3
    ell(shoulder, bronze, 0, 0.004, 0, 0.135, 0.119, 0.141, sign * 0.29)
    band(shoulder, gold, -0.041, 0.135, 0.14, 0.018, 0.004, 0, 0, 12)
    lathe(
      shoulder,
      skin,
      [
        [-0.354, 0.047],
        [-0.236, 0.071],
        [-0.13, 0.089],
        [0, 0.084],
      ],
      10,
    )
    lathe(
      elbow,
      bronze,
      [
        [-0.298, 0.047],
        [-0.075, 0.078],
        [0, 0.059],
      ],
      10,
    )
    ell(elbow, skin, 0, -0.319, 0, 0.06, 0.07, 0.07)
    arms.push({ shoulder, elbow })
  }
  const spear = bone('Lance')
  lathe(
    spear,
    leather,
    [
      [-0.66, 0.019],
      [1.162, 0.019],
    ],
    7,
  )
  for (const y of [-0.6, 0.92, 1, 1.11]) band(spear, brass, y, 0.026, 0.026, 0.054, 0.005, 0, 0, 8)
  lathe(
    spear,
    steel,
    [
      [1.14, 0.018],
      [1.25, 0.068, 0.028],
      [1.54, 0.001],
    ],
    6,
  )
  const shield = bone('Buckler')
  ell(shield, brass, 0, 0, 0, 0.304, 0.304, 0.066, 0, 16)
  ell(shield, coat, 0, 0, 0.023, 0.274, 0.274, 0.063, 0, 16)
  ell(shield, bronze, 0, 0, 0.069, 0.105, 0.105, 0.055)
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    ell(shield, gold, 0.218 * sin(a), 0.218 * cos(a), 0.061, 0.019, 0.019, 0.017, 0, 6)
    ell(shield, brass, 0.14 * sin(a), 0.14 * cos(a), 0.081, 0.028, 0.064, 0.009, -a, 6)
  }
  const mesh = b.finish(C.mesh.material)
  mesh.layers.enable(1)
  scene.add(root)
  const spark = impacts(scene, null),
    flash = new V()
  const up = new V(0, 1, 0),
    dir = new V(),
    point = new V()
  let lastHit
  const marker = new T.Group()
  function strip(w, h, color) {
    const part = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, depthWrite: false }))
    marker.add(part)
    return part
  }
  strip(0.79, 0.072, 0x1a1119)
  const fill = strip(0.75, 0.04, 0xff9742)
  fill.position.z = 0.007
  const gem = strip(0.082, 0.082, 0xffdc90)
  gem.position.y = 0.129
  gem.rotation.z = PI * 0.25
  scene.add(marker)
  const glow = new T.Mesh(
    new T.OctahedronGeometry(0.11),
    new T.MeshBasicMaterial({ color: new T.Color(7, 3, 0.1) }),
  )
  scene.add(glow)
  const ring = new T.Mesh(
    new T.RingGeometry(0.55, 0.573, 48),
    new T.MeshBasicMaterial({
      color: 0xffcf79,
      transparent: true,
      opacity: 0.72,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  ring.rotation.x = -PI / 2
  scene.add(ring)
  return (s, e, camera) => {
    const t = s.time
    const dying = !e.hp
    const runAway = s.phase === 'breach' || s.phase === 'clear'
    const age = runAway ? t - s.end : 0
    root.visible = (!dying || t - e.fallen < 1.05) && age < 1.25 && s.phase !== 'clear'
    marker.visible = root.visible && !dying && !runAway
    ring.visible = marker.visible && s.target === e
    glow.visible = false
    if (!root.visible) {
      spark(-1, null, camera)
      return
    }
    const fall = dying ? smooth(t - e.fallen, 0, 0.52) : 0
    const walk = runAway ? 1 : Math.min(1, e.speed / 2)
    const step = runAway ? age * 16 : e.step
    const left = e.attack ? e.attack.hit - t : 5
    const draw = pulse(-left, -0.94, -0.52, -0.25, 0)
    const jab = pulse(-left, -0.235, 0, 0.046, 0.38)
    const recoil = pulse(t - e.struck, -0.01, 0.114, 0.21, 0.43)
    const stunned = smooth(e.stunned - t, 0, 0.24)
    root.position.copy(e.pos)
    root.position.y = 0.22 * fall - 0.032 - (dying ? smooth(t - e.fallen, 0.67, 1.05) * 0.67 : 0)
    if (runAway) root.position.x += e.slot * age * 6
    root.rotation.order = 'YXZ'
    root.rotation.y = runAway ? e.slot * PI * 0.5 : Math.atan2(e.aim.x, e.aim.z)
    root.rotation.x = -fall * 1.57
    rib.position.y = 0.91 - 0.109 * jab - 0.08 * stunned + 0.023 * walk * cos(step * 2)
    rib.rotation.set(
      0.08 + 0.27 * jab + 0.25 * stunned - 0.36 * recoil,
      -0.34 - 0.32 * draw + 0.71 * jab,
      0.07 + 0.11 * recoil,
    )
    head.rotation.y = -rib.rotation.y * 0.92
    head.rotation.x = -0.14 + 0.31 * stunned
    legs.forEach(({ leg, knee, sign }) => {
      leg.rotation.set(-0.23 + 0.43 * walk * sign * sin(step) - sign * (0.27 + 0.17 * jab), 0, 0.17 * sign)
      knee.rotation.x = 0.42 + 0.26 * walk * Math.max(0, sign * cos(step))
    })
    arms[0].shoulder.rotation.set(-0.24 - 0.86 * jab + 0.64 * draw, 0, -0.31)
    arms[0].elbow.rotation.x = -1.83 + 0.92 * jab - 0.38 * draw
    arms[1].shoulder.rotation.set(-0.43, 0.24, 0.32 + 0.45 * jab)
    arms[1].elbow.rotation.x = -1.69
    root.updateMatrixWorld(true)
    function grip(index, weapon) {
      point.set(0, -0.319, 0.035).applyMatrix4(arms[index].elbow.matrixWorld)
      weapon.position.copy(root.worldToLocal(point))
    }
    grip(0, spear)
    grip(1, shield)
    shield.rotation.set(0, 0.36 + 0.8 * jab, 0)
    dir.set(0.16 - 0.4 * stunned, 0.45 - 0.48 * draw - 0.49 * jab - 0.58 * stunned, 1).normalize()
    spear.quaternion.setFromUnitVectors(up, dir)
    root.updateMatrixWorld(true)
    marker.position.copy(e.pos).setY(1.98)
    marker.quaternion.copy(camera.quaternion)
    fill.scale.x = e.hp / e.maxHp
    fill.position.x = -0.375 * (1 - fill.scale.x)
    gem.visible = ring.visible || left < 0.9
    gem.scale.setScalar(left < 0.9 && left > 0 ? 1.85 + 0.3 * cos(17 * t) : 1)
    if (left < 0.9 && left > 0) gem.material.color.setRGB(5, 2.7, 0.45)
    else gem.material.color.setHex(0xffdc90)
    ring.position.copy(e.pos).setY(0.028)
    if (left > 0 && left < 0.53) {
      glow.visible = true
      glow.position.set(0, 1.48, 0).applyMatrix4(spear.matrixWorld)
      glow.scale.setScalar(1 + 0.3 * cos(17 * t))
      glow.rotation.y = t * 8
    }
    if (e.hitAt !== lastHit) {
      lastHit = e.hitAt
      flash.copy(e.pos).addScaledVector(e.aim, 0.32).setY(1.27)
    }
    spark(s.real - (lastHit ?? -10), flash, camera, {
      kind: t - e.parried < 0.37 ? 'parry' : 'counter',
      scale: 0.83,
    })
  }
}

export function createBattleView({ scene, C }) {
  const men = [wingman(scene, C, -1), wingman(scene, C, 1)]
  const point = new V(),
    pivot = new V(),
    position = new V(),
    aim = new T.Quaternion()
  let previous = -1
  return (s, menu, camera) => {
    if (!s.soldiers || menu) return
    // A world-oriented camera lets the stick select a new target without
    // changing the movement axes under the player's thumb.
    const dt = s.real - previous
    previous = s.real
    const leaving = s.phase === 'breach' || s.phase === 'clear'
    const weight = s.phase === 'clear' ? 0 : leaving ? 1 - smooth(s.time - s.end, 0.02, 1.1) : 1
    const narrow = 1 - smooth(camera.aspect, 0.5, 1.4)
    point.copy(s.p).setY(0.82)
    // Keep the nearest flanker visible when the player runs past the line.
    let rear = 0
    for (const enemy of s.soldiers) if (enemy.hp) rear = Math.max(rear, s.p.z - enemy.pos.z)
    if (s.wave > 1) rear = Math.max(rear, s.p.z - s.q.z)
    point.z += 0.7 - 1.45 * smooth(rear, 0.25, 2.6)
    if (dt < 0 || dt > 0.25) pivot.copy(point)
    else pivot.lerp(point, 1 - Math.exp(-dt * 9))
    const impact = s.real - Math.max(s.contactAt ?? -10, s.event?.at ?? -10)
    const kick = 0.18 * pulse(impact, -0.03, 0.035, 0.071, 0.39)
    position.copy(pivot)
    position.y += 2.94 + 2.01 * narrow - kick
    position.z -= 5.05 + 1.45 * narrow - kick
    position.x -= 0.58
    aim.copy(camera.quaternion)
    point.copy(camera.position)
    camera.position.copy(position)
    camera.lookAt(pivot)
    camera.quaternion.slerp(aim, 1 - weight)
    camera.position.lerp(point, 1 - weight)
    camera.fov += (46 + 21 * narrow - camera.fov) * weight
    camera.updateProjectionMatrix()
    men.forEach((update, i) => update(s, s.soldiers[i], camera))
  }
}
