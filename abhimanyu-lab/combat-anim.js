import * as T from 'three'
import { PI, sin, cos, smooth, lerp, max, min, V, sat } from '../duel3d/mesh.js'
import { createCelGouacheMaterial } from './stylized-shader.js'

// Martial-arts asymmetric easing: slow crisp windup, explosive snap, firm hold, smooth recovery
export const easeOutExpo = (x) => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - Math.pow(2, -10 * x))
export const easeInQuad = (x) => sat(x) * sat(x)
export const easeOutBack = (x) => {
  const t = sat(x) - 1
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * t * t * t + c1 * t * t
}
export const easeInOutCubic = (x) => {
  const t = sat(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * Computes martial-arts hitstop-remapped animation time so contacts at 6.46s (parry)
 * and 8.29s (counter) visibly freeze for 3-4 frames with crisp micro-vibration,
 * while preserving exact 10-second total timeline alignment!
 */
export function martialTime(t) {
  let out = t
  // Brief 55ms parry freeze at 6.46s, smoothly caught up over next 0.16s
  if (t > 6.458 && t < 6.515) {
    out = 6.458 + (t - 6.458) * 0.08
  } else if (t >= 6.515 && t < 6.68) {
    const u = (t - 6.515) / 0.165
    out = lerp(6.4625, 6.68, smooth(u, 0, 1))
  }
  // Heavier 70ms counter-strike hitstop at 8.29s, caught up over next 0.18s
  if (t > 8.288 && t < 8.36) {
    out = 8.288 + (t - 8.288) * 0.05
  } else if (t >= 8.36 && t < 8.54) {
    const u = (t - 8.36) / 0.18
    out = lerp(8.2916, 8.54, smooth(u, 0, 1))
  }
  return out
}

export const rise = (v, a, b) => smooth(v, a, b)
export const pulse = (v, a, b, c, d) => rise(v, a, b) * (1 - rise(v, c, d))
export const snapPulse = (v, a, b, c, d) => {
  const up = easeOutExpo(sat((v - a) / max(0.0001, b - a)))
  const dn = 1 - easeInOutCubic(sat((v - c) / max(0.0001, d - c)))
  return up * dn
}
const mixArr = (a, b, u) => a.map((x, i) => lerp(x, b[i], u))

/**
 * Upgraded martial-arts action solver for Abhimanyu:
 * - Real anticipation -> explosive snap -> recoil/settle timing
 * - Grounded foot-to-hip-to-torso-to-shoulder-to-wrist kinetic chain
 * - Dynamic sword angle wrist flick during parry & counter riposte
 * - Facial expression outputs (blink, brow, grit) for rigged/morph/procedural heads
 */
export function solveAbhimanyuCombat(H, rawT, A) {
  const t = A.disableHitstop ? rawT : martialTime(rawT)
  const { dodge = 0, guard = 0, attack = -1, hurt = 0, feet, sole, move = 0, phase = 0, ready = 1 } = A

  // Sharper martial-arts attack envelope: deep coiled anticipation -> explosive slash -> heavy settle
  const coil = pulse(attack, 0.0, 0.28, 0.31, 0.43) // coiling right arm & shoulder back
  const slashU = sat((attack - 0.31) / 0.24) // explosive 0.31 -> 0.55 sweep!
  const slashArc = easeOutExpo(slashU)
  const strikeActive = pulse(attack, 0.30, 0.42, 0.58, 0.88)
  const follow = pulse(attack, 0.48, 0.62, 0.72, 1.0)

  // Parry snap: quick raise into steel-on-steel brace, then strong counter-coil
  const parrySnap = easeOutBack(sat(guard * 1.15)) * sat(guard * 2.2)

  // Dodge: low coiled lateral duck with strong shoulder lead
  const dodgeDip = Math.pow(sat(dodge), 0.72)

  // Breathing & combat readiness micro-motion
  const breath = sin(t * 2.75)
  const alertness = ready

  // Torso kinetic chain: twist leads the arm, shoulders elevate on high coil
  const hipDrop =
    0.935 -
    0.055 * alertness -
    0.265 * dodgeDip -
    0.075 * guard -
    0.135 * strikeActive -
    0.06 * hurt +
    move * 0.032 * cos(phase * 2)

  // Pelvis leads the slash by ~0.06s; chest coils deeper then snaps past pelvis
  const hipYaw = -0.26 - 0.34 * coil + 0.72 * slashArc * strikeActive - 0.16 * guard + 0.18 * dodgeDip
  const chestYaw = -0.14 - 0.42 * coil + 0.78 * slashArc * strikeActive - 0.14 * guard - 0.12 * dodgeDip
  const chestBend = 0.06 + 0.32 * dodgeDip + 0.26 * strikeActive - 0.08 * coil + 0.14 * guard - 0.32 * hurt
  const chestTilt = -0.05 + 0.36 * dodgeDip - 0.16 * coil + 0.22 * strikeActive - 0.18 * hurt
  const clavicleLift = 0.045 * coil + 0.025 * guard - 0.015 * follow

  // Sword hand (right hand) target & talwar blade direction
  let grip = [
    -0.385 + 0.022 * breath,
    1.01 + 0.024 * breath + 0.03 * move * sin(phase),
    0.25 + 0.14 * alertness,
  ]
  let tip = [-0.24, 0.54 + 0.16 * alertness, 0.80]

  // Dodge: tuck blade low and tight ready to counter
  grip = mixArr(grip, [-0.46, 0.82, 0.22], dodgeDip)
  tip = mixArr(tip, [-0.45, 0.32, 0.82], dodgeDip)

  // Parry: crisp diagonal upward ward across centerline catching the spearhead
  grip = mixArr(grip, [-0.078, 1.24, 0.545], parrySnap)
  tip = mixArr(tip, [0.58, 0.79, 0.18], parrySnap)

  // Counter-slash anticipation coil (draw talwar high over right shoulder, tip back)
  grip = mixArr(grip, [-0.56, 1.79, -0.08], coil)
  tip = mixArr(tip, [-0.58, 0.78, -0.62], coil)

  // Explosive diagonal downward-across slash sweep with wrist snap
  const sweepGrip = [
    -0.52 + 1.04 * slashArc,
    1.58 - 0.74 * slashArc + 0.12 * sin(PI * slashArc),
    0.18 + 0.68 * sin(PI * slashArc),
  ]
  const sweepTip = [
    -cos(PI * (0.08 + 0.92 * slashArc)),
    0.46 - slashArc * 1.18,
    sin(PI * (0.08 + 0.92 * slashArc)) + 0.22 * slashArc,
  ]
  grip = mixArr(grip, sweepGrip, max(strikeActive, follow))
  tip = mixArr(tip, sweepTip, max(strikeActive, follow))

  // Shield hand (left hand): guards ribs in stance, flares back for counterbalance during slash!
  let cover = mixArr([0.33, 1.12, 0.36], [0.28, 1.28, 0.52], alertness)
  cover = mixArr(cover, [0.22, 0.92, 0.42], dodgeDip)
  cover = mixArr(cover, [0.43, 1.14, 0.36], guard)
  cover = mixArr(cover, [0.36, 1.26, 0.44], coil)
  cover = mixArr(cover, [0.58, 1.16, -0.22], max(strikeActive * 0.85, follow))
  const normal = mixArr(
    mixArr([0.58, 0.06, 1.0], [0.25, 0.12, 1.0], coil),
    [1.0, 0.04, 0.22],
    max(strikeActive, follow),
  )

  // Natural blink every ~3.4s plus intense battle brow furrow on parry/slash/dodge
  const blinkCycle = (t + 0.8) % 3.4
  const blink = blinkCycle < 0.13 ? sin((blinkCycle / 0.13) * PI) : 0
  const brow = sat(0.28 + 0.72 * max(guard, strikeActive, dodgeDip, coil))
  const grit = sat(0.12 + 0.88 * max(guard * 0.85, strikeActive, hurt))

  // Micro-impact recoil vibration during hitstop frames
  const parryJolt = rawT > 6.458 && rawT < 6.53 ? sin(rawT * 240) * 0.014 : 0
  const strikeJolt = rawT > 8.288 && rawT < 8.37 ? sin(rawT * 210) * 0.018 : 0

  H.pose(t, {
    hip: hipDrop,
    yaw: hipYaw + chestYaw,
    hipYaw,
    chestYaw,
    tilt: chestTilt,
    bend: chestBend,
    clavicleLift,
    forward: 0.06 * guard + 0.095 * strikeActive - 0.04 * coil,
    look: breath * 0.025 - 0.11 * dodgeDip + 0.08 * coil,
    grip: [grip[0] + parryJolt, grip[1] + strikeJolt, grip[2]],
    facing: tip,
    cover,
    normal,
    swing: -0.68 - 0.92 * slashArc,
    feet,
    sole,
    hit: hurt,
    blink,
    brow,
    grit,
    slashIntensity: slashU > 0.04 && slashU < 0.92 ? sin(slashU * PI) : 0,
  })
}

/**
 * Dynamic painterly curved sword smear trail during fast slashes (like animated epic smear frames!)
 */
export function createBladeSmear(scene) {
  const segs = 18
  const geo = new T.BufferGeometry()
  const positions = new Float32Array((segs + 1) * 2 * 3)
  const uvs = new Float32Array((segs + 1) * 2 * 2)
  const indices = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    uvs[i * 4 + 0] = u
    uvs[i * 4 + 1] = 0
    uvs[i * 4 + 2] = u
    uvs[i * 4 + 3] = 1
    if (i < segs) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2))
  geo.setIndex(indices)

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uAlpha: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uAlpha;
      void main() {
        // Tapered painterly steel-and-amber arc smear
        float trailFade = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.65) * smoothstep(0.0, 0.14, vUv.x);
        float bladeEdge = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        float hotEdge = smoothstep(0.68, 0.96, vUv.y);
        vec3 steelGlow = mix(vec3(0.95, 0.56, 0.22), vec3(1.0, 0.96, 0.88), hotEdge);
        float a = trailFade * bladeEdge * uAlpha * 0.72;
        if (a < 0.01) discard;
        gl_FragColor = vec4(steelGlow, a);
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)

  const history = Array.from({ length: segs + 1 }, () => ({ base: new V(), tip: new V() }))
  const tmpBase = new V()
  const tmpTip = new V()
  let lastT = -10

  return {
    mesh,
    update(t, weaponObj, activeIntensity = 0) {
      if (!weaponObj) {
        mesh.visible = false
        return
      }
      tmpBase.set(0, 0.26, 0).applyMatrix4(weaponObj.matrixWorld)
      tmpTip.set(0, 1.02, 0).applyMatrix4(weaponObj.matrixWorld)

      if (t < lastT || Math.abs(t - lastT) > 0.15) {
        for (let i = 0; i <= segs; i++) {
          history[i].base.copy(tmpBase)
          history[i].tip.copy(tmpTip)
        }
      } else {
        for (let i = segs; i > 0; i--) {
          history[i].base.copy(history[i - 1].base)
          history[i].tip.copy(history[i - 1].tip)
        }
        history[0].base.copy(tmpBase)
        history[0].tip.copy(tmpTip)
      }
      lastT = t

      mat.uniforms.uAlpha.value = activeIntensity
      mesh.visible = activeIntensity > 0.02
      if (!mesh.visible) return

      const pos = geo.attributes.position
      for (let i = 0; i <= segs; i++) {
        pos.setXYZ(i * 2, history[i].base.x, history[i].base.y, history[i].base.z)
        pos.setXYZ(i * 2 + 1, history[i].tip.x, history[i].tip.y, history[i].tip.z)
      }
      pos.needsUpdate = true
    },
  }
}

/**
 * Upgraded Verlet saffron scarf with torso/quiver sphere collision and character velocity whip,
 * shaded with our cel-gouache shader so it integrates seamlessly with all contenders!
 */
export function createUpgradedScarf(scene, U, options = {}) {
  const cols = 32
  const rows = 8
  const h = 1 / 120
  const link = 0.044
  const geo = new T.PlaneGeometry(1, 1, cols, rows)
  const p = geo.attributes.position
  const values = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols
      const v = j / rows
      // Rich saffron-orange with warm burnt-ochre fold edge & darker border seam
      const edge = v < 0.12 || v > 0.88 ? 0.82 : 1.0
      values.push(0.95 * edge, (0.36 + 0.12 * v + 0.03 * cos(u * 9 + v * 6)) * edge, 0.06 * edge, 3)
    }
  }
  geo.setAttribute('surface', new T.Float32BufferAttribute(values, 4))
  const mat = createCelGouacheMaterial(U, { useVertexSurface: true, skinned: false, materialKind: 3 })
  const cloth = new T.Mesh(geo, mat)
  cloth.layers.enable(1)
  cloth.frustumCulled = false
  scene.add(cloth)

  const line = Array.from({ length: cols + 1 }, () => new V())
  const old = line.map((v) => v.clone())
  const start = new V()
  const delta = new V()
  const pin = new V()
  const side = new V()
  const prevPin = new V()
  const torsoCol = new V()
  const backDir = new V()
  let time = -2
  let remainder = 0

  function solve(t, pinVel) {
    line[0].copy(pin)
    for (let i = 1; i <= cols; i++) {
      const x = line[i]
      const u = i / cols
      delta.subVectors(x, old[i]).multiplyScalar(0.962)
      old[i].copy(x)
      // Dynamic Kurukshetra cross-wind + inertia whip from character movement
      const gust = 4.2 + sin(t * 3.8 - u * 7.5) * 1.9 + cos(t * 2.1 - u * 4.0) * 1.1
      x.add(delta)
      x.x += h * h * (gust * 2.2 + 1.8 * cos(t * 5.6 - i * 0.22) - pinVel.x * 2.4)
      x.z += h * h * (backDir.z * 6.8 - 2.6 + sin(t * 3.2 - u * 10) * 3.2 - pinVel.z * 2.4)
      x.y += h * h * (-2.6 + 8.5 * sin(t * 4.8 - u * 7.5) - 2.4 * u)

      // Keep scarf clear of torso/quiver capsule so it never clips into back!
      const toNode = delta.subVectors(x, torsoCol)
      const dist = toNode.length()
      const minR = 0.27
      if (dist < minR && dist > 0.0001) {
        x.copy(torsoCol).addScaledVector(toNode, minR / dist)
      }
      if (x.y < 0.14) x.y = 0.14
    }
    for (let j = 0; j < 14; j++) {
      for (let i = 1; i <= cols; i++) {
        delta.subVectors(line[i], line[i - 1])
        const len = Math.max(0.0001, delta.length())
        delta.multiplyScalar((1 - link / len) * (i === 1 ? 1 : 0.5))
        line[i].sub(delta)
        if (i > 1) line[i - 1].add(delta)
      }
    }
  }

  const pinVel = new V()
  const localAnchor = options.anchor || new V(0.155, 0.43, -0.115)
  const localTorso = options.torsoOffset || new V(0, 0.24, -0.02)

  return {
    mesh: cloth,
    update(t, hero) {
      if (!hero?.chest) return
      const anchorObj = hero.scarfAnchor || hero.chest
      if (hero.scarfAnchor) {
        anchorObj.getWorldPosition(start)
      } else {
        start.copy(localAnchor).applyMatrix4(hero.chest.matrixWorld)
      }
      torsoCol.copy(localTorso).applyMatrix4(hero.chest.matrixWorld)
      backDir.set(0, 0, -1).transformDirection(hero.chest.matrixWorld)

      if (time < 0 || t < time || Math.abs(t - time) > 0.22) {
        pin.copy(start)
        for (let i = 0; i <= cols; i++) {
          line[i].copy(pin).add(new V(i * 0.020, -0.02 * sin(0.24 * i) - i * 0.008, -i * 0.036))
          old[i].copy(line[i])
        }
        pinVel.set(0, 0, 0)
        for (let i = 0; i < 75; i++) solve(t - (75 - i) * h, pinVel)
        time = t
        remainder = 0
      }

      prevPin.copy(pin)
      const span = Math.max(0.0001, t - time + remainder)
      pinVel.subVectors(start, prevPin).divideScalar(Math.max(0.008, t - time))
      pinVel.clampLength(0, 5.5)

      for (remainder = span; remainder >= h; remainder -= h) {
        pin.lerpVectors(prevPin, start, 1 - (remainder - h) / span)
        solve(t - remainder + h, pinVel)
      }
      time = t
      line[0].copy(start)

      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        const twist = 0.44 * sin(7.5 * u - 4.2 * t)
        const tangent = delta
          .subVectors(line[Math.min(cols, i + 1)], line[Math.max(0, i - 1)])
          .normalize()
        side
          .set(0.28, 1, 0.18)
          .addScaledVector(tangent, -side.dot(tangent))
          .normalize()
          .applyAxisAngle(tangent, twist)
        for (let j = 0; j <= rows; j++) {
          const v = j / rows - 0.5
          const w = 0.148 * (0.48 + 0.52 * smooth(u, 0, 0.16)) * (1.0 - 0.12 * smooth(u, 0.85, 1.0))
          const x = line[i]
            .clone()
            .addScaledVector(side, v * w)
            .addScaledVector(tangent, smooth(u, 0.84, 1) * (0.055 * sin(v * 7) + 0.025 * cos(v * 13)))
          x.y += 0.024 * sin(9.5 * u - t * 5.2 + v * 1.4)
          x.z += 0.015 * cos(v * 9 + u * 7.5 - t * 4.4)
          p.setXYZ(j * (cols + 1) + i, x.x, x.y, x.z)
        }
      }
      p.needsUpdate = true
      geo.computeVertexNormals()
    },
  }
}
