import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const loader = new GLTFLoader()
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

/**
 * Loads the AAA PBR Abhimanyu GLB and upgrades every surface to true MeshPhysicalMaterial
 * driven by our 2K baked Albedo + ORM (AO/Roughness/Metalness) + Relief Bump + procedural micro-normals
 * under Kurukshetra HDR PMREM reflections (ZERO black ink outlines, ZERO cartoon shading!).
 */
export async function loadGoWAbhimanyu(scene, microMaps) {
  const [gltf, bodyOrm, bodyBump, headOrm, headBump] = await Promise.all([
    loader.loadAsync('./gow-showcase/abhimanyu_gow.glb'),
    texLoader.loadAsync('./gow-showcase/gow_body_orm.png').catch(() => null),
    texLoader.loadAsync('./gow-showcase/gow_body_bump.png').catch(() => null),
    texLoader.loadAsync('./gow-showcase/gow_head_orm.png').catch(() => null),
    texLoader.loadAsync('./gow-showcase/gow_head_bump.png').catch(() => null),
  ])

  for (const t of [bodyOrm, bodyBump, headOrm, headBump]) {
    if (t) {
      t.flipY = false
      t.colorSpace = T.NoColorSpace
      t.anisotropy = 8
    }
  }

  const root = new T.Group()
  root.name = 'Abhimanyu_GoW'
  const model = gltf.scene
  root.add(model)
  scene.add(root)

  const morphMeshes = []

  model.traverse((obj) => {
    if (!obj.isMesh) return
    obj.frustumCulled = false
    obj.castShadow = true
    obj.receiveShadow = true
    if (obj.morphTargetInfluences && obj.morphTargetDictionary) morphMeshes.push(obj)

    const lname = (obj.name || '').toLowerCase()
    const isHead = lname.includes('head')
    const isBody = lname.includes('body') || (obj.isSkinnedMesh && !isHead)

    const upgradeMat = (src) => {
      const mname = (src?.name || '').toLowerCase()

      if (isBody || isHead) {
        const map = src?.map || null
        if (map) {
          map.colorSpace = T.SRGBColorSpace
          map.anisotropy = 8
        }
        const orm = isHead ? headOrm : bodyOrm
        const bmp = isHead ? headBump : bodyBump
        return new T.MeshPhysicalMaterial({
          map,
          aoMap: orm,
          aoMapIntensity: isHead ? 0.62 : 0.82,
          roughnessMap: orm,
          metalnessMap: orm,
          roughness: 1.0,
          metalness: 1.0,
          bumpMap: bmp,
          bumpScale: isHead ? 0.0045 : 0.011,
          // Subtle physical velvet/skin sheen & soft sweat/oil specular response on skin & hair!
          sheen: isHead ? 0.28 : 0.16,
          sheenRoughness: 0.65,
          sheenColor: new T.Color(isHead ? 0xffcaa0 : 0xffb878),
          clearcoat: isHead ? 0.06 : 0.04,
          clearcoatRoughness: 0.48,
          envMapIntensity: isHead ? 0.95 : 1.25,
        })
      }

      // Dedicated PBR materials for Damascus Talwar, 3D Embossed Lotus Shield & Leather Quiver!
      if (mname.includes('steel')) {
        return new T.MeshPhysicalMaterial({
          color: new T.Color(0xcbd2de),
          metalness: 0.97,
          roughness: 0.16,
          normalMap: microMaps.steelNormal,
          normalScale: new T.Vector2(0.45, 0.45),
          clearcoat: 0.25,
          clearcoatRoughness: 0.15,
          envMapIntensity: 1.65,
        })
      }
      if (mname.includes('gold') || mname.includes('bronze')) {
        const isGold = mname.includes('gold')
        return new T.MeshPhysicalMaterial({
          color: new T.Color(isGold ? 0xd9a148 : 0xb37936),
          metalness: 0.92,
          roughness: isGold ? 0.24 : 0.34,
          normalMap: microMaps.metalNormal,
          normalScale: new T.Vector2(0.55, 0.55),
          envMapIntensity: 1.45,
        })
      }
      if (mname.includes('indigo')) {
        return new T.MeshPhysicalMaterial({
          color: new T.Color(0x232044),
          metalness: 0.04,
          roughness: 0.72,
          normalMap: microMaps.clothNormal,
          normalScale: new T.Vector2(0.6, 0.6),
          sheen: 0.35,
          sheenColor: new T.Color(0x554d8a),
        })
      }
      if (mname.includes('feather')) {
        return new T.MeshPhysicalMaterial({
          color: new T.Color(0xe5d3b5),
          metalness: 0.0,
          roughness: 0.85,
          sheen: 0.4,
          side: T.DoubleSide,
        })
      }
      return new T.MeshPhysicalMaterial({
        color: src?.color ? src.color.clone() : new T.Color(0x472617),
        metalness: 0.02,
        roughness: 0.65,
        normalMap: microMaps.metalNormal,
        normalScale: new T.Vector2(0.35, 0.35),
      })
    }

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(upgradeMat)
    } else {
      obj.material = upgradeMat(obj.material)
    }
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
  const bClavL = getBone('Clavicle.L', 'ClavicleL')
  const bClavR = getBone('Clavicle.R', 'ClavicleR')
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

  // Clean WeaponMount & ShieldMount sockets locked directly inside Abhimanyu's gripping palms!
  const talwarObj = model.getObjectByName('Abhimanyu_Talwar')
  const shieldObj = model.getObjectByName('Abhimanyu_LotusShield')
  const weaponMount = new T.Group()
  if (bHandR) {
    bHandR.add(weaponMount)
    // Hand.R bone head sits right at the wrist -> palm grip center is at (0, 0.042, 0) in bone space!
    weaponMount.position.set(0.0, 0.042, 0.005)
    if (talwarObj) {
      talwarObj.parent?.remove(talwarObj)
      weaponMount.add(talwarObj)
      talwarObj.position.set(0, 0, 0)
      talwarObj.rotation.set(0, 0, 0)
    }
  }
  const shieldMount = new T.Group()
  if (bHandL) {
    bHandL.add(shieldMount)
    shieldMount.position.set(0, 0.032, 0)
    if (shieldObj) {
      shieldObj.parent?.remove(shieldObj)
      shieldMount.add(shieldObj)
      shieldObj.position.set(0, 0, 0.022)
      shieldObj.rotation.set(0, 0, 0)
    }
  }

  // Real PBR Saffron Silk Sash Tail (weathered warm saffron silk with gold border, anchored cleanly behind left shoulder knot!)
  const scarfAnchor = new T.Object3D()
  if (bChest) {
    bChest.add(scarfAnchor)
    bChest.updateMatrixWorld(true)
    scarfAnchor.position.copy(bChest.worldToLocal(new V(0.11, 1.30, -0.15)))
  }
  const scarf = buildPBRScarf(scene, microMaps)

  // Dynamic Molten Steel-Clash Sparks + Curved Slash Arc
  const slashArc = buildPBRSlashArc(scene)

  function applyWorldDelta(bone, qDeltaWorld) {
    if (!bone || !bone.parent) return
    bone.parent.getWorldQuaternion(_qParent)
    bone.getWorldQuaternion(_qWorld)
    _qTarget.copy(_qParent).invert().multiply(qDeltaWorld).multiply(_qWorld)
    bone.quaternion.copy(_qTarget)
  }

  function rotateInRootSpace(bone, rx, ry, rz) {
    if (!bone) return
    root.getWorldQuaternion(_rootQ)
    _eul.set(rx, ry, rz, 'YXZ')
    _qDelta.setFromEuler(_eul)
    const qWD = _rootQ.clone().multiply(_qDelta).multiply(_rootQ.clone().invert())
    applyWorldDelta(bone, qWD)
    bone.updateMatrixWorld(true)
  }

  function solve2BoneIK(upper, lower, end, lenA, lenB, targetLocal, poleLocal) {
    if (!upper || !lower || !end) return
    root.updateMatrixWorld(true)
    const targetW = _v2.copy(targetLocal).applyMatrix4(root.matrixWorld)
    const poleW = new V().copy(poleLocal).transformDirection(root.matrixWorld).normalize()
    const startW = upper.getWorldPosition(new V())
    _axis.subVectors(targetW, startW)
    const d = T.MathUtils.clamp(_axis.length(), 0.05, lenA + lenB - 0.002)
    _axis.normalize()
    const extend = (lenA * lenA - lenB * lenB + d * d) / (2 * d)
    const perpLen = Math.sqrt(Math.max(0, lenA * lenA - extend * extend))
    poleW.addScaledVector(_axis, -poleW.dot(_axis))
    if (poleW.lengthSq() < 1e-5) poleW.set(0, 0, 1)
    else poleW.normalize()
    _hinge.copy(startW).addScaledVector(_axis, extend).addScaledVector(poleW, perpLen)
    const finishW = startW.clone().addScaledVector(_axis, d)

    const curElbowW = lower.getWorldPosition(new V())
    _curDir.subVectors(curElbowW, startW).normalize()
    _desDir.subVectors(_hinge, startW).normalize()
    _qDelta.setFromUnitVectors(_curDir, _desDir)
    applyWorldDelta(upper, _qDelta)
    upper.updateMatrixWorld(true)

    const newElbowW = lower.getWorldPosition(new V())
    const curEndW = end.getWorldPosition(new V())
    _curDir.subVectors(curEndW, newElbowW).normalize()
    _desDir.subVectors(finishW, newElbowW).normalize()
    _qDelta.setFromUnitVectors(_curDir, _desDir)
    applyWorldDelta(lower, _qDelta)
    lower.updateMatrixWorld(true)
  }

  function resetToRest() {
    for (const [b, r] of rest.entries()) {
      b.position.copy(r.pos)
      b.quaternion.copy(r.quat)
    }
  }

  function setMorph(name, val) {
    for (const m of morphMeshes) {
      const idx = m.morphTargetDictionary[name]
      if (idx !== undefined) m.morphTargetInfluences[idx] = val
    }
  }

  function pose(t, P = {}) {
    const {
      hip = 0.93,
      hipYaw = -0.18,
      chestYaw = -0.14,
      bend = 0.06,
      tilt = 0,
      clavicleLift = 0,
      shift = 0,
      forward = 0,
      look = 0,
      feet = [
        [-0.22, 0.10, -0.20],
        [0.22, 0.10, 0.22],
      ],
      grip = [-0.40, 1.04, 0.34],
      facing = [-0.22, 0.80, 0.65],
      cover = [0.30, 1.24, 0.46],
      normal = [0.42, 0.05, 1],
      swing = -0.7,
      blink = 0,
      brow = 0.25,
      grit = 0.1,
      slashIntensity = 0,
      heroStand = false,
    } = P

    setMorph('Blink', blink)
    setMorph('BrowFurrow', brow)
    setMorph('BattleGrit', grit)

    resetToRest()
    root.updateMatrixWorld(true)

    const breath = 0.008 * Math.sin(t * 2.4)
    if (heroStand) {
      // Relaxed proud warrior hero stance for close-up portrait & turntable!
      if (bHips) {
        const r = rest.get(bHips)
        bHips.position.set(r.pos.x, r.pos.y - 0.015 + breath * 0.4, r.pos.z)
        rotateInRootSpace(bHips, 0.02, -0.18, 0)
      }
      rotateInRootSpace(bSpine, 0.02 + breath, -0.08, 0)
      rotateInRootSpace(bChest, 0.03 + breath * 1.2, -0.06, 0)
      rotateInRootSpace(bNeck, -0.02, 0.14, 0)
      rotateInRootSpace(bHead, -0.04, 0.18 + Math.sin(t * 0.9) * 0.04, 0)
      solve2BoneIK(bThighR, bShinR, bFootR, lenThighR, lenShinR, new V(-0.20, 0.10, -0.10), new V(-0.45, 0, 1))
      solve2BoneIK(bThighL, bShinL, bFootL, lenThighL, lenShinL, new V(0.20, 0.10, 0.12), new V(0.45, 0, 1))
      solve2BoneIK(bUpperArmR, bForeArmR, bHandR, lenUpperArmR, lenForeArmR, new V(-0.34, 0.94, 0.22), new V(-0.85, -1, -0.45))
      solve2BoneIK(bUpperArmL, bForeArmL, bHandL, lenUpperArmL, lenForeArmL, new V(0.32, 1.04, 0.22), new V(0.85, -1, -0.45))
      root.updateMatrixWorld(true)
      if (weaponMount && bHandR) {
        bHandR.getWorldQuaternion(_qParent)
        root.getWorldQuaternion(_rootQ)
        const qB = new T.Quaternion().setFromUnitVectors(_up, new V(-0.42, 0.22, 0.88).normalize())
        weaponMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qB)
      }
      if (shieldMount && bHandL) {
        bHandL.getWorldQuaternion(_qParent)
        root.getWorldQuaternion(_rootQ)
        const qS = new T.Quaternion().setFromUnitVectors(_front, new V(0.75, 0.04, 0.65).normalize())
        shieldMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qS)
      }
      root.updateMatrixWorld(true)
      scarf.update(t, scarfAnchor, bChest)
      slashArc.update(t, weaponMount, 0)
      return
    }

    if (bHips) {
      const r = rest.get(bHips)
      bHips.position.set(r.pos.x + shift, r.pos.y + (hip - 0.93), r.pos.z + forward)
      rotateInRootSpace(bHips, bend * 0.16, hipYaw, tilt * 0.16)
    }
    rotateInRootSpace(bSpine, bend * 0.40 + breath, chestYaw * 0.45, tilt * 0.40)
    rotateInRootSpace(bChest, bend * 0.44 + breath, chestYaw * 0.55, tilt * 0.42)
    rotateInRootSpace(bNeck, -bend * 0.25, look - (hipYaw + chestYaw) * 0.42, -tilt * 0.22)
    rotateInRootSpace(bHead, -bend * 0.36 - 0.03, look - (hipYaw + chestYaw) * 0.50, -tilt * 0.30)
    if (bClavR) rotateInRootSpace(bClavR, 0, 0, -clavicleLift * 2.4)

    solve2BoneIK(bThighR, bShinR, bFootR, lenThighR, lenShinR, new V(...feet[0]), new V(-0.52, 0, 1))
    solve2BoneIK(bThighL, bShinL, bFootL, lenThighL, lenShinL, new V(...feet[1]), new V(0.52, 0, 1))
    solve2BoneIK(bUpperArmR, bForeArmR, bHandR, lenUpperArmR, lenForeArmR, new V(...grip), new V(...(P.gripPole || [-0.85, -1, -0.55])))
    solve2BoneIK(bUpperArmL, bForeArmL, bHandL, lenUpperArmL, lenForeArmL, new V(...cover), new V(...(P.coverPole || [0.85, -1, -0.55])))

    root.updateMatrixWorld(true)
    if (weaponMount && bHandR) {
      bHandR.getWorldQuaternion(_qParent)
      root.getWorldQuaternion(_rootQ)
      const qBlade = new T.Quaternion().setFromUnitVectors(_up, new V(...facing).normalize())
      qBlade.multiply(new T.Quaternion().setFromAxisAngle(_up, swing))
      weaponMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qBlade)
    }
    if (shieldMount && bHandL) {
      bHandL.getWorldQuaternion(_qParent)
      root.getWorldQuaternion(_rootQ)
      const qShield = new T.Quaternion().setFromUnitVectors(_front, new V(...normal).normalize())
      shieldMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qShield)
    }

    root.updateMatrixWorld(true)
    scarf.update(t, scarfAnchor, bChest)
    slashArc.update(t, weaponMount, slashIntensity)
  }

  pose(0, { heroStand: true })
  return {
    root,
    head: bHead || root,
    chest: bChest || root,
    weapon: weaponMount,
    guard: shieldMount,
    legs: [{ end: bFootR }, { end: bFootL }],
    pose,
  }
}

function buildPBRScarf(scene, microMaps) {
  const cols = 30
  const rows = 8
  const h = 1 / 120
  const link = 0.042
  const geo = new T.PlaneGeometry(1, 1, cols, rows)

  // Procedural weathered raw saffron-ochre silk matching torso sash with antique gold woven borders & soft folds!
  const sc = document.createElement('canvas')
  sc.width = 256
  sc.height = 128
  const sctx = sc.getContext('2d')
  const grad = sctx.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, '#9e3e12')
  grad.addColorStop(0.45, '#be5218')
  grad.addColorStop(1, '#7a2b0c')
  sctx.fillStyle = grad
  sctx.fillRect(0, 0, 256, 128)
  // Soft cloth fold shading & fine weave threads
  for (let y = 0; y < 128; y += 2) {
    const fold = 0.08 * Math.sin(y * 0.24)
    sctx.fillStyle = fold > 0 ? `rgba(255,205,140,${fold})` : `rgba(45,14,6,${-fold * 1.4})`
    sctx.fillRect(0, y, 256, 2)
  }
  // Antique muted bronze-gold woven edge borders
  sctx.fillStyle = '#9c6e2b'
  sctx.fillRect(0, 5, 256, 5)
  sctx.fillRect(0, 118, 256, 5)
  sctx.fillStyle = '#4a1c0a'
  sctx.fillRect(0, 11, 256, 2)
  sctx.fillRect(0, 115, 256, 2)
  const scarfTex = new T.CanvasTexture(sc)
  scarfTex.colorSpace = T.SRGBColorSpace
  scarfTex.anisotropy = 8

  const mat = new T.MeshPhysicalMaterial({
    map: scarfTex,
    normalMap: microMaps.clothNormal,
    normalScale: new T.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.62,
    sheenColor: new T.Color(0xe89042),
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  scene.add(mesh)

  const line = Array.from({ length: cols + 1 }, () => new V())
  const old = line.map((v) => v.clone())
  const start = new V()
  const delta = new V()
  const pin = new V()
  const side = new V()
  const prevPin = new V()
  const torsoCol = new V()
  const backDir = new V()
  const pinVel = new V()
  let time = -2
  let remainder = 0

  function solve(t) {
    line[0].copy(pin)
    for (let i = 1; i <= cols; i++) {
      const x = line[i]
      const u = i / cols
      delta.subVectors(x, old[i]).multiplyScalar(0.958)
      old[i].copy(x)
      const gust = 2.6 + Math.sin(t * 3.4 - u * 7.0) * 1.4
      x.add(delta)
      // Billow gracefully backward & slightly left-ward, clear of left Lotus Shield!
      x.x += h * h * (-1.4 + Math.cos(t * 4.2 - u * 7.5) * 1.8 - pinVel.x * 2.0)
      x.z += h * h * (backDir.z * 8.6 - 2.6 + Math.sin(t * 3.2 - u * 8.5) * 2.4 - pinVel.z * 2.0)
      x.y += h * h * (-6.4 + 4.4 * Math.sin(t * 4.2 - u * 6.5) - 2.4 * u)

      // Keep scarf strictly behind torso capsule so it never cuts through shoulder or face!
      const toNode = delta.subVectors(x, torsoCol)
      const dist = toNode.length()
      if (dist < 0.28 && dist > 0.0001) {
        x.copy(torsoCol).addScaledVector(toNode, 0.28 / dist)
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

  return {
    mesh,
    update(t, anchor, chest) {
      if (!anchor || !chest) return
      anchor.getWorldPosition(start)
      torsoCol.set(0, 0.10, 0.04).applyMatrix4(chest.matrixWorld)
      backDir.set(0, 0, -1).transformDirection(chest.matrixWorld)

      if (time < 0 || t < time || Math.abs(t - time) > 0.25) {
        pin.copy(start)
        for (let i = 0; i <= cols; i++) {
          line[i].copy(pin).add(new V(i * 0.012, -i * 0.022, -i * 0.032))
          old[i].copy(line[i])
        }
        pinVel.set(0, 0, 0)
        for (let i = 0; i < 70; i++) solve(t - (70 - i) * h)
        time = t
        remainder = 0
      }

      prevPin.copy(pin)
      const span = Math.max(0.0001, t - time + remainder)
      pinVel.subVectors(start, prevPin).divideScalar(Math.max(0.008, t - time)).clampLength(0, 5.0)
      for (remainder = span; remainder >= h; remainder -= h) {
        pin.lerpVectors(prevPin, start, 1 - (remainder - h) / span)
        solve(t - remainder + h)
      }
      time = t
      line[0].copy(start)

      const p = geo.attributes.position
      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        const twist = 0.48 * Math.sin(7.0 * u - 3.6 * t)
        const tang = delta.subVectors(line[Math.min(cols, i + 1)], line[Math.max(0, i - 1)]).normalize()
        side
          .set(0.35, 1, 0.22)
          .addScaledVector(tang, -side.dot(tang))
          .normalize()
          .applyAxisAngle(tang, twist)
        for (let j = 0; j <= rows; j++) {
          const v = j / rows - 0.5
          const w = 0.095 * (0.50 + 0.50 * T.MathUtils.smoothstep(u, 0, 0.22))
          const pt = line[i]
            .clone()
            .addScaledVector(side, v * w)
            .addScaledVector(tang, T.MathUtils.smoothstep(u, 0.85, 1.0) * 0.03 * Math.sin(v * 8))
          pt.y += 0.022 * Math.sin(9.0 * u - t * 4.5 + v * 2.4)
          p.setXYZ(j * (cols + 1) + i, pt.x, pt.y, pt.z)
        }
      }
      p.needsUpdate = true
      geo.computeVertexNormals()
    },
  }
}

function buildPBRSlashArc(scene) {
  const segs = 18
  const geo = new T.BufferGeometry()
  const pos = new Float32Array((segs + 1) * 2 * 3)
  const uv = new Float32Array((segs + 1) * 2 * 2)
  const idx = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    uv[i * 4 + 0] = u
    uv[i * 4 + 1] = 0
    uv[i * 4 + 2] = u
    uv[i * 4 + 3] = 1
    if (i < segs) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(idx)

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { uAlpha: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uAlpha;
      void main() {
        float trail = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.8) * smoothstep(0.0, 0.14, vUv.x);
        float edge = smoothstep(0.05, 0.42, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        float hot = smoothstep(0.68, 0.96, vUv.y);
        vec3 col = mix(vec3(2.4, 0.95, 0.28), vec3(4.2, 3.6, 2.8), hot);
        float a = trail * edge * uAlpha * 0.78;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col * a, a);
      }
    `,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)

  const hist = Array.from({ length: segs + 1 }, () => ({ b: new V(), t: new V() }))
  const tb = new V()
  const tt = new V()
  let lastT = -10

  return {
    update(t, weapon, intensity) {
      if (!weapon) return
      tb.set(0, 0.25, 0).applyMatrix4(weapon.matrixWorld)
      tt.set(0, 0.98, 0).applyMatrix4(weapon.matrixWorld)
      if (t === lastT) return
      if (t < lastT || Math.abs(t - lastT) > 0.15) {
        for (const h of hist) {
          h.b.copy(tb)
          h.t.copy(tt)
        }
      } else {
        for (let i = segs; i > 0; i--) {
          hist[i].b.copy(hist[i - 1].b)
          hist[i].t.copy(hist[i - 1].t)
        }
        hist[0].b.copy(tb)
        hist[0].t.copy(tt)
      }
      lastT = t
      mat.uniforms.uAlpha.value = intensity
      mesh.visible = intensity > 0.02
      if (!mesh.visible) return
      const p = geo.attributes.position
      for (let i = 0; i <= segs; i++) {
        p.setXYZ(i * 2, hist[i].b.x, hist[i].b.y, hist[i].b.z)
        p.setXYZ(i * 2 + 1, hist[i].t.x, hist[i].t.y, hist[i].t.z)
      }
      p.needsUpdate = true
    },
  }
}
