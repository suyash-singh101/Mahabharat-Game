import { V, PI, sin, cos, min, max } from './mesh.js'
import { abhimanyu, spearman, pulse } from './action.js'
import { deriveParryContact, deriveCounterContact } from './scene.js'

const names = { Space: 'dodge', KeyJ: 'cut', KeyK: 'guard' }
const moves = { dodge: [0.69, 22], cut: [0.78, 18], guard: [0.61, 11] }

export function duel(sound, display) {
  const player = new V(0, 0, -1.32),
    captain = new V(0, 0, 1.78)
  const delta = new V(),
    dash = new V(),
    side = new V(),
    travel = new V(),
    dir = new V(),
    previous = new V(),
    oldFoe = new V(),
    camPos = new V(),
    camTarget = new V(),
    desiredCam = new V(),
    desiredLook = new V()
  const keys = new Set()
  const contact = { time: -4, location: new V(), direction: new V(0, 1, 0), kind: 'parry', active: false }
  let clock = 0,
    hp = 100,
    honor = 100,
    energy = 100,
    action = '',
    began = -4,
    next = 0.84,
    thrust = -4,
    blocked = -5,
    struck = -5,
    hurt = -5,
    scored = false
  let pace = 0,
    foot = 0,
    march = 0,
    step = 0,
    finished = 0,
    facing = PI,
    camReady = false

  function input(code, on) {
    if (!on) {
      keys.delete(code)
      return
    }
    if (finished || keys.has(code)) return
    keys.add(code)
    const name = names[code]
    if (!name || energy < moves[name][1]) return
    if (action && !(action === 'guard' && name === 'cut' && clock - blocked < 0.63)) return
    began = clock
    action = name
    energy -= moves[name][1]
    if (name === 'dodge') dash.copy(travel.lengthSq() ? travel : side)
    sound({ dodge: 'roll', cut: 'swing', guard: 'guard' }[action])
  }

  function update(t, hero, foe, camera) {
    const dt = Math.min(0.055, Math.max(0, t - clock)),
      last = clock
    clock = t
    const elapsed = t - began
    if (action && elapsed >= moves[action][0]) action = ''
    const strike = action === 'cut' ? elapsed / 0.78 : -1,
      parry = action === 'guard' ? elapsed : -1,
      dodge = action === 'dodge' ? elapsed : -1
    dir.subVectors(captain, player).normalize()
    side.set(-dir.z, 0, dir.x)
    const v = (k) => +keys.has(k)
    travel
      .copy(dir)
      .multiplyScalar(v('KeyW') - v('KeyS'))
      .addScaledVector(side, v('KeyD') - v('KeyA'))
      .normalize()
    previous.copy(player)
    oldFoe.copy(captain)
    const stun = blocked + 1.89 > t
    let justStruck = false,
      justParried = false,
      justHurt = false

    if (!finished) {
      if (!action && elapsed > 0.9) energy = min(100, energy + dt * 27)
      if (dodge >= 0) player.addScaledVector(dash, dt * 3.5 * sin((PI * dodge) / 0.69))
      else player.addScaledVector(travel, dt * (action ? 1.25 : 2.45))
      const d = player.distanceTo(captain)
      if (strike > 0 && strike < 0.55 && d > 1.48) player.addScaledVector(dir, min(2.23 * dt, d - 1.48))
      if (!stun && t - thrust > 1.49 && t - struck > 0.36) {
        if (d > 2.73) captain.addScaledVector(dir, -dt * 1.7)
        else if (t >= next) {
          thrust = t
          scored = false
          next = t + 2.32
          facing = Math.atan2(-dir.x, -dir.z)
          sound('windup')
        }
      }
      if (t - thrust < 0.56 || t - thrust > 1.45) facing = Math.atan2(-dir.x, -dir.z)
      if (strike >= 0.526 && (last - began) / 0.78 < 0.526 && d < 2.19) {
        struck = t
        justStruck = true
        honor = max(0, honor - (stun ? 50 : 23))
        sound('strike')
        captain.addScaledVector(dir, 0.206)
      }
      if (!scored && thrust >= 0 && t - thrust >= 1 && honor > 0) {
        scored = true
        if ((dodge >= 0.024 && dodge < 0.59) || d > 2.84 || -sin(facing) * dir.x - cos(facing) * dir.z < 0.875)
          sound('swing')
        else if (parry >= 0 && parry - (t - thrust - 1) < 0.4) {
          blocked = t
          justParried = true
          next = t + 2.37
          sound('parry')
        } else {
          hp = max(0, hp - 25)
          hurt = t
          justHurt = true
          sound('hit')
          player.addScaledVector(dir, -0.43)
        }
      }
      player.clampLength(0, 4.68)
      captain.clampLength(0, 4.68)
      if (captain.distanceTo(player) < 1.43) {
        player.copy(captain).addScaledVector(dir, -1.43).clampLength(0, 4.68)
        if (captain.distanceTo(player) < 1.43) captain.copy(player).addScaledVector(dir, 1.43)
      }
      if (!hp || !honor) finished = t
    }

    const dist = player.distanceTo(previous),
      stride = captain.distanceTo(oldFoe)
    foot += min(0.14, dist) * 6.12
    step += min(0.14, stride) * 6.05
    pace += (min(1, dist / max(0.001, dt * 2.4)) - pace) * min(1, dt * 12)
    march += (min(1, stride / max(0.001, dt * 1.68)) - march) * min(1, dt * 12)
    const cycle = (phase, amount, x, z) =>
      [-1, 1].map((s) => [
        s * 0.21 + 0.14 * s * x * amount * cos(phase),
        0.102 + 0.127 * max(0, s * sin(phase)) * amount,
        s * 0.195 + 0.214 * z * amount * cos(phase),
      ])

    hero.root.position.copy(player)
    hero.root.rotation.y = Math.atan2(dir.x, dir.z)
    foe.root.position.copy(captain)
    foe.root.rotation.y = facing

    abhimanyu(hero, t, {
      attack: strike,
      dodge: pulse(dodge, 0, 0.23, 0.38, 0.69),
      guard: pulse(parry, -0.02, 0.097, 0.37, 0.61),
      hurt: hp ? pulse(t - hurt, -0.02, 0.03, 0.1, 0.32) : 1,
      feet: cycle(foot, pace, travel.dot(side), travel.dot(dir)),
      move: pace,
      phase: foot,
    })
    const u = t - thrust
    const deflect = pulse(t - blocked, 0, 0.25, 0.33, 0.65)
    spearman(foe, t, {
      draw: pulse(u, 0, 0.55, 0.69, 1),
      jab: pulse(u, 0.69, 1, 1.056, 1.46),
      deflect,
      stagger: pulse(t - blocked, 0.27, 0.57, 1.62, 1.91),
      recoil: honor ? pulse(t - struck, 0, 0.13, 0.18, 0.43) : 1,
      hurt: pulse(t - struck, -0.03, 0.015, 0.061, 0.21),
      feet: cycle(step, march, 0, 1),
      move: march,
      phase: step,
    })

    // Derive spark origin & deflection/slash vector directly from the updated live moving weapons!
    if (justParried) {
      contact.time = t
      contact.kind = 'parry'
      contact.active = true
      deriveParryContact(hero, foe, contact.location, contact.direction)
    } else if (justStruck) {
      contact.time = t
      contact.kind = 'counter'
      contact.active = true
      deriveCounterContact(hero, foe, contact.location, contact.direction, camera)
    } else if (justHurt) {
      contact.time = t
      contact.kind = 'hit'
      contact.active = true
      contact.location.copy(player).addScaledVector(dir, 0.28)
      contact.location.y = 1.24
      contact.direction.copy(dir).negate().setY(0.35).normalize()
    }

    // Smooth, responsive exponential camera damping with distinct parry/counter/hit recoil.
    desiredLook.lerpVectors(player, captain, 0.42)
    desiredLook.y = 0.945
    desiredCam.copy(desiredLook).addScaledVector(dir, -4.02).addScaledVector(side, 3.72)
    desiredCam.y = 1.955

    if (!camReady) {
      camPos.copy(desiredCam)
      camTarget.copy(desiredLook)
      camReady = true
    } else {
      const follow = 1 - Math.exp(-dt * 10.5)
      camPos.lerp(desiredCam, follow)
      camTarget.lerp(desiredLook, 1 - Math.exp(-dt * 12.5))
    }

    const ct = t - contact.time
    let kickX = 0,
      kickY = 0
    if (contact.active && ct >= 0 && ct < 0.28) {
      if (contact.kind === 'parry') {
        const k = pulse(ct, -0.01, 0.02, 0.05, 0.15)
        kickX = k * 0.03 * sin(t * 108)
        kickY = k * 0.026 * cos(t * 114)
      } else {
        const k = pulse(ct, -0.01, 0.028, 0.07, 0.24)
        kickX = k * 0.05 * sin(t * 48)
        kickY = k * (-0.045 + 0.028 * cos(t * 54))
      }
    }

    camera.position.copy(camPos)
    camera.position.y += kickY
    delta.copy(camTarget)
    delta.x += kickX
    delta.y += kickY * 0.45
    camera.fov = 38 * min(1.78, max(1, 1.46 / camera.aspect))
    camera.lookAt(delta)
    camera.updateProjectionMatrix()

    const prompt = !honor
      ? 'Ring broken'
      : !hp
        ? 'Fallen'
        : u > 0.64 && u < 1
          ? 'Parry'
          : t - blocked < 1.74
            ? 'Counter'
            : ''
    display(hp, energy, honor, prompt, finished && t - finished > 0.88)
    return contact.active ? contact : null
  }
  return { input, update, clear: () => keys.clear() }
}
