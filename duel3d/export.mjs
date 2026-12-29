import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const host = process.env.GAME_URL || 'http://localhost:5173'
const output = resolve(process.env.DUEL_OUT || 'art/previews/duel3d')
const cache = resolve('.render/duel3d/final')
const fps = 30,
  count = 10 * fps,
  frames = process.argv.includes('--frames')
const review = [0, 38, 64, 99, 133, 183, 195, 220, 250, 260, 297]
for (const dir of [output, cache]) mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
let cues
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/capture.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="/chakra.svg"><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>',
    }),
  )
  await page.goto(host + '/capture.html')
  cues = await page.evaluate(async () => {
    const { build } = await import('/duel3d/scene.js')
    const { cueList } = await import('/duel3d/action.js')
    window.stage = await build(document.querySelector('canvas'))
    return cueList
  })
  for (let i = 0; i < count; i++) {
    const save = !frames || review.includes(i)
    const data = await page.evaluate(
      ({ t, save }) => {
        stage.draw(t)
        return save ? stage.renderer.domElement.toDataURL('image/jpeg', 0.971).split(',')[1] : null
      },
      { t: i / fps, save },
    )
    if (errors.length) throw Error(errors[0])
    if (!save) continue
    const image = Buffer.from(data, 'base64'),
      id = String(i).padStart(3, '0') + '.jpg'
    if (review.includes(i)) writeFileSync(output + '/' + id, image)
    if (!frames) writeFileSync(cache + '/' + id, image)
    if (i % 60 === 0) console.log(i + ' / ' + count)
  }
} finally {
  await browser.close()
}
if (!frames) {
  const offsets = { swing: 0, strike: 0.045, hit: 0.074, guard: 0, parry: 0.074, roll: 0.024, windup: 0.072 }
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    cache + '/%03d.jpg',
    '-i',
    'public/combat/ranks.mp3',
  ]
  const filters = ['[1:a]aresample=48000[a0]']
  for (const [i, [at, id]] of cues.entries()) {
    args.push('-ss', String(offsets[id]), '-i', 'public/combat/' + id + '.wav')
    filters.push(
      '[' + (i + 2) + ':a]aresample=48000,adelay=' + Math.round(at * 1000) + ':all=1[a' + (i + 1) + ']',
    )
  }
  filters.push(
    filters.map((_, i) => '[a' + i + ']').join('') +
      'amix=inputs=' +
      filters.length +
      ':normalize=0,volume=0.83,afade=t=in:d=0.12,afade=t=out:st=9.62:d=0.38[a]',
  )
  args.push(
    '-filter_complex',
    filters.join(';'),
    '-map',
    '0:v',
    '-map',
    '[a]',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-preset',
    'fast',
    '-pix_fmt',
    'yuv420p',
    '-t',
    '10',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    output + '/first-ring.mp4',
  )
  execFileSync('ffmpeg', args)
}
console.log(output)
