// Decode on the start gesture. No extra media element or clock during the prologue.
import { offsets, fileFor, soundNames } from './combat-sounds.mjs'

export function createCombatAudio(resolve = file => './combat/' + file) {
  const buffers = new Map()
  let context, bus, ranks
  let active = false,
    muted = false,
    paused = false

  function source(name, gain = 1) {
    const node = context.createBufferSource()
    node.buffer = buffers.get(name)
    if (gain === 1) node.connect(bus)
    else {
      const volume = context.createGain()
      volume.gain.value = gain
      node.connect(volume).connect(bus)
    }
    return node
  }

  function update() {
    if (!context) return
    const now = context.currentTime
    if (!active || muted || paused) {
      if (!bus) return
      // Fade the entire fight including any ringing metal. A new bus on
      // resume prevents old sounds returning after a short pause.
      const decay = paused || muted ? 0.009 : 0.075
      bus.gain.setTargetAtTime(0, now, decay)
      ranks?.stop(now + 6 * decay)
      bus = ranks = null
      return
    }
    if (!bus) {
      bus = context.createGain()
      bus.gain.value = 0
      bus.gain.setTargetAtTime(0.83, now, 0.06)
      bus.connect(context.destination)
    }
    if (!ranks && buffers.has('ranks')) {
      ranks = source('ranks')
      ranks.loop = true
      ranks.start()
    }
  }

  async function load(name) {
    const file = fileFor(name)
    const response = await fetch(resolve(file))
    if (!response.ok) throw new Error(file + ' unavailable')
    buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()))
    if (name === 'ranks') update()
  }

  return {
    unlock() {
      if (!context) {
        try {
          context = new AudioContext()
        } catch {
          return
        }
        for (const name of soundNames) {
          load(name).catch((error) => console.warn('Combat sound unavailable', name, error))
        }
      }
      if (context.state === 'suspended') context.resume().catch(() => {})
    },
    enter() {
      active = true
      update()
    },
    leave() {
      active = false
      update()
    },
    pause(value) {
      paused = value
      update()
    },
    mute(value) {
      muted = value
      update()
    },
    play(name, pitch = 1, gain = 1, delay = 0) {
      if (!bus || !buffers.has(name)) return
      const node = source(name, gain)
      node.playbackRate.value = pitch * (0.97 + Math.random() * 0.06)
      node.start(context.currentTime + delay, offsets[name])
    },
  }
}
