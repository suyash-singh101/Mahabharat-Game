import score from '../opening-cues.json' with { type: 'json' }

// Hold the next thought until the speaker delivers it. In particular, the
// English name must not give away the reveal during the shot of the bow.
const breaks = {
  rings: ['and an entrance', 21.73],
  reveal: ['Abhimanyu.', 31.12],
  profile: ['I don’t know', 39.92],
  resolve: ['I’ll clear', 51.51],
  advance: ['the formation opened.', 54.68],
}

export const captions = score.cues.flatMap((cue) => {
  const timed = { ...cue, start: cue.start - 0.05, end: cue.end + 0.14 }
  const split = breaks[cue.shot]
  if (!split) return [timed]
  const [words, time] = split
  const index = cue.line.indexOf(words)
  if (index <= 0 || time <= cue.start || time >= cue.end) throw Error('Check subtitles for ' + cue.shot)
  return [
    { ...timed, end: time, line: cue.line.slice(0, index).trimEnd() },
    { ...timed, start: time, line: cue.line.slice(index) },
  ]
})

export function cueAt(t) {
  return captions.find((c) => t >= c.start && t < c.end)
}
