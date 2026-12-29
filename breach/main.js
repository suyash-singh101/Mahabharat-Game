import '@fontsource/cinzel/600.css'
import './style.css'
import { encounter, maxGuard, maxLife } from './combat.mjs'
import { buildStage } from './stage.js'
import { createCombatAudio } from '../combat-audio.js'

const params = new URLSearchParams(location.search)
const art = { paint: 'Painted epic', grit: 'Storm', ink: 'Ink' }
const looks = Object.keys(art)
let look = ['grit', 'ink'].includes(params.get('look')) ? params.get('look') : 'paint'
let style = ['tactics', 'battle'].includes(params.get('style')) ? params.get('style') : 'flow'
let stage,
  battlefield,
  createBattleView,
  loading = false
const descriptions = {
  flow: 'Hold Strike to rush in. Link three hits, then use Heavy to smash through the Captain’s guard.',
  tactics: 'Stay just beyond the spear. Deflect a thrust or dodge at the last moment, then punish with Heavy.',
  battle: 'Move toward a soldier to target him. Cut through the vanguard and sweep the ranks with Burst.',
}
async function ready() {
  await stage.select(look)
  if (style === 'battle') {
    const [rules, view] = await Promise.all([import('./battle.mjs'), import('./battle-view.js')])
    battlefield = rules.battlefield
    createBattleView = view.createBattleView
  }
}
const $ = (id) => document.getElementById(id)
const canvas = $('field'),
  dialog = document.querySelector('dialog')
const audio = createCombatAudio()
let round = encounter(),
  draw,
  previous = 0,
  muted = false
const held = new Set()
const keys = { KeyJ: 'cut', KeyK: 'guard', KeyL: 'heavy', Space: 'dodge', KeyU: 'burst' }
const playing = () => document.body.dataset.mode === 'play'
const stick = $('stick')
let pointer = null,
  x = 0,
  y = 0
$('foe').max = maxLife
$('armor').max = maxGuard

function clear() {
  held.clear()
  pointer = null
  x = y = 0
  stick.firstElementChild.style.transform = ''
  round.state.queue = null
}
function start() {
  if (!draw || loading) return
  clear()
  audio.unlock()
  audio.enter()
  round = style === 'battle' ? battlefield(audio.play) : encounter(audio.play, style)
  if (style === 'battle') round.state.createBattleView = createBattleView
  previous = performance.now()
  document.body.dataset.mode = 'play'
  $('pause').textContent = 'Pause'
  $('hud').hidden = false
  update(round.state)
}
function finish(win) {
  clear()
  audio.leave()
  document.body.dataset.mode = 'end'
  $('hud').hidden = true
  $('pause').textContent = 'Controls'
  $('eyebrow').textContent = 'Ring I  ·  Kurukshetra'
  $('title').textContent = win ? 'Ring broken' : 'Fallen'
  $('task').innerHTML = win
    ? 'The first line gives way.<br>The army closes ranks behind you.'
    : 'Deflect gold thrusts. Dodge red charges.<br>Heavy blows shatter the Captain’s shield.'
  $('enter').textContent = win ? 'Fight again' : 'Try again'
}
function update(s) {
  $('foe').max = s.foeMax || maxLife
  $('armor').max = s.guardMax || maxGuard
  $('bossname').textContent = s.bossTitle || 'Spear Captain'
  $('objective').textContent = s.phase === 'breach' ? 'Advance through the breach' : s.objectiveText || ''
  for (const id of ['life', 'stamina', 'power', 'foe']) $(id).value = s[id]
  $('armor').value = s.guard
  $('armor').hidden = !s.guard
  $('boss').hidden = !s.foe
  $('objective').hidden = s.phase !== 'breach' && !s.objectiveText
  $('buttons').hidden = !s.foe
  $('bindings').hidden = !s.foe
  const combo = s.streak >= 2 && s.chainUntil > s.time
  const finisher = style === 'flow' && s.streak >= 3
  const status =
    s.counterUntil > s.time
      ? 'Riposte  ·  Heavy'
      : combo
        ? s.streak + ' hits' + (finisher ? '  ·  Heavy' : '')
        : ''
  document
    .querySelector('[data-action=heavy]')
    .classList.toggle('ready', s.counterUntil > s.time || (combo && finisher))
  $('streak').hidden = !status
  $('streak').textContent = status
  $('charged').hidden = s.power !== 100 || !s.foe
  document.querySelector('[data-action=burst]').classList.toggle('ready', s.power === 100)
}
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.08, Math.max(0, (now - previous) / 1000))
  previous = now
  if (loading || dialog.open || document.body.dataset.mode === 'end') return
  const s = round.state
  if (playing()) {
    const key = (k) => Number(held.has(k))
    const dx = x + key('KeyD') - key('KeyA'),
      dy = y + key('KeyW') - key('KeyS')
    const norm = Math.max(1, Math.hypot(dx, dy))
    const holdingStrike = held.has('KeyJ') || held.has('PointerStrike') || held.has('TouchStrike')
    // Only repeat near recovery, leaving the input buffer free for deliberate actions.
    if (
      style === 'flow' &&
      holdingStrike &&
      !s.queue &&
      (!s.move || (s.move.hit && s.age >= s.move.length * 0.74))
    )
      round.press('cut')
    round.advance(dt, dx / norm, dy / norm)
    update(s)
  } else {
    s.real += dt
    s.time += dt
  }
  draw(s, !playing())
  if ((s.phase === 'fallen' || s.phase === 'clear') && s.time - s.end > (s.phase === 'clear' ? 3.3 : 1.24))
    finish(s.phase === 'clear')
}
function pause() {
  if (dialog.open) return
  clear()
  audio.pause(true)
  $('resume').textContent = playing() ? 'Resume' : 'Return'
  $('restart').hidden = $('switch').hidden = !playing()
  dialog.showModal()
}
dialog.onclose = () => {
  previous = performance.now()
  audio.pause(false)
}
$('pause').onclick = pause
$('resume').onclick = () => dialog.close()
$('restart').onclick = () => {
  dialog.close()
  start()
}
$('sound').onclick = () => {
  muted = !muted
  audio.mute(muted)
  $('sound').textContent = muted ? 'Sound off' : 'Sound on'
}
function displayChoices() {
  document.body.dataset.look = look
  document.body.dataset.style = style
  $('cycle').disabled = loading
  $('cycle').querySelector('span').textContent = loading ? '…' : art[look]
  for (const b of document.querySelectorAll('#looks button, #styles button')) {
    b.setAttribute('aria-pressed', b.dataset.look ? b.dataset.look === look : b.dataset.mode === style)
    b.disabled = loading
  }
  $('task').textContent = descriptions[style]
  $('guide').textContent = descriptions[style] + ' Attacks and deflections fill the gold meter.'
  $('enter').textContent = loading ? 'Gathering the ranks…' : 'Enter Ring I'
  $('enter').disabled = loading
  $('eyebrow').innerHTML = 'Ring I <i></i> Kurukshetra'
  $('title').textContent = 'The Breach'
}
function toMenu() {
  clear()
  audio.leave()
  document.body.dataset.mode = 'menu'
  $('hud').hidden = true
  $('pause').textContent = 'Controls'
  round = encounter()
  displayChoices()
}
$('switch').onclick = () => {
  dialog.close()
  toMenu()
}
async function choose({ look: nextLook, mode: nextStyle }) {
  if (loading || !stage) return
  if (document.body.dataset.mode === 'end') toMenu()
  const old = [look, style]
  look = nextLook || look
  style = nextStyle || style
  loading = true
  displayChoices()
  try {
    await ready()
    draw(round.state, !playing())
    const url = new URL(location.href)
    url.searchParams.set('look', look)
    url.searchParams.set('style', style)
    history.replaceState(null, '', url)
  } catch (error) {
    console.error(error)
    ;[look, style] = old
    await ready()
  } finally {
    previous = performance.now()
    loading = false
    displayChoices()
  }
}
for (const b of document.querySelectorAll('fieldset button')) b.onclick = () => choose(b.dataset)
function cycleArt() {
  if (playing()) choose({ look: looks[(looks.indexOf(look) + 1) % looks.length] })
}
$('cycle').onclick = cycleArt
$('enter').onclick = start
addEventListener('keydown', (e) => {
  if (dialog.open) return
  if (e.code === 'Escape') {
    e.preventDefault()
    pause()
    return
  }
  if (!playing()) {
    if (e.code === 'Enter' && !e.repeat && !e.target.closest?.('button,a')) start()
    return
  }
  if (e.code === 'Space') e.preventDefault()
  if (e.repeat) return
  if (e.code === 'KeyV') return cycleArt()
  held.add(e.code)
  if (keys[e.code]) round.press(keys[e.code])
})
addEventListener('keyup', (e) => held.delete(e.code))
addEventListener('blur', () => {
  if (playing()) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing()) pause()
})
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  if (!playing() || dialog.open) return
  if (e.button === 0) {
    canvas.setPointerCapture(e.pointerId)
    held.add('PointerStrike')
  }
  round.press(e.button === 2 ? 'heavy' : 'cut')
}
canvas.onlostpointercapture = () => held.delete('PointerStrike')
for (const button of document.querySelectorAll('[data-action]')) {
  if (button.dataset.action === 'cut') button.onlostpointercapture = () => held.delete('TouchStrike')
  button.onpointerdown = (e) => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    if (button.dataset.action === 'cut') held.add('TouchStrike')
    round.press(button.dataset.action)
  }
}
stick.onpointerdown = (e) => {
  if (pointer !== null) return
  pointer = e.pointerId
  stick.setPointerCapture(pointer)
  stick.onpointermove(e)
}
stick.onpointermove = (e) => {
  if (e.pointerId !== pointer) return
  const r = stick.getBoundingClientRect()
  const dx = e.clientX - r.left - r.width / 2,
    dy = e.clientY - r.top - r.height / 2
  const len = Math.max(r.width * 0.35, Math.hypot(dx, dy))
  x = dx / len
  y = -dy / len
  stick.firstElementChild.style.transform = 'translate(' + x * 34 + 'px,' + -y * 34 + 'px)'
}
stick.onlostpointercapture = (e) => {
  if (e.pointerId !== pointer) return
  pointer = null
  x = y = 0
  stick.firstElementChild.style.transform = ''
}
try {
  loading = true
  displayChoices()
  stage = await buildStage(canvas)
  await ready()
  draw = stage.draw
  draw(round.state, true)
  loading = false
  displayChoices()
  if (import.meta.env.DEV && location.search.includes('inspect')) window.breach = () => round.state
  requestAnimationFrame(frame)
} catch (error) {
  console.error(error)
  $('enter').textContent = 'Reload battlefield'
  $('enter').disabled = false
  $('enter').onclick = () => location.reload()
  $('task').textContent = 'Unable to prepare the battlefield. Check that WebGL 2 is enabled.'
}
