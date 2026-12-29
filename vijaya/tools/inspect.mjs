import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
const out = process.env.OUT || '.render/vijaya'
const selection = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  if (process.env.URL?.startsWith('file:')) {
    await page.route(/^https?:/, (route) => {
      errors.push('External request from offline viewer')
      return route.abort()
    })
  }
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.stack)
  })
  page.on('console', (ev) => {
    if (['error', 'warning'].includes(ev.type())) {
      console.log(ev.text().slice(0, 1000))
      if (ev.type() === 'error') errors.push(ev.text())
    }
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.goto(process.env.URL || 'http://127.0.0.1:5177/abhimanyu.html')
  await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 60000 })
  const shot = async (name, delay = 520) => {
    if (selection.length && !selection.includes(name)) return
    await page.waitForTimeout(delay)
    const shot = await page.screenshot({ path: out + '/' + name + '.jpg', quality: 95 })
    const sample = createCanvas(96, 64).getContext('2d')
    sample.drawImage(await loadImage(shot), 0, 0, 96, 64)
    const region = sample.getImageData(name.startsWith('mobile') ? 40 : 56, 17, 12, 24).data
    let peak = 0,
      low = 255
    for (let p = 0; p < region.length; p += 4) {
      peak = Math.max(peak, region[p])
      low = Math.min(low, region[p])
    }
    assert.ok(peak - low > 26, 'Low contrast or missing geometry in ' + name)
  }
  const drag = async (x) => {
    await page.mouse.move(820, 390)
    await page.mouse.down()
    await page.mouse.move(820 + x, 390, { steps: 4 })
    await page.mouse.up()
  }
  const button = (type, i) => page.click('[data-' + type + '="' + i + '"]')
  await shot('portrait')
  if (selection.length === 1 && selection.includes('portrait')) {
    assert.equal(errors.length, 0)
  } else {
    await button('view', 1)
    await shot('armour', 850)
    await button('view', 2)
    await shot('figure', 850)
    await drag(322)
    await shot('back')
    await button('view', 0)
    await drag(137)
    await shot('profile', 880)
    await button('mode', 1)
    await shot('clayprofile')
    await page.keyboard.press('0')
    await shot('clay', 700)
    await button('mode', 2)
    await shot('wireframe')
    await button('mode', 0)
    await button('light', 1)
    await drag(-119)
    await shot('dusk')
    await button('light', 2)
    await page.keyboard.press('0')
    await drag(-34)
    await page.keyboard.press('h')
    await shot('front', 900)
    await page.mouse.wheel(0, -440)
    await shot('face', 850)
    await page.keyboard.press('h')
    await page.setViewportSize({ width: 390, height: 844 })
    await button('light', 0)
    await button('view', 0)
    await shot('mobile', 810)
    assert.equal(
      await page.evaluate(() =>
        [...document.querySelectorAll('button')]
          .filter((b) => b.offsetWidth)
          .every((b) => b.getBoundingClientRect().right <= innerWidth + 1),
      ),
      true,
    )
    await button('view', 2)
    await shot('mobilefull', 810)
    await page.click('#rotate')
    assert.equal(await page.getAttribute('#rotate', 'aria-pressed'), 'true')
    await page.setViewportSize({ width: 1920, height: 1080 })
    await button('view', 0)
    await page.waitForTimeout(780)
    await page.click('#rotate')
    if (!selection.length) {
      const metrics = await page.evaluate(async () => {
        const frames = []
        for (let i = 0; i < 65; i++) frames.push(await new Promise((r) => requestAnimationFrame(r)))
        const dt = frames
          .slice(5)
          .map((f, i) => f - frames[i + 4])
          .sort((a, b) => a - b)
        const c = document.querySelector('canvas'),
          gl = c.getContext('webgl2')
        return {
          meanFPS: 60000 / (frames[64] - frames[4]),
          median: dt[30],
          p95: dt[56],
          pixels: [c.width, c.height],
          gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        }
      })
      console.log(metrics)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
