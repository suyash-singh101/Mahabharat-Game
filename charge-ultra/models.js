// AAA Rigged Characters, Warhorses, Chariots & Weathered Weapons for Chakravyuha Ring I Ultra
// Replaces all primitive foreground limbs/horses/chariots with our Blender-rigged, Hunyuan3D-2mv sculpted
// 2K-PBR GLB assets while preserving 100% compatibility with run.mjs, moves.mjs, and props.js!

import * as T from 'three'
import { sculpt, paint, brass, bronze, gold, steel, linen, red, tau, sin, cos } from '../duel3d/mesh.js'
import { blendPose } from './moves.mjs'
import { ease, clamp } from './run.mjs'
import { loadUltraHumanoid, loadUltraWarhorse, loadUltraChariot } from './ultra-assets.js'

const V = T.Vector3,
  pi = Math.PI,
  up = new V(0, 1, 0)

function model() {
  const b = sculpt(),
    tube = b.tube
  b.tube = (joint, color, points, radius, steps, segments, ...args) =>
    tube(joint, color, points, radius, segments, steps, ...args)
  return b
}

const hide = paint(0x3a241b),
  wood = paint(0x4a2c1c),
  ebony = paint(0x1f191a)

export function colorGeometry(g) {
  const { surface: s, ao } = g.attributes
  const c = new T.Color(),
    a = new Float32Array(s.count * 3)
  for (let i = 0; i < s.count; i++) {
    c.setRGB(s.getX(i), s.getY(i), s.getZ(i), T.SRGBColorSpace)
    // Desaturate slightly & ground albedo for natural Kurukshetra daylight (NO cartoon saturation!)
    const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114
    c.r = lum * 0.28 + c.r * 0.72
    c.g = lum * 0.28 + c.g * 0.72
    c.b = lum * 0.28 + c.b * 0.72
    c.multiplyScalar(ao.getX(i)).toArray(a, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(a, 3))
  return g
}

export function finish(b, roughness = 0.62, metalness = 0.14, gi = null, opts = {}) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness,
    metalness,
    normalMap: gi?.textures?.bronze?.normal || null,
    normalScale: new T.Vector2(0.35, 0.35),
    envMapIntensity: 0.9,
  })
  gild(mat)
  if (gi) gi.injectGI(mat, opts)
  const m = b.finish(mat)
  colorGeometry(m.geometry)
  m.castShadow = m.receiveShadow = true
  return b.root
}

const iconMaps = {}
function texture(name) {
  if (!iconMaps[name]) {
    const tex = new T.TextureLoader().load('./ring/' + name + '.webp')
    tex.colorSpace = T.SRGBColorSpace
    iconMaps[name] = tex
  }
  return iconMaps[name]
}

export function gild(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.face = { value: texture('captain') }
    shader.uniforms.shield = { value: texture('arms') }
    shader.vertexShader =
      'attribute vec4 surface; varying float kind; varying vec3 rest; varying vec2 st;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         kind = surface.w; st = uv; rest = position;`,
      )
    shader.fragmentShader =
      'uniform sampler2D face,shield; varying float kind; varying vec3 rest; varying vec2 st;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           if (kind > 7.75) diffuseColor.rgb *= texture2D(shield, st).rgb;
           else if (kind > 6.5) diffuseColor.rgb *= texture2D(face, st).rgb;
           vec2 grain = floor((rest.xy + rest.z * vec2(.72, .43)) * vec2(183., 291.));
           float fleck = fract(52.982 * fract(dot(grain, vec2(.06711056, .00583715))));
           diffuseColor.rgb *= 0.84 + 0.16 * fleck;`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
           metalnessFactor = kind == 1. ? 0.72 : kind > 7.75 ? 0.32 : 0.04;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor = kind == 1. ? 0.34 + fleck * 0.18 : 0.68;`,
        )
  }
  return material
}

// ============================================================================
// 1. ARCHITECTURAL BLENDER CHARIOT + RIGGED ANATOMICAL WARHORSES
// ============================================================================
export async function cart(enemy = false, withHorses = true, gi = null) {
  const glbUrl = enemy ? './charge-ultra/models/chariot_kaurava.glb' : './charge-ultra/models/chariot_pandava.glb'
  const chariot = await loadUltraChariot(glbUrl, gi, enemy)
  const root = chariot.root

  let team = []
  if (withHorses) {
    const variant = enemy ? 'warhorse_bay' : 'warhorse_white'
    team = await Promise.all(
      [-1, 1].map(async (s) => {
        const h = await loadUltraWarhorse(
          `./charge-ultra/models/${variant}.glb`,
          `./charge-ultra/models/${variant}_orm.png`,
          `./charge-ultra/models/${variant}_bump.png`,
          gi,
          (s === 1 ? 2 : 1) + (enemy ? 5 : 0),
          enemy,
        )
        h.root.position.set(s * 0.49, 0.0, -3.38)
        root.add(h.root)
        return h
      }),
    )
  }

  return {
    root,
    team,
    update(t, distance) {
      chariot.update(t, distance)
      for (const h of team) h.update(t)
    },
  }
}

// ============================================================================
// 2. RIGGED AAA SUMITRA CHARIOTEER + PHYSICALLY CONNECTED LEATHER REINS
// ============================================================================
export async function driver(gi = null) {
  const actor = await loadUltraHumanoid(null, gi, {
    glbUrl: './charge-ultra/models/sumitra_ultra.glb',
    bodyOrmUrl: './charge-ultra/models/sumitra_body_orm.png',
    bodyBumpUrl: './charge-ultra/models/sumitra_body_bump.png',
    name: 'Sumitra_Ultra',
  })
  // Position Sumitra standing forward inside Abhimanyu's chariot facing the horses (-Z!)
  actor.root.position.set(0.05, 0.78, -0.66)
  actor.root.rotation.y = pi

  // Dynamic braided leather rein geometry (4 reins connecting Sumitra's real hands -> horses' bridles!)
  const reinMat = new T.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.72, metalness: 0.04 })
  if (gi) gi.injectGI(reinMat, { bounceBoost: 0.9 })
  const reinMeshes = Array.from({ length: 4 }, () => {
    const geo = new T.CylinderGeometry(0.0085, 0.0085, 1, 6)
    geo.translate(0, 0.5, 0)
    const m = new T.Mesh(geo, reinMat)
    m.castShadow = true
    m.frustumCulled = false
    return m
  })
  const reinGroup = new T.Group()
  for (const rm of reinMeshes) reinGroup.add(rm)

  const a = new V(), b = new V(), d = new V()

  return {
    root: actor.root,
    reinGroup,
    update(t, rear, horses = []) {
      const sway = 0.03 * sin(t * 6.0)
      actor.pose(t, {
        hip: 0.89 + 0.015 * sin(t * 13.7),
        bend: 0.14 + 0.04 * sin(t * 13.7),
        yaw: -0.45 * rear,
        look: -0.95 * rear + 0.08 * sin(t * 2.2),
        tilt: sway,
        // Both sculpted hands gripping the taut leather reins ahead of his chest!
        grip: [-0.22, 1.24 + 0.025 * cos(t * 13.7), 0.52],
        cover: [0.22, 1.24 + 0.025 * sin(t * 13.7), 0.52],
        gripPole: [-0.65, -0.5, -0.55],
        coverPole: [0.65, -0.5, -0.55],
      })

      // Physically connect Sumitra's left & right hands to both horses' bridles in world space!
      if (horses.length >= 2) {
        actor.guard.getWorldPosition(a) // Left hand
        const handL = a.clone()
        actor.weapon.getWorldPosition(a) // Right hand
        const handR = a.clone()

        const pairs = [
          [handL, horses[0].bridleL],
          [handL, horses[0].bridleR],
          [handR, horses[1].bridleL],
          [handR, horses[1].bridleR],
        ]
        for (let i = 0; i < 4; i++) {
          const [hPos, targetObj] = pairs[i]
          targetObj.getWorldPosition(b)
          d.subVectors(b, hPos)
          const len = d.length()
          if (len > 0.05) {
            reinMeshes[i].visible = true
            reinMeshes[i].position.copy(hPos)
            reinMeshes[i].scale.set(1, len, 1)
            reinMeshes[i].quaternion.setFromUnitVectors(up, d.normalize())
          }
        }
      }
    },
  }
}

// ============================================================================
// 3. RIGGED AAA SPEAR CAPTAIN (MAHARAJAH VETERAN + HAMMERED KAURAVA SUN SHIELD)
// ============================================================================
export async function rival(armed = true, gi = null) {
  const actor = await loadUltraHumanoid(null, gi, {
    glbUrl: './charge-ultra/models/captain_ultra.glb',
    bodyOrmUrl: './charge-ultra/models/captain_body_orm.png',
    bodyBumpUrl: './charge-ultra/models/captain_body_bump.png',
    headOrmUrl: './charge-ultra/models/captain_head_orm.png',
    headBumpUrl: './charge-ultra/models/captain_head_bump.png',
    name: armed ? 'AlliedWarrior_Ultra' : 'SpearCaptain_Ultra',
  })
  return actor
}

// ============================================================================
// 4. COMPOSITE RECURVE WAR BOW & FORGED STEEL WAR ARROW (WEATHERED PBR!)
// ============================================================================
function bowModel(gi) {
  const b = model(),
    o = b.bone('recurve'),
    { tube, band, ell } = b
  for (const s of [-1, 1]) {
    const path = [
      [0, 0, 0],
      [0, 0.197, 0.014],
      [0, 0.367, -0.006],
      [0, 0.592, -0.118],
      [0, 0.812, -0.197],
      [0, 0.886, -0.164],
    ]
    const limb = path.map(([x, y, z]) => [x, s * y, z])
    tube(o, wood, limb, 0.028, 32, 12, (u) => 1.04 - u * 0.68)
    for (const d of [-1, 1])
      tube(o, bronze, limb.map(([x, y, z], i) => [x + d * (0.022 - 0.003 * i), y, z - 0.005]), 0.005, 28, 6)
    for (let j = 0; j < 8; j++)
      band(o, j % 3 ? bronze : brass, (0.128 + j * 0.016) * s, 0.032, 0.035, 0.014, 0.005, 0, 0.012, 14)
    for (let j = 0; j < 5; j++) ell(o, bronze, 0, s * (0.76 + j * 0.016), -0.19, 0.021, 0.013, 0.020)
    ell(o, brass, 0, 0.886 * s, -0.164, 0.016, 0.030, 0.016)
  }
  for (let j = -7; j < 8; j++) band(o, j % 2 ? hide : bronze, j * 0.014, 0.029, 0.031, 0.014, 0.003)
  return finish(b, 0.44, 0.38, gi, { bounceBoost: 1.0, rimSpec: 0.25 })
}

export function arrowModel(gi = null) {
  const b = model(),
    o = b.bone('arrow')
  b.lathe(o, wood, [[0, 0.006], [0.892, 0.007]], 8)
  b.lathe(o, steel, [[0.842, 0.011], [0.866, 0.026], [0.962, 0.001]], 6)
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3
    b.grid(o, linen, 1, 1, (u, v) => [u * 0.022 * sin(a), 0.023 + 0.135 * v - 0.02 * u, u * 0.022 * cos(a)])
  }
  return finish(b, 0.48, 0.32, gi, { bounceBoost: 1.0 })
}

// ============================================================================
// 5. ABHIMANYU ULTRA — REAL SCULPTED ARMS/HANDS + NATURAL DRAPED SAFFRON CLOTH!
// ============================================================================
function buildNaturalUttariya(scene, hero, gi) {
  // Grounded, gravity-draped handwoven cotton/silk saffron uttariya (NOT a glowing horizontal surfboard!)
  const cloth = new T.PlaneGeometry(1, 1, 24, 10)
  const mat = new T.MeshPhysicalMaterial({
    side: T.DoubleSide,
    map: gi?.textures?.cloth?.albedo || null,
    normalMap: gi?.textures?.cloth?.normal || null,
    normalScale: new T.Vector2(1.15, 1.15),
    roughnessMap: gi?.textures?.cloth?.orm || null,
    aoMap: gi?.textures?.cloth?.orm || null,
    aoMapIntensity: 0.85,
    color: new T.Color(0xd8621c), // Rich fiery saffron-orange handloom silk glowing in sunset backlighting!
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.55,
    sheenRoughness: 0.58,
    sheenColor: new T.Color(0xffb454),
  })
  if (gi) gi.injectGI(mat, { sss: 0.88, sssColor: [1.0, 0.44, 0.10], bounceBoost: 1.25, rimSpec: 0.42 })
  const mantle = new T.Mesh(cloth, mat)
  mantle.castShadow = true
  mantle.receiveShadow = true
  mantle.frustumCulled = false
  scene.add(mantle)

  const anchor = hero.bones['Clavicle.R'] || hero.bones['Chest'] || hero.root
  const pos = cloth.attributes.position
  const a = new V(), q = new T.Quaternion(), backDir = new V(), rightDir = new V()

  return (t) => {
    anchor.getWorldPosition(a)
    hero.root.getWorldQuaternion(q)
    // Softly drape downward along Abhimanyu's back & shoulder (weighted woven cloth under gravity — zero stiff diagonal bar!)
    backDir.set(-0.04, -0.86, -0.50).applyQuaternion(q).normalize()
    rightDir.set(1, 0, 0).applyQuaternion(q).normalize()
    for (let j = 0; j <= 10; j++) {
      for (let i = 0; i <= 24; i++) {
        const v = j / 10, u = i / 24
        const flutter = (0.028 * sin(12 * u - 8.2 * t + 3.2 * v) + 0.014 * cos(8 * u - 5.6 * t)) * (u * u)
        const sag = -0.26 * u * u
        const foldArch = Math.sin(v * Math.PI) * (0.04 + 0.025 * u)
        const spread = (v - 0.5) * (0.32 + 0.10 * u)
        const px = a.x + backDir.x * (0.03 + 0.48 * u) + rightDir.x * (spread + flutter)
        const py = a.y + 0.02 + backDir.y * (0.03 + 0.48 * u) + sag + foldArch + flutter * 0.4
        const pz = a.z + backDir.z * (0.03 + 0.48 * u) + rightDir.z * (spread + flutter)
        pos.setXYZ(i + j * 25, px, py, pz)
      }
    }
    pos.needsUpdate = true
    cloth.computeVertexNormals()
  }
}

export async function archer(scene, gi = null) {
  const holder = new T.Group()
  scene.add(holder)
  const hero = await loadUltraHumanoid(holder, gi, {
    glbUrl: './charge-ultra/models/abhimanyu_ultra.glb',
    bodyOrmUrl: './charge-ultra/models/abhimanyu_body_orm.png',
    bodyBumpUrl: './charge-ultra/models/abhimanyu_body_bump.png',
    headOrmUrl: './charge-ultra/models/abhimanyu_head_orm.png',
    headBumpUrl: './charge-ultra/models/abhimanyu_head_bump.png',
    name: 'Abhimanyu_Ultra',
  })
  // Hide melee sword & shield in chariot archery mode (keep quiver & feathered arrows visible!)
  hero.model.traverse((o) => {
    if (o.name === 'Abhimanyu_Talwar' || o.name === 'Abhimanyu_LotusShield') o.visible = false
  })

  const updateCloth = buildNaturalUttariya(scene, hero, gi)
  const bow = bowModel(gi),
    arrow = arrowModel(gi)
  const cord = new T.Line(
    new T.BufferGeometry().setFromPoints([new V(), new V(), new V()]),
    new T.LineBasicMaterial({ color: 0xcbbba0 }),
  )
  scene.add(arrow, cord, bow)

  let yaw = 0
  const left = new V(), right = new V(), tip = new V(), direction = new V(), nock = new V(), release = new V()

  return {
    hero,
    bow,
    arrow,
    release,
    update(g, dt, point, y, turn, m) {
      const t = g.world,
        age = g.shotAge,
        heavy = g.wind === 'heavy' || g.wind === 'burst'
      const dodge = Math.sin(pi * clamp(g.dodgeAge / 0.66)),
        block = Math.sin(pi * clamp(g.blockAge / 0.52))
      const hurt = Math.sin(pi * clamp(g.hurtAge / 0.55)),
        force = heavy ? ease(g.draw, 0, 0.45) : 0
      const pull = 1 - ease(age, 0.017, 0.13) + ease(age, 0.25, 0.495),
        reach = ease(age, 0.008, 0.128) * (1 - ease(age, 0.139, 0.28))
      const kick = Math.exp(-age * 9) * (g.fireType === 'quick' ? 0.58 : 1)
      const x = -0.38 - 0.155 * dodge + turn * 0.88
      const desired = Math.atan2(point.x - x, -point.z)
      const oriented = desired + Math.atan2(sin(m.angle - desired), cos(m.angle - desired)) * m.lock
      const angle = oriented + Math.round((turn * pi - oriented) / tau) * tau
      yaw += Math.atan2(sin(angle - yaw), cos(angle - yaw)) * (1 - Math.exp(-dt * 16))
      hero.root.position.set(x + m.hx * m.lock, y, 0.071 + m.hz * m.lock)
      hero.root.rotation.y = pi - yaw

      const height = -dodge * 0.455 - 0.13 * hurt + 0.024 * sin(t * 13.7)
      const slope = clamp((point.y - y - 1.51 - height) / Math.max(1, Math.hypot(point.x - x, point.z)), -0.45, 0.5)
      const yHand = 1.50 + height + 0.017 * cos(t * 3) - 0.16 * (1 - pull)
      const stance = {
        hip: 0.902 + height * 0.7,
        hipYaw: -0.236 - 0.055 * pull + 0.11 * block,
        chestYaw: -0.274 - 0.211 * pull - 0.104 * force + 0.362 * block - 0.155 * reach,
        bend: 0.103 + dodge * 0.5 - 0.33 * hurt - 0.122 * kick + 0.045 * cos(t * 6),
        tilt: 0.265 * dodge - 0.19 * hurt - 0.105 * block,
        shift: 0.038 * sin(t * 4.8),
        forward: 0.047 * pull,
        look: -0.098,
        grip: [
          -0.138 - 0.174 * reach - 0.096 * block,
          yHand + 0.139 * reach - 0.16 * block,
          0.106 + 0.368 * (1 - pull) - 0.597 * reach - 0.073 * kick - 0.062 * force,
        ],
        gripPole: [-0.84, -0.052 - 0.36 * (1 - pull), -0.97],
        cover: [
          -0.109 + 0.12 * block,
          yHand + 0.68 * slope - 0.122 * block + 0.019 * kick,
          0.80 - 0.18 * (1 - pull) - 0.295 * block,
        ],
        coverPole: [0.85, -0.8, -0.32],
        blink: Math.max(hurt, kick, dodge),
        grit: 0.21 + force * 0.68,
        brow: 0.61,
      }
      blendPose(stance, m.hero, m.lock)
      hero.pose(t, stance)
      updateCloth(t)

      hero.guard.getWorldPosition(left)
      hero.weapon.getWorldPosition(right)
      left.add(new V(-0.015, 0.012, 0.022).applyQuaternion(hero.root.quaternion))
      bow.position.copy(left)
      bow.rotation.set(-slope, pi - yaw, -0.132 - 0.98 * block - 0.3 * dodge, 'YXZ')
      const stow = ease(m.lock, 0, 0.85)
      bow.position.lerp(new V(-0.63, 1.23, 0.46), stow)
      bow.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(0.15, -0.62, 1.44)), stow)
      bow.visible = cord.visible = stow < 0.995
      bow.updateMatrixWorld(true)

      nock.copy(left).add(new V(0, 0, -0.205).applyQuaternion(bow.quaternion))
      nock.lerp(right, (1 - stow) * (age < 0.2 ? 1 - ease(age, 0, 0.04) : ease(age, 0.205, 0.293)))
      nock.lerp(new V(0, 0, -0.205).applyMatrix4(bow.matrixWorld), stow)
      const line = cord.geometry.attributes.position
      for (let i = 0; i < 3; i++) {
        if (i === 1) tip.copy(nock)
        else tip.set(0, 0.886 * (1 - i), -0.164).applyMatrix4(bow.matrixWorld)
        line.setXYZ(i, tip.x, tip.y, tip.z)
      }
      line.needsUpdate = true
      cord.frustumCulled = false
      arrow.visible = age > 0.225 && block < 0.35 && stow < 0.24
      arrow.position.copy(nock)
      direction.subVectors(left, nock).add(new V(0, 0.037, 0)).normalize()
      arrow.quaternion.setFromUnitVectors(up, direction)
      release.copy(left).addScaledVector(direction, 0.24)
    },
  }
}

export function bowman(gi = null) {
  const b = model(),
    o = b.bone('archer'),
    { tube, lathe, ell } = b,
    arm = b.bone('draw', o)
  lathe(o, paint(0x5b2420), [[0.46, 0.25], [1.02, 0.196], [1.41, 0.244], [1.5, 0.103]], 12)
  lathe(o, bronze, [[0.9, 0.208], [1.03, 0.226], [1.29, 0.257], [1.442, 0.274], [1.461, 0.124]], 14)
  for (let i = 0; i < 6; i++)
    b.band(o, i % 2 ? brass : hide, 1 + i * 0.079, 0.23 + i * 0.01, 0.232 + i * 0.01, 0.039, 0.006, 0, 0, 12)
  for (const s of [-1, 1]) {
    lathe(o, ebony, [[0, 0.09, 0.13, s * 0.18], [0.15, 0.068, 0.078, s * 0.18], [0.419, 0.092, 0.091, s * 0.127], [0.72, 0.112, 0.11, s * 0.096]], 9)
    ell(o, bronze, s * 0.217, 1.404, 0, 0.126, 0.081, 0.169, 0, 10)
  }
  ell(o, hide, 0, 1.562, 0, 0.133, 0.163, 0.135)
  lathe(o, bronze, [[1.587, 0.152], [1.73, 0.123], [1.806, 0.05], [1.84, 0.01]], 16)
  tube(o, paint(0x631e1b), [[0, 1.81, 0], [-0.02, 1.96, -0.14], [0.014, 1.895, -0.381]], 0.054, 8, 6)
  tube(o, hide, [[0.228, 1.387, 0], [0.24, 1.37, 0.34], [0.15, 1.458, 0.71]], 0.061, 7, 7)
  tube(arm, hide, [[-0.204, 1.39, 0], [-0.478, 1.44, -0.12], [-0.094, 1.483, 0.14]], 0.059, 7, 7)
  tube(o, wood, [[0.15, 0.742, 0.398], [0.18, 1.061, 0.631], [0.15, 1.45, 0.71], [0.114, 1.86, 0.631], [0.11, 2.17, 0.36]], 0.023, 14, 6)
  tube(o, linen, [[0.15, 0.742, 0.398], [-0.094, 1.483, 0.14], [0.11, 2.17, 0.36]], 0.007, 5, 4)
  tube(o, steel, [[-0.094, 1.483, 0.14], [0.206, 1.45, 0.934]], 0.012, 3, 5)
  lathe(o, wood, [[0, 0.033, 0.033, 0.534], [3.058, 0.023, 0.023, 0.534]], 8)
  ell(o, bronze, 0.534, 3.032, 0, 0.084, 0.113, 0.084)
  b.grid(o, paint(0x73201c), 10, 4, (u, v) => [0.53 + u * 1.42 - 0.31 * u * sin(v * pi), 2.99 - v * 0.638 - 0.172 * u, 0.106 * sin(u * 8)])
  return { root: finish(b, 0.65, 0.22, gi), arm }
}
