import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { captions } from '../cinema/captions.mjs'
import { lead } from '../cinema/casting.mjs'
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import score from '../opening-cues.json' with { type: 'json' }

// Seek the in-engine shot frame by frame so
// playback speed and machine load do not change animation or dialogue timing.
const rate = 24
const comparison = process.argv.includes('--warriors') ? await import('../cinema/reel.mjs') : null
const audition = process.argv.includes('--tarun')
const opening = comparison || audition || process.argv.includes('--opening')
const start = audition ? 30.875 : 0
// End the audition on Abhimanyu, before the cut to the wheel at 53.31.
const duration = comparison
  ? (comparison.performers.length * comparison.takeFrames) / rate
  : audition
    ? 538 / rate
    : opening
      ? score.duration
      : 6
const path = comparison
  ? comparison.reel + '.mp4'
  : audition
    ? 'art/previews/abhimanyu-tarun.mp4'
    : opening
      ? 'art/previews/chakravyuha-opening.mp4'
      : 'art/previews/bhimas-promise.mp4'
mkdirSync('art/previews', { recursive: true })
comparison?.mixReel()
const browser = await chromium.launch({ channel: 'chrome' })
let server
try {
  // Export from a static production build so hot reloads cannot interrupt the film.
  if (opening && !process.env.GAME_URL) {
    const { preview } = await import('vite')
    server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
  }
  const root = process.env.GAME_URL || server?.resolvedUrls.local[0] || 'http://localhost:5173'
  const page = await browser.newPage({ viewport: { width: 1920, height: 1140 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(
    new URL(
      audition ? 'opening.html?capture&voice=tarun' : opening ? 'opening.html?capture' : 'promise.html',
      root,
    ).href,
  )
  await page.waitForSelector('#play:enabled')
  if (opening && !audition) assert.equal(await page.inputValue('#voice'), lead)
  await page.evaluate(() => document.fonts.ready)
  const clip = await page.locator('#stage').boundingBox()
  assert.equal(clip.width, 1920)
  assert.equal(clip.height, 1080)
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-framerate',
      String(rate),
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-i',
      '-',
      ...(audition ? ['-ss', String(start)] : []),
      '-i',
      comparison
        ? comparison.reel + '.wav'
        : audition
          ? '.render/audio-edit/tarun.wav'
          : opening
            ? 'public/prologue.m4a'
            : 'public/promise/promise.m4a',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'libx264',
      '-crf',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=in_range=full:out_range=tv:out_color_matrix=bt709' + (audition ? ',fade=out:s=531:n=6' : ''),
      '-colorspace',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_primaries',
      'bt709',
      ...(comparison
        ? ['-c:a', 'aac', '-b:a', '224k']
        : audition
          ? ['-af', 'afade=t=in:d=0.08,afade=t=out:st=22.12:d=0.29', '-c:a', 'aac', '-b:a', '224k']
          : ['-c:a', 'copy']),
      '-metadata:s:a:0',
      'language=hin',
      '-t',
      String(duration),
      '-movflags',
      '+faststart',
      path,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const finished = once(ff, 'close')
  const lines = new Set()
  try {
    for (let frame = 0; frame < Math.ceil(duration * rate); frame++) {
      const line = await page.locator('#seek').evaluate(
        (input, t) => {
          input.value = t
          input.dispatchEvent(new Event('input'))
          return document.querySelector('#subtitles:not([hidden]) span')?.textContent
        },
        comparison ? await comparison.reelFrame(page, frame, rate) : start + frame / rate,
      )
      if (line) lines.add(line)
      const image = await page.screenshot({ clip, type: 'jpeg', quality: 99 })
      if (!ff.stdin.write(image)) await once(ff.stdin, 'drain')
      if (frame % rate === 0) console.log('Rendering second', 1 + frame / rate)
    }
  } finally {
    ff.stdin.end()
  }
  assert.equal((await finished)[0], 0)
  assert.deepEqual(errors, [])
  if (opening)
    assert.deepEqual(
      [...lines],
      captions
        .filter((c) => (comparison ? c.shot === 'resolve' : c.end > start && c.start < start + duration))
        .map((c) => c.line),
    )
  if (opening && !audition && !comparison) {
    const time = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',')
    const srt = captions
      .map(({ start, end, line }, i) => [i + 1, time(start) + ' --> ' + time(end), line, ''].join('\n'))
      .join('\n')
    writeFileSync(path.replace('.mp4', '.en.srt'), srt)
    // Keep the original film URL in sync with the in-engine cut.
    for (const dir of ['public', 'dist']) if (existsSync(dir)) copyFileSync(path, dir + '/Chakravyuha.mp4')
  }
  console.log(path)
} finally {
  await server?.close()
  await browser.close()
}
