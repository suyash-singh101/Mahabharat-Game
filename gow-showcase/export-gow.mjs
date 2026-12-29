import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const host = process.env.GAME_URL || 'http://localhost:5173'
const outDir = resolve('art/gow-showcase/renders')
const frameDir = resolve('.render/gow-showcase/frames')
mkdirSync(outDir, { recursive: true })
mkdirSync(frameDir, { recursive: true })

const makeVideo = process.argv.includes('--video')
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []

const SHOTS = [
  { name: '01_portrait_front.jpg', mode: 'portrait', t: 0.0, yaw: 0.32 },
  { name: '02_portrait_34.jpg', mode: 'portrait', t: 0.0, yaw: -0.15 },
  { name: '03_turntable_front.jpg', mode: 'turntable', t: 0.0, yaw: 0.0 },
  { name: '04_turntable_back.jpg', mode: 'turntable', t: 0.0, yaw: Math.PI },
  { name: '05_ots_gow.jpg', mode: 'ots', t: 1.28, yaw: 0.0 },
  { name: '06_parry_clash.jpg', mode: 'reel', t: 6.06, yaw: 0.0 },
  { name: '07_counter_slash.jpg', mode: 'reel', t: 7.86, yaw: 0.0 },
]

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await page.goto(host + '/gow-showcase.html?capture=1', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.gow && window.gow.hero, { timeout: 30000 })

  for (const s of SHOTS) {
    const b64 = await page.evaluate((shot) => {
      window.gow.state.mode = shot.mode
      window.gow.state.orbitYaw = shot.yaw
      window.gow.state.orbitPitch = 0.03
      window.gow.state.orbitZoom = 1.0
      if (shot.t > 0.1) {
        window.gow.draw(Math.max(0, shot.t - 0.04))
        window.gow.draw(Math.max(0, shot.t - 0.02))
      }
      window.gow.draw(shot.t)
      return window.gow.renderer.domElement.toDataURL('image/jpeg', 0.95).split(',')[1]
    }, s)
    writeFileSync(resolve(outDir, s.name), Buffer.from(b64, 'base64'))
    console.log('Saved', s.name)
  }

  // Build crisp 2x3 AAA showcase sheet for immediate visual critique!
  const gridShots = [
    ['01_portrait_front.jpg', 'Hero Close-Up · Front (PBR Skin + Bronze Relief)'],
    ['02_portrait_34.jpg', 'Hero Close-Up · 3/4 Sunset Rim'],
    ['03_turntable_front.jpg', 'Full Armor LookDev · Front'],
    ['04_turntable_back.jpg', 'Full Armor LookDev · Back & Quiver'],
    ['05_ots_gow.jpg', 'Over-The-Shoulder Gameplay Cam'],
    ['06_parry_clash.jpg', 'Steel Parry Clash · HDR Sparks'],
  ]
  const cw = 720, ch = 405, pad = 14, lbl = 28
  const sheet = createCanvas(cw * 2 + pad * 3, (ch + lbl) * 3 + pad * 4)
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#0d0a0f'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.font = 'bold 15px sans-serif'
  for (let i = 0; i < gridShots.length; i++) {
    const [file, title] = gridShots[i]
    const col = i % 2
    const row = Math.floor(i / 2)
    const x = pad + col * (cw + pad)
    const y = pad + row * (ch + lbl + pad)
    ctx.fillStyle = '#e7b466'
    ctx.fillText(title, x + 4, y + 18)
    const img = await loadImage(resolve(outDir, file))
    ctx.drawImage(img, x, y + lbl, cw, ch)
    ctx.strokeStyle = 'rgba(231,180,102,0.35)'
    ctx.lineWidth = 2
    ctx.strokeRect(x, y + lbl, cw, ch)
  }
  const sheetPath = resolve(outDir, 'gow_showcase_sheet.jpg')
  writeFileSync(sheetPath, sheet.toBuffer('image/jpeg', 94))
  console.log('Saved sheet:', sheetPath)

  if (makeVideo) {
    const fps = 30
    const count = 10 * fps
    for (let i = 0; i < count; i++) {
      const b64 = await page.evaluate((t) => {
        window.gow.state.mode = 'reel'
        window.gow.state.orbitYaw = 0
        window.gow.state.orbitPitch = 0.03
        window.gow.state.orbitZoom = 1.0
        window.gow.draw(t)
        return window.gow.renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1]
      }, i / fps)
      writeFileSync(resolve(frameDir, `${String(i).padStart(3, '0')}.jpg`), Buffer.from(b64, 'base64'))
      if (i % 60 === 0) console.log(`Video ${i}/${count}`)
    }
    const mp4 = resolve(outDir, 'abhimanyu_gow_showcase.mp4')
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-framerate', String(fps),
      '-i', resolve(frameDir, '%03d.jpg'),
      '-i', resolve('public/combat/ranks.mp3'),
      '-map', '0:v', '-map', '1:a', '-t', '10',
      '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      mp4,
    ])
    console.log('Saved showcase video:', mp4)
  }

  if (errors.length) {
    console.error('Errors:', errors)
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
