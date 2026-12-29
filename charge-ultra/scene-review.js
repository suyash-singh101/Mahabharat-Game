import * as T from 'three'
import { movement, frameFight, blendPose } from './moves.mjs'
import { lance, obstacles } from './props.js'
import { bowman, cart, driver, rival, archer, arrowModel, finish } from './models.js'
import { landscape, radial } from './field.js'
import { ease, clamp } from './run.mjs'
import { sculpt, paint, gold, brass, linen, tau, random } from '../duel3d/mesh.js'
import { createGIEngine } from './gi-engine.js'
import { createUltraPost } from './post.js'

const V = T.Vector3,
  { sin, cos, PI } = Math

function parasol(gi) {
  const b = sculpt(),
    o = b.bone('parasol')
  b.lathe(o, brass, [
    [0.79, 0.051],
    [3.79, 0.037],
  ])
  b.lathe(
    o,
    paint(0xfffbea),
    [
      [3.16, 1.27],
      [3.28, 1.22],
      [3.5, 0.88],
      [3.68, 0.33],
      [3.72, 0.006],
    ],
    32,
  )
  b.band(o, gold, 3.19, 1.285, 1.285, 0.067, 0.012, 0, 0, 32)
  b.ell(o, gold, 0, 3.74, 0, 0.11, 0.17)
  for (let i = 0; i < 24; i++)
    b.ell(o, linen, 1.24 * sin((i * tau) / 24), 3.125, 1.24 * cos((i * tau) / 24), 0.171, 0.103, 0.178)
  return finish(b, 0.45, 0.28, gi, { sss: 0.4, sssColor: [1.0, 0.85, 0.55] })
}

export async function createScene(r) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.058, 220)

  // Initialize C++ Baked Multi-Bounce GI Engine + PBR Atlas + HDR Post-Processing
  const gi = await createGIEngine(r, scene)
  const post = createUltraPost(r, scene, camera)

  // Load all AAA rigged characters, anatomical warhorses, Blender chariots & battlefield in parallel!
  const [hero, field, team, sumitra, foe, captain, friendly, friend] = await Promise.all([
    archer(scene, gi),
    landscape(scene, r, gi),
    cart(false, true, gi),
    driver(gi),
    cart(true, true, gi),
    rival(false, gi),
    cart(false, true, gi),
    rival(true, gi),
  ])
  const king = parasol(gi)
  scene.add(team.root, foe.root, captain.root, friendly.root, sumitra.reinGroup)
  team.root.add(sumitra.root)
  foe.root.add(king)
  friendly.root.add(friend.root)
  friend.root.position.set(0, 0.8, 0)
  const lineOfBows = [bowman(gi), bowman(gi)]
  for (const a of lineOfBows) scene.add(a.root)
  const updateSpear = lance(scene, gi),
    updateRoad = obstacles(scene, gi)

  const targets = {
    hand: new V(),
    left: new V(),
    right: new V(),
    front: new V(),
    captain: new V(),
    reserve: new V(),
    rear: new V(),
    escort: new V(),
  }
  const point = new V(),
    look = new V(),
    up = new V(0, 1, 0)

  // HDR emissive golden arrow/spark streaks (blooms naturally in HDR!)
  const trail = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.96 }),
  )
  const streaks = new T.BufferAttribute(new Float32Array(6 * 140), 3)
  trail.geometry.setAttribute('position', streaks)
  trail.frustumCulled = false
  scene.add(trail)

  // Sunlit airborne golden dust motes & warm embers drifting across the battlefield
  const grit = new T.BufferGeometry(),
    motesArray = new Float32Array(3 * 340)
  const motes = new T.Points(
    grit,
    new T.PointsMaterial({
      size: 0.036,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      color: 0xffa63d,
      map: radial(true),
      blending: T.AdditiveBlending,
    }),
  )
  grit.setAttribute('position', new T.BufferAttribute(motesArray, 3))
  motes.frustumCulled = false
  scene.add(motes)

  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: radial(),
      color: 0xffc65a,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  scene.add(glow)

  // Real-time local clash light (paired with GI Engine's 1-bounce ground/chariot reflection!)
  const impactLight = new T.PointLight(0xffb44c, 0, 12, 2.0)
  scene.add(impactLight)

  const arrow = arrowModel(gi)
  scene.add(arrow)
  const rng = random(881)
  const sparks = Array.from({ length: 84 }, () =>
    new V(2 * rng() - 1, 1.6 * rng() - 0.41, 2 * rng() - 1).multiplyScalar(rng() * 5.2),
  )
  const bolts = Array.from({ length: 14 }, () => new V(rng() * 4 - 2, rng() * 3 - 1, rng() * 3 - 1))
  let pulse = 5,
    hit = new V(),
    start = new V(),
    power = 0,
    flight = 0,
    shake = 0,
    turn = 0,
    escape = 0
  const marks = {},
    p = new V()

  function event(kind, dest, level, g) {
    if (kind === 'shot' || kind === 'cover' || kind === 'parry') {
      const coverage = kind === 'cover'
      start.copy(hero.release)
      if (coverage) start.set(-3, 2, 15)
      hit.copy(dest ? targets[dest] : coverage ? targets.rear : hero.release)
      power = level || 3
      pulse = 0
      flight = kind === 'parry' ? 0 : clamp(start.distanceTo(hit) / 66, 0.06, 0.25)
      shake = 0.01 * power
      if (kind === 'parry' || power >= 3) {
        gi.setDynamicBounce(kind === 'parry' ? hero.release : hit, 0xffbe52, kind === 'parry' ? 9.5 : 6.5)
      }
    }
    if (kind === 'hurt' || kind === 'breach' || kind === 'parry') shake = 0.067
    if (kind === 'contact' && (dest === 'duck' || dest === 'pull')) return
    if (kind === 'wreck' || kind === 'collision' || kind === 'land' || kind === 'contact') {
      const axle = kind === 'collision' || kind === 'wreck'
      if (axle) hit.set(kind === 'collision' ? 0.93 : -0.72, 0.78, -0.21)
      else if (kind === 'land') hit.set(0.64, 1.21, -0.09)
      else if (dest === 'strike') captain.head.getWorldPosition(hit)
      else hero.hero.guard.getWorldPosition(hit)
      power = axle || dest === 'snap' ? 3 : 1
      shake = axle ? 0.107 : dest === 'snap' || dest === 'throw' ? 0.075 : 0.035
      flight = pulse = 0
      gi.setDynamicBounce(hit, 0xffaa38, axle ? 11.0 : 8.0)
    }
  }

  function draw(g, dt) {
    const { world: t, t: story } = g
    const m = movement(g)
    updateRoad(g)
    if (!t) {
      escape = 0
      shake = 0
      pulse = 5
    }
    pulse += dt
    shake *= Math.exp(-9 * dt)

    const bank = m.wheel * Math.sin((story - 19.2) * 4.92) * 0.63 + 0.88 * ease(g.crashAge, 0.65, 0)
    turn = ease(story, 58.27, 60.03) * (1 - ease(story, 66.9, 69.72))
    const escort = story >= 69,
      behind = story >= 57 && story < 69
    const level = ease(story, 17.35, 20.18)
    const hurt = ease(g.hurtAge, 0, 0.19) * ease(g.hurtAge, 0.57, 0.19)
    const close = level * (1 - ease(story, 53, 56))
    const retreat = (g.guard === g.guardFloor && escort) || (!g.rear && behind)
    escape = retreat ? escape + (dt > 0.4 ? 0 : dt) : 0
    const remaining = [6.92, 12.22, 17.06, 21.69][g.wave] - story
    lineOfBows.forEach(({ root, arm }, index) => {
      const side = index ? 1 : -1
      const z = -remaining * 8.4 + 2.4
      const x = side * 3.72 - g.x
      const key = index ? 'right' : 'left'
      root.position.set(x, 0, z)
      const repelled = !(g.archers & (1 << index))
      if (!repelled) root.userData.end = t
      const age = t - (root.userData.end ?? 0)
      const fall = repelled ? ease(age, 0.14, 0.74) : 0
      root.rotation.set(-fall * 1.61 + 0.07 * sin(t * 3), Math.atan2(-x, -z), -side * fall * 0.49, 'YXZ')
      root.visible = story < 22 && z < 5
      arm.position.z = 0.32 * ease(g.attack?.left ?? 3, 0.84, 0.46)
      targets[key].set(x, 1.474, Math.min(z, -3.4))
    })
    const fx = foe.root.position
    foe.root.visible = story >= 17.35
    if (escort) {
      const waveStart = story < 76 ? 69 : story < 82 ? 76 : 82
      const approach = ease(story, waveStart, waveStart + 2.13)
      fx.set(
        1.35 + 1.43 * sin(t * 1.69) - g.x * 0.67 + escape * 1.28,
        0,
        -10 - 13 * (1 - approach) - escape * escape * 3.1,
      )
    } else if (behind) fx.set(-1.78 + sin(t * 1.96) - g.x * 0.45, 0, 9 + 1.2 * cos(t * 1.94) + escape * 4)
    else
      fx.set(
        2.246 + 0.094 * cos(3 * t) + 0.52 * (1 - level) + Math.min(4, escape * 0.57),
        0,
        -1.435 + 0.19 * sin(t * 2.21) + 8 * (1 - level) + escape * 2 + 9 * ease(story, 53, 56),
      )
    if (!escort && !behind) {
      fx.lerp(new V(1.977 + 0.02 * sin(46 * t), 0.032 * sin(21 * t), -0.16 + 0.086 * sin(t * 2)), m.lockWheels)
      if (story >= 47.65) {
        const leave = ease(story, 47.65, 53)
        fx.x += leave * 4.31
        fx.z += leave * 9.71
      }
    }
    foe.root.rotation.y = escort ? PI : 0
    king.visible = escort
    const gap = g.gap === 'wide' ? 1.82 : 5.2
    friendly.root.visible = story < 8 || (behind && g.gap === 'wide')
    if (friendly.root.visible) {
      friendly.root.position.set(
        behind ? gap : 2.91,
        0,
        behind ? 5.5 + 0.53 * sin(t) + (g.gap === 'narrow' ? 18 : 0) : -1.41 + story * 0.87,
      )
      friend.pose(t, { hip: 0.89 + 0.039 * sin(t * 14) })
      friend.root.rotation.y = PI
      friendly.update(t, g.distance)
    }
    const gate = story < 38 ? 74 - 49 * ease(story, 29, 38) : story < 55 ? 25 - (story - 38) : 8 - 6 * (story - 55)
    field(g, gate, fx)
    team.update(t, g.distance)
    sumitra.update(t, turn, team.team)
    sumitra.root.rotation.z = 0.08 * bank - 0.045 * g.vx + 0.14 * m.land
    if (foe.root.visible) foe.update(t, g.distance)
    const left = g.attack?.spear ? g.attack.left : 4
    const windup = ease(left, 1.64, 0.52)
    const thrust =
      ease(left, 0.34, 0) + ease(Math.min(g.hurtAge, g.deflectAge), 0.44, 0) * (g.phase === 2 || g.phase === 3 ? 1 : 0)
    const hitReaction = ease(g.impactAge, 0.4, 0.08)
    const brace = (g.marks >= 2 && !behind && !escort ? 1 : 0) * (1 - windup)
    captain.root.visible = foe.root.visible && (story >= 57 || m.fly < 1.15)
    if (captain.mesh?.material?.color) captain.mesh.material.color.set(escort ? 0xffd579 : behind ? 0x9ba4cd : 0xffffff)
    const dropShield = ease(story, 45.87, 46.89) * ease(story, 57, 56)
    captain.dhal.scale.setScalar(1 - 0.999 * dropShield)
    captain.root.rotation.set(0, 0, 0, 'YXZ')
    captain.root.position.set(fx.x - 0.22, 0.8 + 0.031 * sin(t * 13.7 + 0.22), fx.z + 0.19)
    captain.root.rotation.y = Math.atan2(-fx.x - 0.45, -fx.z)
    if (story < 57) {
      captain.root.position.x -= 0.198 * m.spear + 0.082 * m.strain * m.spear
      if (story > 46.45) {
        const fall = m.fly
        captain.root.position.lerp(new V(0.495 - 0.103 * m.trap, 0.804 + 0.02 * sin(t * 9), 0.139), m.leap)
        captain.root.position.y += 0.633 * m.lift - 0.058 * m.land
        captain.root.position.x += m.fall * 2.47 * fall
        captain.root.position.y += m.fall * 2.89 * fall - 4.89 * fall * fall
        captain.root.position.z += 0.94 * fall
        captain.root.rotation.y = T.MathUtils.lerp(captain.root.rotation.y, -1.646, m.leap)
        captain.root.rotation.x = -2.52 * fall
        captain.root.rotation.z = 0.243 * m.lift - 1.61 * fall
      }
    }
    if (captain.root.visible) {
      const guardPose = {
        hip: 0.882 - 0.125 * windup + 0.035 * sin(t * 12.44),
        yaw: 0.27 + 0.54 * windup - 0.92 * thrust,
        bend: 0.075 + 0.082 * windup + 0.313 * thrust - 0.264 * hitReaction,
        forward: 0.158 * thrust - 0.087 * windup - 0.136 * hitReaction,
        tilt: -0.16 * hitReaction,
        grip: [
          -0.328 - 0.105 * windup + 0.292 * thrust,
          1.165 + 0.195 * windup + 0.041 * thrust + 0.087 * cos(t * 4.5),
          0.22 - 0.441 * windup + 0.91 * thrust,
        ],
        facing: [0.039, 0.115 + 0.072 * cos(t * 3.79) + 0.203 * windup - 0.319 * thrust, 1],
        cover: [
          0.32 - 0.281 * brace + 0.154 * windup,
          1.182 + 0.27 * brace - 0.11 * windup,
          0.553 + 0.092 * brace - 0.167 * windup,
        ],
        normal: [0.19 - 0.23 * brace, 0.075 + 0.136 * hitReaction, 1],
      }
      blendPose(guardPose, m.captain, m.lock)
      captain.pose(t, guardPose)
    }
    targets.front.set(0.5 - g.x * 0.55, 1.81, g.gap && story < 55 ? -gate : -18)
    targets.captain.copy(captain.root.position).add(new V(-0.18, 1.48, 0.03))
    if (story > 54 && story < 57) targets.captain.lerp(targets.front, ease(story, 54, 55.8))
    targets.reserve.set(-0.83 - g.x * 0.45, 1.47, -gate)
    targets.rear.set(fx.x, 2.05, fx.z)
    targets.escort.set(fx.x, 2.23, fx.z)
    point.copy(targets[g.target] || targets.front)
    if (g.target === 'front' && turn > 0) point.set(16 * sin(turn * PI), 1.9, -16 * cos(turn * PI))
    hero.update(g, dt, point, 0.801 + 0.017 * sin(t * 29), turn, m)
    updateSpear(m, captain, hero)
    if (m.wheel) targets.hand.set(0.63, 0.99, 0.29)
    else if (m.spear) targets.hand.set(0.41, 1.858, -0.02)
    else targets.hand.set(0.051, 1.781, 0.29)

    const ratio = r.domElement.clientWidth / r.domElement.clientHeight
    const portrait = clamp(1.25 - ratio)
    const intro = 1 - ease(story, 0, 2.65),
      jolt = 0.015 * sin(t * 13.7) + 0.009 * cos(t * 29)
    const spin = turn * PI
    const cameraX = 0.113 + 0.114 * close + 0.052 * sin(t * 0.81) + 0.137 * g.vx - 0.17 * bank
    const cameraZ = 2.38 + close * 0.15 + portrait * 1.87 + 0.022 * cos(t * 2.3)
    camera.position.set(
      cameraX * cos(spin) - cameraZ * sin(spin) + shake * sin(71 * t),
      2.92 + 0.38 * jolt + shake * cos(117 * t) + 0.061 * turn - 0.15 * intro - 0.062 * hurt,
      cameraZ * cos(spin) + cameraX * sin(spin) - intro * 0.343,
    )
    look.set(0.35 + 1.345 * close + 0.10 * g.vx - 1.9 * bank, 1.55 + close * 0.19, -8.8)
    look.applyAxisAngle(up, -spin)
    const road = g.path
    if (road) {
      const danger = ease(road.at - story, 2.55, 1.64) * ease(road.at - story, 0.02, 0.86)
      camera.position.y += 0.31 * danger
      camera.position.z += 0.274 * danger
      look.y -= 0.22 * danger
    }
    camera.aspect = ratio
    camera.fov =
      49 + close * 5 + 4 * ease(story, 53, 55) * ease(story, 58, 55) - g.draw * 11 + Math.max(0, 1.56 - ratio) * 30
    camera.fov = frameFight(m, camera.position, look, camera.fov, portrait)
    camera.position.x += m.lock * shake * sin(story * 77)
    camera.position.y += m.lock * shake * cos(story * 63)
    camera.updateProjectionMatrix()
    camera.lookAt(look)
    camera.rotateZ(0.002 * sin(7 * t) + 0.009 * g.vx - 0.075 * bank + 0.036 * hurt)
    camera.updateMatrixWorld()

    for (const [name, pos] of Object.entries(targets)) {
      p.copy(pos).project(camera)
      marks[name] = { x: 50 + p.x * 50, y: 50 - p.y * 50, visible: p.z < 1 && p.z > 0 }
    }
    let n = 0
    const line = (a, b) => {
      streaks.setXYZ(n++, a.x, a.y, a.z)
      streaks.setXYZ(n++, b.x, b.y, b.z)
    }
    arrow.visible = pulse < flight
    if (arrow.visible) {
      const f = pulse / flight,
        dir = new V().subVectors(hit, start).normalize()
      p.lerpVectors(start, hit, f)
      arrow.quaternion.setFromUnitVectors(up, dir)
      arrow.position.copy(p).addScaledVector(dir, -0.89)
      line(arrow.position, p)
      if (power === 3) {
        gi.setDynamicBounce(p, 0xffd066, 7.5)
        for (const d of [-0.57, -0.27, 0.27, 0.57]) {
          const off = new V(d * f, d * 0.41 * f, 0)
          line(arrow.position.clone().add(off), p.clone().add(off))
        }
      }
    }
    const age = pulse - flight
    glow.visible = age >= 0 && age < 0.26
    if (age >= 0 && age < 0.54) {
      glow.position.copy(hit)
      glow.scale.setScalar((1 - age / 0.26) * (0.85 + 0.53 * power))
      glow.material.opacity = 1 - age / 0.26
      sparks.slice(0, 24 * power).forEach((v) => {
        const end = hit.clone().addScaledVector(v, age)
        end.y -= 4 * age * age
        line(end, end.clone().addScaledVector(v, -0.048 * (1 - age / 0.54)))
      })
    }
    if (g.attack && !g.attack.spear && g.attack.left < 0.95) {
      const f = 1 - g.attack.left / 0.95
      for (const v of bolts) {
        const end = point
          .clone()
          .lerp(new V(g.attack.lane - g.x - 0.4, 2.04, 0.45), f)
          .addScaledVector(v, 0.799 - 0.51 * f)
        end.y += 2.55 * sin(PI * f)
        line(end, end.clone().add(new V(0.053, -0.09, behind ? -0.77 : 0.77)))
      }
    }
    if (m.wheel > 0.16) {
      // Dynamic bronze wheel-grinding sparks illuminate both chariot wheels & the horse flanks!
      gi.setDynamicBounce(new V(0.96, 0.78, 0.14), 0xffaa38, 6.5 * m.wheel)
      for (let i = 0; i < 28; i++) {
        const ageSp = (t * 2.7 + i * 0.067) % 1
        const q = new V(
          0.965 + 0.175 * sin(i * 9) * ageSp,
          0.78 + ageSp * (0.86 + sin(i)) - 0.92 * ageSp * ageSp,
          0.139 + ageSp * 1.34,
        )
        line(q, q.clone().add(new V(0.005, 0.022 + ageSp * 0.035, 0.096)))
      }
    }
    streaks.needsUpdate = true
    trail.geometry.setDrawRange(0, n)

    // Sync real-time 1-bounce dynamic point light with GI engine uniform
    impactLight.position.copy(gi.sharedUniforms.uDynLightPos.value)
    impactLight.color.copy(gi.sharedUniforms.uDynLightColor.value)
    impactLight.intensity = gi.sharedUniforms.uDynLightPower.value * 1.4

    for (let i = 0; i < motesArray.length / 3; i++) {
      const h = (t * 0.87 + i * 0.349) % 1
      const x = (i % 2 ? 1 : -1) * (0.62 + 3.57 * Math.abs(cos(i * 39))) - g.x
      motesArray[i * 3] = x + 0.25 * sin(i + t * 2.4)
      motesArray[i * 3 + 1] = i % 3 === 0 ? 1.9 + cos(i * 71 + t * 0.93) * 1.76 : 0.06 + 1.52 * sin(h * PI)
      motesArray[i * 3 + 2] = ((i * 1.378 + g.distance * 0.79) % 24) - 20
    }
    grit.attributes.position.needsUpdate = true

    gi.update(t, g.x)
    const speed = g.pace * (8.4 + ease(story, 53, 55) * ease(story, 60, 55) * 5)
    // Afterlight multi-pass render: half-res Contact GI + 3D shadow-marched volumetric dust shafts + 5-mip bloom + velocity motion blur!
    post.render(dt, {
      time: t,
      wound: clamp(1 - g.hurtAge * 2.35),
      dof: m.lock * 0.42,
      focusDist: m.board > 0.3 ? 1.85 : 2.35,
      sun: field.sun,
      bounceEnabled: gi.isBounceGI(),
      speed: dt > 0 && dt < 0.25 ? speed : 0,
    })
  }

  return { draw, event, marks, scene, hero, camera, gi, post }
}
