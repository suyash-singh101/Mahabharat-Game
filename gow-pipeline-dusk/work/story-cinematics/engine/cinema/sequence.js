import {asset} from '../../src/assets.mjs'
import { lead, selectVoice, voices, mixFor } from './casting.mjs'
export { selectVoice, voices, mixFor }
import score from '../opening-cues.json' with { type:'json' }
import { createPromise } from '../promise/shot.js'
import { ease } from './tools.js'
import * as court from './court.js'
import * as field from './field.js'
import * as hero from './hero.js'

export const duration = score.duration
const cuts = [
  [0, court.flame],
  [1.39, court.courtWide],
  [4.06, court.grip],
  [5.62, court.demand],
  [9.97, court.witness],
  [15.1, field.formation],
  [19.69, field.elephant],
  [21.15, field.soldiers],
  [22.63, field.entrance],
  [24.75, court.question],
  [28.44, hero.grasp],
  [29.61, hero.back],
  [31.31, hero.prince],
  [37.03, hero.profile],
  [39.92, hero.fear],
  [43.5, null],
  [49.5, hero.answer],
  [51.13, hero.resolve],
  [53.31, field.wheel],
  [54.69, field.charge],
]
export { cueAt } from './captions.mjs'
export function fade(t) {
  return Math.min(ease(t, 0, 0.44), 1 - ease(t, 57.61, 58.3))
}
export function title(t) {
  return ease(t, 57.96, 58.74) * (1 - ease(t, 59.99, 60.86))
}
const manifest = {
  courtWide: 'hastinapura',
  sage: 'sanjaya',
  prince: 'abhimanyu',
  array: 'chakravyuha',
  plain: 'plain',
  silk: 'silk',
  hero: 'hero-shots',
  battle: 'battle-shots',
  court: 'court-shots',
  room: 'palaceLayers',
  throne: 'throne',
  field: 'fieldLayers',
  palace: '../prologue/palace',
  horizon: '../prologue/horizon',
}
export async function createOpening() {
  const images = {}
  const [promise] = await Promise.all([
    createPromise(),
    ...Object.entries(manifest).map(async ([id, name]) => {
      const img = new Image()
      img.src = asset(name.split('/').at(-1)+'.webp')
      await img.decode()
      images[id] = img
    }),
  ])
  // Keep only the current and adjacent shot textures on the GPU. Build the
  // upcoming cels between frames and discard earlier scenes on a seek.
  const cache = new Map()
  let current = -1,
    job
  function load(i) {
    if (!cache.has(i)) cache.set(i, cuts[i][1]?.(images) ?? promise)
    return cache.get(i)
  }
  const sequence = {
    pose(t, locked = false, voice = lead) {
      const i = cuts.findLastIndex(([start]) => t >= start)
      if (i !== current) {
        current = i
        clearTimeout(job)
        for (const [id, shot] of cache)
          if (id !== i && id !== i + 1) {
            if (shot !== promise) shot.dispose()
            cache.delete(id)
          }
        if (i + 1 < cuts.length) job = setTimeout(() => load(i + 1), 65)
      }
      const shot = load(i)
      if (shot === promise) shot.pose(t - 43.5, locked)
      else shot.pose(t, voice)
      sequence.scene = shot.scene
      sequence.camera = shot.camera
    },
    dispose() {
      clearTimeout(job)
      for (const shot of new Set([...cache.values(), promise])) shot.dispose()
      cache.clear()
    },
  }
  sequence.pose(0)
  return sequence
}
