import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { V, PI, sin, cos, max, min, smooth, lerp } from '../duel3d/mesh.js'
import { createCelGouacheMaterial, attachInkOutline } from './stylized-shader.js'

const loader = new GLTFLoader()
const texLoader = new T.TextureLoader()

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
const _up = new V(0, 1, 0)
const _front = new V(0, 0, 1)

/**
 * Loads a Blender/Hunyuan/Hybrid .glb Abhimanyu contender into Three.js, upgrades every mesh
 * to our linear-HDR Cel-Gouache + AO + Anime Face Normal + Ink Outline shader, and drives
 * the full 28-bone humanoid skeleton with exact bone-roll-invariant 2-bone world-space IK
 * (all 4 limbs!) plus native Blender NLA clips and facial Shape Keys (Blink, BrowFurrow, BattleGrit).
 */
export async function loadGlbAbhimanyu(U, config) {
  const { id, label, glbUrl, aoUrl = null, headAoUrl = null, outlineThickness = 0.0022, faceSmooth = 0.22 } = config

  const [gltf, aoTex, headAoTex] = await Promise.all([
    loader.loadAsync(glbUrl),
    aoUrl ? texLoader.loadAsync(aoUrl).catch(() => null) : Promise.resolve(null),
    headAoUrl ? texLoader.loadAsync(headAoUrl).catch(() => null) : Promise.resolve(null),
  ])

  for (const t of [aoTex, headAoTex]) {
    if (t) {
      t.flipY = false
      t.colorSpace = T.NoColorSpace
    }
  }

  const root = new T.Group()
  root.name = `Abhimanyu_${id}`

  const model = gltf.scene
  // Match exact ~1.81m hero crown height of duel3d baseline for millimeter-exact camera framing!
  model.scale.setScalar(1.052)
  root.add(model)

  const materials = []
  const outlines = []
  const morphMeshes = []

  model.traverse((obj) => {
    if (!obj.isMesh) return
    obj.frustumCulled = false
    obj.layers.enable(1)

    const lowerName = (obj.name || '').toLowerCase()
    const isBody = obj.isSkinnedMesh && (lowerName.includes('abhimanyu') || lowerName.includes('body') || lowerName.includes('head'))
    const isHeadMesh = lowerName.includes('head')
    if (obj.morphTargetInfluences && obj.morphTargetDictionary) morphMeshes.push(obj)

    if (Array.isArray(obj.material)) {
      const upgraded = obj.material.map((sm) => {
        const mn = (sm.name || '').toLowerCase()
        const k = mn.includes('steel') ? 5 : mn.includes('gold') || mn.includes('brass') ? 1 : mn.includes('feather') ? 3 : 0
        const m = createCelGouacheMaterial(U, {
          map: sm.map || null,
          aoMap: null,
          useVertexSurface: false,
          skinned: obj.isSkinnedMesh,
          morphTargets: !!obj.morphTargetInfluences,
          materialKind: k,
          baseColor: sm.color ? sm.color.clone() : new T.Color(0xffffff),
        })
        materials.push(m)
        return m
      })
      obj.material = upgraded
    } else {
      const srcMat = obj.material
      const map = srcMat?.map || null
      const baseColor = srcMat?.color ? srcMat.color.clone() : new T.Color(0xffffff)
      const matName = (srcMat?.name || obj.name || '').toLowerCase()
      let kind = 0
      if (matName.includes('steel')) kind = 5
      else if (matName.includes('gold') || matName.includes('brass') || matName.includes('shield')) kind = 1
      else if (matName.includes('feather') || matName.includes('cloth')) kind = 3

      const meshAo = isBody ? (isHeadMesh ? headAoTex : aoTex) : null
      const m = createCelGouacheMaterial(U, {
        map,
        aoMap: meshAo,
        useVertexSurface: false,
        skinned: obj.isSkinnedMesh,
        morphTargets: !!obj.morphTargetInfluences,
        materialKind: kind,
        baseColor,
        faceSmoothWeight: isBody ? faceSmooth : 0,
        faceCenter: new T.Vector3(0, 1.565, 0.01),
        faceRadius: 0.145,
      })
      obj.material = m
      materials.push(m)
    }

    if (isBody) {
      const ol = attachInkOutline(obj, { thickness: isHeadMesh ? outlineThickness * 0.62 : outlineThickness })
      outlines.push(ol)
    }
  })

  // Discover humanoid bones
  const bones = {}
  model.traverse((obj) => {
    if (obj.isBone) bones[obj.name] = obj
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

  // Capture exact rest-pose transforms and bone lengths
  root.updateMatrixWorld(true)
  const rest = new Map()
  for (const b of Object.values(bones)) {
    rest.set(b, {
      pos: b.position.clone(),
      quat: b.quaternion.clone(),
    })
  }

  function measureLen(a, b, fallback) {
    if (!a || !b) return fallback
    a.getWorldPosition(_v0)
    b.getWorldPosition(_v1)
    return max(0.05, _v0.distanceTo(_v1))
  }

  const lenUpperArmR = measureLen(bUpperArmR, bForeArmR, 0.30)
  const lenForeArmR = measureLen(bForeArmR, bHandR, 0.29)
  const lenUpperArmL = measureLen(bUpperArmL, bForeArmL, 0.30)
  const lenForeArmL = measureLen(bForeArmL, bHandL, 0.29)
  const lenThighR = measureLen(bThighR, bShinR, 0.42)
  const lenShinR = measureLen(bShinR, bFootR, 0.40)
  const lenThighL = measureLen(bThighL, bShinL, 0.42)
  const lenShinL = measureLen(bShinL, bFootL, 0.40)

  // Re-parent Talwar & Lotus Shield into crisp dedicated weapon/shield mount groups under Hand.R / Hand.L
  // so world-space blade direction & shield normal align 100% accurately with combat-anim.js targets!
  const talwarObj = model.getObjectByName('Abhimanyu_Talwar')
  const shieldObj = model.getObjectByName('Abhimanyu_LotusShield')
  const weaponMount = new T.Group()
  weaponMount.name = 'WeaponMount'
  if (bHandR) {
    bHandR.add(weaponMount)
    weaponMount.position.set(0, 0.04, 0)
    if (talwarObj) {
      // Talwar mesh was built along Blender +Z -> glTF -Z or +Y? Let's attach cleanly along weaponMount +Y!
      talwarObj.parent?.remove(talwarObj)
      weaponMount.add(talwarObj)
      talwarObj.position.set(0, 0, 0)
      // Blender Z-up exported with export_yup=True maps Blender +Z -> glTF +Y!
      // Verify: blade length along +Y, curve in -X!
      talwarObj.rotation.set(0, 0, 0)
    }
  }

  const shieldMount = new T.Group()
  shieldMount.name = 'ShieldMount'
  if (bHandL) {
    bHandL.add(shieldMount)
    shieldMount.position.set(0, 0.04, 0)
    if (shieldObj) {
      shieldObj.parent?.remove(shieldObj)
      shieldMount.add(shieldObj)
      // Shield front dome was along Blender -Y -> glTF +Z! Offset slightly outward so arm doesn't pierce shield!
      shieldObj.position.set(0, 0, 0.05)
      shieldObj.rotation.set(0, 0, 0)
    }
  }

  // Dedicated Scarf anchor strictly at BACK of Abhimanyu's left shoulder (matches art/abhimanyu.png!)
  const scarfAnchor = new T.Object3D()
  if (bChest) {
    bChest.add(scarfAnchor)
    // In glTF chest local space, compute world-space back-left shoulder offset cleanly
    bChest.updateMatrixWorld(true)
    const chestWorld = bChest.getWorldPosition(new V())
    // Character in rest pose: +X = left shoulder, +Y = up, +Z = front, -Z = back!
    const desiredWorld = new V(0.135, 1.32, -0.185)
    scarfAnchor.position.copy(bChest.worldToLocal(desiredWorld.clone()))
  }

  const mixer = new T.AnimationMixer(model)
  const actions = {}
  for (const clip of gltf.animations || []) {
    actions[clip.name] = mixer.clipAction(clip)
  }

  function setMorph(name, val) {
    for (const m of morphMeshes) {
      const idx = m.morphTargetDictionary[name]
      if (idx !== undefined) m.morphTargetInfluences[idx] = val
    }
  }

  let clipMode = null
  function setClip(name) {
    clipMode = name
    for (const [k, act] of Object.entries(actions)) {
      if (k === name) {
        act.reset()
        act.play()
      } else {
        act.stop()
      }
    }
  }

  function resetToRest() {
    for (const [b, r] of rest.entries()) {
      b.position.copy(r.pos)
      b.quaternion.copy(r.quat)
    }
  }

  /**
   * Applies a world-space rotation delta onto a bone cleanly (completely independent of bone roll!).
   */
  function applyWorldDelta(bone, qDeltaWorld) {
    if (!bone || !bone.parent) return
    bone.parent.getWorldQuaternion(_qParent)
    bone.getWorldQuaternion(_qWorld)
    // newWorldQ = qDeltaWorld * curWorldQ; newLocalQ = inv(parentWorldQ) * newWorldQ
    _qTarget.copy(_qParent).invert().multiply(qDeltaWorld).multiply(_qWorld)
    bone.quaternion.copy(_qTarget)
  }

  /**
   * Bone-roll-invariant 2-Bone Analytic IK in character-root local space!
   * Aims `upper -> lower -> end` to hit `targetLocal` with elbow/knee bending toward `poleLocal`.
   */
  function solve2BoneIK(upper, lower, end, lenA, lenB, targetLocal, poleLocal) {
    if (!upper || !lower || !end) return
    root.updateMatrixWorld(true)

    // Transform target & pole from character-root local space into world space
    const targetW = _v2.copy(targetLocal).applyMatrix4(root.matrixWorld)
    const poleW = new V().copy(poleLocal).transformDirection(root.matrixWorld).normalize()

    const startW = upper.getWorldPosition(new V())
    _axis.subVectors(targetW, startW)
    const d = T.MathUtils.clamp(_axis.length(), 0.05, lenA + lenB - 0.002)
    _axis.normalize()

    const extend = (lenA * lenA - lenB * lenB + d * d) / (2 * d)
    const perpLen = Math.sqrt(max(0, lenA * lenA - extend * extend))
    poleW.addScaledVector(_axis, -poleW.dot(_axis))
    if (poleW.lengthSq() < 1e-5) poleW.set(0, 0, 1)
    else poleW.normalize()

    _hinge.copy(startW).addScaledVector(_axis, extend).addScaledVector(poleW, perpLen)
    const finishW = startW.clone().addScaledVector(_axis, d)

    // 1. Rotate upper bone so (upper -> lower) points to _hinge
    const curElbowW = lower.getWorldPosition(new V())
    _curDir.subVectors(curElbowW, startW).normalize()
    _desDir.subVectors(_hinge, startW).normalize()
    _qDelta.setFromUnitVectors(_curDir, _desDir)
    applyWorldDelta(upper, _qDelta)
    upper.updateMatrixWorld(true)

    // 2. Rotate lower bone so (lower -> end) points to finishW
    const newElbowW = lower.getWorldPosition(new V())
    const curEndW = end.getWorldPosition(new V())
    _curDir.subVectors(curEndW, newElbowW).normalize()
    _desDir.subVectors(finishW, newElbowW).normalize()
    _qDelta.setFromUnitVectors(_curDir, _desDir)
    applyWorldDelta(lower, _qDelta)
    lower.updateMatrixWorld(true)
  }

  /**
   * Rotates a spine/head bone in character-root space using world-axis Euler (roll-invariant!).
   */
  const _rootQ = new T.Quaternion()
  const _eul = new T.Euler()
  function rotateInRootSpace(bone, rx, ry, rz) {
    if (!bone) return
    root.getWorldQuaternion(_rootQ)
    _eul.set(rx, ry, rz, 'YXZ')
    _qDelta.setFromEuler(_eul)
    // Transform delta into world space: rootQ * delta * inv(rootQ)
    const qWorldDelta = _rootQ.clone().multiply(_qDelta).multiply(_rootQ.clone().invert())
    applyWorldDelta(bone, qWorldDelta)
    bone.updateMatrixWorld(true)
  }

  const headObj = bHead || root
  const chestObj = bChest || root

  function pose(t, P = {}) {
    const {
      hip = 0.916,
      yaw = 0.34,
      hipYaw = null,
      chestYaw = null,
      bend = 0.08,
      tilt = 0,
      clavicleLift = 0,
      shift = 0,
      forward = 0,
      look = 0,
      feet = [
        [-0.23, 0.10, -0.22],
        [0.23, 0.10, 0.23],
      ],
      grip = [-0.39, 1.03, 0.34],
      facing = [-0.22, 0.82, 0.65],
      cover = [0.29, 1.24, 0.48],
      normal = [0.36, 0.04, 1],
      swing = -0.7,
      hit = 0,
      blink = 0,
      brow = 0.3,
      grit = 0.1,
      aPose = false,
    } = P

    for (const m of materials) {
      if (m.uniforms?.heat) m.uniforms.heat.value = hit
    }

    setMorph('Blink', blink)
    setMorph('BrowFurrow', brow)
    setMorph('BattleGrit', grit)

    if (aPose) {
      clipMode = null
      resetToRest()
      if (weaponMount) weaponMount.quaternion.identity()
      if (shieldMount) shieldMount.quaternion.identity()
      root.updateMatrixWorld(true)
      return
    }

    if (clipMode && actions[clipMode]) {
      mixer.setTime(t % max(0.1, actions[clipMode].getClip().duration))
      root.updateMatrixWorld(true)
      return
    }

    resetToRest()
    root.updateMatrixWorld(true)

    const breath = 0.008 * sin(t * 2.85)
    const pYaw = hipYaw !== null ? hipYaw : yaw * 0.52
    const cYaw = chestYaw !== null ? chestYaw : yaw * 0.48

    // 1. Pelvis -> Spine -> Chest -> Neck -> Head chain (in exact character-root space!)
    if (bHips) {
      const r = rest.get(bHips)
      // Drop hips cleanly in root space
      bHips.position.set(r.pos.x + shift, r.pos.y + (hip - 0.90), r.pos.z + forward)
      rotateInRootSpace(bHips, bend * 0.15, pYaw, tilt * 0.15)
    }
    rotateInRootSpace(bSpine, bend * 0.42 + breath, cYaw * 0.45, tilt * 0.42)
    rotateInRootSpace(bChest, bend * 0.45 + breath, cYaw * 0.55, tilt * 0.42)
    rotateInRootSpace(bNeck, -bend * 0.25, (look - (pYaw + cYaw) * 0.42), -tilt * 0.24)
    rotateInRootSpace(bHead, -bend * 0.38 - 0.03, (look - (pYaw + cYaw) * 0.50), -tilt * 0.32)

    // Subtle clavicle elevation on windup coil
    if (bClavR) rotateInRootSpace(bClavR, 0, 0, -clavicleLift * 2.5)
    if (bClavL) rotateInRootSpace(bClavL, 0, 0, clavicleLift * 0.8)

    // 2. Exact 2-Bone World-Space IK for BOTH LEGS (knees bend forward +Z & slightly out!)
    solve2BoneIK(bThighR, bShinR, bFootR, lenThighR, lenShinR, new V(...feet[0]), new V(-0.52, 0, 1))
    solve2BoneIK(bThighL, bShinL, bFootL, lenThighL, lenShinL, new V(...feet[1]), new V(0.52, 0, 1))

    // 3. Exact 2-Bone World-Space IK for BOTH ARMS (elbows point outward & back-down!)
    solve2BoneIK(bUpperArmR, bForeArmR, bHandR, lenUpperArmR, lenForeArmR, new V(...grip), new V(-0.85, -1, -0.55))
    solve2BoneIK(bUpperArmL, bForeArmL, bHandL, lenUpperArmL, lenForeArmL, new V(...cover), new V(0.85, -1, -0.55))

    // 4. Orient WeaponMount & ShieldMount in character-root space so Talwar blade & Lotus Shield match duel choreography 100%!
    root.updateMatrixWorld(true)
    if (weaponMount && bHandR) {
      bHandR.getWorldQuaternion(_qParent)
      root.getWorldQuaternion(_rootQ)
      const qBladeLocal = new T.Quaternion().setFromUnitVectors(_up, new V(...facing).normalize())
      const qSwing = new T.Quaternion().setFromAxisAngle(_up, swing)
      qBladeLocal.multiply(qSwing)
      // worldTarget = rootQ * qBladeLocal
      weaponMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qBladeLocal)
    }

    if (shieldMount && bHandL) {
      bHandL.getWorldQuaternion(_qParent)
      root.getWorldQuaternion(_rootQ)
      const qShieldLocal = new T.Quaternion().setFromUnitVectors(_front, new V(...normal).normalize())
      shieldMount.quaternion.copy(_qParent).invert().multiply(_rootQ).multiply(qShieldLocal)
    }

    root.updateMatrixWorld(true)
  }

  pose(0)
  return {
    id,
    label,
    root,
    model,
    head: headObj,
    chest: chestObj,
    scarfAnchor,
    weapon: weaponMount,
    guard: shieldMount,
    legs: [{ end: bFootR || root }, { end: bFootL || root }],
    size: 1,
    pose,
    mixer,
    actions,
    setClip,
    materials,
    setOutlineVisible(v) {
      for (const ol of outlines) ol.visible = v
    },
    setFaceSmooth(v) {
      for (const m of materials) {
        if (m.uniforms?.uFaceSmooth) m.uniforms.uFaceSmooth.value = v
      }
    },
    setRimStrength(v) {
      for (const m of materials) {
        if (m.uniforms?.uRimStrength) m.uniforms.uRimStrength.value = v
      }
    },
  }
}
