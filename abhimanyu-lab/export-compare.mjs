import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const host = process.env.GAME_URL || 'http://localhost:5173'
const outDir = resolve('art/abhimanyu-lab/renders')
const videoDir = resolve('art/abhimanyu-lab/videos')
mkdirSync(outDir, { recursive: true })
mkdirSync(videoDir, { recursive: true })

const onlyVariants = process.argv.includes('--variants')
  ? process.argv[process.argv.indexOf('--variants') + 1].split(',')
  : null
const makeVideos = process.argv.includes('--videos')

const ALL_VARIANTS = [
  { id: 'baseline', label: '0 · Baseline (Current)' },
  { id: 'procedural', label: '1 · Procedural v2 (Code-Only)' },
  { id: 'hunyuan', label: '2 · Hunyuan3D-2mv (AI 4-View GLB)' },
  { id: 'sculpt', label: '3 · Blender Sculpt (Clean GLB)' },
  { id: 'hybrid', label: '4 · Hybrid Master (AI Head + Body)' },
]

// Exact apples-to-apples shots matching duel3d review frames + studio bust/full angles!
const SHOTS = [
  { key: '000_closeup', label: 'Frame 000 · Hero Close-Up', mode: 'duel', t: 0.0 },
  { key: '038_profile', label: 'Frame 038 · 3/4 Profile & Talwar', mode: 'duel', t: 38 / 30 },
  { key: '099_back', label: 'Frame 099 · Back 3/4 Stance', mode: 'duel', t: 99 / 30 },
  { key: '195_parry', label: 'Frame 195 · Spear Parry Clash', mode: 'duel', t: 195 / 30 },
  { key: '250_counter', label: 'Frame 250 · Counter Slash', mode: 'duel', t: 250 / 30 },
  { key: 'bust_front', label: 'Studio Bust · Front', mode: 'bust', t: 0.0, angle: 0.0 },
  { key: 'bust_34', label: 'Studio Bust · 3/4 Angle', mode: 'bust', t: 0.0, angle: -0.58 },
  { key: 'full_front', label: 'Studio Full · Front A-Pose', mode: 'apose', t: 0.0, angle: 0.0 },
  { key: 'full_back', label: 'Studio Full · Back A-Pose', mode: 'apose', t: 0.0, angle: Math.PI },
]

const browser = await chromium.launch({ channel: 'chrome' })
const errors = []

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await page.goto(host + '/abhimanyu-lab.html?capture=1', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.lab && Object.keys(window.lab.contenders).length >= 2, { timeout: 30000 })

  const available = await page.evaluate(() => Object.keys(window.lab.contenders))
  console.log('Loaded contenders:', available)
  const activeVariants = ALL_VARIANTS.filter((v) => available.includes(v.id) && (!onlyVariants || onlyVariants.includes(v.id)))

  // Capture every shot for every available contender
  for (const v of activeVariants) {
    const vDir = resolve(outDir, v.id)
    mkdirSync(vDir, { recursive: true })
    for (const s of SHOTS) {
      const b64 = await page.evaluate(
        ({ variant, shot }) => {
          window.lab.set({
            variant,
            mode: shot.mode,
            clip: 'combat',
            orbitYaw: shot.angle ?? 0,
            orbitPitch: shot.mode === 'bust' ? 0.02 : 0.06,
            orbitZoom: 1.0,
            outline: true,
            smear: true,
            hitstop: true,
          })
          // Settle cloth/smear cleanly across 3 substeps
          if (shot.mode === 'duel' && shot.t > 0.1) {
            window.lab.draw(Math.max(0, shot.t - 0.06))
            window.lab.draw(Math.max(0, shot.t - 0.03))
          }
          window.lab.draw(shot.t)
          return window.lab.renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1]
        },
        { variant: v.id, shot: s },
      )
      writeFileSync(resolve(vDir, `${s.key}.jpg`), Buffer.from(b64, 'base64'))
    }
    console.log(`Captured ${SHOTS.length} shots for ${v.id}`)
  }

  // Also capture full side-by-side lineup shot!
  const lineupB64 = await page.evaluate(() => {
    window.lab.set({ mode: 'lineup', orbitYaw: 0, orbitPitch: 0.08, orbitZoom: 0.92 })
    window.lab.draw(0.5)
    return window.lab.renderer.domElement.toDataURL('image/jpeg', 0.95).split(',')[1]
  })
  writeFileSync(resolve(outDir, 'lineup_all.jpg'), Buffer.from(lineupB64, 'base64'))

  // Build crisp annotated comparison contact sheets!
  async function buildSheet(sheetName, shotList, includeArt = true) {
    const cols = activeVariants.length + (includeArt ? 1 : 0)
    const rows = shotList.length
    const cellW = 512
    const cellH = 288
    const headerH = 44
    const rowLabelW = 0
    const pad = 10

    const canvas = createCanvas(cols * cellW + (cols + 1) * pad + rowLabelW, rows * (cellH + 28) + headerH + (rows + 1) * pad)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#120d16'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Column headers
    ctx.font = 'bold 18px sans-serif'
    ctx.textBaseline = 'middle'
    const headers = includeArt ? ['Approved 2D Artwork', ...activeVariants.map((v) => v.label)] : activeVariants.map((v) => v.label)
    headers.forEach((h, ci) => {
      const x = pad + ci * (cellW + pad)
      ctx.fillStyle = ci === 0 && includeArt ? '#f29b38' : '#e8dec8'
      ctx.fillText(h, x + 8, headerH / 2 + 4)
    })

    const refMap = {
      '000_closeup': resolve('art/abhimanyu.png'),
      '038_profile': resolve('art/hero-shots.png'),
      '099_back': resolve('art/ring/abhimanyu.png'),
      '195_parry': resolve('art/abhimanyu-turnaround.png'),
      '250_counter': resolve('art/ring/arms.png'),
      'bust_front': resolve('art/abhimanyu-lab/face-ortho.png'),
      'bust_34': resolve('art/abhimanyu.png'),
      'full_front': resolve('art/abhimanyu-turnaround.png'),
      'full_back': resolve('art/ring/abhimanyu.png'),
    }

    for (let ri = 0; ri < rows; ri++) {
      const shot = shotList[ri]
      const yTop = headerH + pad + ri * (cellH + 28 + pad)
      ctx.fillStyle = '#b9a690'
      ctx.font = '600 14px sans-serif'
      ctx.fillText(shot.label, pad + 6, yTop + 12)
      const imgY = yTop + 26

      for (let ci = 0; ci < cols; ci++) {
        const x = pad + ci * (cellW + pad)
        ctx.fillStyle = '#1e1624'
        ctx.fillRect(x, imgY, cellW, cellH)

        const imgPath =
          includeArt && ci === 0
            ? refMap[shot.key]
            : resolve(outDir, activeVariants[includeArt ? ci - 1 : ci].id, `${shot.key}.jpg`)
        if (imgPath && existsSync(imgPath)) {
          const img = await loadImage(imgPath)
          // Fit contain cleanly inside cell
          const scale = Math.min(cellW / img.width, cellH / img.height)
          const dw = img.width * scale
          const dh = img.height * scale
          ctx.drawImage(img, x + (cellW - dw) / 2, imgY + (cellH - dh) / 2, dw, dh)
        }
        ctx.strokeStyle = ci === 0 && includeArt ? 'rgba(242,155,56,0.55)' : 'rgba(255,255,255,0.12)'
        ctx.lineWidth = 2
        ctx.strokeRect(x, imgY, cellW, cellH)
      }
    }

    const outPath = resolve(outDir, sheetName)
    writeFileSync(outPath, canvas.toBuffer('image/jpeg', 93))
    console.log('Wrote comparison sheet:', outPath)
  }

  await buildSheet('sheet_duel_comparison.jpg', SHOTS.slice(0, 5), true)
  await buildSheet('sheet_studio_turntable.jpg', SHOTS.slice(5), true)

  // Optionally export 10-second duel MP4s for each contender + 2x2 split-screen showdown video!
  if (makeVideos) {
    const fps = 30
    const count = 10 * fps
    const videoVariants = activeVariants.filter((v) => v.id !== 'baseline')
    for (const v of [activeVariants[0], ...videoVariants]) {
      const fDir = resolve('.render/abhimanyu-lab', v.id)
      mkdirSync(fDir, { recursive: true })
      console.log(`Rendering 10s MP4 for ${v.id}...`)
      for (let i = 0; i < count; i++) {
        const b64 = await page.evaluate(
          ({ variant, t }) => {
            window.lab.set({ variant, mode: 'duel', clip: 'combat', orbitYaw: 0, orbitPitch: 0, orbitZoom: 1, outline: true, smear: true, hitstop: true })
            window.lab.draw(t)
            return window.lab.renderer.domElement.toDataURL('image/jpeg', 0.91).split(',')[1]
          },
          { variant: v.id, t: i / fps },
        )
        writeFileSync(resolve(fDir, `${String(i).padStart(3, '0')}.jpg`), Buffer.from(b64, 'base64'))
      }
      const mp4Path = resolve(videoDir, `abhimanyu_${v.id}_duel.mp4`)
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error',
        '-framerate', String(fps),
        '-i', resolve(fDir, '%03d.jpg'),
        '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        mp4Path,
      ])
      console.log('Saved video:', mp4Path)
    }

    // Build a 2x2 split-screen showdown MP4 comparing Baseline vs Procedural v2 vs Hunyuan3D vs Hybrid/Sculpt!
    const gridIds = ['baseline', 'procedural', 'hunyuan', 'hybrid'].filter((id) => existsSync(resolve(videoDir, `abhimanyu_${id}_duel.mp4`)))
    if (gridIds.length === 4) {
      const showdownPath = resolve(videoDir, 'abhimanyu_4way_showdown.mp4')
      const labels = {
        baseline: '0 Baseline',
        procedural: '1 Procedural v2',
        hunyuan: '2 Hunyuan3D-2mv GLB',
        hybrid: '4 Hybrid Master GLB',
      }
      const inputs = gridIds.flatMap((id) => ['-i', resolve(videoDir, `abhimanyu_${id}_duel.mp4`)])
      const vf =
        gridIds
          .map(
            (id, i) =>
              `[${i}:v]scale=960:540,drawbox=x=12:y=12:w=320:h=38:color=black@0.65:t=fill,drawtext=text='${labels[id]}':fontcolor=white:fontsize=22:x=24:y=22[v${i}]`,
          )
          .join(';') + ';[v0][v1]hstack=inputs=2[top];[v2][v3]hstack=inputs=2[bot];[top][bot]vstack=inputs=2[out]'
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error',
        ...inputs,
        '-filter_complex', vf,
        '-map', '[out]',
        '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        showdownPath,
      ])
      console.log('Saved 4-way showdown video:', showdownPath)
    }
  }

  if (errors.length) {
    console.error('Console/page errors:', errors)
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
