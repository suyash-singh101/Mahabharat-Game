// Bake a voice-only performance track. Silence between phrases must close
// the mouth even when the mixed track contains wind, drums or the cavalry.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import tracks from '../opening-tracks.json' with { type: 'json' }
import score from '../opening-cues.json' with { type: 'json' }
import cast from './abhi-cast.json' with { type: 'json' }
const takes = process.argv.includes('--alternates')
  ? Object.keys(cast).filter((id) => id !== 'vipul')
  : process.argv.includes('--tarun')
    ? ['tarun']
    : ['vipul']
for (const name of takes) {
  const alternate = name !== 'vipul'
  const rate = 24000,
    fps = 48
  const data = Array(Math.ceil(score.duration * fps) + 1).fill(0)
  for (const [i, cue] of score.cues.entries()) {
    if (alternate && cue.role !== 'Abhimanyu') continue
    const speed = cue.role === 'Dhritarashtra' ? 1.1664 : cue.role === 'Sanjaya' ? 1.08 : 1
    const b = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      alternate ? '.render/audio-edit/' + name + '-' + cue.shot + '.wav' : 'public/opening/' + tracks[i],
      ...(alternate ? [] : ['-af', 'atempo=' + speed]),
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-f',
      'f32le',
      '-',
    ])
    const voice = new Float32Array(b.buffer, b.byteOffset, b.length / 4)
    const level = Math.sqrt(voice.reduce((a, v) => a + v * v, 0) / voice.length)
    for (let f = Math.ceil(cue.start * fps); f / fps < cue.end; f++) {
      const sample = Math.round((f / fps - cue.start) * rate)
      let sum = 0,
        diff = 0
      for (let k = Math.max(1, sample - 270); k < Math.min(voice.length, sample + 460); k++) {
        sum += voice[k] ** 2
        diff += (voice[k] - voice[k - 1]) ** 2
      }
      const amp = Math.sqrt(sum / 730) / level
      const noise = Math.sqrt(diff / (sum + 0.000001))
      const open =
        Math.min(1, Math.pow(Math.max(0, amp - 0.064) * 0.57, 0.69)) *
        (1 - Math.min(0.77, Math.max(0, noise - 0.25) * 0.86))
      data[f] = Math.round(100 * open)
    }
  }
  writeFileSync(
    alternate ? 'cinema/' + name + '-performance.json' : 'cinema/performance.json',
    JSON.stringify({ fps, data }),
  )
}
