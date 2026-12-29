// Offline pre-baker for Abhimanyu's 120 Hz XPBD facial volume takes in the
// deterministic close-up scenes (charge, boarding, disarm, splinter, fall).
// Produces age-keyed compact binary surface caches played back in ~0.08 ms/frame
// with automatic live tissue.wasm fallback whenever player input diverges.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { encode, decode } from './work/face-lab/runtime/volume/record.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const outDir = resolve(root, 'gow-pipeline-dusk/work/face-lab/runtime/takes')
mkdirSync(outDir, { recursive: true })

const SCENES = [
  ['charge', 16],
  ['boarding', 14],
  ['disarm', 14],
  ['splinter', 14],
  ['fall', 18],
]
const HZ = 30
const TARGET_URL = process.env.URL || 'http://127.0.0.1:5177/?capture&ui'

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    '--ignore-gpu-blocklist',
    '--disable-background-networking',
    '--disable-renderer-backgrounding',
  ],
})
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })
page.on('pageerror', e => { console.error(e); process.exitCode = 1 })

try {
  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => Boolean(window.__CHAKRA__?.ready), null, { timeout: 180000 })
  await page.evaluate(async () => {
    window.__bakeRecord = (await import('/gow-pipeline-dusk/work/face-lab/runtime/volume/record.mjs')).record
    const a = window.__CHAKRA__
    a.flags.quality = 'ultra'
    a.flags.assist = true
    a.facial.syncQuality()
    a.facial.faces.simulation.noBaked = true
  })

  let totalBytes = 0
  for (const [id, maxSec] of SCENES) {
    const res = await page.evaluate(({ id, maxSec, hz }) => {
      const a = window.__CHAKRA__
      const hero = a.facial.faces.actors[0]
      a.game.options.assist = true
      a.scene(id, 0)
      a.draw(0, [], true)
      const frames = []
      let info = null, maxErr = 0, held = null
      const maxSteps = Math.ceil(maxSec * hz)
      for (let i = 0; i <= maxSteps; i++) {
        if (i > 0) {
          const p = a.s.prompt
          if (p && p.hold && !held) { a.game.press(p.key, true); held = p.key }
          else if (held && (!p || !p.hold)) { a.game.press(held, false); held = null }
          else if (p && !p.hold && p.limit - p.left >= 0.3) { a.game.press(p.key, true); a.game.press(p.key, false) }
          a.advance(1 / hz)
        }
        if (a.s.id !== id || a.s.mode !== 'play') break
        if (!hero.current || !hero.rig?.solver?.model) continue
        const rec = window.__bakeRecord(hero, a.s)
        if (!info) info = rec.info
        if (rec.error > maxErr) maxErr = rec.error
        const raw = rec.raw
        let str = ''
        for (let off = 0; off < raw.byteLength; off += 8192) {
          str += String.fromCharCode(...raw.subarray(off, off + 8192))
        }
        frames.push(btoa(str))
      }
      if (held) a.game.press(held, false)
      return { id, info, frames, maxErr, endAge: a.s.age }
    }, { id, maxSec, hz: HZ })

    assert(res.frames.length >= 30, `Too few frames baked for ${id}: ${res.frames.length}`)
    const rawFrames = res.frames.map(b => Buffer.from(b, 'base64'))
    const bytes = encode({ ...res.info, ageKeyed: true }, rawFrames, HZ)
    assert.equal(decode(bytes.buffer).info.frames, rawFrames.length)
    const file = resolve(outDir, `${id}-hero.bin`)
    writeFileSync(file, bytes)
    totalBytes += bytes.byteLength
    console.log(`Baked ${id}-hero.bin: ${rawFrames.length} frames (${res.endAge.toFixed(1)}s), ${(bytes.byteLength / 1048576).toFixed(2)} MB, maxQuantErr ${(res.maxErr * 1000).toFixed(3)} µm`)
  }
  console.log(`Total baked XPBD takes: ${(totalBytes / 1048576).toFixed(2)} MB across ${SCENES.length} scenes.`)
} finally {
  await browser.close()
}
