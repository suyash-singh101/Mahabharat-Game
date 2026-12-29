import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { lead, mixFor } from './casting.mjs'
import { captions } from './captions.mjs'
import { warriors } from './warrior.mjs'
import score from '../opening-cues.json' with { type: 'json' }

const browser = await chromium.launch({ channel: 'chrome' })
const host = process.env.GAME_URL || 'http://localhost:5173'
try {
  const page = await browser.newPage()
  const errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const audio = window.Audio
    window.Audio = class extends audio {
      constructor(...args) {
        super(...args)
        window.mix = this
      }
    }
    window.fx = { started: [], loops: 0, loaded: 0 }
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const buffer = await decode.apply(this, args)
      window.fx.loaded++
      return buffer
    }
    const proto = AudioBufferSourceNode.prototype
    const start = proto.start
    proto.start = function (...args) {
      if (this.loop) {
        window.fx.loops++
        this.addEventListener('ended', () => window.fx.loops--)
      } else window.fx.started.push(this.buffer.duration)
      return start.apply(this, args)
    }
  })
  await page.goto(new URL('/opening.html', host).href)
  await page.waitForSelector('#play:enabled')
  assert.equal(await page.inputValue('#voice'), lead)
  assert.equal(await page.inputValue('#seek'), '0')
  assert.ok(await page.evaluate(() => mix.src.endsWith('/prologue.m4a')))
  await page.goto(new URL('/opening.html?voice=tarun', host).href)
  await page.waitForSelector('#play:enabled')
  assert.equal(await page.inputValue('#voice'), 'tarun')
  assert.equal(await page.inputValue('#seek'), '30.875')
  for (const width of [320, 391, 521, 621, 681, 720, 1280]) {
    await page.setViewportSize({ width, height: 740 })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Controls overflow at ' + width,
    )
  }
  await page.click('#mute')
  await page.click('#play')
  await page.waitForFunction(() => mix.currentTime >= 31.1 && mix.currentSrc.endsWith('prologue-tarun.m4a'))
  for (const cue of score.cues.filter((c) => c.role === 'Abhimanyu')) {
    await page.locator('#seek').evaluate((input, t) => {
      input.value = t
      input.dispatchEvent(new Event('input'))
    }, cue.start + 1)
    await page.click('#play')
    const take = (await page.inputValue('#voice')) === 'vipul' ? 'tarun' : 'vipul'
    await page.selectOption('#voice', take)
    await page.waitForFunction(
      ({ start, file }) => mix.currentSrc.endsWith(file) && !mix.paused && mix.currentTime > start,
      { start: cue.start, file: mixFor(take).slice(2) },
    )
    assert.ok(await page.evaluate((t) => mix.currentTime < t + 0.95 && mix.muted, cue.start))
    await page.waitForFunction(
      (line) => document.querySelector('#subtitles span').textContent === line,
      captions.find((c) => c.shot === cue.shot).line,
    )
    assert.equal(new URL(page.url()).searchParams.get('voice'), take)
  }
  await page.click('#play')
  await page.selectOption('#voice', 'tarun')
  assert.ok(await page.evaluate(() => mix.paused))
  console.log('All three lines replay with the selected mix, subtitles and mute state')
  for (const name of Object.keys(warriors)) {
    await page.goto(new URL('/opening.html?voice=' + name + '&line=resolve', host).href)
    await page.waitForSelector('#play:enabled')
    assert.equal(await page.inputValue('#voice'), name)
    assert.ok(Math.abs(Number(await page.inputValue('#seek')) - 49.354) < 0.002)
    await page.click('#mute')
    await page.click('#play')
    await page.waitForFunction(
      (name) => mix.currentSrc.endsWith(name) && mix.currentTime > 49.68 && !mix.paused,
      mixFor(name).slice(2),
    )
    await page.waitForFunction(() => document.querySelector('#subtitles span').textContent === 'Then follow me.')
  }
  console.log('All four new voices play from the requested cue')
  await page.goto(host)
  await page.waitForSelector('audio[src="./prologue.m4a"]', { state: 'attached' })
  await page.goto(new URL('/?voice=tarun', host).href)
  await page.waitForSelector('audio[src="./prologue-tarun.m4a"]', { state: 'attached' })
  await page.click('#start')
  await page.waitForFunction(() => fx.loaded === 8)
  assert.equal(await page.evaluate(() => fx.loops), 0)
  await page.click('#mute')
  await page.click('#skip')
  await page.waitForSelector('#name')
  assert.equal(await page.evaluate(() => fx.loops), 0)
  await page.click('#sound')
  await page.waitForFunction(() => fx.loops === 1)
  await page.keyboard.press('j')
  await page.waitForFunction(() => fx.started.some((d) => Math.abs(d - 0.49) < 0.01))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => fx.loops === 0)
  await page.click('#close')
  await page.waitForFunction(() => fx.loops === 1)
  await page.click('#sound')
  await page.waitForFunction(() => fx.loops === 0)
  await page.click('#sound')
  await page.waitForFunction(() => fx.loops === 1)
  await page.waitForFunction(() => fx.started.some((d) => Math.abs(d - 1.34) < 0.01))
  assert.deepEqual(errors, [])
  console.log('All combat sounds decoded. Handoff, swing, windup, pause, mute and single ambience loop passed')
} finally {
  await browser.close()
}
