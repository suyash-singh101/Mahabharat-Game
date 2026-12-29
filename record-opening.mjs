import cast from './selected-cast.json' with { type: 'json' }
import voices from './cinema/abhi-cast.json' with { type: 'json' }
import { opening } from './opening.mjs'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const key = process.env.SARVAM_API_KEY
const dir = 'public/opening'
mkdirSync(dir, { recursive: true })
// opening-tracks.json holds the original sessions. The mix selects the
// edited performance separately, keeping Vipul available for auditions.
const tracks = []
for (const [shot, role, text] of opening) {
  const [pace, pitch] = { Dhritarashtra: [0.89, -0.1], Sanjaya: [0.84, -0.05], Abhimanyu: [0.97, 0.03] }[role]
  const body = JSON.stringify({
    model: 'bulbul:v4-pro',
    language_code: 'hi-IN',
    output_audio_codec: 'wav',
    speaker: role === 'Abhimanyu' ? voices.vipul.speaker : cast[role],
    text,
    pace,
    pitch,
  })
  const name = shot + '-' + createHash('sha256').update(body).digest('hex').slice(0, 10) + '.wav'
  tracks.push(name)
  if (existsSync(dir + '/' + name)) continue
  if (!key) throw Error('SARVAM_API_KEY required')
  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(90000),
  })
  if (!response.ok) throw Error('Sarvam ' + response.status)
  const bytes = Buffer.from((await response.json()).audios[0], 'base64')
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.length < 1000) throw Error('Invalid audio')
  writeFileSync(dir + '/' + name, bytes)
  console.log(name)
}
writeFileSync('opening-tracks.json', JSON.stringify(tracks, null, 2))
