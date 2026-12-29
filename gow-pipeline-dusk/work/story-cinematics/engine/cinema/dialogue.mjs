import { warriors } from './warrior.mjs'
import mohit from './mohit-performance.json' with { type: 'json' }
import aayan from './aayan-performance.json' with { type: 'json' }
import kabir from './kabir-performance.json' with { type: 'json' }
import shubh from './shubh-performance.json' with { type: 'json' }
import tarun from './tarun-performance.json' with { type: 'json' }
import energy from './performance.json' with { type: 'json' }

// Performance notes in seconds of the edited Hindi mix. Each entry marks a
// sound's centre or a held contact, not the start of an English subtitle.
// Only speech with a visible speaker belongs here. The same track continues
// across the two angles on "अकेला..." and "आना...".
const accents = { mohit, aayan, shubh, kabir, Tarun: tarun }
const performances = {
  ...warriors,
  Dhritarashtra: [
    // संजय ... तुम मौन क्यों हो?
    '1.52 _ 1.59 S 1.71 a 1.81 N 1.9 J 2.03 E 2.15 e 2.26 _',
    '2.54 _ 2.60 T 2.66 U 2.73 M 2.82 M 2.95 O 3.03 o 3.12 N 3.22 Y 3.31 o 3.41 h 3.49 o 3.64 _',
    // द्रोण ने तो कहा था ... उस व्यूह को
    '4.36 _ 4.44 R 4.59 o 4.73 N 4.84 e 4.9 T 4.96 o 5.07 a 5.24 A 5.36 T 5.5 A 5.66 a 5.83 _',
    '6.11 _ 6.22 U 6.32 S 6.43 S 6.53 V 6.61 Y 6.71 U 6.82 h 6.93 k 7.09 o 7.25 o 7.4 _',
    // केवल अर्जुन ही भेद सकते हैं
    '7.62 _ 7.74 E 7.81 V 7.92 a 7.98 L 8.06 _ 8.19 A 8.29 R 8.39 J 8.48 U 8.58 N 8.68 I 8.76 M 8.799 M 8.91 E 8.98 T 9.09 S 9.2 a 9.28 k 9.38 T 9.45 e 9.54 h 9.66 _',
    // तो फिर संजय ... भीतर कौन गया?
    '25.08 _ 25.16 T 25.21 o 25.31 F 25.41 I 25.5 R 25.62 S 25.75 a 25.83 N 25.91 J 26 E 26.09 e 26.19 _',
    '26.62 _ 26.7 M 26.79 M 26.97 I 27.045 T 27.15 a 27.24 R 27.3 k 27.40 O 27.49 N 27.56 a 27.64 Y 27.76 A 27.91 _',
  ],
  Sanjaya: [
    // महाराज ... उस दिन अर्जुन
    '10.42 _ 10.47 M 10.507 M 10.574 a 10.64 h 10.7 A 10.752 R 10.853 A 10.96 J 11.10 S 11.24 _',
    '11.37 _ 11.46 U 11.55 S 11.66 T 11.76 I 11.85 N 11.96 A 12.095 R 12.23 J 12.34 U 12.428 N',
    // रणभूमि के दूसरे छोर पर थे
    '12.49 R 12.592 a 12.68 N 12.744 M 12.795 M 12.884 U 12.948 M 12.977 M 13.016 I 13.128 k 13.252 E 13.357 _',
    '13.445 T 13.513 U 13.629 S 13.723 R 13.826 E 13.976 J 14.13 o 14.207 R 14.286 M 14.33 M 14.39 a 14.454 R 14.534 T 14.67 e 14.825 _',
  ],
  // Second actor's own contact frames. His shorter "भीतर" and earlier
  // "पीछे आना" keep the same scene boundaries but change the lip timing.
  Tarun: [
    '32.77 _ 32.85 T 32.95 A 33.015 A 33.104 T 33.194 _',
    '33.38 _ 33.45 M 33.507 M 33.58 I 33.66 T 33.741 A 33.838 N 33.905 e 33.993 M 34.056 U 34.154 J 34.247 E 34.365 k',
    '34.47 I 34.563 S 34.643 V 34.686 Y 34.765 U 34.835 h 34.891 M 34.979 e 35.071 M 35.127 M',
    '35.184 R 35.224 a 35.275 V 35.356 E 35.447 J 35.548 k 35.602 a 35.671 R 35.705 N 35.78 A 35.856 S 35.953 I 36.024 k 36.157 A 36.233 Y 36.314 A 36.401 h 36.469 e 36.614 _',
    '37.08 _ 37.123 M 37.161 M 37.22 a 37.288 R 37.364 Y 37.447 a 37.547 T 37.652 I 37.766 M 37.871 E 37.958 M 38.019 M 38.134 I 38.265 T 38.343 a 38.394 R 38.467 a 38.584 k 38.681 E 38.756 L 38.854 A 38.979 R 39.088 h 39.258 a 39.37 Y 39.47 A 39.658 _',
    '39.951 _ 40.024 T 40.101 o 40.205 M 40.269 M 40.354 A 40.426 h 40.508 a 40.581 R 40.726 k 40.82 E 40.937 S 41.01 e 41.081 N 41.134 I 41.209 k 41.275 a 41.334 L 41.412 U 41.496 k 41.562 A 41.712 _',
    '41.89 _ 41.977 Y 42.085 E 42.148 e 42.191 M 42.223 M 42.289 E 42.368 N 42.418 a 42.461 I 42.571 J 42.681 A 42.776 N 42.879 T 42.951 a 43.068 _',
    '49.53 _ 49.619 T 49.679 o 49.77 F 49.844 I 49.918 R 49.975 M 50.041 M 50.113 E 50.169 R 50.235 e 50.303 M 50.348 M 50.417 I 50.523 J 50.613 E 50.679 A 50.821 N 50.927 A 51.067 _',
    '51.633 _ 51.715 M 51.769 M 51.82 E 51.899 M 51.951 M 52.069 A 52.194 R 52.236 k 52.284 M 52.342 a 52.407 N 52.471 A 52.556 T 52.612 A 52.688 h 52.776 U 52.854 U 52.947 _',
  ],
  Abhimanyu: [
    // तात ... पिता ने मुझे इस व्यूह में प्रवेश करना सिखाया है
    '32.77 _ 32.85 T 32.967 A 33.055 A 33.134 T 33.221 _',
    '33.38 _ 33.439 M 33.478 M 33.562 I 33.646 T 33.74 A 33.818 N 33.903 e 33.977 M 34.04 U 34.13 J 34.21 E 34.302 k',
    '34.433 I 34.545 S 34.628 V 34.71 Y 34.816 U 34.891 h 34.956 M 35.045 e 35.124 M 35.16 M',
    '35.235 R 35.288 a 35.35 V 35.419 E 35.517 J 35.603 k 35.663 a 35.737 R 35.8 N 35.884 A 35.986 S 36.08 I 36.152 k 36.265 A 36.336 Y 36.401 A 36.505 h 36.589 e 36.736 _',
    // पर यदि मैं भीतर अकेला रह गया ...
    '37.08 _ 37.147 M 37.184 M 37.244 a 37.313 R 37.389 Y 37.465 a 37.58 T 37.652 I 37.741 M 37.86 E 37.966 e 38.082 _',
    '38.219 _ 38.289 M 38.348 M 38.453 I 38.542 T 38.64 a 38.707 R 38.848 a 38.935 k 39.02 E 39.094 L 39.191 A 39.281 R 39.388 h 39.504 a 39.57 Y 39.669 A 39.774 _',
    // तो बाहर कैसे निकलूँगा
    '40.004 _ 40.08 T 40.151 o 40.245 M 40.306 M 40.406 A 40.489 h 40.571 a 40.624 R 40.71 k 40.832 E 40.962 S 41.051 e 41.126 N 41.171 I 41.256 k 41.322 a 41.378 L 41.474 U 41.543 k 41.596 A 41.721 _',
    // यह मैं नहीं जानता
    '41.9 _ 42.005 Y 42.171 E 42.261 e 42.327 M 42.368 M 42.433 E 42.5 N 42.554 a 42.636 I 42.732 J 42.827 A 42.929 N 43.004 T 43.068 a 43.195 _',
    // तो फिर मेरे पीछे आना ...
    '49.535 _ 49.58 T 49.637 o 49.731 F 49.811 I 49.883 R 49.942 M 50.038 M 50.13 E 50.214 R 50.282 e 50.384 M 50.421 M 50.487 I 50.623 J 50.712 E 50.809 k 50.98 A 51.117 N 51.217 A 51.35 _',
    // मैं मार्ग बनाता हूँ
    '51.639 _ 51.723 M 51.785 M 51.862 E 51.955 M 52.061 M 52.154 A 52.266 R 52.319 k 52.361 M 52.414 a 52.489 N 52.57 A 52.645 T 52.714 A 52.791 h 52.863 U 52.936 U 53.077 _',
  ],
}

// Separation, width, forward rounding, upper teeth, tongue, lower lip tuck,
// compression. Coordinates are fractions of each actor's painted mouth.
export const shapes = {
  _: [0, 1, 0, 0, 0, 0, 0],
  M: [0, 0.94, 0.08, 0, 0, 0, 1], // प ब भ म
  F: [0.125, 0.92, 0.05, 1, 0, 1, 0], // फ़
  V: [0.136, 0.81, 0.47, 0.47, 0, 0.6, 0], // व
  T: [0.164, 0.98, 0, 0.77, 1, 0, 0], // त थ द
  N: [0.133, 0.975, 0, 0.58, 0.75, 0, 0],
  R: [0.305, 0.938, 0.14, 0.46, 0.63, 0, 0],
  L: [0.31, 1, 0, 0.45, 1, 0, 0],
  S: [0.168, 1.052, 0, 1, 0.08, 0, 0],
  J: [0.22, 0.852, 0.36, 0.92, 0.2, 0, 0], // ज छ श
  Y: [0.241, 1.006, 0.02, 0.57, 0.07, 0, 0],
  k: [0.224, 0.937, 0.07, 0.28, 0, 0, 0],
  h: [0.394, 0.958, 0.06, 0.33, 0, 0, 0],
  A: [1, 1.008, 0, 0.51, 0, 0, 0], // आ
  a: [0.587, 0.96, 0.015, 0.51, 0, 0, 0],
  E: [0.555, 1.067, 0, 0.74, 0, 0, 0],
  e: [0.416, 1.034, 0, 0.64, 0, 0, 0],
  I: [0.295, 1.092, 0, 0.86, 0, 0, 0], // इ ई
  o: [0.705, 0.593, 0.836, 0.16, 0, 0, 0],
  O: [0.825, 0.687, 0.724, 0.17, 0, 0, 0],
  U: [0.515, 0.482, 1, 0.07, 0, 0, 0], // उ ऊ
}

function intensity(t, energy) {
  const frame = Math.round(t * energy.fps)
  return (energy.data[frame - 1] + energy.data[frame] + energy.data[frame + 1]) / 300
}
const tracks = Object.fromEntries(
  Object.entries(performances).map(([actor, lines]) => {
    const tokens = lines.join(' ').split(/\s+/)
    const track = []
    for (let i = 0; i < tokens.length; i += 2) {
      const t = Number(tokens[i]),
        symbol = tokens[i + 1]
      if (!(t > (track.at(-1)?.t ?? 0)) || !shapes[symbol]) throw new Error('Invalid dialogue key ' + tokens[i])
      const values = [...shapes[symbol]]
      // Voice energy accents vowel targets only. Loud nasals stay sealed.
      if ('AaEeIoOU'.includes(symbol)) values[0] *= 0.8 + 0.24 * intensity(t, accents[actor] ?? energy)
      track.push({ t, values })
    }
    return [actor, track]
  }),
)

function at(track, time) {
  if (time <= track[0].t || time >= track.at(-1).t) return shapes._
  let low = 0,
    high = track.length - 1
  while (high - low > 1) {
    const i = (low + high) >> 1
    if (track[i].t > time) high = i
    else low = i
  }
  const a = track[low],
    b = track[high],
    p = (time - a.t) / (b.t - a.t)
  const u = p * p * (3 - 2 * p)
  return a.values.map((v, i) => v + (b.values[i] - v) * u)
}

export function articulation(actor, t, voice = 'vipul') {
  if (actor === 'Abhimanyu') {
    if (voice === 'tarun') actor = 'Tarun'
    else if (Object.hasOwn(warriors, voice)) actor = voice
  }
  // The lips anticipate the sound. Rounding spreads to the consonant ahead
  // of a vowel, while the heavier jaw follows and carries through closures.
  return speakTrack(tracks[actor],t)
}

export function speakTrack(track,t) {
  const
    now = at(track, t + 0.022),
    lead = at(track, t + 0.066),
    lag = at(track, t - 0.022)
  const [open, width, round, teeth, tongue, tuck, press] = now
  const jaw = lag[0] * 0.42 + open * 0.38 + lead[0] * 0.2
  // Keep contact closures through at least one exposure at 24fps.
  const seal = Math.max(0, 1 - (press / 0.81) ** 3)
  const gap = open * seal
  return {
    open: gap,
    jaw,
    teeth,
    tongue,
    tuck,
    press,
    round: round * 0.61 + lead[2] * 0.28 + lag[2] * 0.11,
    width: width * 0.61 + lead[1] * 0.28 + lag[1] * 0.11,
  }
}
