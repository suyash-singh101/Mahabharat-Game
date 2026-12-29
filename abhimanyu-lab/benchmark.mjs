import { chromium } from 'playwright'
import { statSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const host = process.env.GAME_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'chrome' })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await page.goto(host + '/abhimanyu-lab.html?capture=1', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.lab && Object.keys(window.lab.contenders).length === 5, { timeout: 30000 })

  const results = await page.evaluate(async () => {
    const out = []
    for (const id of ['baseline', 'procedural', 'hunyuan', 'sculpt', 'hybrid']) {
      window.lab.set({ variant: id, mode: 'duel', clip: 'combat', outline: true, smear: true, hitstop: true })
      // Warmup 10 frames
      for (let i = 0; i < 10; i++) window.lab.draw(i * 0.033)
      const t0 = performance.now()
      const frames = 90
      for (let i = 0; i < frames; i++) {
        window.lab.draw((i / 30) % 10)
      }
      const gl = window.lab.renderer.getContext()
      gl.finish()
      const ms = (performance.now() - t0) / frames
      const info = window.lab.renderer.info.render
      out.push({
        id,
        msPerFrame: +ms.toFixed(2),
        estFps: +Math.min(120, 1000 / ms).toFixed(1),
        triangles: info.triangles,
        calls: info.calls,
      })
    }
    return out
  })

  const glbFiles = {
    hunyuan: resolve('public/abhimanyu-lab/abhimanyu_hunyuan.glb'),
    sculpt: resolve('public/abhimanyu-lab/abhimanyu_blender_sculpt.glb'),
    hybrid: resolve('public/abhimanyu-lab/abhimanyu_hybrid.glb'),
  }

  for (const r of results) {
    const f = glbFiles[r.id]
    r.assetSizeMB = f && existsSync(f) ? +(statSync(f).size / (1024 * 1024)).toFixed(2) : 0
  }

  console.log(JSON.stringify({ results, errors }, null, 2))
} finally {
  await browser.close()
}
