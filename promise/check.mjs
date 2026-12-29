import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 130))
  })
  await page.goto(base + '/promise.html')
  await page.waitForSelector('#play:enabled')
  assert.equal(await page.locator('video').count(), 0)
  assert.ok(await page.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')))
  await page.screenshot({ path: '.render/promise-player.png' })
  await page.click('#lock')
  const stage = page.locator('canvas'),
    seek = page.locator('#seek')
  const first = await stage.screenshot()
  const scrub = (t) =>
    seek.evaluate((el, t) => {
      el.value = t
      el.dispatchEvent(new Event('input'))
    }, t)
  await scrub(2.35)
  assert.ok(await page.isVisible('#subtitles'))
  await page.click('#cc')
  assert.ok(!(await page.isVisible('#subtitles')))
  assert.ok(!(await stage.screenshot()).equals(first))
  await page.keyboard.press('ArrowRight')
  assert.ok(Math.abs(Number(await seek.inputValue()) - 2.392) < 0.001)
  await page.click('#cc')
  await page.click('#lock')
  await page.click('#mute')
  assert.equal(await page.textContent('#mute'), 'Unmute')
  await page.click('#mute')
  await scrub(0)
  await page.click('#play')
  await page.waitForSelector('#subtitles:visible', { timeout: 5000 })
  await page.keyboard.press('Space')
  assert.equal(await page.textContent('#play'), 'Play')
  const time = await seek.inputValue()
  await page.waitForTimeout(120)
  assert.equal(await seek.inputValue(), time)
  await page.click('#play')
  await page.waitForFunction(() => document.querySelector('#play').textContent === 'Replay', null, {
    timeout: 9000,
  })
  assert.equal(await seek.inputValue(), '6')
  assert.ok(!(await page.isVisible('#subtitles')))
  await page.click('#play')
  await page.waitForFunction(() => Number(document.querySelector('#seek').value) < 1.5)
  await page.click('#play')
  await scrub(3.56)
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(150)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: '.render/phone-' + width + '.png' })
  }
  assert.deepEqual(errors, [])
  console.log(
    'WebGL shot, locked-camera motion, seeking, subtitles, sound toggle, playback, replay and responsive layout passed',
  )
} finally {
  await browser.close()
}
