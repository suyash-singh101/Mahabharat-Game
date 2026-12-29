// One real-time clock drives the prompts. The battlefield can slow down underneath it.
export const clashes = [
  { id: 'wheel', start: 19.15, end: 23.6, title: 'Locked wheels' },
  { id: 'spear', start: 31.4, end: 39.5, title: 'The spear' },
  { id: 'board', start: 46.45, end: 56, title: 'On the rail' },
]
export const steps = [
  // Contact, deadline, action, visual anchor, instruction
  [20.21, 22.15, 'block', 'brace', 'Catch the rail'],
  [32.28, 33.87, 'block', 'catch', 'Catch the spear'],
  [34.14, 36.46, 'quick', 'pull', 'Pull him in'],
  [36.85, 38.38, 'heavy', 'snap', 'Break the shaft'],
  [47.37, 48.99, 'dodge', 'duck', 'Duck the blow'],
  [49.34, 50.87, 'block', 'trap', 'Trap his wrist'],
  [51.18, 52.61, 'quick', 'strike', 'Strike'],
  [52.98, 54.62, 'heavy', 'throw', 'Throw him off'],
].map(([start, end, action, id, label], index) => ({ start, end, action, id, label, index }))

// The sign is the open lane. Broken war carts close off the other half.
export const wrecks = [
  [3.9, 1],
  [9, -1],
  [26.98, 1],
  [58.35, -1],
  [71.92, 1],
  [81.42, -1],
].map(([at, side]) => ({ at, side }))
export function clashAt(t) {
  return clashes.find((c) => t >= c.start && t < c.end)
}
export function nextStep(t) {
  return steps.find((s) => t >= s.start && t < s.end)
}
export function approach(t) {
  return wrecks.find((w) => t > w.at - 2.55 && t < w.at)
}
export function ramp(t, a, b) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
export function envelope(t, a, b, c, d) {
  return ramp(t, a, b) * ramp(t, d, c)
}
export function pace(t) {
  return (
    1 -
    0.64 * envelope(t, 19.9, 20.37, 22.08, 23.57) -
    0.69 * envelope(t, 31.91, 32.49, 33.75, 34.28) -
    0.39 * envelope(t, 33.84, 34.42, 38.1, 39.48) -
    0.55 * envelope(t, 46.93, 47.43, 48.9, 49.4) -
    0.32 * envelope(t, 48.97, 49.43, 54.26, 55.98)
  )
}
