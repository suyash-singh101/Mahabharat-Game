// Abhimanyu's command is repeated once per performer. Each take includes
// the same music and sound effects, plus a small breath between takes.
import { execFileSync } from 'node:child_process'
import { warriors } from './warrior.mjs'
export const performers = Object.keys(warriors)
export const lead = 49.25
export const takeFrames = 102
export const reel = 'art/previews/abhimanyu-warriors'

export function mixReel() {
  const inputs = performers.flatMap((id) => ['-ss', String(lead), '-i', '.render/audio-edit/' + id + '.wav'])
  const fades = performers.map(
    (_, i) =>
      '[' +
      i +
      ':a]atrim=duration=4.04,asetpts=PTS-STARTPTS,afade=t=in:d=0.16,afade=t=out:st=3.81:d=0.23,apad=whole_dur=4.25[a' +
      i +
      ']',
  )
  const segments = performers.map((_, i) => '[a' + i + ']').join('')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    ...inputs,
    '-filter_complex',
    fades.join(';') + ';' + segments + 'concat=n=' + performers.length + ':v=0:a=1',
    '-c:a',
    'pcm_s16le',
    reel + '.wav',
  ])
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    reel + '.wav',
    '-codec:a',
    'libmp3lame',
    '-q:a',
    '2',
    reel + '.mp3',
  ])
}

export async function reelFrame(page, frame, rate) {
  const index = Math.floor(frame / takeFrames),
    local = frame % takeFrames
  if (local === 0) {
    await page.selectOption('#voice', performers[index])
    await page.evaluate((index) => {
      let label = document.getElementById('credit')
      if (!label) {
        label = document.createElement('div')
        label.id = 'credit'
        label.style.cssText =
          'position:absolute;left:0;top:0;width:620px;height:240px;padding:56px 76px;display:flex;align-items:baseline;gap:26px;background:radial-gradient(ellipse 100% 100% at 0 0,#160f1bf2,transparent);color:#fff7e6;font:600 50px Cinzel;letter-spacing:4px;text-shadow:0 2px 6px #281f2a88'
        document.querySelector('#stage').append(label)
      }
      const number = document.createElement('span')
      number.style.cssText =
        'font-size:32px;letter-spacing:2px;color:#ffce82;border-bottom:3px solid #ffce82;padding-bottom:7px'
      number.textContent = String(index + 1).padStart(2, '0')
      label.replaceChildren(number, document.querySelector('#voice').selectedOptions[0].text)
    }, index)
    await page.evaluate(() => document.fonts.ready)
  }
  // Keep the two close-ups. Leave the cut to the chariot in the full film.
  await page
    .locator('#stage')
    .evaluate(
      (el, value) => (el.style.opacity = value),
      Math.min(1, (local + 1) / 5, Math.max(0, (takeFrames - 4 - local) / 6)),
    )
  return Math.max(49.5, Math.min(53.26, lead + local / rate))
}
