// Afterlight-style Automated Visual QA, GI A/B Proof, 4K Render & 10um Anti-Flicker Suite
// Captures review frames into .render/charge-ultra/ and enforces zero WebGL/JS/HTTP errors.

import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const base = process.env.CHARGE_URL || 'http://127.0.0.1:5179/charge-ultra.html'
await mkdir('.render/charge-ultra', { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

const errors = []

async function open(width, height, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`)
  })
  page.on('pageerror', (e) => errors.push(`PageError: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`ConsoleError: ${msg.text()}`)
  })
  await page.goto(base + '?test', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.show != null && window.ultra != null, null, { timeout: 30000 })
  return page
}

async function waitFrames(page, n = 4) {
  await page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let i = 0
        const step = () => (++i >= count ? resolve() : requestAnimationFrame(step))
        requestAnimationFrame(step)
      }),
    n,
  )
}

async function shot(page, name, quality = 94) {
  const path = `.render/charge-ultra/${name}.jpg`
  await page.screenshot({ path, type: 'jpeg', quality })
  return path
}

async function imageDiffMean(pathA, pathB) {
  const [imgA, imgB] = await Promise.all([loadImage(pathA), loadImage(pathB)])
  const w = Math.min(imgA.width, imgB.width, 640)
  const h = Math.min(imgA.height, imgB.height, 360)
  const sample = (img) => {
    const c = createCanvas(w, h)
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0, w, h)
    return ctx.getImageData(0, 0, w, h).data
  }
  const a = sample(imgA),
    b = sample(imgB)
  let sumAbs = 0,
    maxDiff = 0
  for (let i = 0; i < a.length; i += 4) {
    const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3
    sumAbs += d
    if (d > maxDiff) maxDiff = d
  }
  return { mean: sumAbs / (w * h), max: maxDiff }
}

try {
  // 1. Full 1920x1080 Visual Inspection Suite
  const page = await open(1920, 1080, 1)
  await page.evaluate(() => window.ultra.setResMode('native'))

  // Hide HUD for clean cinematic visual comparisons when requested
  const setHudHidden = (hide) =>
    page.evaluate((h) => {
      const hud = document.getElementById('hud')
      const nav = document.querySelector('nav')
      if (hud) hud.style.visibility = h ? 'hidden' : 'visible'
      if (nav) nav.style.visibility = h ? 'hidden' : 'visible'
    }, hide)

  // Shot 1: Opening Kurukshetra Charge (t = 4.2)
  await page.evaluate(() => window.show(4.2, 'front'))
  await waitFrames(page, 6)
  const stats = await page.evaluate(() => window.ultra.getStats())
  console.log('[Render Stats @ 1080p]', JSON.stringify(stats))
  await shot(page, '01-charge-opening')

  // Shot 2 & 3: Afterlight-style Bounced GI OFF vs ON with LOCKED EXPOSURE!
  await page.evaluate(() => {
    window.ultra.setExposureLocked(true, 1.06)
    window.ultra.post.setOptions({ grain: 0.0 })
    window.show(26.46, 'captain', { marks: 2, attack: { left: 0.34, lead: 1.65, spear: true } })
    window.ultra.setBounceGI(false)
  })
  await waitFrames(page, 4)
  const giOffPath = await shot(page, 'gi-off')

  await page.evaluate(() => {
    window.ultra.setBounceGI(true)
  })
  await waitFrames(page, 4)
  const giOnPath = await shot(page, 'gi-on')
  const giDiff = await imageDiffMean(giOffPath, giOnPath)
  console.log(`[GI A/B Locked-Exposure Diff] mean=${giDiff.mean.toFixed(2)}/255, max=${giDiff.max.toFixed(1)}/255`)
  assert.ok(giDiff.mean > 1.2, `Expected visible bounced GI difference, got mean=${giDiff.mean}`)

  // Restore dynamic exposure & subtle film grain for full hero captures
  await page.evaluate(() => {
    window.ultra.setExposureLocked(false)
    window.ultra.post.setOptions({ grain: 0.022 })
  })

  // Shot 2 (Clean beauty shot matching charge.jpg composition — HUD hidden for art comparison!)
  await setHudHidden(true)
  await page.evaluate(() => window.show(26.46, 'captain', { marks: 2, attack: { left: 0.34, lead: 1.65, spear: true } }))
  await waitFrames(page, 5)
  await shot(page, '02-captain-duel-clean')

  // Same frame with HUD visible to verify UI legibility & badge
  await setHudHidden(false)
  await waitFrames(page, 2)
  await shot(page, '02-captain-duel-hud')

  // Shot 3: Locked Chariot Wheels Clash (real-time 1-bounce golden wheel sparks!)
  await setHudHidden(true)
  await page.evaluate(() => window.show(20.8, 'captain'))
  await waitFrames(page, 5)
  await shot(page, '03-locked-wheels')

  // Shot 4: Spear Catch Close-Up (close inspection of Abhimanyu, Captain, Sun-Shield, Chariot Bronze)
  await page.evaluate(() => window.show(32.8, 'captain'))
  await waitFrames(page, 5)
  await shot(page, '04-spear-clash')

  // Shot 5: Royal White Parasol Escort (t = 74)
  await page.evaluate(() => window.show(74.0, 'escort'))
  await waitFrames(page, 5)
  await shot(page, '05-royal-parasol')

  // Shot 6: Underfoot POM Ground & Wheel Ruts Check (t = 12, slight steer)
  await page.evaluate(() => window.show(12.4, 'left', { x: -0.65 }))
  await waitFrames(page, 5)
  await shot(page, '06-ground-corridor')

  // 7. Afterlight-style 10um Temporal Stability / Anti-Z-Fighting Regression Test!
  await page.evaluate(() => {
    window.ultra.setExposureLocked(true, 1.06)
    window.ultra.post.setOptions({ grain: 0.0 })
    window.show(26.46, 'captain', { marks: 2 })
  })
  await waitFrames(page, 3)
  const stabA = await shot(page, '_stab_a', 98)
  await page.evaluate(() => {
    window.show(26.460001, 'captain', { marks: 2 })
  })
  await waitFrames(page, 3)
  const stabB = await shot(page, '_stab_b', 98)
  const stabDiff = await imageDiffMean(stabA, stabB)
  console.log(`[10um Anti-Flicker Test] mean=${stabDiff.mean.toFixed(3)}/255, max=${stabDiff.max.toFixed(1)}/255`)
  assert.ok(stabDiff.mean < 1.5, `Temporal flicker/z-fighting detected! mean diff=${stabDiff.mean}`)

  await page.close()

  // 8. True 4K (3840x2160) Native Resolution Verification!
  const page4k = await open(1920, 1080, 2)
  await page4k.evaluate(() => {
    window.ultra.setResMode('native')
    const hud = document.getElementById('hud')
    const nav = document.querySelector('nav')
    if (hud) hud.style.visibility = 'hidden'
    if (nav) nav.style.visibility = 'hidden'
    window.show(26.46, 'captain', { marks: 2, attack: { left: 0.34, lead: 1.65, spear: true } })
  })
  await waitFrames(page4k, 5)
  const stats4k = await page4k.evaluate(() => window.ultra.getStats())
  console.log('[Render Stats @ 4K]', JSON.stringify(stats4k))
  assert.equal(stats4k.width, 3840, 'Expected native 4K width 3840')
  assert.equal(stats4k.height, 2160, 'Expected native 4K height 2160')
  await shot(page4k, '07-4k-hero', 92)
  await page4k.close()

  await writeFile(
    '.render/charge-ultra/verify-report.json',
    JSON.stringify({ stats, stats4k, giDiff, stabDiff, errors }, null, 2),
  )

  assert.deepEqual(errors, [], `Runtime/WebGL errors encountered: ${errors.join(' | ')}`)
  console.log('ALL ULTRA VISUAL, GI A/B, 4K NATIVE & ANTI-FLICKER CHECKS PASSED!')
} finally {
  await browser.close()
}
