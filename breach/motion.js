import { V, PI, sin, cos, sat, smooth, lerp } from '../duel3d/mesh.js'
import { spearman, pulse, mix } from '../duel3d/action.js'
import { moves } from './combat.mjs'

// Alternate planted feet in world space. Predict a short landing step from
// actual travel so the same IK handles advancing, circling and recoil.
function feet() {
  const planted = [new V(), new V()],
    targets = [new V(), new V()]
  const prev = new V(),
    velocity = new V(),
    liftFrom = new V(),
    landing = new V()
  let last = -1,
    leg = 0,
    step = 1
  return (root, t) => {
    const dt = t - last,
      reset = last < 0 || dt < 0 || dt > 0.2 || prev.distanceTo(root.position) > 1
    const yaw = root.rotation.y
    const x = cos(yaw),
      z = sin(yaw)
    const toLocal = (p) => {
      const dx = p.x - root.position.x,
        dz = p.z - root.position.z
      return [x * dx - z * dz, p.y, z * dx + x * dz]
    }
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      targets[i].set(side * (0.195 * x + 0.18 * z), 0.102, side * (0.18 * x - 0.195 * z)).add(root.position)
      if (reset) planted[i].copy(targets[i])
    }
    if (reset) {
      step = 1
      velocity.set(0, 0, 0)
    } else if (dt > 0) {
      const delta = root.position.clone().sub(prev)
      velocity.lerp(delta.multiplyScalar(1 / dt), 1 - Math.exp(-dt * 17))
      const speed = velocity.length()
      const dist = targets.map((a, i) => a.distanceTo(planted[i]))
      if (step >= 1 && Math.max(...dist) > 0.145) {
        leg = 1 - leg
        if (dist[leg] < 0.075) leg = 1 - leg
        liftFrom.copy(planted[leg])
        step = 0
      }
      if (step < 1) {
        step = sat(step + dt * (5.2 + speed * 1.7))
        landing.copy(targets[leg]).addScaledVector(velocity, Math.min(0.095, 0.205 / (speed + 0.001)))
        planted[leg].lerpVectors(liftFrom, landing, smooth(step, 0, 1))
        planted[leg].y += sin(step * PI) * (0.07 + 0.024 * Math.min(3, speed))
      }
      for (let i = 0; i < 2; i++) {
        if (dist[i] > 0.42) planted[i].lerp(targets[i], 1 - 0.39 / dist[i])
      }
    }
    prev.copy(root.position)
    last = t
    return planted.map(toLocal)
  }
}

export function animate(hero, foe) {
  const heroFeet = feet(),
    foeFeet = feet()
  const previous = new V()
  let last = -1,
    run = 0
  return (s, menu) => {
    const { time: t, p, q, age, action, attack: a, forward, aim } = s
    const ageEnd = t - s.end
    const down = s.phase === 'fallen' ? smooth(ageEnd, 0, 0.75) : 0
    const defeated = s.phase === 'clear' ? 1 : s.phase === 'breach' ? smooth(ageEnd, 0.04, 0.83) : 0
    hero.root.position.copy(p)
    hero.root.rotation.y = Math.atan2(forward.x, forward.z)
    foe.root.position.copy(q)
    foe.root.rotation.order = 'YXZ'
    foe.root.rotation.y = Math.atan2(aim.x, aim.z)
    foe.root.rotation.x = -defeated * 1.56
    foe.root.position.y = defeated * 0.23
    foe.dhal.scale.setScalar(s.guard ? 1 : 0)
    const dt = t - last
    if (dt < 0 || last < 0) run = 0
    else if (dt > 0) run = lerp(run, smooth(p.distanceTo(previous) / dt, 1.9, 4.8), 1 - Math.exp(-12 * dt))
    previous.copy(p)
    last = t
    const stance = heroFeet(hero.root, t)
    const stride = (stance[0][2] - stance[1][2] + 0.36) * run
    const dodge = action === 'dodge' ? pulse(age, 0, 0.125, 0.25, 0.47) : 0
    const cover = action === 'guard' ? pulse(age, -0.028, 0.055, 0.327, 0.46) : 0
    const hurt = pulse(t - s.hurt, -0.02, 0.045, 0.1, 0.34)
    const move = s.move || moves[action]
    const hit = move?.hit
    const heavy = action === 'heavy',
      burst = action === 'burst',
      reverse = action === 'back'
    const sign = reverse ? -1 : 1
    const u = hit ? age - hit : -1
    const swing = hit ? pulse(age, 0, hit * 0.59, hit + 0.076, move.length) : 0
    const sweep = smooth(u, -(heavy ? 0.192 : 0.126), heavy ? 0.192 : 0.126)
    const reach = hit ? pulse(u, -0.13, 0, 0.035, 0.24) : 0
    const bend = sin(PI * sweep)
    const inhale = sin(t * 2.63)
    const weight = stance[0][1] + stance[1][1] - 0.204
    let grip = [-0.399, 1 + 0.024 * inhale + 0.16 * weight, 0.36],
      blade = [-0.25, 0.39, 0.92]
    grip = mix(grip, [-0.46, 0.91, 0.12 - 0.48 * stride], run)
    blade = mix(blade, [-0.41, -0.47, 0.85], run)
    grip = mix(grip, [-0.52, 0.79, 0.27], dodge)
    grip = mix(grip, [-0.116, 1.21, 0.56], cover)
    blade = mix(blade, [0.55, 0.78, 0.09], cover)
    const arc = PI * sweep
    const gripHeight = s.riposte
      ? 0.61 + 1.16 * sweep
      : heavy
        ? 1.89 - 1.31 * sweep
        : reverse
          ? 0.9 + 0.55 * sweep
          : 1.32 - 0.33 * sweep
    const hand = [sign * (sweep * 0.94 - 0.56), gripHeight + 0.074 * bend, 0.18 + 0.63 * bend]
    const edge = [
      -sign * cos(arc) * (heavy ? 0.38 : 1),
      s.riposte
        ? -1.04 + 2.02 * sweep
        : heavy
          ? 1.02 - 2.12 * sweep
          : reverse
            ? -0.51 + 0.85 * sweep
            : 0.19 - 0.5 * sweep,
      bend - 0.12,
    ]
    grip = mix(grip, hand, swing)
    blade = mix(blade, edge, swing)
    const leap = s.finisher ? pulse(u, -0.31, -0.09, -0.075, 0.075) : 0
    hero.root.position.y = leap * 0.41
    for (const foot of stance) foot[1] += leap * 0.19
    const twist = sign * (sweep * 1.66 - 0.75) * swing
    const shield = mix(
      [0.3 + 0.09 * run, 1.19 + 0.02 * inhale - 0.15 * run, 0.46 + 0.39 * stride - 0.17 * run],
      [0.63, 1.09, -0.1],
      swing,
    )
    const blink = (t + 0.85) % 3.74
    hero.slashIntensity = (burst ? 2.1 : heavy ? 1.42 : 1.18) * pulse(u, -0.115, -0.025, 0.065, 0.235)
    hero.pose(t, {
      heroStand: menu,
      feet: stance,
      hip: 0.895 - 0.218 * dodge - 0.08 * cover - 0.105 * reach - 0.48 * down - 0.17 * weight,
      hipYaw: -0.24 + twist * 0.65 - 0.12 * cover,
      chestYaw: -0.14 + twist * 0.49 + 0.46 * stride - 0.13 * cover,
      bend: 0.075 + 0.18 * run + 0.36 * dodge + 0.26 * reach + 0.12 * cover - 0.32 * hurt + 0.75 * down,
      tilt: -0.05 + 0.31 * dodge + 0.18 * reach - 0.1 * hurt,
      forward: 0.07 * cover + 0.08 * reach,
      look: inhale * 0.024 - 0.13 * dodge,
      grip: menu ? [-0.39, 0.86, 0.24] : grip,
      facing: menu ? [-0.39, -0.4, 0.87] : blade,
      swing: -0.6 - sweep * 0.98,
      cover: mix(shield, [0.44, 1.12, 0.35], Math.max(cover, dodge)),
      normal: [0.49 + 0.55 * swing, 0.04, 1 - 0.72 * swing],
      slashIntensity: (burst ? 2.1 : heavy ? 1.42 : 0.93) * pulse(u, -0.115, -0.025, 0.065, 0.235),
      blink: blink < 0.14 ? sin((PI * blink) / 0.14) : 0,
      brow: 0.3 + 0.66 * swing,
      grit: Math.max(swing, hurt, dodge),
    })
    const until = a ? a.hit - t : 5
    const wind = a ? pulse(t - a.start, 0, a.wind * 0.55, a.wind - 0.27, a.wind) : 0
    const parryAge = t - s.parried
    const jab = Math.max(pulse(-until, -0.255, 0, 0.074, 0.5), 1 - smooth(parryAge, 0.024, 0.19))
    const recoil = pulse(t - s.struck, 0, 0.125, 0.156, 0.39)
    const exposed = smooth(s.stunned - t, 0, 0.38) * smooth(t - Math.max(s.parried, s.broken), 0, 0.39)
    const deflect = pulse(t - s.parried, 0, 0.172, 0.25, 0.55)
    const captainFeet = foeFeet(foe.root, t)
    // Keep the dhal between the attacker and the torso during the guard phase.
    const actor = {
      pose(time, pose) {
        if (s.guard && exposed < 0.1 && deflect < 0.1 && parryAge > 0.3) {
          pose.cover = mix(pose.cover, [0.071, 1.22, 0.58], 0.93 * (1 - jab))
          pose.normal = [0.12, 0.05, 1]
        }
        if (a?.red) {
          pose.grip = mix(pose.grip, a.rush ? [-0.43, 1.23, -0.11] : [-0.47, 1.46, 0.015], wind)
          pose.facing = mix(pose.facing, a.rush ? [0.29, 0.015, 1] : [0.43, 0.37, 0.91], wind)
          pose.bend -= wind * 0.26
        }
        // Slide the rear hand down the haft when crowded. This keeps the
        // steel point near the ward rather than driving it through the player.
        if (jab > 0) {
          const catchPoint = new V(-0.038, 0.32, 0).applyMatrix4(hero.weapon.matrixWorld)
          foe.root.updateMatrixWorld()
          const target = foe.root.worldToLocal(catchPoint)
          const reach = Math.max(-0.46, Math.min(0.59, target.z - 1.615))
          const toward = mix([0.11, 1.16, reach], [target.x, target.y - 0.09, reach], cover)
          pose.grip = mix(pose.grip, toward, jab)
          pose.facing = mix(pose.facing, [0.012, 0.051, 1], jab)
        }
        if (!s.guard) {
          pose.cover = mix(pose.cover, [0.48, 0.92, 0.12], 0.77 * (1 - jab))
          if (!a && exposed === 0 && deflect === 0 && parryAge > 0.55) {
            pose.facing = mix(pose.facing, [-0.24, 0.48, 1], smooth(t - s.broken, 1.4, 2.7))
          }
        }
        if (defeated) {
          pose.grip = mix(pose.grip, [-0.65, 1, -0.142], defeated)
          pose.facing = mix(pose.facing, [-0.37, 0.93, 0], defeated)
          pose.bend *= 1 - defeated
        }
        pose.tilt += 0.18 * recoil
        foe.pose(time, pose)
      },
    }
    spearman(actor, t, {
      draw: wind,
      jab,
      deflect,
      stagger: exposed,
      recoil: Math.max(defeated, recoil * (s.guard ? 0.43 : 1)),
      hurt: recoil * 0.56,
      feet: captainFeet,
      move: 0.5,
      phase: 7 * t,
    })
  }
}

export function followCamera(camera) {
  const pos = new V(),
    look = new V(),
    target = new V(),
    desired = new V()
  let last = -1,
    openingAngle = -0.33
  return (s, menu) => {
    const { p, q, real: t, forward, right, phase, event } = s
    const dt = t - last
    const portrait = smooth(1.32 - camera.aspect, 0, 0.91)
    const leaving = phase === 'breach' || phase === 'clear'
    const exit = phase === 'clear' ? 1 : leaving ? smooth(s.time - s.end, 0, 1.1) : 0
    const gap = Math.min(6, p.distanceTo(q))
    const elapsed = event ? t - event.at : 10
    const power = event?.scale || 1
    const kick = pulse(elapsed, -0.035, 0.028, 0.047, 0.25) * power
    const close =
      event?.kind === 'riposte' || event?.kind === 'parry' || event?.kind === 'break' || event?.kind === 'kill'
    const push = (close ? 0.32 : 0.1) * pulse(elapsed, -0.02, 0.081, 0.18, 0.61)
    if (menu) {
      const a = -0.33 + 0.17 * sin(t * 0.36)
      openingAngle = a
      target.copy(p).add(new V(-0.445 * (1 - portrait), 1.47 - 0.55 * portrait, 0))
      desired.copy(p).add(new V(sin(a) * 1.9, 1.38, cos(a) * 2.14))
      camera.fov = 33 + 20 * portrait
    } else {
      const near = 1 - smooth(gap, 1.8, 4)
      const back = 1.92 + 0.66 * near + 1.3 * portrait - push + 0.85 * exit
      const side = (1.48 + 0.65 * near) * (1 - 0.51 * portrait) * (1 - 0.55 * exit)
      desired.copy(p).addScaledVector(forward, -back).addScaledVector(right, side)
      desired.y = 1.64 + 0.2 * near + 0.73 * portrait + 0.45 * exit
      target
        .copy(p)
        .addScaledVector(forward, lerp(Math.min(1.85, gap * 0.48), 2.2, exit))
        .addScaledVector(right, 0.17 * (1 - portrait))
      target.y = 1.19 + 0.14 * (1 - near) - 0.09 * portrait - 0.36 * (phase === 'fallen' ? 1 : 0)
      camera.fov = 40 + 19 * portrait + kick * 0.9 + exit * 3
    }
    if (!menu && phase === 'fight' && !s.soldiers) {
      // Read both feet and the spear lane from the side for the tactical duel.
      const lateral = s.style === 'tactics' ? 1 : 0.38
      const angle = (1 - portrait * 0.84) * lateral * smooth(t, 0.87, 1.85)
      desired.addScaledVector(right, angle * (1.8 + 0.4 * gap)).addScaledVector(forward, angle * 1.04)
      target.y -= angle * 0.19
      desired.y -= angle * 0.34
      if (s.riposte || s.finisher) {
        const punch = pulse(s.age, 0.0, 0.21, 0.32, 0.64)
        desired.y -= 0.32 * punch
        desired.addScaledVector(forward, 0.46 * punch)
      }
    }
    if (!menu && close && elapsed < 0.85) {
      const accent = pulse(elapsed, -0.014, 0.115, 0.235, 0.85) * (1 - portrait * 0.8)
      desired.y -= 0.32 * accent
      desired.addScaledVector(forward, 0.54 * accent)
      target.y += 0.12 * accent
    }
    if (s.attack?.rush) {
      const widen = pulse(s.time - s.attack.start, 0, 0.37, 1.17, 1.64)
      camera.fov += widen * 5
      desired.y += widen * 0.55
      desired.addScaledVector(right, widen * 0.58)
    }
    if (!menu && t < 1.38) {
      const v = smooth(t, 0, 1.38)
      const a = lerp(openingAngle, -Math.PI + 0.656, v)
      const radius = lerp(2.14, 2.43 + portrait * 0.86, v) + 0.82 * sin(PI * v)
      desired.set(p.x + sin(a) * radius, lerp(1.38, desired.y, v), p.z + cos(a) * radius)
      target.lerp(new V(p.x - 0.445 * (1 - portrait), 1.47 - 0.55 * portrait, p.z), 1 - v)
      camera.fov = lerp(33 + 20 * portrait, camera.fov, v)
    }
    if (phase === 'clear') {
      const v = smooth(s.time - s.end, 0, 1.82)
      const a = lerp(-Math.PI + 0.32, -0.28, v)
      const radius = lerp(2.95 + portrait, 2.45, v) + 1.45 * sin(PI * v)
      desired.set(p.x + sin(a) * radius, 1.61 + 0.58 * sin(PI * v), p.z + cos(a) * radius)
      target.lerp(new V(p.x - 0.49 * (1 - portrait), 1.22 - 0.15 * portrait, p.z), v)
      camera.fov = lerp(camera.fov, 37 + 19 * portrait, v)
    }
    if (last < 0 || dt < 0 || dt > 0.25 || menu) {
      pos.copy(desired)
      look.copy(target)
    } else {
      pos.lerp(desired, 1 - Math.exp(-dt * 11))
      look.lerp(target, 1 - Math.exp(-dt * 14))
    }
    last = t
    camera.position.copy(pos)
    camera.position.y += kick * 0.034 * cos(elapsed * 60)
    target.copy(look).addScaledVector(right, kick * 0.036 * sin(63 * elapsed))
    target.y -= kick * 0.043
    camera.lookAt(target)
    camera.updateProjectionMatrix()
  }
}
