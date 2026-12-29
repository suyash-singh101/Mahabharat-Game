// Wind resonating in a conch, with a short pitch scoop on the attack.
export function conch(ctx, master) {
  for (const [i, gain] of [0.26, 0.104, 0.083, 0.047, 0.016].entries()) {
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      now = ctx.currentTime
    const f = 208 * (i + 1)
    osc.frequency.setValueAtTime(f * 0.85, now)
    osc.frequency.exponentialRampToValueAtTime(f, now + 0.21)
    osc.frequency.linearRampToValueAtTime(f * 0.983, now + 1.13)
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(gain, now + 0.21)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.59)
    osc.connect(env).connect(master)
    osc.start(now)
    osc.stop(now + 1.61)
  }
}
