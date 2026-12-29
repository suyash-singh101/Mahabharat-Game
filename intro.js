import { Color, Vector2, Vector4 } from 'three'
import { createOpening, cueAt, duration, fade, mixFor, selectVoice, title } from './cinema/sequence.js'

// The in-game prologue shares the combat renderer, but owns its cameras.
// The score is the clock. Pausing, skipping and replaying all use this one mix.
export function makeIntro({ r, done }) {
  const $ = (id) => document.getElementById(id)
  const snd = document.createElement('audio')
  const voice = selectVoice(new URLSearchParams(location.search).get('voice'))
  snd.src = mixFor(voice)
  snd.preload = 'auto'
  document.body.append(snd)
  const heading = document.createElement('div')
  heading.id = 'prologueTitle'
  heading.textContent = 'Chakravyuha'
  $('film').append(heading)
  const canvas = r.domElement
  const size = new Vector2(),
    viewport = new Vector4(),
    color = new Color()
  let active = false,
    paused = false,
    t = 0,
    failed = false,
    previous,
    ready = false,
    sequence,
    pending
  function play() {
    if (!active || paused || !ready) return
    snd.play().catch((e) => {
      if (active && e.name !== 'AbortError') failed = true
    })
  }
  function load() {
    if (pending || ready) return
    pending = createOpening()
      .then(
        (movie) => {
          sequence = movie
        },
        (err) => {
          // A failed painting should never strand the player outside combat.
          console.error('Opening art unavailable', err)
        },
      )
      .finally(() => {
        ready = true
        pending = null
        play()
      })
  }
  load()
  function draw(dt) {
    if (!ready) return
    if (failed || snd.error) t += dt
    else t = snd.currentTime
    if (t >= duration || snd.ended) {
      done()
      return
    }
    const cue = cueAt(t)
    if (previous !== cue) {
      previous = cue
      $('speaker').textContent = cue?.role || ''
      $('line').textContent = cue?.line || ''
    }
    const court = t < 15.1 || (t >= 24.75 && t < 28.44)
    $('chapter').textContent =
      t >= 57.6 ? '' : court ? 'Hastinapura　◆　The royal court' : 'Kurukshetra　◆　Day XIII'
    heading.style.opacity = String(title(t))
    if (!sequence) return
    canvas.style.opacity = String(fade(t))
    sequence.pose(t, false, voice)
    r.getSize(size)
    r.getViewport(viewport)
    r.getClearColor(color)
    const alpha = r.getClearAlpha(),
      w = Math.min(size.x, (size.y * 16) / 9),
      h = (w * 9) / 16
    r.setClearColor(0x100d12, 1)
    r.setViewport((size.x - w) / 2, (size.y - h) / 2, w, h)
    sequence.scene.background = null
    try {
      r.render(sequence.scene, sequence.camera)
    } finally {
      r.setViewport(viewport)
      r.setClearColor(color, alpha)
    }
  }
  return {
    start(muted) {
      active = true
      paused = false
      previous = null
      t = 0
      failed = false
      document.body.classList.add('prologue')
      heading.hidden = false
      heading.style.opacity = '0'
      canvas.style.opacity = '0'
      $('chapter').textContent = ''
      $('line').textContent = ''
      $('speaker').textContent = ''
      snd.muted = muted
      snd.currentTime = 0
      if (ready) play()
      else load()
    },
    draw,
    mute(value) {
      snd.muted = value
    },
    pause(value) {
      if (active) {
        paused = value
        if (value) snd.pause()
        else play()
      }
    },
    stop() {
      active = false
      snd.pause()
      heading.hidden = true
      canvas.style.removeProperty('opacity')
      document.body.classList.remove('prologue')
      if (ready) {
        sequence?.dispose()
        sequence = null
        ready = false
      }
    },
  }
}
