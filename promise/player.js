import { WebGLRenderer } from 'three'
import { createPromise, duration as sampleLength } from './shot.js'
import '@fontsource/cinzel/600.css'
import score from '../opening-cues.json'

const $ = (key) => document.getElementById(key)
const cue = score.cues.find((c) => c.shot === 'gate')
const start = cue.start - 43.5,
  end = cue.end - 43.5
const opening = document.documentElement.dataset.film === 'opening' ? await import('../cinema/sequence.js') : null
const duration = opening ? opening.duration : sampleLength
const params = new URLSearchParams(location.search)
const capture = params.has('capture')
const voice = $('voice')
if (voice) {
  for (const id of opening.voices) voice.add(new Option(id[0].toUpperCase() + id.slice(1), id))
  voice.value = opening.selectVoice(params.get('voice'))
}
const mix = () => opening.mixFor(voice.value)
const audio = new Audio(opening ? mix() : './promise/promise.m4a')
const canvas = document.querySelector('canvas')
const renderer = new WebGLRenderer({ canvas, antialias: true })
const shot = await (opening ? opening.createOpening() : createPromise())
const seek = $('seek'),
  play = $('play')
$('subtitles').firstElementChild.textContent = cue.line
const heroCues = score.cues.filter((c) => c.role === 'Abhimanyu')
const requested = heroCues.find((c) => c.shot === params.get('line'))
const auditionStart = requested ? requested.start - 0.2 : 30.875
let cc = true,
  locked = false,
  playing = false,
  at = voice && !capture && params.has('voice') ? auditionStart : 0,
  base,
  frame
function show(t) {
  at = Math.max(0, Math.min(duration, t))
  shot.pose(at, locked, voice?.value)
  renderer.render(shot.scene, shot.camera)
  if (opening) {
    const line = opening.cueAt(at)
    $('subtitles').firstElementChild.textContent = line?.line ?? ''
    $('subtitles').hidden = !cc || !line
    canvas.style.opacity = at === 0 && !playing && !capture ? 1 : opening.fade(at)
    $('mainTitle').style.opacity = opening.title(at)
  } else $('subtitles').hidden = !cc || at < start || at > end + 0.09
  $('elapsed').value = at.toFixed(2) + ' / ' + Math.round(duration)
  seek.value = at
  play.textContent = playing ? 'Pause' : at >= duration ? 'Replay' : 'Play'
}
function resize() {
  const ratio = Math.min(devicePixelRatio, 2)
  renderer.setSize(Math.min(2560, canvas.clientWidth * ratio), Math.min(1440, canvas.clientHeight * ratio), false)
  show(at)
}
new ResizeObserver(resize).observe(canvas)
resize()
function pause() {
  playing = false
  cancelAnimationFrame(frame)
  audio.pause()
  show(at)
}
function tick() {
  if (!playing) return
  if (audio.ended) {
    show(duration)
    pause()
    return
  }
  const clock = audio.error ? (performance.now() - base) / 1000 : audio.currentTime
  show(clock)
  if (at === duration) pause()
  else frame = requestAnimationFrame(tick)
}
function toggle() {
  if (playing) return pause()
  if (at >= duration) show(0)
  audio.currentTime = at
  base = performance.now() - at * 1000
  playing = true
  audio.play().catch((e) => {
    if (e.name !== 'AbortError' && !audio.error) pause()
  })
  tick()
}
seek.oninput = () => {
  const time = +seek.value
  if (playing) pause()
  show(time)
}
play.onclick = canvas.onclick = toggle
play.disabled = false
if (voice) {
  voice.disabled = false
  voice.onchange = () => {
    const resume = playing
    pause()
    audio.src = mix()
    // Replay the same line when comparing takes, including its lead-in.
    const cue = heroCues.find((c) => at >= c.start - 0.28 && at < c.end + 0.22)
    show(cue ? cue.start - 0.2 : auditionStart)
    const url = new URL(location.href)
    url.searchParams.set('voice', voice.value)
    if (cue) url.searchParams.set('line', cue.shot)
    history.replaceState(null, '', url)
    if (resume) toggle()
  }
}
$('cc').onclick = () => {
  cc = !cc
  $('cc').setAttribute('aria-pressed', cc)
  show(at)
}
if ($('lock'))
  $('lock').onclick = () => {
    locked = !locked
    $('lock').setAttribute('aria-pressed', locked)
    $('lock').textContent = locked ? 'Free camera' : 'Lock camera'
    show(at)
  }
$('mute').onclick = () => {
  audio.muted = !audio.muted
  $('mute').textContent = audio.muted ? 'Unmute' : 'Mute'
}
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.querySelector('main').requestFullscreen()
document.onfullscreenchange = () => {
  $('full').textContent = document.fullscreenElement ? 'Exit' : 'Fullscreen'
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
document.addEventListener('keydown', (e) => {
  if (e.target === voice) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) toggle()
  }
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    e.preventDefault()
    pause()
    show(at + (e.code === 'ArrowLeft' ? -1 : 1) / 24)
  }
})
