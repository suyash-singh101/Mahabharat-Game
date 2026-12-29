import '@fontsource/cinzel/600.css'
import './style.css'
import { build } from './scene.js'
import { duel } from './play.js'
import { cueList } from './action.js'
import { createCombatAudio } from '../combat-audio.js'

const $ = (id) => document.getElementById(id)
const sound = createCombatAudio()
const dialog = document.querySelector('dialog')
let game,
  mode = 'intro',
  elapsed = 0,
  previous = 0,
  round,
  muted = false,
  ended = false

function status(hp, stamina, foe, prompt, done) {
  $('life').value = hp
  $('stamina').value = stamina
  $('foe').value = foe
  $('cue').textContent = prompt
  if (done) ended = true
}
function menu(title) {
  sound.leave()
  round = null
  mode = document.body.dataset.mode = 'intro'
  $('status').hidden = $('timeline').hidden = $('pause').hidden = true
  $('menu').hidden = false
  $('watch').textContent = 'Replay 10s'
  document.querySelector('h1').textContent = title || 'The First Ring'
}
function start(id) {
  sound.unlock()
  sound.enter()
  elapsed = 0
  previous = performance.now()
  ended = false
  mode = document.body.dataset.mode = id
  $('status').hidden = id !== 'play'
  $('menu').hidden = true
  $('timeline').hidden = id !== 'watch'
  $('timeline').style.transform = 'scaleX(0)'
  $('pause').hidden = false
  if (id === 'play') round = duel((name) => sound.play(name), status)
}
function suspend() {
  if (mode === 'intro' || dialog.open) return
  sound.pause(true)
  round?.clear()
  dialog.showModal()
}
function frame(now) {
  requestAnimationFrame(frame)
  if (dialog.open || mode === 'intro') return
  const last = elapsed
  elapsed += Math.min(mode === 'play' ? 0.055 : 0.12, Math.max(0, now - previous) / 1000)
  previous = now
  if (mode === 'watch') {
    for (const [at, id] of cueList) if (last < at && elapsed >= at) sound.play(id)
    $('timeline').style.transform = 'scaleX(' + Math.min(1, elapsed / 10) + ')'
    game.draw(Math.min(elapsed, 10))
    if (elapsed >= 10) menu()
  } else {
    game.draw(elapsed, round.update)
    if (ended) menu($('cue').textContent)
  }
}
$('watch').onclick = () => start('watch')
$('fight').onclick = () => start('play')
$('pause').onclick = suspend
$('sound').onclick = () => {
  muted = !muted
  sound.mute(muted)
  $('sound').textContent = muted ? 'Sound off' : 'Sound on'
}
$('exit').onclick = () => {
  menu()
  dialog.close()
}
$('resume').onclick = () => dialog.close()
dialog.onclose = () => {
  sound.pause(false)
  previous = performance.now()
}
window.addEventListener('blur', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})
window.addEventListener('keydown', (e) => {
  if (e.repeat || dialog.open) return
  if (e.code === 'Escape') {
    e.preventDefault()
    suspend()
    return
  }
  if (mode === 'play') {
    if (e.code === 'Space') e.preventDefault()
    round.input(e.code, true)
  }
})
window.addEventListener('keyup', (e) => round?.input(e.code, false))
for (const btn of document.querySelectorAll('[data-code]')) {
  btn.onpointerdown = (e) => {
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
    round?.input(btn.dataset.code, true)
  }
  btn.onlostpointercapture = () => round?.input(btn.dataset.code, false)
}
$('field').onpointerdown = (e) => {
  if (e.button === 0) {
    round?.input('KeyJ', true)
    round?.input('KeyJ', false)
  }
}
try {
  game = await build($('field'))
  game.draw(0)
  $('watch').textContent = 'Watch 10s'
  $('watch').disabled = $('fight').disabled = false

  requestAnimationFrame(frame)
} catch (error) {
  $('watch').textContent = 'Unavailable'
  document.querySelector('#menu p').textContent = 'Could not load the battlefield. Check WebGL and refresh.'
  console.error(error)
}
