import * as T from 'three'

// Camera-space light and dust. The emission points are joints on the
// live rigs, projected after the camera (including recoil) has moved.
export function effects(camera, hero, captain) {
  const layer = document.createElement('canvas')
  layer.id = 'duel-light'
  layer.setAttribute('aria-hidden', 'true')
  document.body.append(layer)
  const ctx = layer.getContext('2d'),
    point = new T.Vector3()
  const sparks = [],
    dust = [],
    trail = []
  let lastHit = 0,
    lastParry = 0,
    lastStrike = 0,
    menu,
    lastPuff = 0,
    width = 0
  const { random, sin, cos, PI } = Math
  const positions = [hero, captain].map((f) => f.root.position.clone())
  const pollen = Array.from({ length: 100 }, () => [random(), random(), random(), random() * PI * 2])
  function screen(v) {
    point.copy(v).project(camera)
    return [(1 + point.x) * width * 0.5, (1 - point.y) * 380]
  }
  function glow(x, y, r, amount, color) {
    const radial = ctx.createRadialGradient(x, y, 0, x, y, r)
    radial.addColorStop(0, color)
    radial.addColorStop(1, 'rgba(240,107,20,0)')
    ctx.globalAlpha = amount
    ctx.fillStyle = radial
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function star([x, y], r, strength) {
    glow(x, y, r * 1.5, strength, '#ffc74a')
    ctx.fillStyle = '#fff6cb'
    for (let i = 0; i < 2; i++) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-0.25 + (i * PI) / 2)
      ctx.beginPath()
      ctx.moveTo(-r, 0)
      ctx.lineTo(0, -r * 0.082)
      ctx.lineTo(r, 0)
      ctx.lineTo(0, r * 0.082)
      ctx.fill()
      ctx.restore()
    }
  }
  function burst([x, y], n, energy) {
    for (let i = 0; i < n; i++) {
      const a = random() * PI * 2,
        v = energy * (120 + random() * 610)
      sparks.push({
        x,
        y,
        vx: cos(a) * v,
        vy: sin(a) * v - 120,
        age: 0,
        life: 0.13 + random() * 0.29,
        size: 1 + random() * 1.9,
      })
    }
  }
  function streak(t, atk) {
    if (atk <= 0 || atk > 0.42) trail.length = 0
    else {
      const tip = screen(hero.tip),
        base = screen(hero.hand)
      trail.push({ t, x: tip[0], y: tip[1], u: base[0], v: base[1] })
      while (t - trail[0].t > 0.112) trail.shift()
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1],
          b = trail[i]
        const fade = (1 - (t - a.t) / 0.112) * Math.min(1, Math.hypot(b.x - a.x, b.y - a.y) / 26)
        const fill = ctx.createLinearGradient(b.u, b.v, b.x, b.y)
        fill.addColorStop(0.16, 'rgba(255,194,83,0)')
        fill.addColorStop(0.94, 'rgba(255,200,110,.36)')
        fill.addColorStop(1, '#ffe9b0')
        ctx.globalAlpha = fade * 0.88
        ctx.fillStyle = fill
        ctx.beginPath()
        ctx.moveTo(a.u, a.v)
        ctx.lineTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.lineTo(b.u, b.v)
        ctx.fill()
      }
    }
  }
  return function draw(t, dt, state) {
    if (layer.width !== innerWidth || layer.height !== innerHeight) {
      layer.width = innerWidth
      layer.height = innerHeight
      const ratio = innerHeight / 760
      width = innerWidth / ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    if (menu !== state.menu) {
      menu = state.menu
      sparks.length = dust.length = trail.length = 0
      lastHit = lastParry = lastStrike = 0
    }
    ctx.clearRect(0, 0, width, 760)
    ctx.globalCompositeOperation = 'lighter'
    for (const [u, v, s, a] of pollen) {
      const x = (((u * width - t * (12 + 30 * s) + width) % width) + width) % width
      const y = 216 + v * 431 + sin(t * s + a) * 17
      ctx.globalAlpha = 0.15 + 0.34 * (0.5 + 0.5 * sin(t * 2 + a))
      ctx.fillStyle = '#ffbb63'
      ctx.fillRect(x, y, 1.5 + s * 1.5, 0.8 + s * 0.8)
    }
    const { flash, impact, wind, hit, atk, roll } = state
    for (const [i, actor] of [hero, captain].entries()) {
      const v = positions[i],
        speed = v.distanceTo(actor.root.position)
      v.copy(actor.root.position)
      if (!menu && speed > 0.002 && speed < 0.6 && t - lastPuff > (roll > 0 ? 0.023 : 0.082)) {
        const [x, y] = screen(actor.feet[Math.floor(7 * t) % 2])
        dust.push({ x, y, age: 0, size: roll > 0 ? 85 : 45 + random() * 25 })
        lastPuff = t
      }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]
      d.age += dt
      if (d.age > 0.52) {
        dust.splice(i, 1)
        continue
      }
      glow(
        d.x - 41 * d.age,
        d.y - 66 * d.age,
        d.size * (0.42 + 1.1 * d.age),
        0.25 * (1 - d.age / 0.52),
        '#f99148',
      )
    }
    if (menu) return
    streak(t, atk)
    if (wind > 0 && wind < 0.32) star(screen(captain.tip), 18 + 20 * sin((PI * wind) / 0.32), 0.95)
    if (impact > lastParry) burst(screen(captain.hand), 46, 1.14)
    if (flash > lastStrike) burst(screen(hero.tip), 23, 0.81)
    if (hit > lastHit) burst(screen(captain.tip), 14, 0.55)
    lastParry = impact
    lastStrike = flash
    lastHit = hit
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i]
      sp.age += dt
      const u = sp.age / sp.life
      if (u >= 1) {
        sparks.splice(i, 1)
        continue
      }
      const x = sp.x + sp.vx * sp.age,
        y = sp.y + sp.vy * sp.age + 720 * sp.age ** 2
      if (sp.age < 0.092 && i % 7 === 0) star([sp.x, sp.y], 68, 0.4 * (1 - sp.age / 0.092))
      ctx.globalAlpha = 1 - u
      ctx.strokeStyle = i % 3 ? '#ffb341' : '#fff4bd'
      ctx.lineWidth = sp.size * (1 - u)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - sp.vx * 0.031, y - (sp.vy + 1440 * sp.age) * 0.031)
      ctx.stroke()
    }
    if (hit > 0) {
      const red = ctx.createRadialGradient(width / 2, 380, 170, width / 2, 380, Math.max(width * 0.56, 440))
      red.addColorStop(0, 'rgba(157,14,0,0)')
      red.addColorStop(1, '#b22104')
      ctx.fillStyle = red
      ctx.globalAlpha = hit * 2
      ctx.fillRect(0, 0, width, 760)
    }
    // Fade the full scene as the Captain yields. Fading each surface
    // separately would expose the hidden joints underneath the armour.
    if (state.transition > 0 && state.transition < 0.38) {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1 - T.MathUtils.smoothstep(state.transition, 0, 0.38)
      ctx.fillStyle = '#100d12'
      ctx.fillRect(0, 0, width, 760)
    }
  }
}
