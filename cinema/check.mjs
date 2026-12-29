import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { captions, cueAt } from './captions.mjs'
import score from '../opening-cues.json' with { type: 'json' }

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto((process.env.GAME_URL || 'http://localhost:5173') + '/opening.html')
  await page.waitForSelector('#play:enabled')
  const seek = page.locator('#seek')
  const scrub = (t) =>
    seek.evaluate((input, t) => {
      input.value = t
      input.dispatchEvent(new Event('input'))
    }, t)
  assert.equal(await page.locator('video').count(), 0)
  assert.ok(await page.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')))
  assert.ok(await page.isVisible('canvas'))
  assert.equal(captions.map((c) => c.line).join(' '), score.cues.map((c) => c.line).join(' '))
  assert.equal(cueAt(30).line, 'Arjuna’s son, my king.')
  assert.equal(cueAt(31.5).line, 'Abhimanyu.')
  for (const { start, end, line } of captions) {
    await scrub((start + end) / 2)
    assert.ok(await page.isVisible('#subtitles'))
    assert.equal(await page.textContent('#subtitles span'), line)
  }
  await page.click('#cc')
  assert.ok(!(await page.isVisible('#subtitles')))
  await page.click('#cc')
  await page.click('#mute')
  assert.equal(await page.textContent('#mute'), 'Unmute')
  await scrub(45.5)
  await page.keyboard.press('ArrowRight')
  assert.ok(Math.abs(Number(await seek.inputValue()) - 45.542) < 0.001)
  await page.click('#play')
  await page.waitForFunction(() => Number(document.querySelector('#seek').value) > 46)
  await page.keyboard.press('Space')
  const held = await seek.inputValue()
  await page.waitForTimeout(170)
  assert.equal(await seek.inputValue(), held)
  await scrub(59.2)
  assert.equal(await page.locator('#mainTitle').evaluate((el) => el.style.opacity), '1')
  await page.click('#play')
  await page.waitForFunction(() => document.querySelector('#play').textContent === 'Replay', undefined, {
    timeout: 8000,
  })
  await page.click('#play')
  await page.waitForFunction(() => Number(document.querySelector('#seek').value) < 1.5)
  await page.click('#play')
  await scrub(12)
  for (const [width, height] of [
    [320, 568],
    [398, 844],
    [844, 390],
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(130)
    const box = await page.locator('#stage').boundingBox()
    const caption = await page.locator('#subtitles span').boundingBox()
    assert.ok(caption.y >= box.y && caption.y + caption.height <= box.y + box.height)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Opening player passed ' + captions.length + ' captions, controls, title, replay and 5 screen sizes',
  )
} finally {
  await browser.close()
}
