import { Vector3 as V } from 'three'
import { encounter, moves } from './combat.mjs'

const { min, max, sin, PI } = Math
const guardHealth = 146
function fighter(pos, hp, slot) {
  return {
    pos,
    hp,
    maxHp: hp,
    respite: 0,
    slot,
    aim: new V(0, 0, -1),
    step: 0,
    speed: 0,
    shove: new V(),
    stunned: 0,
    struck: -10,
    parried: -10,
    fallen: -10,
    attack: null,
  }
}

// The two wing slots are reused for reinforcements once the vanguard falls.
// The captain retains the shared duel pose and exit sequence throughout.
export function battlefield(sound = () => {}) {
  const round = encounter(sound)
  const s = round.state
  const { p, q, forward, right } = s
  q.z = 5
  const captain = fighter(q, 560, 0)
  const soldiers = [
    fighter(new V(-1.7, 0, 0.65), guardHealth, -1),
    fighter(new V(1.7, 0, 0.75), guardHealth, 1),
  ]
  Object.assign(s, {
    soldiers,
    style: 'battle',
    foe: captain.hp,
    foeMax: captain.hp,
    guard: 185,
    guardMax: 185,
    bossTitle: 'Spear Captain',
    objectiveText: 'Break the vanguard',
    wave: 1,
    cleaves: 0,
    defeated: 0,
    target: soldiers[0],
  })
  const all = [...soldiers, captain],
    move = new V(),
    dash = new V(),
    v = new V(),
    dir = new V(),
    knock = new V()
  let freeze = 0,
    slow = 0,
    chain = 0,
    reset = 0,
    rest = 0,
    next = 1.55,
    reinforce = 0,
    immune = 0,
    lastDodge = -1,
    lastGuard = -1
  function target() {
    let best = Infinity,
      candidate = captain
    for (const e of all) {
      if (!e.hp || (e === captain && s.wave === 1)) continue
      dir.subVectors(e.pos, p)
      const d = dir.length()
      const score =
        d -
        (s.target === e ? 0.36 : 0) -
        dir.normalize().dot(move) * 1.85 -
        (e.attack && !e.attack.landed ? 0.45 : 0)
      if (score < best) {
        candidate = e
        best = score
      }
    }
    s.target = candidate
    dir.subVectors(s.target.pos, p).normalize()
    if (!s.action || s.age < 0.09 || s.action === 'guard') forward.copy(dir)
    right.set(-forward.z, 0, forward.x)
  }
  function consume() {
    const t = s.time,
      old = moves[s.action]
    if (!s.queue) return
    if (s.queue.until < t) {
      s.queue = null
      return
    }
    let name = s.queue.name
    if (t - s.hurt < 0.15) return
    if (
      old &&
      s.age < old.length * 0.76 &&
      !(old.hit && s.age > old.hit + 0.025 && ['guard', 'dodge'].includes(name)) &&
      !(s.action === 'guard' && t - lastGuard < 0.5 && s.lastDeflect >= lastGuard)
    )
      return
    if ((name === 'dodge' && t - lastDodge < 0.5) || (name === 'guard' && t - lastGuard < 0.46)) return
    if (name === 'cut' && t < reset && chain) name = chain === 1 ? 'back' : 'finish'
    const cost = moves[name].cost * 0.7
    if (s.stamina < cost) return
    s.queue = null
    s.stamina -= cost
    rest = t + 0.43
    chain = name === 'cut' ? 1 : name === 'back' ? 2 : 0
    reset = t + moves[name].length + 0.35
    s.action = name
    s.move = moves[name]
    s.age = 0
    if (name === 'dodge') {
      dash.copy(move.lengthSq() > 0.01 ? move : right).normalize()
      lastDodge = t
      sound('roll')
    } else if (name === 'guard') {
      lastGuard = t
      sound('guard')
    } else if (name === 'burst') {
      s.power = 0
      sound('windup', 0.75)
    } else if (name === 'heavy') sound('windup')
  }
  function stagger(e, duration) {
    e.attack = null
    e.stunned = s.time + duration
  }
  function guardDamage(amount) {
    if (!s.guard) return
    s.guard = max(0, s.guard - amount)
    if (!s.guard) {
      s.broken = s.time
      stagger(captain, 1.55)
      sound('parry', 0.75)
      sound('guard', 0.7, 0.72, 0.1)
      freeze = 0.13
      slow = 0.25
    }
  }
  function finish(phase) {
    s.phase = phase
    s.end = s.time
    s.queue = null
    for (const e of all) e.attack = null
    s.objectiveText = ''
    if (phase === 'fallen') {
      s.action = ''
      s.move = null
    }
  }
  function strike(m) {
    const wide = ['heavy', 'finish', 'burst'].includes(s.action)
    const burst = s.action === 'burst'
    if (burst) {
      s.burstAt = s.real
      sound('swing', 0.54)
    }
    let count = 0
    for (const e of all) {
      if (!e.hp || (e === captain && s.wave === 1)) continue
      dir.subVectors(e.pos, p)
      const distance = dir.length()
      const angle = dir.normalize().dot(forward)
      if (distance > (burst ? 5 : wide ? 2.64 : 2.06) || (!burst && angle < (wide ? -0.38 : 0.22))) continue
      count++
      const boss = e === captain
      const blocked = boss && s.guard > 0 && s.time >= e.stunned
      if (boss) guardDamage(m.posture)
      e.struck = s.time
      e.hitAt = s.real
      const damage = Math.ceil(m.damage * (boss ? 1 : 1.25) * (s.time < e.stunned ? 1.35 : 1))
      e.hp = max(0, e.hp - (blocked ? 0 : damage))
      e.shove.copy(dir).multiplyScalar(!e.hp ? 7 : burst ? 6 : wide ? 3 : 0.9)
      if (!e.hp) {
        e.fallen = s.time
        e.attack = null
        if (!boss) {
          s.defeated++
          s.life = min(100, s.life + 9)
          s.stamina = min(100, s.stamina + 19)
        }
      } else if (burst || (!boss && wide)) stagger(e, burst ? 1.1 : 0.42)
      if (boss) {
        const kind = !e.hp
          ? 'kill'
          : s.broken === s.time
            ? 'break'
            : blocked
              ? 'guard'
              : burst
                ? 'burst'
                : 'cut'
        s.event = { kind, at: s.real, scale: wide ? 1.26 : 0.83 }
        if (!e.hp) {
          sound('parry', 0.65)
          finish('breach')
        }
      }
    }
    if (!count) return
    s.hits += count
    s.streak = (s.chainUntil > s.time ? s.streak : 0) + count
    s.chainUntil = s.time + 1.25
    s.contactAt = s.real
    if (count > 1) s.cleaves++
    if (!burst) s.power = min(100, s.power + count * 8)
    freeze = max(freeze, burst ? 0.11 : wide ? 0.069 : 0.042)
    if (count > 1 || burst) {
      slow = 0.17
      sound('hit', 0.72, 0.82)
    }
    sound(s.event?.at === s.real && s.event.kind === 'guard' ? 'guard' : 'strike')
  }
  function incoming(e) {
    const a = e.attack,
      t = s.time
    a.landed = true
    if (s.action === 'dodge' && s.age < 0.39) {
      s.evades++
      s.power = min(100, s.power + 10)
      return
    }
    dir.subVectors(p, e.pos)
    if (
      t < immune ||
      s.action === 'burst' ||
      dir.length() > (a.red ? 3 : 2.75) ||
      dir.normalize().dot(e.aim) < 0.88
    )
      return
    if (!a.red && s.action === 'guard' && s.age < 0.355) {
      s.deflects++
      s.lastDeflect = t
      s.power = min(100, s.power + 27)
      s.stamina = min(100, s.stamina + 20)
      e.parried = t
      e.hitAt = s.real
      stagger(e, 1.32)
      freeze = 0.085
      slow = 0.18
      if (e === captain) {
        guardDamage(19)
        s.event = { kind: s.broken === t ? 'break' : 'parry', at: s.real, scale: 1.1 }
      }
      sound('parry')
      return
    }
    s.hurt = t
    s.streak = 0
    s.move = null
    immune = t + 0.52
    s.action = ''
    s.life = max(0, s.life - (a.red ? 12 : e === captain ? 9 : 6))
    knock.copy(e.aim).multiplyScalar(3.7)
    s.event = { kind: 'hurt', at: s.real, scale: 0.9 }
    freeze = 0.055
    sound('hit')
    if (!s.life) finish('fallen')
  }
  function enemy(e, dt) {
    const t = s.time,
      boss = e === captain
    if (!e.hp && t - e.fallen > 1) return
    e.pos.addScaledVector(e.shove, dt)
    e.shove.multiplyScalar(Math.exp(-dt * 7))
    if (!e.hp) return
    const d = e.pos.distanceTo(p)
    const a = e.attack
    let speed = 0
    if (!a || a.hit - t > 0.34) e.aim.subVectors(p, e.pos).normalize()
    if (boss && s.wave === 1) return
    if (a) {
      const left = a.hit - t
      if (left > 0 && left < 0.25 && d > 1.49) {
        speed = 3.72
        e.pos.addScaledVector(e.aim, dt * speed)
      }
      if (left <= 0 && !a.landed) incoming(e)
      if (left < -0.38) e.attack = null
    } else if (t >= e.stunned) {
      if (d > 2.02) {
        // Fan out either side of the Captain instead of queueing behind him.
        v.copy(p).addScaledVector(e.pos, -1)
        v.x += e.slot * 1.42
        speed = d > 4 ? 3.6 : 2.32
        e.pos.addScaledVector(v.normalize(), dt * speed)
      }
      if (d < 2.74 && t >= next && t > e.respite) {
        s.sequence++
        const red = boss && s.sequence % 3 !== 0
        const wind = red ? 1.13 : boss ? 0.82 : 0.94
        e.attack = { start: t, wind, hit: t + wind, red, landed: false }
        e.respite = t + (boss ? 2.42 : 3.4)
        next = t + (s.wave === 1 ? 1.38 : 1.13)
        sound('windup', boss ? 0.9 : 1.17, boss ? 1 : 0.7)
      }
    }
    e.step += speed * dt * 5.6
    e.speed = speed
    e.pos.clampLength(0, 10.8)
  }
  function tick(dt, x, y) {
    s.real += dt
    if (freeze > 0) {
      freeze -= dt
      return
    }
    if (slow > 0) {
      slow -= dt
      dt *= 0.46
    }
    s.time += dt
    s.age += dt
    const t = s.time
    if (s.age >= s.move?.length) {
      s.action = ''
      s.move = null
    }
    let remaining = Number(!!soldiers[0].hp) + Number(!!soldiers[1].hp)
    const lastStand = s.wave === 2 && captain.hp < 0.6 * captain.maxHp
    if (!remaining && (s.wave === 1 || lastStand)) {
      if (!reinforce) {
        reinforce = t + 1.15
        sound('windup', 0.58)
      }
      if (t >= reinforce) {
        s.wave++
        remaining = soldiers.length
        reinforce = 0
        s.power = 100
        for (const e of soldiers) {
          const spot = new V(p.x + e.slot * 5, 0, p.z + (lastStand ? 0.4 : 4.1)).clampLength(0, 11)
          Object.assign(e, fighter(spot, guardHealth, e.slot), { respite: t + 0.9 })
        }
      }
    }
    s.objectiveText = reinforce
      ? 'Reinforcements'
      : s.wave === 1
        ? 'Break the vanguard'
        : remaining
          ? (s.wave === 3 ? 'Last stand' : 'Flankers') + ' · ' + remaining + ' left'
          : ''
    move.set(-x, 0, y).clampLength(0, 1)
    target()
    consume()
    const m = moves[s.action]
    if (t > rest) s.stamina = min(100, s.stamina + 36 * dt)
    p.addScaledVector(knock, dt)
    knock.multiplyScalar(Math.exp(-dt * 7))
    if (s.action === 'dodge') p.addScaledVector(dash, dt * 8.45 * sin((PI * s.age) / m.length))
    else {
      p.addScaledVector(move, dt * (m ? 1.8 : 4.44))
      if (m?.hit) {
        if (s.age >= m.hit - 0.13 && s.age - dt < m.hit - 0.13) sound('swing')
        if (s.age < m.hit) {
          const reach = min(
            max(0, p.distanceTo(s.target.pos) - 1.46),
            (dt * 2.35 * sin((PI * s.age) / m.hit)) / m.hit,
          )
          p.addScaledVector(forward, reach)
        }
        if (s.age >= m.hit && s.age - dt < m.hit) strike(m)
      }
    }
    p.clampLength(0, 10.25)
    for (const e of all) {
      if (s.phase !== 'fight') break
      enemy(e, dt)
      if (!e.hp) continue
      if (e.pos.distanceTo(p) < 1.3) e.pos.copy(v.subVectors(e.pos, p).normalize().multiplyScalar(1.3).add(p))
      for (const other of all) {
        if (other === e || !other.hp) continue
        v.subVectors(other.pos, e.pos)
        const shift = (1.22 - v.length()) * 0.5
        if (shift > 0) {
          v.normalize()
          e.pos.addScaledVector(v, -shift)
          other.pos.addScaledVector(v, shift)
        }
      }
    }
    s.attack = captain.attack
    s.aim.copy(captain.aim)
    s.foe = captain.hp
    s.stunned = captain.stunned
    s.struck = captain.struck
    s.parried = captain.parried
  }
  function advance(seconds, x = 0, y = 0) {
    while (seconds > 1e-7) {
      const step = min(seconds, 1 / 120)
      if (s.phase !== 'fight') round.advance(step, x, y)
      else tick(step, x, y)
      seconds -= step
    }
  }
  return { state: s, press: round.press, advance }
}
