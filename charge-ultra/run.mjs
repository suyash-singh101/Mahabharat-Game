import { clashAt, nextStep, steps, approach, wrecks, pace } from './encounters.mjs'
// Player timing stays in real seconds, including during slow motion.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const ease = (x, a, b) => {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const waves = [6.1, 11.45, 15.65, 19, 29.74, 44.76, 62, 66, 74.6, 78.56, 84.7, 87, 89.65]
const names = ['The charge', 'The red standards', 'Spear Captain', 'Room for one', 'The opening', 'The king’s guard']

export class Run {
  constructor(event = () => {}) {
    Object.assign(this, {
      event,
      time: 0,
      t: 0,
      hp: 100,
      focus: 35,
      x: 0,
      vx: 0,
      distance: 0,
      steer: 0,
      chain: 0,
      best: 0,
      shots: 0,
      hits: 0,
      blocks: 0,
      marks: 0,
      guard: 12,
      archers: 3,
      opened: 0,
      rear: 2,
      gap: '',
      reserve: false,
      world: 0,
      pace: 1,
      auto: false,
      results: {},
      pressure: 0,
      pressing: false,
      feedback: null,
      dodged: 0,
      crashAge: 8,
      locked: false,
      attack: null,
      end: '',
      notice: '',
      noteTime: 0,
      shotAge: 4,
      dodgeAge: 4,
      blockAge: 4,
      hurtAge: 4,
      impactAge: 4,
      deflectAge: 4,
      cool: 0,
      draw: 0,
      queued: null,
      wind: null,
      lastHit: -10,
      fireType: '',
      target: 'front',
    })
  }
  get phase() {
    return [8, 19.15, 39.5, 56, 70].filter((v) => this.t >= v).length
  }
  get title() {
    return this.clash?.title || names[this.phase]
  }
  get wave() {
    return this.t < 7.4 ? 0 : this.t < 12.7 ? 1 : this.t < 17.5 ? 2 : 3
  }
  get guardFloor() {
    return this.t < 76 ? 8 : this.t < 82 ? 4 : 0
  }
  get clash() {
    return clashAt(this.t)
  }
  get prompt() {
    const step = nextStep(this.t)
    return step && !this.results[step.id] ? step : null
  }
  get path() {
    return approach(this.t)
  }
  get successes() {
    return Object.values(this.results).filter((r) => r.ok).length
  }
  get options() {
    if (this.clash) return ['captain']
    if (this.t < 19.15) {
      const active = ['left', 'right'].filter((key, i) => this.archers & (1 << i))
      if (active.length) return active
    }
    if (this.phase === 2 || (this.phase === 3 && !this.gap && !this.reserve))
      return this.phase === 3 && this.marks >= 2 ? ['captain', 'reserve'] : ['captain']
    if (this.phase === 4 && this.t >= 59.87 && this.t < 68 && this.rear) return ['rear']
    if (this.phase === 5 && this.guard > this.guardFloor) return ['escort']
    return ['front']
  }
  get hint() {
    if (this.clash) return ''
    if (this.path) return this.path.side === 1 ? 'D   Steer right past the wreck' : 'A   Steer left past the wreck'
    switch (this.phase) {
      case 0:
        return this.archers
          ? 'J   Shoot the archers     ·     Q   Switch aim     ·     A D   Steer'
          : 'A D   Steer     ·     L   Heavy shot     ·     Space   Dodge'
      case 1:
        return this.archers ? 'Shoot both archers, swerve or deflect with K' : 'Volley broken   ·   Stay on the reins'
      case 2:
        return this.marks < 2
          ? 'J   Land two quick shots   ' + this.marks + ' / 2'
          : 'Shield up   ·   Deflect his thrust with K'
      case 3:
        if (this.gap) return 'Watch the right rail'
        if (this.reserve) return 'Hold the opening for Bhima'
        if (this.marks < 2) return 'J   Pin the Captain   ' + this.marks + ' / 2'
        return 'L   Break through alone     /     Q   Target reserve + J   Make room for Bhima'
      case 4:
        return this.t < 59.87
          ? 'Drive through the gap'
          : this.rear
            ? 'Fire back at the pursuer'
            : 'Listen for Bhima’s conch'
      case 5:
        return this.guard > this.guardFloor
          ? 'Hit the king’s escort   ·   ' + (12 - this.guard) + ' / 12'
          : this.guard
            ? 'Another guard is approaching'
            : 'The escort breaks   ·   Hold your course'
    }
  }
  note(msg, duration = 1.25) {
    this.notice = msg
    this.noteTime = duration
  }
  hurt(amount) {
    this.hp = Math.max(0, this.hp - amount)
    this.hurtAge = this.chain = 0
    this.lastHit = -10
    this.event('hurt')
    if (!this.hp) this.end = 'fallen'
  }
  resolve(step, ok) {
    if (this.results[step.id]) return
    const perfect = ok && !this.auto && this.t - step.start < 0.39
    this.results[step.id] = { ok, at: this.t, perfect }
    this.feedback = { step, ok, perfect, at: this.t }
    this.pressing = false
    if (ok) {
      this.score(perfect ? 18 : 11)
      this.event('contact', step.id)
    } else {
      this.hurt(step.id === 'brace' || step.id === 'throw' ? 10 : 6)
      this.event('miss', step.id)
    }
  }
  release(action) {
    if (action === 'quick') this.pressing = false
  }
  action(key) {
    const step = this.prompt
    if (!step) return
    if (step.action !== key) {
      this.wrongAt = this.t
      return
    }
    if (step.id === 'pull') {
      if (this.pressing) return
      this.pressing = true
      this.pressure = clamp(this.pressure + 0.25)
      this.event('strain')
      if (this.pressure < 1) return
    }
    this.resolve(step, true)
  }
  encounter(last, dt) {
    const clash = this.clash
    if (Boolean(clash) !== this.locked) {
      this.locked = Boolean(clash)
      this.wind = this.queued = this.attack = null
      this.pressing = this.holding = false
      this.draw = this.cool = this.noteTime = 0
      if (clash) this.event('engage', clash.id)
      else this.event('reins')
    }
    const step = this.prompt
    if (step) {
      if (last < step.start) this.event('prompt', step.id)
      if (step.id === 'pull' && (this.pressing || this.auto)) {
        this.pressure = clamp(this.pressure + dt * 0.91)
        if (this.pressure >= 1) this.resolve(step, true)
      } else if (this.auto && this.t > step.start + 0.52) this.resolve(step, true)
    }
    for (const s of steps) {
      if (last < s.end && this.t >= s.end && !this.results[s.id]) this.resolve(s, false)
    }
    for (const w of wrecks) {
      if (last < w.at - 2.55 && this.t >= w.at - 2.55) this.event('road')
      if (last < w.at && this.t >= w.at) {
        if (this.x * w.side > 0.49) {
          this.dodged++
          this.score(6)
          this.event('evade')
          this.note('Clear', 0.68)
        } else {
          this.crashAge = 0
          this.hurt(7)
          this.event('wreck')
          this.note('Wheel clipped', 0.9)
        }
      }
    }
    if (last < 20.19 && this.t >= 20.19) this.event('collision')
    if (last < 47.26 && this.t >= 47.26) this.event('land')
    if (last < 39.5 && this.t >= 39.5 && this.results.snap?.ok) {
      this.marks = Math.min(2, this.marks + 1)
    }
    if (last < 54.7 && this.t >= 54.7 && !this.gap) {
      const defended = steps.slice(4).filter((s) => this.results[s.id]?.ok).length
      this.breach(this.reserve && defended >= 2 ? 'wide' : 'narrow')
      if (this.gap === 'narrow' && this.marks < 2) this.note('Sumitra forces a narrow gap', 2.75)
    }
  }
  input(key) {
    if (this.end) return
    if (this.clash) {
      this.action(key)
      return
    }
    if (key === 'dodge' || key === 'block') {
      if (this.dodgeAge < 0.84 || this.blockAge < 0.69) return
      this[key + 'Age'] = 0
      this.wind = this.queued = null
      this.draw = 0
      this.event(key)
      return
    }
    if (!['quick', 'heavy', 'burst'].includes(key)) return
    if (key === 'burst' && this.focus < 100) {
      this.note('Build focus with hits and deflections')
      return
    }
    if (this.cool > 0 || this.wind || this.dodgeAge < 0.35 || this.blockAge < 0.22) {
      this.queued = { key, until: this.time + 0.55 }
      return
    }
    this.queued = null
    this.wind = key
    this.draw = 0
    if (key !== 'quick') this.event('draw')
  }
  score(n) {
    this.focus = Math.min(100, this.focus + n)
    this.chain = this.time - this.lastHit < 3 ? this.chain + 1 : 1
    this.best = Math.max(this.best, this.chain)
    this.lastHit = this.time
  }
  breach(type) {
    if (this.reserve) this.opened = this.time - 0.54
    else this.opened = this.time
    this.gap = type
    this.reserve = false
    this.note(type === 'wide' ? 'Wide breach  ·  Bhima follows' : 'Narrow breach  ·  Ride alone', 2.8)
    this.event('breach')
  }
  loose() {
    const kind = this.wind,
      burst = kind === 'burst',
      power = burst ? 3 : kind === 'heavy' ? 2 : 1
    this.wind = null
    this.fireType = kind
    this.shotAge = this.draw = 0
    this.cool = burst ? 0.81 : kind === 'heavy' ? 0.58 : 0.395
    this.shots++
    if (burst) this.focus = 0
    const dest = this.options.includes(this.target) ? this.target : this.options[0]
    this.event('shot', dest, power)
    let hit = true
    if (dest === 'left' || dest === 'right') {
      this.archers &= dest === 'left' ? 2 : 1
      if (burst) this.archers = 0
      if (!this.archers) {
        this.attack = null
        this.note('Archers scattered')
      } else this.note('One archer left')
    } else if (dest === 'captain') {
      if (this.marks < 2) {
        if (power === 1 || burst) {
          this.marks = Math.min(2, this.marks + power)
          this.note(this.marks === 2 ? 'Guard raised' : 'First strike')
        } else {
          this.note('Use quick shots to pin him')
          hit = false
        }
      } else if (this.phase === 3 && power >= 2 && !this.reserve) {
        this.breach('narrow')
        this.attack = null
      } else {
        this.note(
          this.phase === 2 ? 'He braces behind his shield' : this.reserve ? 'Watch his spear' : 'Use a heavy shot',
        )
        hit = false
      }
    } else if (dest === 'reserve') {
      this.opened = this.time
      this.reserve = true
      this.note('Reserve scattered  ·  Repel the boarder', 1.6)
    } else if (dest === 'escort') {
      this.guard = Math.max(this.guardFloor, this.guard - power)
      this.note(!this.guard ? 'Escort broken' : power > 1 ? 'Piercing shot' : 'Escort hit')
      if (this.guard === this.guardFloor) this.attack = null
    } else if (dest === 'rear') {
      this.rear = Math.max(0, this.rear - power)
      if (!this.rear) {
        this.attack = null
        this.note('Pursuer repelled')
      }
    } else if (this.attack && !this.attack.spear && this.attack.left > 0.48) {
      this.attack = null
      this.note('Volley interrupted')
    } else hit = false
    if (hit) {
      this.hits++
      this.score(11)
      this.impactAge = 0
    }
    this.event(hit ? 'hit' : 'guarded', dest, power)
  }
  defend(a) {
    const parry = this.blockAge <= 0.54,
      dodge = this.dodgeAge <= 0.66
    const swerve = !a.spear && Math.abs(this.x - a.lane) > 0.94
    if (parry || dodge || swerve) {
      this.blocks++
      this.deflectAge = 0
      this.score(parry ? 26 : 13)
      this.note(parry ? (this.blockAge < 0.22 ? 'Perfect deflection' : 'Deflected') : 'Evaded')
      this.event(parry ? 'parry' : 'evade')
    } else {
      this.hurt(a.spear ? 14 : 10)
      this.note(a.spear ? 'Spear strike' : 'Volley hit')
    }
    this.attack = null
  }
  tick(dt) {
    if (this.end) return
    const last = this.t,
      prevWave = this.wave
    this.t = this.time = Math.min(90, this.t + dt)
    this.pace = pace(this.t)
    this.world += this.pace * dt
    this.crashAge += dt
    this.encounter(last, dt)
    if (prevWave !== this.wave) this.archers = 3
    for (const k of ['shot', 'dodge', 'block', 'hurt', 'impact', 'deflect']) this[k + 'Age'] += dt
    this.noteTime -= dt
    if (this.time - this.lastHit > 3) this.chain = 0
    this.cool -= dt
    this.vx += ((this.clash ? 0 : this.steer) * 3.25 - this.vx) * (1 - Math.exp(-dt * 10))
    this.x = clamp(this.x + this.vx * dt, -1.55, 1.55)
    this.distance += dt * this.pace * (8.4 + ease(this.t, 53, 55) * ease(this.t, 60, 55) * 5)
    if (this.queued && !this.wind && this.cool <= 0) {
      const q = this.queued
      this.queued = null
      if (q.until > this.time) this.input(q.key)
    }
    if (this.wind) {
      this.draw = Math.min(0.55, this.draw + dt)
      if (!this.holding && this.draw >= (this.wind === 'quick' ? 0.115 : 0.45)) this.loose()
    }
    if (!this.options.includes(this.target)) this.target = this.options[0]
    for (const when of waves) {
      const spear = when === 29.74,
        lead = spear ? 1.65 : 1.95
      if (
        last >= when - lead ||
        this.t < when - lead ||
        (when < 22 && !this.archers) ||
        (when >= 70 && this.guard <= this.guardFloor) ||
        (when > 55 && when < 70 && !this.rear)
      )
        continue
      this.attack = { left: when - this.t, lead, spear, lane: this.x, when }
      this.event('warning')
    }
    if (this.attack) {
      this.attack.left = this.attack.when - this.t
      if (this.attack.left <= 0) this.defend(this.attack)
    }
    if ((last < 56 && this.t >= 56) || (last < 58 && this.t >= 58)) this.event('conch')
    if (this.gap === 'wide' && last < 61.4 && this.t >= 61.4) {
      this.rear = 0
      this.attack = null
      this.note('Bhima’s archers cover you', 2)
      this.event('cover')
    }
    if (this.t >= 90 && !this.end) {
      this.end = this.guard ? 'held' : 'clear'
      this.event(this.guard ? 'hurt' : 'breach')
    }
  }
}
