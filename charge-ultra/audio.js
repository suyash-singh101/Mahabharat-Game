import { createCombatAudio } from '../combat-audio.js'

export function rideAudio() {
  const battle = createCombatAudio()
  const hooves = new Audio('./charge/hooves.mp3')
  hooves.loop = true
  hooves.preservesPitch = false
  hooves.volume = 0.53
  let ctx,
    master,
    muted = false,
    playing = false
  const buffers = new Map(),
    live = new Set()
  async function load(name) {
    const response = await fetch('./charge/' + name + '.mp3')
    buffers.set(name, await ctx.decodeAudioData(await response.arrayBuffer()))
  }
  function fx(name, pitch, level, delay = 0) {
    if (!ctx || !buffers.has(name) || muted || !playing) return
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    src.buffer = buffers.get(name)
    src.playbackRate.value = pitch
    gain.gain.value = level
    src.connect(gain).connect(master)
    live.add(src)
    src.onended = () => live.delete(src)
    src.start(ctx.currentTime + delay)
  }
  function sync() {
    if (!playing || muted) for (const node of live) node.stop()
    if (playing && !muted) hooves.play().catch(() => {})
    else hooves.pause()
    if (master) master.gain.value = muted || !playing ? 0 : 0.64
  }
  // Wind resonating in a conch, with a short pitch scoop on the attack.
  function call() {
    if (!ctx || muted || !playing) return
    for (const [i, gain] of [0.26, 0.104, 0.083, 0.047, 0.016].entries()) {
      const osc = ctx.createOscillator(),
        env = ctx.createGain(),
        now = ctx.currentTime
      const f = 208 * (i + 1)
      osc.frequency.setValueAtTime(f * 0.85, now)
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.21)
      osc.frequency.linearRampToValueAtTime(f * 0.983, now + 1.13)
      env.gain.setValueAtTime(0, now)
      env.gain.linearRampToValueAtTime(gain, now + 0.21)
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.59)
      osc.connect(env).connect(master)
      osc.start(now)
      osc.stop(now + 1.61)
    }
  }
  const sounds = {
    engage: ['windup', 0.66, 0.72],
    road: ['roll', 0.84, 0.28],
    strain: ['guard', 0.59, 0.55],
    wreck: ['hit', 0.65, 0.94],
    land: ['hit', 0.73, 0.85],
    collision: ['guard', 0.61, 0.89],
    reins: ['swing', 0.83, 0.36],
    shot: ['swing', 1.53, 0.7],
    draw: ['windup', 1.19, 0.51],
    hit: ['strike', 1.16, 0.65, 0.085],
    guarded: ['guard', 1.25, 0.32, 0.106],
    hurt: ['hit', 0.91, 1],
    parry: ['parry', 1.09, 1],
    warning: ['windup', 0.71, 0.82],
    dodge: ['roll', 1.11, 0.54],
    block: ['swing', 0.86, 0.47],
    evade: ['swing', 1.4, 0.78],
    bank: ['roll', 0.6, 0.88],
    breach: ['strike', 0.55, 0.92],
    cover: ['parry', 0.76, 0.64],
  }
  return {
    unlock() {
      battle.unlock()
      if (!ctx && window.AudioContext) {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.connect(ctx.destination)
        for (const id of ['wheels', 'splinter']) load(id).catch(() => console.warn('Impact sound unavailable', id))
      }
      ctx?.resume().catch(() => {})
    },
    active(on) {
      playing = on
      on ? battle.enter() : battle.leave()
      sync()
    },
    mute(v) {
      muted = v
      battle.mute(v)
      sync()
    },
    speed(v) {
      const rate = 0.55 + 0.45 * v
      if (Math.abs(hooves.playbackRate - rate) > 0.025) hooves.playbackRate = rate
    },
    cue(name, id) {
      if (name === 'collision' || name === 'wreck') {
        fx('wheels', name === 'collision' ? 0.81 : 1.13, 1.08)
        if (name === 'collision') fx('wheels', 0.64, 0.5, 0.96)
        else fx('splinter', 0.9, 0.73, 0.04)
        battle.play('strike', 0.57, 0.57, 0.04)
        battle.play('roll', 0.71, 0.58, 0.18)
      }
      if (name === 'prompt') battle.play('windup', 1.4, 0.26)
      if (name === 'contact') {
        if (id === 'duck') battle.play('swing', 1.31, 0.89)
        else if (id === 'throw' || id === 'strike') battle.play('hit', id === 'throw' ? 0.73 : 0.92, 0.9)
        else if (id === 'snap') {
          fx('splinter', 0.81, 1.07)
          battle.play('strike', 0.72, 0.52)
          battle.play('guard', 1.23, 0.46, 0.17)
        } else battle.play('parry', 1, 0.84)
      }
      if (name === 'conch') call()
      if (sounds[name]) battle.play(...sounds[name])
    },
  }
}
