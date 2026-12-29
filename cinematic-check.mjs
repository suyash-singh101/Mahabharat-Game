import { chromium } from 'playwright'
import { captions } from './cinema/captions.mjs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:5173/')
  await page.click('#start')
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.2)
  await page.keyboard.press('Escape')
  const movie = page.locator('audio')
  assert.ok(await movie.evaluate((v) => v.paused))
  await page.click('#close')
  await page.click('#mute')
  assert.ok(await movie.evaluate((v) => v.muted))
  await page.click('#mute')
  assert.ok(await movie.evaluate((v) => !v.muted))
  await movie.evaluate((v) => {
    v.playbackRate = 3
  })
  for (const { line, role } of captions) {
    await page.waitForFunction((text) => document.querySelector('#line').textContent === text, line, {
      timeout: 8000,
    })
    assert.equal(await page.locator('#speaker').textContent(), role)
  }
  await page.waitForSelector('#name', { timeout: 8000 })
  assert.match(await page.locator('#name').innerText(), /Spear Captain/)
  await page.reload()
  await page.click('#start')
  await page.click('#skip')
  assert.ok(await movie.evaluate((v) => v.paused))
  assert.deepEqual(errors, [])
  console.log('All cues, pause, sound, skip and Ring I passed')
} finally {
  await browser.close()
}
