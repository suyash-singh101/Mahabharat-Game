import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { battlefield } from './battle.mjs'
import { encounter, maxLife, maxGuard } from './combat.mjs'

function until(round, predicate, limit = 5) {
  const t = round.state.real
  while (!predicate(round.state)) {
    assert.ok(round.state.real - t < limit, 'Timed out waiting for combat state')
    round.advance(1 / 120)
  }
}
function closeRange() {
  const duel = encounter()
  duel.state.p.set(0, 0, 0.54)
  return duel
}
const combo = closeRange()
combo.press('cut')
combo.advance(0.325)
combo.press('cut')
until(combo, (s) => s.action === 'back')
combo.advance(0.31)
combo.press('cut')
until(combo, (s) => s.action === 'finish')
until(combo, (s) => s.hits === 3)
assert.equal(combo.state.guard, maxGuard - 29)
assert.equal(combo.state.foe, maxLife)
combo.press('dodge')
until(combo, (s) => s.action === 'dodge', 0.2)

const riposte = encounter()
until(riposte, (s) => s.attack && s.attack.hit - s.time < 0.19)
riposte.press('guard')
until(riposte, (s) => s.deflects === 1)
riposte.press('heavy')
until(riposte, (s) => s.hits === 1)
riposte.advance(0.48)
assert.equal(riposte.state.hits, 1)
assert.equal(riposte.state.life, 100)
assert.ok(riposte.state.foe < maxLife)
assert.equal(riposte.state.guard, maxGuard - 17 - 39)
riposte.press('dodge')
until(riposte, (s) => s.action === 'dodge', 0.1)

for (const dodge of [true, false]) {
  const duel = encounter()
  until(duel, (s) => s.attack?.red && s.attack.hit - s.time < 0.23, 7)
  const hp = duel.state.life
  duel.press(dodge ? 'dodge' : 'guard')
  duel.advance(0.4)
  assert.equal(duel.state.life, hp - (dodge ? 0 : 13))
}
const idle = encounter()
until(idle, (s) => s.phase === 'fallen', 40)
assert.equal(idle.state.life, 0)

// Play the complete encounter with ordinary inputs across different frame rates.
for (const fps of [30, 60, 120]) {
  const r = encounter(),
    s = r.state
  let next = 0,
    last = null,
    swings = 0,
    rushed = false,
    usedBurst = false
  while (s.real < 95 && s.phase !== 'clear') {
    const t = s.time,
      a = s.attack,
      range = s.p.distanceTo(s.q)
    if (a?.rush) rushed = true
    if (s.action === 'burst') usedBurst = true
    if (a && !a.landed && a !== last && a.hit - t < 0.205) {
      r.press(a.red ? 'dodge' : 'guard')
      last = a
      next = t + 0.31
    } else if (t > next && range < 2.58 && (!a || a.landed || a.hit - t > 0.72)) {
      const name = s.power === 100 ? 'burst' : s.guard || swings++ % 4 === 3 ? 'heavy' : 'cut'
      r.press(name)
      next = t + (name === 'cut' ? 0.49 : 0.97)
    }
    r.advance(1 / fps, 0, s.phase === 'breach' || range > 2.45 ? 1 : 0)
  }
  assert.equal(s.phase, 'clear')
  assert.equal(s.foe, 0)
  assert.ok(s.broken > 0 && s.deflects > 0 && s.evades > 0 && usedBurst && rushed)
}
console.log('Combo buffer, recovery cancel, guard, red charge, burst, loss and complete clears passed')

for (const fps of [30, 60, 120]) {
  for (const mode of ['flow', 'tactics', 'battle']) {
    const r = mode === 'battle' ? battlefield() : encounter(undefined, mode)
    const s = r.state
    let next = 0,
      last,
      swung = 0,
      finisher = false,
      counter = false
    while (s.real < 95 && s.phase === 'fight') {
      const incoming = [...(s.soldiers || []), s].find(
        (e) => e.attack && !e.attack.landed && e.attack.hit - s.time < 0.18,
      )?.attack
      if (incoming && last !== incoming) {
        last = incoming
        r.press(incoming.red ? 'dodge' : 'guard')
        next = s.time + 0.29
      } else if (s.time >= next) {
        if (mode === 'tactics') {
          if (s.counterUntil > s.time) {
            const stamina = s.stamina
            r.press('heavy')
            until(r, (s) => s.riposte, 0.6)
            assert.ok(s.stamina >= stamina, 'Riposte should be free')
            next = s.time + 0.75
          }
        } else if (s.power === 100) {
          r.press('burst')
          next = s.time + 0.85
        } else if (mode === 'flow') {
          r.press(s.streak >= 3 ? 'heavy' : 'cut')
          next = s.time + (s.streak >= 3 ? 0.55 : 0.32)
        } else {
          r.press(swung++ % 3 === 0 ? 'heavy' : 'cut')
          next = s.time + 0.52
        }
      }
      r.advance(1 / fps)
      counter ||= s.riposte
      finisher ||= s.finisher
    }
    assert.equal(s.phase, 'breach', mode + ' at ' + fps)
    assert.equal(s.foe, 0)
    assert.equal(s.guard, 0)
    assert.equal(counter, mode === 'tactics')
    assert.equal(finisher, mode === 'flow')
    if (mode === 'battle') {
      assert.equal(s.wave, 3)
      assert.ok(s.cleaves > 0 && s.defeated >= 4)
    }
    for (let i = 0; i < 12 * fps && s.phase === 'breach'; i++) r.advance(1 / fps, 0, 1)
    assert.equal(s.phase, 'clear')
  }
}
console.log('Rush finishers, Tactical counters, Battlefield waves and all exits passed at 30, 60 and 120 Hz')

const host = process.env.GAME_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|WebGL:.*ERROR/.test(m.text())) errors.push(m.text())
  })
  await page.goto(host + '/breach.html?inspect')
  await page.click('#enter')
  await page.waitForFunction(() => window.breach().attack?.hit - window.breach().time < 0.21)
  await page.keyboard.press('k')
  await page.waitForFunction(() => window.breach().deflects === 1)
  await page.mouse.click(620, 340, { button: 'right' })
  await page.waitForFunction((initial) => window.breach().foe < initial, maxLife)
  await page.keyboard.press('Escape')
  const time = () => page.evaluate(() => window.breach().time)
  const paused = await time()
  await page.waitForTimeout(250)
  assert.equal(await time(), paused)
  await page.click('#restart')
  await page.setViewportSize({ width: 393, height: 852 })
  await page.waitForTimeout(240)
  const touch = await page.context().newCDPSession(page)
  const center = async (selector, id) => {
    const box = await page.locator(selector).boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, id }
  }
  const stick = await center('#stick', 1)
  const strike = await center('button[data-action=cut]', 2)
  const send = (type, ...touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', stick)
  stick.y -= 38
  await send('touchMove', stick)
  await page.waitForFunction(() => window.breach().p.z > -2.85)
  await send('touchStart', stick, strike)
  await page.waitForFunction(() => window.breach().action === 'cut')
  await send('touchEnd')
  await page.waitForFunction(() => window.breach().time > 1.6)
  assert.ok(await page.evaluate(() => document.querySelector('#field').height >= 852))
  await page.click('#pause')
  await page.click('#resume')
  await page.waitForFunction(() => !document.querySelector('dialog').open)
  // Reuse the active fight while the art changes. Rules change only on a
  // fresh entry. Exercise both the keyboard shortcut and the touch control.
  for (const mode of ['flow', 'tactics', 'battle']) {
    if (mode !== 'flow') {
      await page.click('#pause')
      await page.click('#switch')
      await page.click('button[data-mode=' + mode + ']')
      await page.click('#enter')
      await page.waitForFunction(() => window.breach().real > 0.4)
    }
    await page.evaluate(() => (window.activeFight = window.breach()))
    for (const look of ['grit', 'ink', 'paint']) {
      if (look === 'grit') await page.keyboard.press('v')
      else await page.tap('#cycle')
      await page.waitForFunction(
        (selected) => !document.querySelector('#cycle').disabled && document.body.dataset.look === selected,
        look,
        { timeout: 8000 },
      )
      const before = await time()
      await page.waitForFunction((t) => window.breach().time > t, before)
      assert.equal(await page.evaluate(() => window.breach() === window.activeFight), true)
      assert.equal(await page.evaluate(() => window.breach().style), mode)
      assert.equal(new URL(page.url()).searchParams.get('look'), look)
      assert.equal(new URL(page.url()).searchParams.get('style'), mode)
    }
  }
  console.log('All nine pairings and live art changes passed')
  assert.deepEqual(errors, [])
  console.log(
    'Desktop keyboard + mouse, pause, retry, portrait resize and simultaneous touch movement + strike passed',
  )
} finally {
  await browser.close()
}
