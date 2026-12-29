// Captures the 5 mandatory visual checkpoints (5s, 24s, 35s, 51s, 75s) + close-ups
// Works against either original charge.html (baseline) or charge-ultra.html (upgraded)!
// Usage:
//   node charge-ultra/checkpoints.mjs baseline http://127.0.0.1:5179/charge.html
//   node charge-ultra/checkpoints.mjs v1       http://127.0.0.1:5179/charge-ultra.html

import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'

const tag = process.argv[2] || 'baseline'
const baseUrl = process.argv[3] || 'http://127.0.0.1:5179/charge.html'
const outDir = `.render/charge-ultra/checkpoints/${tag}`
await mkdir(outDir, { recursive: true })

const checkpoints = [
  { id: '05s-intro', t: 5.0, target: 'front', opts: {}, desc: '5s — battlefield introduction' },
  { id: '24s-pursuit', t: 24.0, target: 'captain', opts: { marks: 1 }, desc: '24s — chariot pursuit' },
  { id: '35s-spear', t: 35.0, target: 'captain', opts: { marks: 2 }, desc: '35s — spear struggle' },
  { id: '51s-melee', t: 51.0, target: 'captain', opts: { marks: 2 }, desc: '51s — hand-to-hand combat' },
  { id: '75s-scale', t: 75.0, target: 'escort', opts: { gap: 'wide' }, desc: '75s — battlefield scale' },
]

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'],
})

const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  page.on('response', (res) => { if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`) })
  page.on('pageerror', (e) => errors.push(`PageError: ${e.message}`))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`ConsoleError: ${msg.text()}`) })

  await page.goto(baseUrl + '?test', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.show != null, null, { timeout: 45000 })

  const results = []
  for (const cp of checkpoints) {
    await page.evaluate(({ t, target, opts }) => {
      window.show(t, target, opts)
    }, cp)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))
    const file = `${outDir}/${cp.id}.jpg`
    await page.screenshot({ path: file, type: 'jpeg', quality: 93 })
    const stats = await page.evaluate(() => (window.ultra ? window.ultra.getStats() : null))
    results.push({ ...cp, file, stats })
    console.log(`[${tag}] Captured ${cp.id} -> ${file}`)
  }

  // Also measure live 60fps performance at 1080p High AND Ultra 4K, plus verify opening cinematic preservation
  let perf = null
  let perfUltra4K = null
  let cinemaOk = null
  if (await page.evaluate(() => window.ultra != null)) {
    const measurePerf = async (pg, mode) =>
      pg.evaluate(async (m) => {
        window.ultra.setResMode(m)
        window.show(24.0, 'captain', { marks: 1 })
        if (window.playTest) window.playTest()
        // Warm up 15 frames so shader compilation & GPU upload settle
        for (let i = 0; i < 15; i++) await new Promise((r) => requestAnimationFrame(r))
        const times = []
        let prev = performance.now()
        for (let i = 0; i < 90; i++) {
          await new Promise((r) => requestAnimationFrame(r))
          const now = performance.now()
          times.push(now - prev)
          prev = now
        }
        times.sort((a, b) => a - b)
        const avg = times.reduce((a, b) => a + b, 0) / times.length
        return {
          avgMs: Number(avg.toFixed(2)),
          fps: Number((1000 / avg).toFixed(1)),
          p50Ms: Number(times[Math.floor(times.length * 0.5)].toFixed(2)),
          p95Ms: Number(times[Math.floor(times.length * 0.95)].toFixed(2)),
          stats: window.ultra.getStats(),
        }
      }, mode)

    // Measure High 1080p on a clean fresh page (unaffected by screenshot readback stall)
    const perfPage1080 = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    perfPage1080.on('pageerror', (e) => errors.push(`1080pPageError: ${e.message}`))
    await perfPage1080.goto(baseUrl + '?test', { waitUntil: 'networkidle' })
    await perfPage1080.waitForFunction(() => window.show != null && window.ultra != null, null, { timeout: 45000 })
    perf = await measurePerf(perfPage1080, 'high')
    console.log(`[${tag}] Live 1080p High Perf:`, JSON.stringify(perf))
    await perfPage1080.close()

    // Verify existing opening cinematic launches & renders cleanly without regression
    const cinePage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    cinePage.on('pageerror', (e) => errors.push(`CinemaPageError: ${e.message}`))
    cinePage.on('console', (msg) => { if (msg.type() === 'error') errors.push(`CinemaConsoleError: ${msg.text()}`) })
    await cinePage.goto(baseUrl, { waitUntil: 'networkidle' })
    await cinePage.waitForFunction(() => !document.getElementById('cinema').disabled, null, { timeout: 30000 })
    await cinePage.click('#cinema')
    await cinePage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))
    cinemaOk = await cinePage.evaluate(() => !document.getElementById('film').hidden)
    console.log(`[${tag}] Opening Cinematic Preserved:`, cinemaOk)
    await cinePage.close()

    // Measure Ultra 4K (3840x2160) live FPS honestly
    const page4k = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 })
    page4k.on('pageerror', (e) => errors.push(`4KPageError: ${e.message}`))
    await page4k.goto(baseUrl + '?test', { waitUntil: 'networkidle' })
    await page4k.waitForFunction(() => window.show != null && window.ultra != null, null, { timeout: 45000 })
    perfUltra4K = await measurePerf(page4k, 'ultra')
    console.log(`[${tag}] Live Ultra 4K Perf:`, JSON.stringify(perfUltra4K))
    await page4k.close()
  }

  await writeFile(`${outDir}/report.json`, JSON.stringify({ tag, baseUrl, results, perf, perfUltra4K, cinemaOk, errors }, null, 2))
  if (errors.length) {
    console.error('ERRORS:', errors)
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
