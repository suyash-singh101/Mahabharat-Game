// AAA Rigged GLB Asset Loaders & IK Drivers for Chakravyuha Ultra:
//   - loadUltraHumanoid(): Loads Blender-rigged Abhimanyu, Spear Captain, or Sumitra GLB
//       with full 2-bone analytical arm/leg IK, skin pores/SSS, weathered bronze/iron PBR,
//       and ZERO primitive limb replacements!
//   - loadUltraWarhorse(): Loads Blender-rigged Marwari Warhorse (white Pandava / bay Kaurava)
//       with 12-bone anatomical gallop animation + windswept layered mane/tail cards!
//   - loadUltraChariot(): Loads Blender-built timber & carved bronze War Chariot with spinning wheels!

import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadGpuTexture } from '../gow-pipeline-dusk/akasha/ktx2.mjs'

const gltfLoader = new GLTFLoader()
const texLoader = new T.TextureLoader()

const V = T.Vector3
const _v0 = new V()
const _v1 = new V()
const _v2 = new V()
const _axis = new V()
const _hinge = new V()
const _curDir = new V()
const _desDir = new V()
const _qWorld = new T.Quaternion()
const _qParent = new T.Quaternion()
const _qDelta = new T.Quaternion()
const _qTarget = new T.Quaternion()
const _rootQ = new T.Quaternion()
const _eul = new T.Euler()
const _up = new V(0, 1, 0)
const _front = new V(0, 0, 1)

// Procedural high-frequency skin-pore & fine fabric micro-normal textures (keeps close-ups at 35s/51s razor-tactile!)
function createSkinPoreNormal() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const h = new Float32Array(size * size)
  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  const vn = (x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p
    const a = hash(x0, y0), b = hash(x1, y0), cc = hash(x0, y1), d = hash(x1, y1)
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size
      // Fine dermal pores + subtle micro-wrinkle cross-grain
      const pores = vn(u * 64, v * 64, 64) * 0.55 + vn(u * 32, v * 32, 32) * 0.30 + vn(u * 16, v * 16, 16) * 0.15
      h[y * size + x] = pores
    }
  }
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size, yp = (y + 1) % size
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size
      const dx = (h[y * size + xp] - h[y * size + xm]) * 1.15
      const dy = (h[yp * size + x] - h[ym * size + x]) * 1.15
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y * size + x) * 4
      img.data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(8, 8)
  t.anisotropy = 8
  return t
}

let _poreNorm = null
export function getPoreNormal() {
  return (_poreNorm ??= createSkinPoreNormal())
}

export function loadLinearTex(url) {
  if (!url) return Promise.resolve(null)
  return loadGpuTexture(url, (t) => {
    t.flipY = false
    t.colorSpace = T.NoColorSpace
    t.anisotropy = 8
  }).catch(() => null)
}

export async function loadUltraHumanoid(scene, gi, cfg) {
  const { glbUrl, bodyOrmUrl, bodyBumpUrl, headOrmUrl, headBumpUrl, name = 'Warrior' } = cfg
  const { loader = gltfLoader, linear = loadLinearTex } = cfg
  const [gltf, bodyOrm, bodyBump, headOrm, headBump] = await Promise.all([
    loader.loadAsync(glbUrl),
    linear(bodyOrmUrl),
    linear(bodyBumpUrl),
    linear(headOrmUrl),
    linear(headBumpUrl),
  ])

  const root = new T.Group()
  root.name = name
  const model = gltf.scene
  root.add(model)
  if (scene) scene.add(root)

  const morphMeshes = []
  let shieldObj = null

  model.traverse((obj) => {
    if (!obj.isMesh) return
    obj.frustumCulled = false
    obj.castShadow = true
    obj.receiveShadow = true
    if (obj.morphTargetInfluences && obj.morphTargetDictionary) morphMeshes.push(obj)

    const lname = (obj.name || '').toLowerCase()
    const isShield = lname.includes('shield')
    if (isShield) {
      shieldObj = obj
      // Translate geometry strictly OUTWARD (-Z in KauravaSunShieldMesh local space) so Captain's hand & bracer sit cleanly behind the shield!
      if (obj.geometry && !obj.geometry.userData._shieldOffsetApplied) {
        obj.geometry.translate(0, 0, -0.138)
        obj.geometry.userData._shieldOffsetApplied = true
      }
    }
    const isHairCards = lname.includes('haircard')
    if (isHairCards) {
      // Hide glTF bone-offset hair strips; Abhimanyu's 25K sculpted curls carry full silhouette!
      obj.visible = false
    }
    const isHead = lname.includes('head') && !isHairCards
    const isBody = lname.includes('body') || (obj.isSkinnedMesh && !isHead && !isShield && !isHairCards)

    const upgradeMat = (src) => {
      if (isShield) {
        // Keep our crisp Blender-packed Kaurava Sun Shield PBR, enrich with GI + subtle grime wear!
        const m = new T.MeshPhysicalMaterial({
          map: src?.map || gi?.textures?.shield?.albedo || null,
          normalMap: src?.normalMap || gi?.textures?.shield?.normal || null,
          normalScale: new T.Vector2(1.35, 1.35),
          roughnessMap: src?.roughnessMap || gi?.textures?.shield?.orm || null,
          metalnessMap: src?.metalnessMap || gi?.textures?.shield?.orm || null,
          aoMap: gi?.textures?.shield?.orm || null,
          aoMapIntensity: 0.85,
          roughness: 1.0,
          metalness: 1.0,
          envMapIntensity: 1.05,
          side: T.DoubleSide,
        })
        if (m.map) { m.map.colorSpace = T.SRGBColorSpace; m.map.anisotropy = 16 }
        if (gi) gi.injectGI(m, { bounceBoost: 1.1, rimSpec: 0.28 })
        return m
      }

      if (isHairCards) {
        const m = new T.MeshPhysicalMaterial({
          color: new T.Color(0x14100d),
          roughness: 0.76,
          metalness: 0.0,
          sheen: 0.35,
          sheenRoughness: 0.65,
          sheenColor: new T.Color(0x3a2d24),
          side: T.DoubleSide,
        })
        if (gi) gi.injectGI(m, { sss: 0.35, sssColor: [0.6, 0.35, 0.2], bounceBoost: 0.9, rimSpec: 0.32 })
        return m
      }

      if (isBody || isHead) {
        const map = src?.map || null
        if (map) {
          map.colorSpace = T.SRGBColorSpace
          map.anisotropy = 16
        }
        const orm = isHead ? headOrm : bodyOrm
        const bmp = isHead ? headBump : bodyBump
        const m = new T.MeshPhysicalMaterial({
          map,
          aoMap: orm,
          aoMapIntensity: isHead ? 0.72 : 0.85,
          roughnessMap: orm,
          metalnessMap: orm,
          roughness: orm ? 1.0 : 0.58,
          metalness: orm ? 1.0 : 0.15,
          bumpMap: bmp,
          bumpScale: isHead ? 0.0055 : 0.011,
          // Subtle physical skin velvet/sweat response (restrained — zero waxy plastic!)
          sheen: isHead ? 0.16 : 0.12,
          sheenRoughness: 0.72,
          sheenColor: new T.Color(0xd8b294),
          clearcoat: isHead ? 0.04 : 0.03,
          clearcoatRoughness: 0.52,
          envMapIntensity: isHead ? 0.82 : 0.95,
        })
        if (gi) {
          gi.injectGI(m, {
            sss: isHead ? 0.30 : 0.20,
            sssColor: [1.0, 0.34, 0.10],
            bounceBoost: 1.20,
            rimSpec: 0.28,
          })
        }
        return m
      }

      // Weapons / Quiver / Sub-props
      const mname = (src?.name || '').toLowerCase()
      const isSteel = mname.includes('steel')
      const isMetal = mname.includes('bronze') || mname.includes('gold')
      const m = new T.MeshPhysicalMaterial({
        color: src?.color ? src.color.clone() : new T.Color(0x4a2c1c),
        metalness: isSteel ? 0.94 : isMetal ? 0.86 : 0.04,
        roughness: isSteel ? 0.24 : isMetal ? 0.38 : 0.76,
        normalMap: isMetal || isSteel ? gi?.textures?.bronze?.normal || null : null,
        normalScale: new T.Vector2(0.45, 0.45),
        envMapIntensity: isSteel ? 1.25 : 1.0,
      })
      if (gi) gi.injectGI(m, { bounceBoost: 1.0, rimSpec: 0.25 })
      return m
    }

    obj.material = Array.isArray(obj.material) ? obj.material.map(upgradeMat) : upgradeMat(obj.material)
  })

  // Discover skeleton bones
  const bones = {}
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o
  })
  const getBone = (...names) => names.map((n) => bones[n]).find(Boolean)
  const bHips = getBone('Hips')
  const bSpine = getBone('Spine')
  const bChest = getBone('Chest') || bSpine
  const bNeck = getBone('Neck')
  const bHead = getBone('Head')
  const bUpperArmL = getBone('UpperArm.L', 'UpperArmL')
  const bForeArmL = getBone('ForeArm.L', 'ForeArmL')
  const bHandL = getBone('Hand.L', 'HandL')
  const bUpperArmR = getBone('UpperArm.R', 'UpperArmR')
  const bForeArmR = getBone('ForeArm.R', 'ForeArmR')
  const bHandR = getBone('Hand.R', 'HandR')
  const bThighL = getBone('Thigh.L', 'ThighL')
  const bShinL = getBone('Shin.L', 'ShinL')
  const bFootL = getBone('Foot.L', 'FootL')
  const bThighR = getBone('Thigh.R', 'ThighR')
  const bShinR = getBone('Shin.R', 'ShinR')
  const bFootR = getBone('Foot.R', 'FootR')

  root.updateMatrixWorld(true)
  const rest = new Map()
  for (const b of Object.values(bones)) {
    rest.set(b, { pos: b.position.clone(), quat: b.quaternion.clone() })
  }

  const measureLen = (a, b, fb) => {
    if (!a || !b) return fb
    a.getWorldPosition(_v0)
    b.getWorldPosition(_v1)
    return Math.max(0.05, _v0.distanceTo(_v1))
  }
  const lenUpperArmR = measureLen(bUpperArmR, bForeArmR, 0.31)
  const lenForeArmR = measureLen(bForeArmR, bHandR, 0.30)
  const lenUpperArmL = measureLen(bUpperArmL, bForeArmL, 0.31)
  const lenForeArmL = measureLen(bForeArmL, bHandL, 0.30)
  const lenThighR = measureLen(bThighR, bShinR, 0.43)
  const lenShinR = measureLen(bShinR, bFootR, 0.41)
  const lenThighL = measureLen(bThighL, bShinL, 0.43)
  const lenShinL = measureLen(bShinL, bFootL, 0.41)

  const weaponSocket = new T.Group()
  weaponSocket.name = 'WeaponSocket'
  if (bHandR) bHandR.add(weaponSocket)
  const guardSocket = new T.Group()
  guardSocket.name = 'GuardSocket'
  if (bHandL) bHandL.add(guardSocket)
  const headSocket = new T.Group()
  headSocket.name = 'HeadSocket'
  if (bHead) bHead.add(headSocket)

  const resetRig = () => {
    for (const [b, r] of rest.entries()) {
      b.position.copy(r.pos)
      b.quaternion.copy(r.quat)
    }
  }

  const applyLocalRot = (b, rx, ry, rz) => {
    if (!b) return
    _eul.set(rx, ry, rz, 'YXZ')
    _qDelta.setFromEuler(_eul)
    b.quaternion.multiply(_qDelta)
  }

  const aimBoneToWorldPoint = (bone, childBone, targetWorld, weight = 1.0) => {
    if (!bone || !childBone) return
    root.updateMatrixWorld(true)
    bone.getWorldPosition(_v0)
    childBone.getWorldPosition(_v1)
    _curDir.subVectors(_v1, _v0)
    if (_curDir.lengthSq() < 1e-8) return
    _curDir.normalize()
    _desDir.subVectors(targetWorld, _v0)
    if (_desDir.lengthSq() < 1e-8) return
    _desDir.normalize()
    _qDelta.setFromUnitVectors(_curDir, _desDir)
    if (weight < 1.0) _qDelta.slerp(new T.Quaternion(), 1.0 - weight)
    bone.getWorldQuaternion(_qWorld)
    bone.parent.getWorldQuaternion(_qParent)
    _qTarget.copy(_qDelta).multiply(_qWorld)
    bone.quaternion.copy(_qParent).invert().multiply(_qTarget)
    bone.updateMatrixWorld(true)
  }

  const solveTwoBoneIK = (upper, mid, end, len1, len2, targetWorld, poleDirWorld) => {
    if (!upper || !mid || !end) return
    root.updateMatrixWorld(true)
    upper.getWorldPosition(_v0)
    _v1.subVectors(targetWorld, _v0)
    const rawD = _v1.length()
    const maxD = (len1 + len2) * 0.985
    const minD = Math.abs(len1 - len2) + 0.04
    const d = Math.min(maxD, Math.max(minD, rawD))
    _axis.copy(_v1).normalize()

    const cosA = Math.min(1, Math.max(-1, (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d)))
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))

    _hinge.copy(poleDirWorld).addScaledVector(_axis, -poleDirWorld.dot(_axis))
    if (_hinge.lengthSq() < 1e-6) _hinge.set(0, 0, -1)
    _hinge.normalize()

    const elbowWorld = _v2.copy(_v0).addScaledVector(_axis, len1 * cosA).addScaledVector(_hinge, len1 * sinA)
    aimBoneToWorldPoint(upper, mid, elbowWorld, 1.0)
    aimBoneToWorldPoint(mid, end, targetWorld, 1.0)
  }

  const localToWorld = (arr, out) => {
    if (Array.isArray(arr)) out.set(arr[0], arr[1], arr[2])
    else out.copy(arr)
    return out.applyMatrix4(root.matrixWorld)
  }

  const _tGrip = new V(), _tCover = new V(), _pole = new V(), _footL = new V(), _footR = new V(), _kneePole = new V()

  function pose(t, p = {}) {
    resetRig()
    const breath = Math.sin(t * 2.4) * 0.014
    const hipY = p.hip ?? 0.90
    const hipShift = p.shift ?? 0
    const hipFwd = p.forward ?? 0
    if (bHips) {
      const restH = rest.get(bHips).pos
      bHips.position.set(restH.x + hipShift, restH.y + (hipY - 0.90), restH.z + hipFwd)
      applyLocalRot(bHips, (p.bend ?? 0) * 0.32, p.hipYaw ?? 0, (p.tilt ?? 0) * 0.35)
    }
    if (bSpine) applyLocalRot(bSpine, (p.bend ?? 0) * 0.35 + breath * 0.5, (p.yaw ?? 0) * 0.35 + (p.chestYaw ?? 0) * 0.35, (p.tilt ?? 0) * 0.35)
    if (bChest) applyLocalRot(bChest, (p.bend ?? 0) * 0.38 + breath, (p.yaw ?? 0) * 0.55 + (p.chestYaw ?? 0) * 0.65, (p.tilt ?? 0) * 0.3)
    if (bNeck) applyLocalRot(bNeck, -(p.bend ?? 0) * 0.25, -(p.yaw ?? 0) * 0.35 + (p.look ?? 0) * 0.4, 0)
    if (bHead) applyLocalRot(bHead, -(p.bend ?? 0) * 0.22 + (p.headPitch ?? 0), -(p.yaw ?? 0) * 0.4 + (p.look ?? 0) * 0.6, -(p.tilt ?? 0) * 0.25)

    root.updateMatrixWorld(true)
    root.getWorldQuaternion(_rootQ)

    if (p.grip) {
      localToWorld(p.grip, _tGrip)
      const gp = p.gripPole || [-0.75, -0.35, -0.6]
      _pole.set(gp[0], gp[1], gp[2]).applyQuaternion(_rootQ).normalize()
      solveTwoBoneIK(bUpperArmR, bForeArmR, bHandR, lenUpperArmR, lenForeArmR, _tGrip, _pole)
    }
    if (p.cover) {
      localToWorld(p.cover, _tCover)
      const cp = p.coverPole || [0.75, -0.45, -0.5]
      _pole.set(cp[0], cp[1], cp[2]).applyQuaternion(_rootQ).normalize()
      solveTwoBoneIK(bUpperArmL, bForeArmL, bHandL, lenUpperArmL, lenForeArmL, _tCover, _pole)
    }

    // Plant legs stably on chariot deck
    _footL.set(0.18 + hipShift * 0.25, 0.06, -0.08 + hipFwd * 0.2).applyMatrix4(root.matrixWorld)
    _footR.set(-0.18 + hipShift * 0.25, 0.06, 0.08 + hipFwd * 0.2).applyMatrix4(root.matrixWorld)
    _kneePole.copy(_front).applyQuaternion(_rootQ)
    solveTwoBoneIK(bThighL, bShinL, bFootL, lenThighL, lenShinL, _footL, _kneePole)
    solveTwoBoneIK(bThighR, bShinR, bFootR, lenThighR, lenShinR, _footR, _kneePole)

    // Facial morph targets if present (Blink, BrowFurrow, BattleGrit)
    for (const mm of morphMeshes) {
      const dict = mm.morphTargetDictionary
      if (dict.Blink !== undefined) mm.morphTargetInfluences[dict.Blink] = p.blink ?? 0
      if (dict.BrowFurrow !== undefined) mm.morphTargetInfluences[dict.BrowFurrow] = p.brow ?? 0.5
      if (dict.BattleGrit !== undefined) mm.morphTargetInfluences[dict.BattleGrit] = p.grit ?? 0.25
    }
    root.updateMatrixWorld(true)
  }

  // Return compatible API with both archer() and rival()!
  return {
    root,
    model,
    bones,
    weapon: weaponSocket,
    guard: guardSocket,
    dhal: shieldObj || guardSocket,
    head: headSocket,
    mesh: { material: { color: new T.Color(0xffffff) } },
    pose,
  }
}

export async function loadUltraWarhorse(glbUrl, ormUrl, bumpUrl, gi, seed = 1, isDark = false) {
  const [gltf, orm, bump] = await Promise.all([
    gltfLoader.loadAsync(glbUrl),
    loadLinearTex(ormUrl),
    loadLinearTex(bumpUrl),
  ])
  const root = new T.Group()
  const model = gltf.scene
  root.add(model)

  model.traverse((obj) => {
    if (!obj.isMesh) return
    obj.frustumCulled = false
    obj.castShadow = true
    obj.receiveShadow = true
    const src = obj.material
    const map = src?.map || null
    if (map) {
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 16
    }
    const mat = new T.MeshPhysicalMaterial({
      map,
      aoMap: orm,
      aoMapIntensity: 0.85,
      roughnessMap: orm,
      metalnessMap: orm,
      roughness: orm ? 1.0 : 0.68,
      metalness: orm ? 1.0 : 0.05,
      bumpMap: bump,
      bumpScale: 0.012,
      // Natural equine coat sheen + sunset rim response!
      sheen: 0.46,
      sheenRoughness: 0.50,
      sheenColor: new T.Color(isDark ? 0x9b5426 : 0xffdeb0),
      clearcoat: 0.09,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.98,
    })
    if (gi) gi.injectGI(mat, { sss: 0.22, sssColor: [1.0, 0.58, 0.22], bounceBoost: 1.28, rimSpec: 0.34 })
    obj.material = mat
  })

  const bones = {}
  model.traverse((o) => { if (o.isBone) bones[o.name] = o })
  const rest = new Map()
  for (const b of Object.values(bones)) rest.set(b, { pos: b.position.clone(), quat: b.quaternion.clone() })

  // Rein attachment points on the forward-facing horse's bridle/bit (Head bone +Y runs from poll -> muzzle!)
  const bridleL = new T.Group(), bridleR = new T.Group()
  const headBone = bones.Head || bones.Neck || model
  bridleL.position.set(-0.11, 0.28, 0.02)
  bridleR.position.set(0.11, 0.28, 0.02)
  headBone.add(bridleL, bridleR)

  const qTmp = new T.Quaternion(), eTmp = new T.Euler()
  const rotBone = (name, rx, ry, rz) => {
    const b = bones[name]
    if (!b) return
    const r = rest.get(b)
    b.quaternion.copy(r.quat)
    eTmp.set(rx, ry, rz, 'XYZ')
    qTmp.setFromEuler(eTmp)
    b.quaternion.multiply(qTmp)
  }

  return {
    root,
    bridleL,
    bridleR,
    update(t) {
      const a = t * 13.5 + seed * 1.7
      if (bones.Barrel) {
        const rb = rest.get(bones.Barrel)
        bones.Barrel.position.set(rb.pos.x, rb.pos.y + 0.055 * Math.sin(a) + 0.022 * Math.cos(2 * a), rb.pos.z)
        rotBone('Barrel', 0.048 * Math.cos(a), 0, 0.018 * Math.sin(a * 0.5))
      }
      rotBone('Neck', 0.085 * Math.sin(a - 0.6), 0.025 * Math.sin(a * 0.5), 0)
      rotBone('Head', 0.095 * Math.sin(a - 1.1), 0.03 * Math.cos(a * 0.48), 0.025 * Math.sin(a * 0.9))
      rotBone('Tail', 0.24 * Math.sin(a - 0.4), 0.18 * Math.sin(a * 0.6), 0)

      // Natural four-beat rotary equine gallop phases!
      const legPhases = [
        ['Leg_FL', 'Shin_FL', 0.0, 1],
        ['Leg_FR', 'Shin_FR', 0.65, 1],
        ['Leg_BL', 'Shin_BL', 2.85, -1],
        ['Leg_BR', 'Shin_BR', 3.45, -1],
      ]
      for (const [uName, lName, ph, dir] of legPhases) {
        const p = a + ph
        rotBone(uName, 0.52 * Math.sin(p), 0, 0)
        rotBone(lName, -dir * (0.28 + 0.38 * Math.max(0, Math.cos(p))), 0, 0)
      }
    },
  }
}

export async function loadUltraChariot(glbUrl, gi, isEnemy = false, loader = gltfLoader) {
  const gltf = await loader.loadAsync(glbUrl)
  const root = gltf.scene
  const wheels = []

  root.traverse((obj) => {
    if (obj.name.startsWith('Wheel_')) wheels.push(obj)
    if (!obj.isMesh) return
    obj.frustumCulled = false
    obj.castShadow = true
    obj.receiveShadow = true
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (!m) continue
      m.envMapIntensity = 0.84
      if (m.metalness > 0.45) {
        m.roughness = Math.max(m.roughness ?? 0.38, 0.34)
      }
      if (m.map) { m.map.colorSpace = T.SRGBColorSpace; m.map.anisotropy = 16 }
      if (gi) gi.injectGI(m, { chariotLightmap: true, bounceBoost: 1.28, rimSpec: 0.22 })
    }
  })

  return {
    root,
    wheels,
    update(t, distance) {
      for (const w of wheels) w.rotation.x = -distance / 0.748
      root.position.y = 0.012 * Math.sin(t * 32) + 0.006 * Math.cos(t * 53)
    },
  }
}

export async function loadStaticGLB(glbUrl, gi, opts = {}) {
  const gltf = await gltfLoader.loadAsync(glbUrl)
  const root = gltf.scene
  const parts = []
  root.traverse((obj) => {
    if (!obj.isMesh) return
    obj.castShadow = true
    obj.receiveShadow = true
    if (obj.material) {
      const src = obj.material
      const mname = (src.name || '').toLowerCase()
      const isEle = mname.includes('elephant')
      const isGrayscaleBumpAsNormal =
        opts.bumpFromNormal && src.normalMap && (isEle || mname.includes('body') || mname.includes('captain'))

      if (isGrayscaleBumpAsNormal) {
        // Blender exports ShaderNodeBump as glTF normalTexture; replace with clean fast MeshStandardMaterial
        // (keeps true weathered albedo + calibrated ORM without inverted normals or MeshPhysical sheen overhead!)
        const map = src.map || null
        if (map) {
          map.colorSpace = T.SRGBColorSpace
          map.anisotropy = 8
        }
        const orm = src.roughnessMap || src.metalnessMap || null
        if (orm) orm.colorSpace = T.NoColorSpace
        const bmp = src.normalMap
        if (bmp) bmp.colorSpace = T.NoColorSpace

        const m = new T.MeshStandardMaterial({
          map,
          aoMap: orm,
          aoMapIntensity: 0.80,
          roughnessMap: orm,
          metalnessMap: orm,
          roughness: orm ? 1.0 : isEle ? 0.88 : 0.64,
          metalness: orm ? 1.0 : isEle ? 0.04 : 0.22,
          bumpMap: isEle ? bmp : null,
          bumpScale: isEle ? (opts.bumpScale ?? 0.016) : 0,
          envMapIntensity: isEle ? 0.68 : 0.84,
          side: T.FrontSide,
        })
        if (gi) gi.injectGI(m, opts)
        obj.material = m
      } else {
        src.envMapIntensity = 0.82
        src.side = T.FrontSide
        if (src.map) {
          src.map.colorSpace = T.SRGBColorSpace
          src.map.anisotropy = 8
        }
        if (gi) gi.injectGI(src, opts)
      }
    }
    parts.push({ geometry: obj.geometry, material: obj.material })
  })
  return { root, parts, geometry: parts[0]?.geometry || null, material: parts[0]?.material || null }
}
