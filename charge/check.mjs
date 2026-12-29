import assert from 'node:assert/strict'
import { Run } from './run.mjs'
import { steps, wrecks } from './encounters.mjs'

const until = (g, t, hz = 90) => {
  while (g.t < t && !g.end) g.tick(1 / hz)
}
function press(g, key) {
  g.input(key)
  g.release(key)
}
// Simulate an entire ride with the same actions available to the player.
function ride(hz, wide, assisted = false, skip = [], stopAtEscort = false) {
  let count = 0
  const g = new Run((name) => {
    if (name === 'engage') count++
  })
  g.auto = assisted
  const shots = [
    [1, 'quick'],
    [2.48, 'quick'],
    [9.19, 'quick'],
    [10.13, 'quick'],
    [13.64, 'heavy'],
    [14.71, 'quick'],
    [17.97, 'quick'],
    [24.22, 'quick'],
    [25.14, 'quick'],
    [40.62, wide ? 'quick' : 'heavy'],
    [60.14, 'quick'],
    [63.11, 'heavy'],
    [70.43, 'burst'],
    [72.15, 'quick'],
    [76.14, 'heavy'],
    [77.46, 'heavy'],
    [82.5, 'heavy'],
    [83.78, 'heavy'],
  ]
  let next = 0
  while (!g.end) {
    if (g.time > 91) assert.fail('Clock stalled')
    g.steer = g.path && g.x * g.path.side < 0.86 ? g.path.side : 0
    if (g.prompt && !g.auto && !skip.includes(g.prompt.id) && g.t > g.prompt.start + 0.31 && !g.pressing) {
      if (g.prompt.id === 'pull') g.input('quick')
      else press(g, g.prompt.action)
    }
    if (g.attack?.left < 0.3 && g.blockAge > 1) press(g, 'block')
    if (next < shots.length && g.t >= shots[next][0] && (!stopAtEscort || g.t < 69)) {
      if (shots[next][0] === 40.62 && wide) g.target = 'reserve'
      press(g, shots[next++][1])
    }
    const distance = g.distance
    g.tick(1 / hz)
    assert.ok(g.distance > distance, 'The horses stopped during a handoff')
    if (g.clash) assert.ok(!g.wind && !g.attack, 'Old combat action leaked into QTE')
  }
  assert.equal(count, 3)
  assert.equal(g.t, 90)
  assert.equal(g.dodged, wrecks.length)
  assert.equal(Object.keys(g.results).length, steps.length)
  assert.equal(g.successes, steps.length - skip.length)
  assert.equal(g.end, stopAtEscort ? 'held' : 'clear')
  assert.equal(g.gap, wide && skip.length < 3 ? 'wide' : 'narrow')
  if (!skip.length) assert.equal(g.hp, 100)
  else assert.ok(g.hp < 100)
}
for (const hz of [30, 60, 120]) {
  ride(hz, true)
  ride(hz, false)
  ride(hz, true, true)
}
ride(60, true, false, ['brace'])
ride(90, true, false, ['duck', 'trap', 'strike'])
ride(60, false, false, [], true)
const idle = new Run()
until(idle, 90)
assert.equal(idle.end, 'fallen')

const g = new Run()
g.input('quick')
g.holding = true
until(g, 2)
assert.equal(g.shots, 0)
g.holding = false
until(g, 2.3)
assert.equal(g.shots, 1)
g.t = g.time = 31.8
until(g, 32.4)
press(g, 'heavy')
assert.equal(g.prompt.id, 'catch')
press(g, 'block')
assert.ok(g.results.catch.perfect)
until(g, 34.27)
for (let i = 0; i < 4; i++) press(g, 'quick')
assert.ok(g.results.pull.ok)
assert.equal(g.shots, 1)
until(g, 39.64)
assert.equal(g.results.snap.ok, false)
assert.equal(g.clash, undefined)
press(g, 'quick')
until(g, 40)
assert.equal(g.shots, 2)
console.log(
  '90 s at 30/60/120 Hz, both breaches, eight actions, hold/tap, assisted play, failure and free control passed',
)
