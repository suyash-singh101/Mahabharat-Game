export const tau = 2 * Math.PI
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (a, b, u) => a + (b - a) * u
export const ramp = (x, a, b) => clamp((x - a) / (b - a))
export function smooth(x, a = 0, b = 1) {
  const t = ramp(x, a, b)
  return t * t * (3 - 2 * t)
}
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const approach = (angle, goal, step) => angle + clamp(wrap(goal - angle), -step, step)
export const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function shift(p, yaw, amount) {
  p.x += Math.sin(yaw) * amount
  p.z += Math.cos(yaw) * amount
  return p
}
export function confine(p, radius) {
  const s = Math.max(1, Math.hypot(p.x, p.z) / radius)
  p.x /= s
  p.z /= s
}
export const decay = (dt, speed) => 1 - Math.exp(-dt * speed)
export function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
}
