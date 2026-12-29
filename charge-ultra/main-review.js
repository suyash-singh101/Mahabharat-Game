import * as T from 'three'
import { makeIntro } from '../intro.js'
import { createScene } from './scene-review.js'
import { rideAudio } from './audio.js'
import { Run, clamp } from './run.mjs'

const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas')
const sound = rideAudio()
let g,
  stage,
  r,
  mode = 'menu',
  film,
  muted = false,
  paused = false,
  last = 0,
  manual = false
let ratio = 1,
  resMode = 'high',
  frames = 0,
  frameTime = 0
const keys = new Set()
const bindings = { KeyJ: 'quick', KeyL: 'heavy', KeyK: 'block', Space: 'dodge', KeyU: 'burst' }
const test = import.meta.env.DEV && new URLSearchParams(location.search).has('test')
const assist = $('auto')
try {
  assist.checked = localStorage.getItem('charge.auto') === '1'
} catch {}
assist.onchange = () => {
  if (g) g.auto = assist.checked
  try {
    localStorage.setItem('charge.auto', assist.checked ? '1' : '0')
  } catch {}
}
const touch = matchMedia('(pointer:coarse)').matches
const lines = [
  [0, 1.43, 'Sumitra', 'Watch the wheels!'],
  [4.51, 6.85, 'Abhimanyu', 'Bhima’s right behind us.'],
  [11.97, 14.17, 'Sumitra', 'The red standards!'],
  [18.38, 20.14, 'Sumitra', 'He’s coming alongside!'],
  [30.32, 32.22, 'Sumitra', 'His spear!'],
  [39.5, 42.58, 'Sumitra', 'There’s room for one chariot!'],
  [45.42, 47.16, 'Abhimanyu', 'Take the reins!'],
  [55.73, 57.31, 'Abhimanyu', 'Now, Sumitra!'],
  [69.54, 71.81, 'Kaurava captain', 'Protect the king!'],
]
function computePixelRatio() {
  const dpr = Math.min(devicePixelRatio || 1, 2.0)
  if (resMode === 'ultra' || resMode === 'native') return dpr
  if (resMode === 'high') return Math.min(dpr, Math.sqrt(2073600 / Math.max(1, innerWidth * innerHeight)), 1.5) * ratio
  return Math.min(dpr, 1.0) * ratio
}
function updateResReadout() {
  const pr = computePixelRatio()
  const el = $('resReadout')
  if (el) el.textContent = `${Math.round(innerWidth * pr)} × ${Math.round(innerHeight * pr)} px`
}
function resize() {
  if (!r) return
  const pr = computePixelRatio()
  if (stage?.post) {
    stage.post.setSize(innerWidth, innerHeight, pr)
  } else {
    r.setPixelRatio(pr)
    r.setSize(innerWidth, innerHeight, false)
  }
  updateResReadout()
  if (stage && g && (mode === 'ride' || mode === 'end')) {
    stage.draw(g, 0)
    hud()
  }
}
function aim(x, y) {
  if (g.clash || g.options.length < 2) return
  const distance = (k) =>
    Math.hypot((stage.marks[k].x / 100) * innerWidth - x, (stage.marks[k].y / 100) * innerHeight - y)
  g.target = g.options.reduce((a, b) => (distance(a) < distance(b) ? a : b))
}
function down(code) {
  if (paused || mode !== 'ride') return
  keys.add(code)
  if (code === 'KeyQ' && !g.clash) {
    const choices = g.options
    g.target = choices[(choices.indexOf(g.target) + 1) % choices.length]
    if (choices.length === 1) g.note('Target locked', 0.64)
  }
  if (bindings[code]) g.input(bindings[code])
}
function up(code) {
  keys.delete(code)
  g?.release(bindings[code])
}
function clear() {
  keys.clear()
  if (g) {
    g.holding = false
    g.pressing = false
  }
}
window.addEventListener('keydown', (e) => {
  if (e.repeat) return
  const key = e.code
  if (key === 'Escape' || key === 'KeyP') {
    if (mode !== 'menu' || paused) panel(!paused)
    return
  }
  if (key === 'Enter' && document.activeElement instanceof HTMLButtonElement && document.activeElement.offsetWidth > 0)
    return
  if (key === 'Enter') {
    if (paused) $('resume').click()
    else if (mode === 'menu') $('start').click()
    else if (mode === 'film') ride()
    else if (mode === 'end') ride()
    e.preventDefault()
    return
  }
  if (key === 'KeyM') {
    $('sound').click()
    return
  }
  if (key === 'KeyG' && stage?.gi) {
    const next = !stage.gi.isBounceGI()
    stage.gi.setBounceGI(next)
    if ($('optGI')) $('optGI').checked = next
    if ($('giBadge')) {
      $('giBadge').textContent = next ? 'GI ON · G' : 'GI OFF · G'
      $('giBadge').classList.toggle('off', !next)
    }
    if (g && (mode === 'ride' || mode === 'end')) {
      g.note(next ? 'Bounced GI · ON' : 'Bounced GI · OFF', 1.1)
      stage.draw(g, 0)
    }
    return
  }
  if (key in bindings || key.startsWith('Arrow')) e.preventDefault()
  down(key)
})
window.addEventListener('keyup', (e) => up(e.code))
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'ride' && !paused) aim(e.clientX, e.clientY)
})
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'ride' || paused) return
  aim(e.clientX, e.clientY)
  if (e.pointerType !== 'touch') {
    canvas.setPointerCapture(e.pointerId)
    down(e.button === 2 ? 'KeyL' : 'KeyJ')
  }
})
canvas.addEventListener('pointerup', (e) => up(e.button === 2 ? 'KeyL' : 'KeyJ'))
canvas.addEventListener('pointercancel', clear)
for (const el of document.querySelectorAll('[data-key]')) {
  el.onpointerdown = (e) => {
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    down(el.dataset.key)
  }
  el.onlostpointercapture = () => up(el.dataset.key)
}
let pointerAction = null
$('action').onpointerdown = (e) => {
  e.preventDefault()
  if (!g?.prompt || paused || pointerAction) return
  e.currentTarget.setPointerCapture(e.pointerId)
  pointerAction = g.prompt.action
  g.input(pointerAction)
}
$('action').onlostpointercapture = () => {
  if (pointerAction) g?.release(pointerAction)
  pointerAction = null
}
$('action').onclick = (e) => {
  if (e.detail === 0 && !paused && g?.prompt) {
    g.input(g.prompt.action)
    g.release('quick')
  }
}
window.addEventListener('resize', resize)
window.addEventListener('blur', () => {
  if (!test && !paused && ['ride', 'film'].includes(mode)) panel(true)
})
document.addEventListener('visibilitychange', () => {
  if (!test && document.hidden && ['ride', 'film'].includes(mode)) panel(true)
})
function screen(next) {
  mode = next
  clear()
  $('cover').hidden = next !== 'menu'
  $('hud').hidden = next !== 'ride'
  $('film').hidden = next !== 'film'
  $('pause').hidden = ['menu', 'end'].includes(mode)
  $('panel').hidden = true
  paused = false
  if (next !== 'film') film?.stop()
  r.toneMapping = T.NoToneMapping
  sound.active(next === 'ride')
  last = performance.now()
}
function ride() {
  sound.unlock()
  g = new Run((...args) => {
    stage.event(...args)
    sound.cue(...args)
  })
  g.auto = assist.checked
  g.target = g.options[0]
  screen('ride')
  stage.draw(g, 1)
  hud()
}
function panel(show) {
  if (mode === 'end') return
  paused = show
  clear()
  $('panel').hidden = !show
  $('label').textContent = 'Chakravyuha   ◆   Ring I'
  $('heading').textContent = mode === 'menu' ? 'Controls' : 'Paused'
  $('assistance').hidden = mode === 'film'
  $('guide').hidden = mode === 'film'
  $('guide').innerHTML = guide
  $('result').textContent = ''
  $('resume').textContent = mode === 'menu' ? 'Back' : 'Resume'
  $('retry').hidden = mode !== 'ride'
  $('home').hidden = mode === 'menu'
  if (mode === 'film') film.pause(show)
  if (mode === 'ride') sound.active(!show)
  last = performance.now()
}
function end() {
  screen('end')
  $('panel').hidden = false
  $('label').textContent = 'Ring I  ◆  ' + Math.floor(g.time) + ' seconds'
  $('assistance').hidden = true
  $('heading').textContent = {
    fallen: 'The charge falls',
    held: 'The king’s guard holds',
    clear: 'The escort breaks',
  }[g.end]
  const result =
    g.end === 'fallen'
      ? 'Deflect as the warning turns gold.'
      : g.end === 'held'
        ? 'Strike the escort beneath the white parasol before time runs out.'
        : g.gap === 'wide'
          ? 'You made room for Bhima. His archers followed you through.'
          : 'One chariot made it through. Bhima is still outside.'
  $('result').textContent = result + '   ' + (g.end === 'clear' ? 'The prototype ends here.' : '')
  $('guide').hidden = false
  $('guide').innerHTML =
    '<dl><dt>Breach</dt><dd>' +
    (g.gap || 'Closed') +
    '</dd><dt>Hits</dt><dd>' +
    g.hits +
    ' / ' +
    g.shots +
    '</dd><dt>Defences</dt><dd>' +
    g.blocks +
    '</dd><dt>Timed actions</dt><dd>' +
    g.successes +
    ' / 8' +
    (g.auto ? ' (assist on)' : '') +
    '</dd><dt>Best chain</dt><dd>× ' +
    g.best +
    '</dd></dl>'
  $('home').hidden = false
  $('retry').hidden = true
  $('resume').textContent = 'Ride again'
}
const guide = $('guide').innerHTML
$('controls').onclick = () => panel(true)
$('home').onclick = () => {
  $('guide').innerHTML = guide
  screen('menu')
}
$('resume').onclick = () => {
  if (mode === 'end') {
    $('guide').innerHTML = guide
    ride()
  } else panel(false)
}
$('pause').onclick = () => panel(true)
$('start').onclick = $('skip').onclick = $('retry').onclick = ride
$('cinema').onclick = () => {
  sound.unlock()
  film ??= makeIntro({ r, done: ride })
  screen('film')
  film.start(muted)
}
$('sound').onclick = () => {
  muted = !muted
  sound.mute(muted)
  film?.mute(muted)
  $('sound').textContent = muted ? 'Sound off' : 'Sound on'
}
const actionButton = $('action')
const glyphs = { block: 'K', dodge: 'Space', quick: 'J', heavy: 'L' }
function promptHud() {
  const path = g.path
  $('road').hidden = !path
  if (path) {
    const right = path.side === 1
    $('road').classList.toggle('safe', g.x * path.side > 0.49)
    $('road').firstElementChild.textContent = right
      ? touch
        ? 'Steer right   ››'
        : 'D    Steer right   ››'
      : touch
        ? '‹‹   Steer left'
        : '‹‹   A    Steer left'
    $('road').lastElementChild.style.width = ((path.at - g.t) / 2.55) * 100 + '%'
  }
  const feedback = g.feedback,
    elapsed = feedback ? g.t - feedback.at : 9
  const step = g.prompt || (elapsed < 0.56 && feedback.step)
  actionButton.hidden = !step
  if (!step) return
  const done = !g.prompt
  const anchor = stage.marks.hand
  const point = touch ? { x: 73, y: 66 } : anchor
  const left = clamp(point.x, Math.min(46, 10000 / innerWidth), Math.max(54, 100 - 10000 / innerWidth))
  actionButton.style.left = left + '%'
  actionButton.style.top = clamp(point.y, 32, 74) + '%'
  const remaining = clamp((step.end - g.t) / (step.end - step.start))
  const pull = step.id === 'pull'
  actionButton.disabled = done
  actionButton.dataset.state = done
    ? feedback.ok
      ? 'hit'
      : 'miss'
    : g.t - g.wrongAt < 0.14
      ? 'wrong'
      : remaining < 0.3
        ? 'urgent'
        : 'live'
  const label = done ? (feedback.ok ? (feedback.perfect ? 'Perfect' : 'Success') : 'Missed') : step.label
  actionButton.setAttribute('aria-label', label)
  $('lifeArc').style.strokeDashoffset = done ? 0 : 100 * (1 - remaining)
  $('gripArc').style.strokeDashoffset = pull ? 100 * (1 - g.pressure) : 100
  actionButton.querySelector('strong').textContent = done
    ? feedback.ok
      ? '✓'
      : '×'
    : g.auto
      ? 'Auto'
      : touch
        ? pull
          ? 'Hold'
          : 'Tap'
        : glyphs[step.action]
  $('verb').textContent = !done && pull ? 'Hold or tap  ·  Pull' : label
}
function hud() {
  $('hp').style.width = g.hp + '%'
  $('power').style.width = g.focus + '%'
  $('focus').textContent = g.focus >= 100 ? (touch ? 'BURST READY' : 'U  ·  BURST READY') : ''
  $('chapterName').textContent = 'Ring I    ◆    ' + Math.ceil(90 - g.t) + ' s'
  $('mission').textContent = g.title
  $('timer').firstElementChild.style.width = (g.t / 90) * 100 + '%'
  $('hud').style.setProperty('--wound', clamp(1 - g.hurtAge * 2.35))
  $('hud').classList.toggle('clash', Boolean(g.clash))
  promptHud()
  const a = g.attack
  $('threat').hidden = !a
  if (a) {
    const window = a.left <= 0.52
    $('threat').classList.toggle('ready', window)
    $('threat').firstElementChild.textContent = window
      ? touch
        ? 'Deflect now'
        : 'K   ·   Deflect now'
      : a.spear
        ? 'Spear thrust'
        : 'Incoming volley'
    $('count').style.width = clamp(a.left / a.lead) * 100 + '%'
  }
  $('combo').textContent = g.chain > 1 ? '× ' + g.chain + '  Chain' : ''
  $('note').textContent = g.noteTime > 0 ? g.notice : ''
  let hint = g.hint.replace('Switch to the reserve', 'Q   Aim at reserve')
  if (g.path) hint = ''
  if (touch)
    hint = hint
      .replaceAll('J   ', 'Quick   ')
      .replaceAll('L   ', 'Heavy   ')
      .replace('Q   ', 'Aim   ')
      .replace(' + J', ' + Quick')
      .replace('with K', '')
      .replace('with J', 'with Quick')
      .replace('Q   ', 'Aim   ')
      .replace('A D', '◀ ▶')
  $('hint').textContent = hint
  $('hint').hidden = !hint
  const line = lines.find(([a, b]) => g.t >= a && g.t < b)
  $('words').innerHTML = line ? '<b>' + line[2] + '</b>' + line[3] : ''
  for (const [id, name] of [
    ['aim', g.target],
    ['alt', g.options.find((k) => k !== g.target)],
  ]) {
    const p = stage.marks[name],
      node = $(id)
    node.hidden = Boolean(g.clash) || !p?.visible || (name === 'front' && !g.attack)
    if (p) {
      node.style.left = p.x + '%'
      node.style.top = p.y + '%'
      if (id === 'aim') node.style.transform = 'translate(-50%,-50%) scale(' + (1 - clamp(g.draw) * 0.32) + ')'
    }
  }
}
function frame(now) {
  const delta = Math.max(0, (now - last) * 0.001)
  last = now
  if (!paused && !manual) {
    if (mode === 'film') film.draw(Math.min(delta, 0.1))
    if (mode === 'ride') {
      const dt = Math.min(0.15, delta)
      g.steer = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
      g.holding = (g.wind === 'quick' && keys.has('KeyJ')) || (g.wind === 'heavy' && keys.has('KeyL'))
      for (let remain = dt; remain > 0; remain -= 1 / 90) g.tick(Math.min(1 / 90, remain))
      sound.speed(g.pace)
      stage.draw(g, dt)
      hud()
      if (g.end) end()
      frameTime += dt
      frames++
      if (frameTime > 2.5) {
        if (frames / frameTime < 32 && ratio > 0.67) {
          ratio *= 0.84
          resize()
        }
        frameTime = frames = 0
      }
    }
  }
  requestAnimationFrame(frame)
}
async function init() {
  r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  r.shadowMap.enabled = true
  r.shadowMap.type = T.BasicShadowMap
  r.toneMapping = T.NoToneMapping
  r.outputColorSpace = T.LinearSRGBColorSpace
  stage = await createScene(r)
  resize()

  if ($('optGI')) {
    $('optGI').onchange = () => {
      const v = $('optGI').checked
      stage.gi.setBounceGI(v)
      if ($('giBadge')) {
        $('giBadge').textContent = v ? 'GI ON · G' : 'GI OFF · G'
        $('giBadge').classList.toggle('off', !v)
      }
      if (g) stage.draw(g, 0)
    }
  }
  if ($('optSSAO')) {
    $('optSSAO').onchange = () => {
      stage.post.setOptions({ ssao: $('optSSAO').checked })
      if (g) stage.draw(g, 0)
    }
  }
  if ($('optGodRays')) {
    $('optGodRays').onchange = () => {
      stage.post.setOptions({ godRays: $('optGodRays').checked })
      if (g) stage.draw(g, 0)
    }
  }
  if ($('optBloom')) {
    $('optBloom').onchange = () => {
      stage.post.setOptions({ bloom: $('optBloom').checked })
      if (g) stage.draw(g, 0)
    }
  }
  if ($('optRes')) {
    $('optRes').onchange = () => {
      resMode = $('optRes').value
      resize()
    }
  }

  stage.draw(new Run(), 1)
  $('start').disabled = $('cinema').disabled = false
  $('start').textContent = 'Enter the charge   ›'
  if (test) {
    window.ultra = {
      gi: stage.gi,
      post: stage.post,
      setBounceGI(on) {
        stage.gi.setBounceGI(on)
        if ($('giBadge')) {
          $('giBadge').textContent = on ? 'GI ON · G' : 'GI OFF · G'
          $('giBadge').classList.toggle('off', !on)
        }
        if (g) stage.draw(g, 0)
      },
      setExposureLocked(locked, val = 1.05) {
        stage.post.setExposureLocked(locked, val)
        if (g) stage.draw(g, 0)
      },
      setResMode(m) {
        resMode = m
        resize()
      },
      getStats() {
        const sc = stage.post.getSceneStats()
        return {
          width: r.domElement.width,
          height: r.domElement.height,
          bounceGI: stage.gi.isBounceGI(),
          hdrDisplay: stage.post.hdrDisplaySupported,
          calls: sc.calls,
          triangles: sc.triangles,
        }
      },
    }
    window.show = (t, target, opts = {}) => {
      manual = true
      ride()
      Object.assign(g, { t, time: t, world: t, distance: t * 8.4, target, opened: t - 2 }, opts)
      stage.draw(g, 1)
      hud()
      return [r.info.render, stage.marks]
    }
    window.inspectRun = () => g
    window.playTest = () => {
      manual = false
      last = performance.now()
    }
  }
  requestAnimationFrame(frame)
}
init().catch((e) => {
  console.error(e)
  $('start').textContent = 'Reload to retry'
  $('start').disabled = false
  $('start').onclick = () => location.reload()
  $('foot').textContent = 'Could not load the 3D scene. Check WebGL and reload.'
})
