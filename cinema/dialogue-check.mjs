import assert from 'node:assert/strict'
import { warriors } from './warrior.mjs'
import { articulation } from './dialogue.mjs'

const king = 'Dhritarashtra',
  sage = 'Sanjaya',
  prince = 'Abhimanyu'
const contacts = [
  [king, 2.76, 'तुम मौन'],
  [king, 8.78, 'भेद'],
  [king, 26.76, 'भीतर'],
  [sage, 10.49, 'महाराज'],
  [sage, 12.76, 'भूमि / भ'],
  [sage, 12.965, 'भूमि / म'],
  [sage, 14.31, 'पर'],
  [prince, 33.46, 'पिता'],
  [prince, 33.98, 'मुझे'],
  [prince, 34.96, 'में'],
  [prince, 35.14, 'प्रवेश'],
  [prince, 37.17, 'पर'],
  [prince, 37.74, 'मैं'],
  [prince, 38.32, 'भीतर'],
  [prince, 40.28, 'बाहर'],
  [prince, 42.34, 'मैं'],
  [prince, 50.0, 'मेरे'],
  [prince, 50.4, 'पीछे'],
  [prince, 51.75, 'मैं'],
  [prince, 52.02, 'मार्ग'],
  [prince, 52.36, 'बनाता'],
  ['Tarun', 33.47, 'पिता'],
  ['Tarun', 33.993, 'मुझे'],
  ['Tarun', 34.891, 'में'],
  ['Tarun', 35.1, 'प्रवेश'],
  ['Tarun', 37.14, 'पर'],
  ['Tarun', 37.766, 'मैं'],
  ['Tarun', 37.99, 'भीतर'],
  ['Tarun', 40.24, 'बाहर'],
  ['Tarun', 42.207, 'मैं'],
  ['Tarun', 50, 'मेरे'],
  ['Tarun', 50.32, 'पीछे'],
  ['Tarun', 51.74, 'मैं'],
  ['Tarun', 51.925, 'मार्ग'],
  ['Tarun', 52.284, 'बनाता'],
]
for (const [actor, lines] of Object.entries(warriors)) {
  // Each take has fourteen bilabial contacts. Check the exposure closest
  // to the middle of each seal, including the single-key ones.
  const seals = [...lines.join(' ').matchAll(/([\d.]+) M(?: ([\d.]+) M)?/g)]
  assert.equal(seals.length, 14)
  for (const [, a, b] of seals) contacts.push([actor, (Number(a) + Number(b ?? a)) / 2, 'bilabial'])
  for (const t of [33.33, 39.82, 41.81, actor === 'kabir' ? 51.21 : 51.47])
    assert.equal(articulation(prince, t, actor).open, 0, actor + ' rest ' + t)
}
for (const fps of [24, 30, 60]) {
  for (const [actor, t, word] of contacts) {
    const frame = Math.round((t - 0.022) * fps)
    const { press, open } = Object.hasOwn(warriors, actor)
      ? articulation(prince, frame / fps, actor)
      : articulation(actor, frame / fps)
    assert.ok(press > 0.7 && open === 0, actor + ' ' + word + ' ' + t + 's at ' + fps + 'fps')
  }
}
for (const [actor, t] of [
  [king, 2.43],
  [king, 5.99],
  [king, 26.39],
  [sage, 11.32],
  [prince, 32.03],
  [prince, 33.29],
  [prince, 38.16],
  [prince, 39.91],
  [prince, 41.82],
  [prince, 51.46],
  ['Tarun', 33.31],
  ['Tarun', 39.74],
  ['Tarun', 41.78],
  ['Tarun', 51.27],
]) {
  assert.equal(articulation(actor, t).open, 0, 'Pause at ' + t)
}
for (const [actor, t] of [
  [king, 6.67],
  [sage, 12.86],
  [prince, 34.79],
  [prince, 41.45],
  [prince, 52.87],
]) {
  const { round, width, open } = articulation(actor, t)
  assert.ok(round > 0.6 && width < 0.72 && open > 0.3, 'Rounded vowel at ' + t)
}
// Aayan releases हूँ before the wheel enters. Keep the held vowel short.
assert.ok(articulation(prince, 52.7, 'aayan').round > 0.75)
assert.equal(articulation(prince, 52.83, 'aayan').open, 0)
assert.ok(articulation(prince, 32.95).open > 0.86)
assert.ok(articulation(king, 25.29).tuck > 0.95)
assert.ok(articulation(king, 25.61).teeth > 0.9)
assert.ok(articulation(prince, 42.59).width > 1)
for (const hero of [prince, 'Tarun', ...Object.keys(warriors)])
  for (let i = 0; i < 61 * 60; i++) {
    const poses = [king, sage, hero].map((actor) => articulation(actor, i / 60))
    assert.ok(poses.every((p) => Object.values(p).every(Number.isFinite)))
    assert.ok(poses.filter((p) => p.open > 0).length <= 1)
  }
console.log(
  contacts.length,
  'Hindi lip contacts at 24, 30 and 60 fps, rests, rounded vowels and speaker isolation passed',
)
