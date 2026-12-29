import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const base = process.env.CHARGE_URL || 'http://127.0.0.1:5177/charge.html'
await mkdir('.render/charge', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
async function open(width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.goto(base + '?test')
  await page.waitForFunction(() => window.show != null)
  return page
}
async function shot(page, name) {
  await page.waitForTimeout(450)
  await page.screenshot({ path: '.render/charge/' + name + '.jpg', quality: 94 })
}
try {
  const page = await open(1440, 810)
  await page.locator('#cinema').click()
  await page.waitForFunction(() => document.body.classList.contains('prologue'))
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.3)
  await page.locator('#skip').click()
  await page.keyboard.down('d')
  await page.waitForTimeout(370)
  await page.keyboard.up('d')
  await page.keyboard.down('j')
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => inspectRun().shots), 0)
  await page.keyboard.up('j')
  await page.waitForFunction(() => inspectRun().shots === 1)
  assert.ok(await page.evaluate(() => inspectRun().x > 0.3))
  await page.keyboard.press('Escape')
  const t = await page.evaluate(() => inspectRun().time)
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => inspectRun().time), t)
  await page.locator('#resume').click()
  const startAt = (t, target = 'captain', opts = {}) =>
    page.evaluate(
      ({ t, target, opts }) => {
        show(t, target, opts)
        playTest()
      },
      { t, target, opts },
    )
  const waitForPrompt = (name) => page.waitForFunction((id) => inspectRun().prompt?.id === id, name, { timeout: 4200 })
  await startAt(19.98)
  await waitForPrompt('brace')
  await page.keyboard.press('l')
  assert.equal(await page.evaluate(() => inspectRun().prompt.id), 'brace')
  await page.keyboard.press('k')
  assert.ok(await page.evaluate(() => inspectRun().results.brace.ok))
  await page.waitForFunction(() => inspectRun().t >= 23.72)
  await page.keyboard.press('j')
  await page.waitForTimeout(356)
  await page.keyboard.press('j')
  await page.waitForFunction(() => inspectRun().marks === 2)
  await startAt(32.33)
  await waitForPrompt('catch')
  await page.keyboard.press('k')
  await waitForPrompt('pull')
  await page.keyboard.down('j')
  await page.waitForTimeout(280)
  await page.keyboard.press('Escape')
  await page.keyboard.up('j')
  const force = await page.evaluate(() => inspectRun().pressure)
  await page.waitForTimeout(227)
  assert.equal(await page.evaluate(() => inspectRun().pressure), force)
  await page.locator('#resume').click()
  await page.keyboard.down('j')
  await page.waitForFunction(() => inspectRun().results.pull?.ok)
  await page.keyboard.up('j')
  await waitForPrompt('snap')
  await page.keyboard.press('l')
  assert.equal(await page.evaluate(() => inspectRun().successes), 3)
  await startAt(40.31, 'captain', { marks: 2 })
  await page.mouse.click(956, 416, { button: 'right' })
  await page.waitForFunction(() => inspectRun().gap === 'narrow')
  await startAt(40.31, 'captain', { marks: 2 })
  await page.keyboard.press('q')
  await page.keyboard.press('j')
  await page.waitForFunction(() => inspectRun().reserve)
  await startAt(46.51, 'captain', { reserve: true })
  for (const [name, key] of [
    ['duck', 'Space'],
    ['trap', 'k'],
    ['strike', 'j'],
    ['throw', 'l'],
  ]) {
    await waitForPrompt(name)
    await page.keyboard.press(key)
  }
  await page.waitForFunction(() => inspectRun().gap === 'wide')
  assert.equal(await page.evaluate(() => inspectRun().successes), 4)
  await page.waitForFunction(() => inspectRun().t > 56.24)
  assert.ok(await page.locator('#action').isHidden())
  await page.keyboard.down('a')
  await page.waitForTimeout(420)
  await page.keyboard.up('a')
  assert.ok(await page.evaluate(() => inspectRun().x < -0.5))
  await startAt(19.93)
  await page.waitForFunction(() => inspectRun().results.brace?.ok === false)
  assert.equal(await page.evaluate(() => inspectRun().hp), 90)
  await page.evaluate(() => {
    show(89.6, 'front', { guard: 0, gap: 'wide' })
    playTest()
  })
  await page.waitForFunction(() => inspectRun().end === 'clear')
  await page.locator('#resume').click()
  assert.ok(await page.evaluate(() => inspectRun().time < 1 && inspectRun().hp === 100))
  await page.evaluate(() => show(26.46, 'captain', { marks: 2, attack: { left: 0.34, lead: 1.65, spear: true } }))
  await shot(page, 'captain-attack')
  await page.close()
  const mobile = await open(844, 390, true)
  await mobile.locator('#start').tap()
  await mobile.locator('[data-key="KeyJ"]').tap()
  await mobile.waitForFunction(() => inspectRun().shots === 1)
  await mobile.evaluate(() => {
    show(19.94, 'captain')
    playTest()
  })
  await mobile.waitForFunction(() => inspectRun().prompt?.id === 'brace')
  await mobile.locator('#action').tap()
  assert.ok(await mobile.evaluate(() => inspectRun().results.brace.ok))
  await mobile.evaluate(() => {
    show(34.24, 'captain')
    playTest()
  })
  await mobile.waitForFunction(() => inspectRun().prompt?.id === 'pull')
  const pt = await mobile.locator('#action').boundingBox()
  for (let i = 0; i < 4; i++) await mobile.touchscreen.tap(pt.x + pt.width / 2, pt.y + pt.height / 2)
  assert.ok(await mobile.evaluate(() => inspectRun().results.pull.ok))
  await mobile.evaluate(() => show(47.82, 'captain'))
  await shot(mobile, 'touch-landscape')
  await mobile.setViewportSize({ width: 390, height: 844 })
  await mobile.evaluate(() => show(40.3, 'captain', { marks: 2 }))
  await mobile.waitForFunction(() => document.querySelector('canvas').height > document.querySelector('canvas').width)
  assert.ok(
    await mobile.evaluate(
      () =>
        document.querySelector('#center').getBoundingClientRect().bottom <
        document.querySelector('#touch').getBoundingClientRect().top,
    ),
  )
  await shot(mobile, 'touch-portrait')
  await mobile.evaluate(() => show(32.7, 'captain'))
  await shot(mobile, 'touch-spear')
  assert.deepEqual(errors, [])
  console.log(
    'Opening, all 8 prompts, wrong input, missed rail, paused hold, transitions, both breaches, restart and touch passed',
  )
} finally {
  await browser.close()
}
