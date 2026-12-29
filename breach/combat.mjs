import { Vector3 as V, MathUtils } from 'three'

const { clamp } = MathUtils
const { min, max, sin, PI } = Math
export const maxLife = 625
export const maxGuard = 255
export const moves = {
  cut: { length: 0.46, hit: 0.184, cost: 7, damage: 9, posture: 6, reach: 1.88 },
  back: { length: 0.48, hit: 0.202, cost: 7, damage: 12, posture: 8, reach: 1.88 },
  finish: { length: 0.64, hit: 0.286, cost: 10, damage: 19, posture: 15, reach: 1.95 },
  heavy: { length: 0.93, hit: 0.49, cost: 19, damage: 27, posture: 39, reach: 2.03 },
  burst: { length: 0.92, hit: 0.345, cost: 0, damage: 46, posture: 64, reach: 3.8 },
  dodge: { length: 0.47, cost: 14 },
  guard: { length: 0.46, cost: 4 },
}

// The camera and animation read these same timings, including the short
// heavy follow-up after a well-timed tactical dodge or parry.
const rushMoves = {
  ...moves,
  cut: { ...moves.cut, length: 0.34, hit: 0.14, cost: 4 },
  back: { ...moves.back, length: 0.35, hit: 0.15, cost: 4 },
  finish: { ...moves.finish, length: 0.46, hit: 0.19, cost: 6, posture: 24 },
  heavy: { ...moves.heavy, length: 0.66, hit: 0.323, cost: 14 },
}
const duelMoves = {
  ...moves,
  cut: { ...moves.cut, length: 0.52, hit: 0.21, cost: 12 },
  back: { ...moves.back, length: 0.56, hit: 0.23, cost: 12 },
  finish: { ...moves.finish, length: 0.78, hit: 0.31, cost: 18 },
  heavy: { ...moves.heavy, length: 1.14, hit: 0.58, cost: 28 },
  dodge: { ...moves.dodge, cost: 18 },
}
const riposte = { ...moves.heavy, hit: 0.29, length: 0.77, reach: 2.37, damage: 62, posture: 70, cost: 0 }

export function encounter(sound = () => {}, style = 'base') {
  const flow = style === 'flow',
    tactical = style === 'tactics'
  const actions = flow ? rushMoves : tactical ? duelMoves : moves
  const p = new V(0, 0, -3.7),
    q = new V(0, 0, 2.1)
  const forward = new V(0, 0, 1),
    right = new V(-1, 0, 0),
    dash = new V(),
    travel = new V()
  const v = new V(),
    retreat = new V(),
    aim = new V(0, 0, -1)
  const state = {
    style,
    move: null,
    streak: 0,
    chainUntil: 0,
    counterUntil: 0,
    riposte: false,
    finisher: false,
    p,
    q,
    forward,
    aim,
    right,
    time: 0,
    real: 0,
    life: 100,
    stamina: 100,
    power: 0,
    foe: maxLife,
    guard: maxGuard,
    attack: null,
    action: '',
    age: 0,
    hurt: -10,
    struck: -10,
    parried: -10,
    broken: -10,
    stunned: 0,
    event: null,
    phase: 'fight',
    end: 0,
    sequence: 0,
    hits: 0,
    deflects: 0,
    evades: 0,
    queue: null,
    burstAt: -1,
  }
  const s = state
  let nextAttack = 1.65,
    chainEnds = 0,
    combo = 0,
    freeze = 0,
    slow = 0,
    recover = 0,
    invulnerable = 0
  let retreatAt = -5,
    lastDodge = -5,
    lastGuard = -5
  let rallyAt = -10,
    pressure = 0,
    rush = false,
    footsteps = 0
  function press(name) {
    if (s.phase !== 'fight' || !actions[name] || (name === 'burst' && s.power < 100)) return
    s.queue = { name, until: s.time + 0.145 }
  }
  function consume() {
    const { time: t, action, age, queue } = s
    if (!queue) return
    if (queue.until < t) {
      s.queue = null
      return
    }
    let { name } = queue
    if (t - s.hurt < 0.225) return
    const active = s.move
    if (active) {
      const recovery = active.hit && age >= active.hit + 0.036
      const defensive = name === 'guard' || name === 'dodge'
      const cancel =
        (recovery &&
          ((defensive && !tactical) || age >= active.length * (tactical ? 0.95 : flow ? 0.77 : 0.82))) ||
        (flow && defensive && age < active.hit * 0.68) ||
        (tactical && name === 'heavy' && t < s.counterUntil)
      if (
        !cancel &&
        !(action === 'guard' && t - s.parried < 0.45) &&
        !(action === 'dodge' && age > 0.335 && name !== 'dodge')
      )
        return
    }
    if ((name === 'dodge' && t - lastDodge < 0.62) || (name === 'guard' && t - lastGuard < 0.57)) return
    const step = name === 'cut' && t < chainEnds ? combo : 0
    if (step) name = step === 1 ? 'back' : 'finish'
    const counter = tactical && name === 'heavy' && t < s.counterUntil
    const move = counter ? riposte : actions[name]
    if (move.cost > s.stamina) return
    s.riposte = counter
    if (counter) s.counterUntil = 0
    s.finisher = flow && name === 'heavy' && t < s.chainUntil && s.streak >= 3
    s.move = move
    s.queue = null
    s.action = name
    s.age = 0
    s.stamina -= move.cost
    recover = t + (flow ? 0.37 : tactical ? 0.71 : 0.58)
    combo = name === 'cut' ? 1 : name === 'back' ? 2 : 0
    chainEnds = t + move.length + 0.27
    if (name === 'burst') s.power = 0
    if (name === 'dodge') {
      lastDodge = t
      dash.copy(travel.lengthSq() > 0.01 ? travel : right).normalize()
      sound('roll')
    } else if (name === 'guard') {
      lastGuard = t
      sound('guard')
    } else if (name === 'heavy' || name === 'burst') sound('windup')
  }
  function impact(kind, stop, scale = 1) {
    freeze = stop
    s.event = { kind, scale, at: s.real }
    sound({ guard: 'guard', parry: 'parry', hurt: 'hit' }[kind] || 'strike')
    if (kind === 'break' || kind === 'burst' || kind === 'kill') {
      sound('parry', 0.74, 0.82)
      sound('hit', 0.53, 0.75, 0.03)
      sound('roll', 0.78, 0.7, 0.09)
    }
    if (kind === 'break') {
      sound('guard', 1.33, 0.68, 0.12)
      sound('guard', 0.67, 0.62, 0.21)
    }
  }
  function end(phase) {
    s.phase = phase
    s.end = s.time
    s.attack = null
    s.queue = null
    if (phase === 'fallen') {
      s.action = ''
      s.move = null
    }
    s.counterUntil = s.chainUntil = 0
    slow = 0.6
  }
  function stagger(length) {
    s.stunned = s.time + length
    s.attack = null
    nextAttack = s.stunned + 0.3
  }
  function damageGuard(amount) {
    if (!s.guard) return false
    s.guard = max(0, s.guard - amount)
    if (s.guard) return false
    s.broken = s.time
    stagger(1.95)
    retreatAt = s.time + 1.9
    return true
  }
  function connect(move) {
    const { action, time: t } = s
    if (action === 'burst') {
      s.burstAt = s.real
      sound('swing', 0.49, 0.73)
    }
    if (p.distanceTo(q) > move.reach) return
    const exposed = t < s.stunned || s.riposte
    if (flow) {
      s.streak = t < s.chainUntil ? s.streak + 1 : 1
      s.chainUntil = t + 1.27
      if (action === 'finish') s.stamina = min(100, s.stamina + 8)
    }
    const blocked = s.guard > 0 && !exposed
    const big = action === 'heavy' || action === 'finish' || action === 'burst'
    const shattered = damageGuard(s.finisher ? move.posture * 2 : move.posture)
    s.hits++
    s.struck = t
    if (action !== 'burst') s.power = min(100, s.power + (blocked ? 4 : 6))
    const weight = s.finisher
      ? 1.88
      : flow
        ? 0.91 + min(0.32, s.streak * 0.03)
        : tactical && !exposed
          ? 0.73
          : 1
    const damage = blocked ? 0 : Math.round(weight * move.damage * (exposed ? 1.25 : 1))
    if (s.finisher) {
      s.power = min(100, s.power + 25)
      s.chainUntil = 0
      s.burstAt = s.real
      // The shield takes the full stagger. Once it breaks, a committed
      // spear charge must be evaded even during a long combo.
      if (s.guard && !s.attack?.red) stagger(0.56)
    }
    s.foe = max(0, s.foe - damage)
    retreat.copy(forward).multiplyScalar(shattered ? 4.2 : blocked ? 0.52 : big ? 2.55 : 1.2)
    if (!s.foe) {
      impact('kill', 0.13, 1.5)
      retreat.copy(forward).multiplyScalar(3.7).addScaledVector(right, -5.7)
      end('breach')
    } else if (shattered) {
      impact('break', 0.13, 1.55)
      slow = 0.32
    } else if (!s.guard && s.foe <= maxLife * 0.35 && rallyAt < 0) {
      // The wounded Captain breaks contact for one final running charge.
      rallyAt = t
      s.attack = null
      rush = true
      s.stunned = t + 0.46
      impact('cut', 0.095, 1.42)
      sound('windup', 0.72, 0.9, 0.25)
    } else if (s.riposte) {
      impact('riposte', 0.12, 1.47)
      sound('parry', 0.9, 0.61)
      retreat.multiplyScalar(2)
      slow = 0.25
    } else if (action === 'burst') {
      stagger(1.35)
      pressure = 0
      impact('burst', 0.105, 1.65)
      slow = 0.27
    } else {
      impact(blocked ? 'guard' : 'cut', big ? 0.075 : 0.045, big ? 1.15 : 0.72)
    }
    // Step out of sustained pressure for a return thrust. Leave the entire
    // post-break stun and every timed parry open for a punish.
    if (flow && !blocked && !exposed && s.foe > 0 && rallyAt < 0 && action !== 'burst') {
      pressure++
      if (pressure >= 5 && !s.attack) {
        pressure = 0
        retreat
          .copy(forward)
          .multiplyScalar(9.2)
          .addScaledVector(right, s.sequence % 2 ? 7 : -7)
        nextAttack = t + 0.36
      }
    }
  }
  function incoming(a) {
    const t = s.time
    const delta = v.subVectors(p, q)
    const range = delta.length()
    const dot = delta.normalize().dot(aim)
    const evade = s.action === 'dodge' && s.age < 0.395
    if (evade || t < invulnerable || range > (a.red ? 3.05 : 2.78) || dot < (a.red ? 0.89 : 0.915)) {
      if (evade) {
        s.evades++
        if (tactical && s.age < 0.24 && range < 3.5) {
          s.counterUntil = t + 0.87
          s.power = min(100, s.power + 18)
          slow = 0.32
          s.stamina = min(100, s.stamina + 15)
          stagger(0.92)
        }
        s.power = min(100, s.power + 6)
      }
      sound('swing')
      return
    }
    if (!a.red && s.action === 'guard' && s.age < (tactical ? 0.28 : 0.35)) {
      s.parried = t
      if (tactical) s.counterUntil = t + 1.07
      s.deflects++
      s.power = min(100, s.power + 24)
      s.stamina = min(100, s.stamina + 18)
      const broken = damageGuard(17)
      if (!broken) stagger(1.38)
      impact(broken ? 'break' : 'parry', broken ? 0.13 : 0.09, broken ? 1.5 : 1.15)
      slow = 0.24
      return
    }
    if (s.action === 'burst' || t - s.broken < 0.5) return
    s.hurt = t
    s.chainUntil = s.counterUntil = 0
    s.finisher = s.riposte = false
    pressure = 0
    s.life = max(0, s.life - (tactical ? (a.red ? 25 : 17) : a.rush ? 19 : a.red ? 13 : 8))
    s.action = ''
    s.move = null
    combo = 0
    invulnerable = t + 0.64
    v.copy(aim).multiplyScalar(a.red ? 4 : 2.6)
    knock.copy(v)
    impact('hurt', 0.073)
    if (!s.life) end('fallen')
  }
  const knock = new V(),
    up = new V(0, 1, 0)
  function captain(dt) {
    const t = s.time
    if (t < s.stunned) return
    const dist = p.distanceTo(q)
    if (!s.attack) {
      aim.copy(forward).negate()
      const back = t - retreatAt
      if (rush) {
        const pull = t - rallyAt - 0.46
        if (pull < 1.18) {
          q.addScaledVector(forward, dt * 6.4 * sin((PI * pull) / 1.18))
          return
        }
        const wind = 1.56
        s.attack = { red: true, rush: true, start: t, hit: t + wind, wind, landed: false }
        nextAttack = t + wind + 1.86
        sound('windup', 0.74)
        rush = false
      } else if (back >= 0 && back < 0.68) {
        q.addScaledVector(forward, dt * 3.4 * sin((PI * back) / 0.68))
        q.addScaledVector(right, dt * 1.4 * (s.sequence % 2 ? 1 : -1))
      } else if (dist > 2.55) {
        q.addScaledVector(forward, -dt * (dist > 3.8 ? 2.55 : 1.68))
      } else if (t >= nextAttack) {
        const index = s.sequence++
        const red = tactical
          ? [false, true, false, false, true, true][index % 6]
          : s.guard
            ? index % 3 === 1
            : index % 4 === 1 || index % 4 === 3
        const wind = tactical
          ? red
            ? 1.19
            : index % 3 === 2
              ? 0.74
              : 1.02
          : red
            ? 1.12
            : s.guard
              ? 0.95
              : index % 4 === 2
                ? 0.69
                : 0.82
        s.attack = { red, start: t, hit: t + wind, wind, landed: false }
        nextAttack =
          t + wind + (flow ? 0.74 : tactical && index % 6 === 2 ? 0.55 : s.guard ? 1.48 : red ? 1.32 : 1.03)
        sound('windup')
      } else if (dist < 1.92) {
        q.addScaledVector(forward, dt * 0.97)
      } else q.addScaledVector(right, dt * (s.sequence % 2 ? 0.53 : -0.53))
      return
    }
    const a = s.attack,
      left = a.hit - t
    if (left > (a.rush ? 0.86 : a.red ? 0.55 : 0.31)) aim.copy(forward).negate()
    if (a.rush && left > 0 && left < 0.79 && dist > 1.78)
      q.addScaledVector(aim, dt * 10.2 * sin((PI * left) / 0.79))
    else if (left > 0 && left < 0.25 && dist > 1.65)
      q.addScaledVector(aim, dt * (a.red ? 4.3 : 2.1) * sin((PI * left) / 0.25))
    if (left <= 0 && !a.landed) {
      a.landed = true
      incoming(a)
    }
    if (left < -0.49) {
      s.attack = null
      if (a.red || s.sequence % 3 === 0) retreatAt = t
    }
  }
  function directions() {
    forward.subVectors(q, p).normalize()
    right.set(-forward.z, 0, forward.x)
  }
  // Resolve motion and strike crossings in small steps, independently of the display rate.
  function tick(dt, x, y) {
    s.real += dt
    if (freeze > 0) {
      freeze -= dt
      return
    }
    if (slow > 0) {
      slow -= dt
      dt *= 0.42
    }
    s.time += dt
    s.age += dt
    const t = s.time
    if (flow && t > s.chainUntil) s.streak = 0
    if (s.age >= s.move?.length) {
      s.action = ''
      s.move = null
      s.finisher = s.riposte = false
    }
    if (s.phase === 'clear') {
      if (t - s.end >= 2.28 && t - s.end - dt < 2.28) {
        sound('guard', 0.5)
        sound('hit', 0.59, 0.8, 0.035)
      }
      return
    }
    if (s.phase === 'fallen') return
    if (s.phase === 'breach') {
      if (t - s.end < 0.62) {
        q.addScaledVector(retreat, dt)
        retreat.multiplyScalar(Math.exp(-dt * 5.8))
      }
      const gate = v.set(0, 0, 35).sub(p).normalize()
      const angle = Math.atan2(forward.z * gate.x - forward.x * gate.z, forward.dot(gate))
      forward.applyAxisAngle(up, angle * (1 - Math.exp(-dt * 5)))
      right.set(-forward.z, 0, forward.x)
      if (t - s.end > 0.65) {
        p.addScaledVector(forward, dt * y * 4.85).addScaledVector(right, dt * x * 3.15)
        p.z = max(-10, p.z)
        const width = 2 + max(0, 13 - p.z) * 0.68
        p.x = clamp(p.x, -width, width)
        if (p.z >= 28) {
          s.phase = 'clear'
          s.end = t
          sound('guard')
        }
      }
      return
    }
    directions()
    travel.copy(forward).multiplyScalar(y).addScaledVector(right, x).clampLength(0, 1)
    consume()
    if (t > recover) s.stamina = min(100, s.stamina + (flow ? 39 : tactical ? 24 : 27) * dt)
    const move = s.move
    if (s.action === 'dodge') {
      p.addScaledVector(dash, dt * 7.45 * sin((PI * s.age) / move.length))
    } else {
      p.addScaledVector(
        travel,
        dt * (move ? (flow ? 2.18 : tactical ? 0.7 : 1.28) : flow ? 4.65 : tactical ? 3.13 : 3.6),
      )
      if (move?.hit) {
        if (s.age >= move.hit * 0.35 && s.age - dt < move.hit * 0.35) sound('swing')
        if (s.age < move.hit) {
          const lunge = s.riposte
            ? 2.5
            : flow
              ? s.finisher
                ? 2.65
                : 1.78
              : tactical
                ? s.action === 'heavy'
                  ? 0.84
                  : 0.54
                : s.action === 'heavy'
                  ? 1.27
                  : 0.94
          p.addScaledVector(
            forward,
            min(max(0, p.distanceTo(q) - 1.49), (dt * lunge * 1.57 * sin((PI * s.age) / move.hit)) / move.hit),
          )
        }
        if (s.age >= move.hit && s.age - dt < move.hit) connect(move)
      }
    }
    p.addScaledVector(knock, dt)
    q.addScaledVector(retreat, dt)
    knock.multiplyScalar(Math.exp(-dt * 7))
    retreat.multiplyScalar(Math.exp(-dt * 7))
    if (s.phase === 'fight') captain(dt)
    q.clampLength(0, 10)
    p.clampLength(0, 11.6)
    if (p.distanceTo(q) < 1.39) p.copy(q).addScaledVector(forward, -1.39)
    directions()
  }
  function advance(seconds, x = 0, y = 0) {
    const oldX = p.x,
      oldZ = p.z
    while (seconds > 1e-8) {
      const dt = min(seconds, 1 / 120)
      tick(dt, x, y)
      seconds -= dt
    }
    footsteps += Math.hypot(p.x - oldX, p.z - oldZ)
    if (footsteps > 0.93) {
      footsteps = 0
      if (s.action !== 'dodge') sound('roll', 1.42, 0.14)
    }
  }
  return { state, press, advance }
}
