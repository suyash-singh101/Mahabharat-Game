import {gameModel,stageMedia} from './delivery/client.mjs'
import {yieldTask} from './akasha/loading.mjs'
import {raiseStandards} from './akasha/flying-silk.mjs'
import {wheelwind} from './akasha/wheelwind.mjs'
import {loadRanges} from './akasha/distance.mjs'
import {kundala} from './akasha/kundala.mjs'
import {reserve} from './akasha/reserve.mjs'
import {flank} from './akasha/deployment.mjs'
import {retinue,retinueSource} from './akasha/retinue.mjs'
import {prepareStorage,portraitImages} from './akasha/storage.mjs'
import {muster,portraitSource} from './akasha/faces.mjs'
import {lashes} from './akasha/lashes.mjs'
import {waterFilm} from './akasha/tears.mjs'
import {thermal,sites as pyres} from './akasha/agni.mjs'
import {gajaSource,elephants} from './akasha/gaja.mjs'
import {ratha} from './akasha/ratha.mjs'
import {spiral,cutSilk} from './akasha/vyuha.mjs'
import {dhoti} from './akasha/dhoti.mjs'
import {uttariya} from './akasha/ribbon.mjs'
import {groomPortrait} from './akasha/coiffure.mjs'
import {lineDhal} from './akasha/grip.mjs'
import {forgeTalwar} from './akasha/talwar.mjs'
import {loadRelief,applyRelief} from './akasha/patina.mjs'
import {surround} from './landscape.mjs'
import {loadNative} from './native-rig/actor.mjs'
import {createCombat} from './combat.mjs'
import {buildArmy} from './enemy-line.mjs'
import motionCurves from './idle.json'
import {bindPortrait,blendCollar} from './portrait.js'
import * as THREE from 'three'
import { loadGpuTexture } from './akasha/ktx2.mjs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { prepareMaterials, createCalibrationMaterials, updateMaterialUniforms } from './materials.js'

const V = THREE.Vector3
const PI = Math.PI
const TAU = 2 * PI
const up = new V(0, 1, 0)
const { clamp, degToRad, lerp } = THREE.MathUtils
const ease = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b)
const bell = (x, width) => Math.exp(-(x * x) / (width * width))
const list = value => Array.isArray(value) ? value : [value]

function group(parent, name, x = 0, y = 0, z = 0) {
  const result = new THREE.Group()
  result.name = name
  result.position.set(x, y, z)
  parent?.add(result)
  return result
}

function mesh(parent, name, geometry, material, x = 0, y = 0, z = 0) {
  const result = new THREE.Mesh(geometry, material)
  result.name = name
  result.position.set(x, y, z)
  result.castShadow = result.receiveShadow = true
  parent.add(result)
  return result
}

function tube(points, radius, segments = 24, sides = 7) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new V(...point)))
  return new THREE.TubeGeometry(curve, segments, radius, sides)
}

// Static fittings are baked into one draw per finish. For the ranks the finish
// is a vertex color, so an entire articulated silhouette becomes one instance.
class Carving {
  parts = new Map()

  add(geo, finish, x = 0, y = 0, z = 0, rotation) {
    if (rotation) geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    geo.translate(x, y, z)
    if (typeof finish === 'number') {
      const color = new THREE.Color(finish)
      const data = new Float32Array(geo.attributes.position.count * 3)
      for (let i = 0; i < data.length; i += 3) color.toArray(data, i)
      geo.setAttribute('color', new THREE.BufferAttribute(data, 3))
      finish = null
    }
    if (!this.parts.has(finish)) this.parts.set(finish, [])
    this.parts.get(finish).push(geo)
  }

  oval(finish, x, y, z, rx, ry, rz, segments = 10, rotation) {
    const g = new THREE.SphereGeometry(1, segments, Math.max(4, Math.floor(segments * 0.6)))
    this.add(g.scale(rx, ry, rz), finish, x, y, z, rotation)
  }

  rod(finish, a, b, bottom, top = bottom, sides = 8) {
    const dir = new V(...b).sub(new V(...a))
    const mid = new V(...a).addScaledVector(dir, 0.5)
    const shape = new THREE.CylinderGeometry(top, bottom, dir.length(), sides)
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()))
    this.add(shape, finish, mid.x, mid.y, mid.z)
  }

  ring(finish, x, y, z, radius, wire, segments = 64, sides = 8, rotation) {
    this.add(new THREE.TorusGeometry(radius, wire, sides, segments), finish, x, y, z, rotation)
  }

  joined(finish = null) {
    const parts = this.parts.get(finish)
    if (parts.length === 1) return parts[0]
    const result = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return result
  }

  mount(parent) {
    for (const finish of this.parts.keys()) mesh(parent, finish.name, this.joined(finish), finish)
  }
}

// The GLB loader owns embedded images. Some are superseded by companion maps,
// so keep them in the same lifetime as the final, visible stage materials.
function stageResources(root, bridge) {
  const borrowed = new Set(Object.values(bridge?.textures ?? {}).flatMap(set => Object.values(set)))
  const textures = new Set()
  const materials = new Set()
  let disposed = false

  function remember(mat) {
    if (!mat) return
    materials.add(mat)
    for (const value of Object.values(mat)) {
      if (value?.isTexture && value !== mat.envMap && !borrowed.has(value)) textures.add(value)
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.visible = false
    root.removeFromParent()
    const geometries = new Set(), skeletons = new Set(), images = new Set()
    root.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry)
      if (obj.skeleton) skeletons.add(obj.skeleton)
      if (obj.material) list(obj.material).forEach(remember)
      remember(obj.customDepthMaterial)
      if (obj.isInstancedMesh || obj.isLight) obj.dispose?.()
    })
    for (const geometry of geometries) geometry.dispose()
    for (const skeleton of skeletons) skeleton.dispose()
    for (const material of materials) material.dispose()
    for (const texture of textures) {
      texture.dispose()
      if (texture.image?.close) images.add(texture.image)
    }
    for (const image of images) image.close()
    textures.clear()
    materials.clear()
    root.clear()
  }

  return { textures, remember, dispose, portraits:portraitImages() }
}

function boundsOf(object) {
  object.parent?.updateWorldMatrix(true, false)
  object.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(object, true)
}

// The top edge of the Ultra neck protrudes through the separate chin even
// at rest. Tuck the forward lip inward, feathering over the upper 14 mm.
function fitLegacyNeck(geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const p = geometry.attributes.position, top = geometry.boundingBox.max.y
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i)
    if (y <= top - 0.014 || z <= 0.06) continue
    p.setZ(i, lerp(z, 0.06, 0.32 * ease(top - 0.014, top - 0.004, y)))
  }
  p.needsUpdate = true
}

async function loadHero(parent, ps4, resources, portrait) {
  const path = '/gow-pipeline-dusk/assets/Abhimanyu.glb'
  const companions = {}
  const requests = []
  if (!ps4) {
    for (const part of portrait ? ['body'] : ['body','head']) {
      for (const channel of ['orm', 'bump']) {
        const key = part + '_' + channel
        requests.push(loadGpuTexture('/charge-ultra/models/abhimanyu_' + key + '.png', tex => {
          tex.name = 'Abhimanyu ' + key
          tex.flipY = false
          tex.colorSpace = THREE.NoColorSpace
          tex.anisotropy = 8
        }).then(tex => {
          resources.textures.add(tex)
          companions[key] = tex
        }))
      }
    }
  }
  const [glb, ...maps] = await Promise.allSettled([gameModel(new GLTFLoader().register(resources.portraits.plugin),path), ...requests])
  if (glb.status === 'rejected') throw glb.reason
  const model = glb.value.scene
  parent.add(model)
  model.traverse(node=>{
    const src=glb.value.parser.associations.get(node)?.nodes
    if(src!=null)node.userData.castIndex=src
  })
  const failed = maps.find(result => result.status === 'rejected')
  if (failed) throw failed.reason
  model.traverse(obj => {
    if (!obj.isMesh) return
    if (!ps4 && obj.name === 'Abhimanyu_GoWBody') fitLegacyNeck(obj.geometry)
    // Keep the legacy placeholders out of both the crest test and the two
    // material upgrade passes. The PS4 export owns its authored hair.
    if (!ps4 && /haircard/i.test(obj.name) && obj.name !== 'Warrior hair cards') {
      obj.visible = false
      obj.userData.legacyHairCard = true
    }
    obj.castShadow = obj.receiveShadow = true
    if (obj.isSkinnedMesh) obj.frustumCulled = false
    for (const mat of list(obj.material)) {
      resources.remember(mat)
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace
        mat.map.anisotropy = 8
      }
      if (ps4 || obj.userData.portraitPiece) continue
      const match = /Abhimanyu_(?:GoW)?(Body|Head)(?:PBR)?/i.exec(mat.name + ' ' + obj.name)
      if (!match) continue
      const part = match[1].toLowerCase()
      const orm = companions[part + '_orm']
      mat.aoMap = mat.metalnessMap = mat.roughnessMap = orm
      mat.roughness = mat.metalness = 1
      mat.aoMapIntensity = part === 'head' ? 0.69 : 0.8
      // The legacy export placed a scalar Blender bump image in the normal
      // slot. Three chooses the normal branch first if both slots are present.
      mat.normalMap = null
      mat.bumpMap = companions[part + '_bump']
      mat.bumpScale = part === 'head' ? 0.0045 : 0.009
    }
  })
  return model
}

function rigOf(model) {
  const bones = new Map()
  let hasHair = false, headMesh
  model.traverse(obj => {
    if (obj.isBone || /headsocket/i.test(obj.name)) {
      // GLTFLoader sanitizes dots out of node names.
      bones.set(obj.name.replace(/[._]/g, '').toLowerCase(), obj)
    }
    if (!obj.isMesh || obj.userData.legacyHairCard) return
    const names = list(obj.material).map(m => m.name)
    if (/gowhead|mat_skin_head/i.test(obj.name + ' ' + names)) headMesh = obj
    // The upgrade reveals authored hair even when the GLB starts it hidden.
    if (names.some(name => /mat_hair_/i.test(name))) hasHair = true
  })
  return { bone: name => bones.get(name.toLowerCase()), hasHair, headMesh }
}

function orient(obj, worldRotation) {
  const parent = obj.parent.getWorldQuaternion(new THREE.Quaternion())
  obj.quaternion.copy(parent.invert()).multiply(worldRotation)
  obj.updateMatrixWorld(true)
}

function aim(bone, child, target) {
  if (!bone || !child) return
  const axis = child.getWorldPosition(new V()).sub(bone.getWorldPosition(new V()))
  if (axis.lengthSq() < 1e-10) return
  const turn = new THREE.Quaternion().setFromUnitVectors(axis.normalize(), target.normalize())
  orient(bone, turn.multiply(bone.getWorldQuaternion(new THREE.Quaternion())))
}

function readyPose(model, rig, legacy) {
  const { bone } = rig
  const breathe = []
  // Apply rotations in character space, independent of Blender bone roll.
  function pose(name, pitch, yaw, roll, rise, glance) {
    const joint = bone(name)
    if (!joint) return
    const delta = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
    orient(joint, delta.multiply(joint.getWorldQuaternion(new THREE.Quaternion())))
    const inv = joint.getWorldQuaternion(new THREE.Quaternion()).invert()
    breathe.push({ joint, base: joint.quaternion.clone(), rise, glance,
      x: new V(1, 0, 0).applyQuaternion(inv), y: up.clone().applyQuaternion(inv) })
  }
  pose('spine', 0.035, 0.065, -0.019, 0.006, 0.002)
  pose('chest', -0.058, 0.041, 0.022, -0.014, 0.004)
  // The two skin envelopes meet just under the jaw. Let the torso carry
  // the breathing motion and keep the glance almost entirely horizontal.
  pose('neck', 0, -0.035, 0, 0, 0.003)
  pose('head', 0, -0.068, 0, 0.001, 0.011)
  const legs = []
  for (const side of ['L', 'R']) {
    const upper = bone('upperarm' + side), elbow = bone('forearm' + side)
    const hand = bone('hand' + side), left = side === 'L'
    const sign = Math.sign(upper?.getWorldPosition(new V()).x) || (left ? 1 : -1)
    aim(upper, elbow, new V(sign * (left ? 0.55 : 0.42), -1, left ? 0.08 : -0.20))
    aim(elbow, hand, left ? new V(-sign * 0.11, -0.45, 0.92) : new V(sign * 0.26, -0.88, 0.54))
    const thigh = bone('thigh' + side), shin = bone('shin' + side), foot = bone('foot' + side)
    if (!thigh || !shin || !foot) continue
    const level = foot.getWorldQuaternion(new THREE.Quaternion())
    const step = left ? 0.124 : -0.124
    aim(thigh, shin, new V(sign * 0.145, -1, 0.13 + step))
    aim(shin, foot, new V(sign * 0.145, -1, -0.13 + step))
    orient(foot, level)
    legs.push(thigh)
  }
  if (legs.length === 2) plantFeet(model, legs)

  // The old asset's accessories have Blender socket axes, with the shield
  // facing the ground and the sword pointing backward in the bind pose.
  if (legacy) {
    const shield = model.getObjectByName('Abhimanyu_LotusShield')
    const blade = model.getObjectByName('Abhimanyu_Talwar')
    const quiver = model.getObjectByName('Abhimanyu_Quiver')
    if (shield) orient(shield, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.17, 0.28, -0.15)))
    if (blade) {
      aimAxis(blade, new V(-0.46, -0.59, -0.67))
      blade.rotateY(degToRad(-81))
    }
    if (quiver) aimAxis(quiver, new V(-0.69, 0.68, -0.16))
  }

  // Use the recorded deviations as a light layer on our own ready pose.
  const variations=[]
  model.updateMatrixWorld(true)
  for(const [name,seq] of Object.entries(motionCurves)){
    const joint=bone(name.toLowerCase())
    if(!joint)throw Error('No idle bone '+name)
    const orig=joint.getWorldQuaternion(new THREE.Quaternion())
    variations.push({joint,seq,orig,amount:/^(?:Chest|Neck|Spine|Head)$/.test(name)?.20:.38})
  }
  const inc=new THREE.Quaternion(),next=new THREE.Quaternion(),inv=new THREE.Quaternion()
  const rigBase=new THREE.Quaternion(),idrot=new THREE.Quaternion()
  function layer(t){
    let at=(t%15)*30, i=Math.floor(at)
    model.getWorldQuaternion(rigBase)
    for(const {joint,seq,orig,amount} of variations){
      inc.fromArray(seq[i]).slerp(next.fromArray(seq[i+1]),at-i)
      inc.normalize().slerp(idrot,1-amount)
      joint.parent.getWorldQuaternion(inv).invert()
      joint.quaternion.copy(inv).multiply(rigBase).multiply(inc).multiply(orig).normalize()
    }
  }
  const face = rig.headMesh
  const expressions = face?.morphTargetDictionary
  function morph(name, amount) {
    if (expressions?.[name] !== undefined) face.morphTargetInfluences[expressions[name]] = amount
  }
  morph('BrowFurrow', 0.32)
  morph('BattleGrit', 0.09)
  const q = new THREE.Quaternion()
  return time => {
    layer(time)
    const cycle = Math.sin(1.75 * time), scan = Math.sin(0.66 * time)
    for (const { joint, base, x, y, rise, glance } of breathe) {
      joint.quaternion.multiply(q.setFromAxisAngle(x, rise * cycle))
        .multiply(q.setFromAxisAngle(y, glance * scan))
    }
    morph('Blink', 0.94 * bell((time + 1.25) % 5.7 - 2.85, 0.054))
  }
}

function aimAxis(obj, direction) {
  orient(obj, new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()))
}

// Measure the skinned soles, since the lowest heel vertices can have a
// substantial shin weight. Translate each chain as a unit to preserve lengths.
function plantFeet(model, legs) {
  const contact = [Infinity, Infinity], point = new V()
  const owner = new Map()
  legs.forEach((leg, i) => leg.traverse(joint => owner.set(joint, i)))
  model.updateMatrixWorld(true)
  model.traverse(obj => {
    if (!obj.isSkinnedMesh) return
    const indices = obj.geometry.attributes.skinIndex
    const sides = obj.skeleton.bones.map(joint => owner.get(joint))
    for (let i = 0; i < indices.count; i++) {
      const side = sides[indices.getX(i)]
      if (side === undefined) continue
      obj.getVertexPosition(i, point).applyMatrix4(obj.matrixWorld)
      contact[side] = Math.min(contact[side], point.y)
    }
  })
  if (!contact.every(Number.isFinite)) return
  legs.forEach((leg, i) => {
    leg.getWorldPosition(point)
    point.y += Math.min(...contact) - contact[i]
    leg.position.copy(leg.parent.worldToLocal(point))
    leg.updateMatrixWorld(true)
  })
}

// A card is a curved, cambered ribbon, not a plane rotated about its root.
// The longitudinal coordinate increases monotonically on every ribbon.
function locks(parent, material, studio) {
  const count = studio ? 54 : 72, rows = 17, cols = 4
  const p = [], uv = [], triangles = [], lockId = [], flow = []
  for (let i = 0; i < count; i++) {
    const phase = i * 2.399963
    const wave = Math.sin(phase)
    const temple = !studio && i >= 24 && i < 56
    const side = i < 40 ? -1 : 1
    const control = []
    if (studio) {
      const layer = Math.floor(i / 18)
      const x = ((i % 18 + 0.5) / 9 - 1) * 0.96
      const radial = Math.sqrt(1 - 0.82 * x * x)
      const depth = 1.04 + 0.104 * layer + 0.061 * wave
      // Fall over the rounded forehead, then flare to the viewer's right.
      const bend = 0.083 * Math.cos(phase * 1.7)
      control.push([x * 0.63 - 0.16, 0.75 * radial, -0.52 + layer * 0.15],
        [x * 0.90 - 0.18, 0.99 * radial * depth, 0.13 + bend],
        [x * 1.06 - 0.12, (0.64 + bend) * radial, 0.84 * radial * depth],
        [x * 1.16 + 0.055 + 0.078 * wave, -0.05 + bend, radial * depth],
        [x * 1.19 + 0.24 - 0.07 * wave, -0.61 - 0.055 * wave, radial * (depth - 0.08)],
        [x * 1.06 + 0.37 + 0.19 * wave, -1.43 + 0.16 * layer + 0.13 * x + 0.15 * wave,
          (0.57 + 0.17 * layer) * radial])
    } else if (i < 24) {
      // Two staggered sweeps start inside the forehead curls. The crest
      // follows the head ellipsoid, with the free ends pointing downwind.
      const layer = Math.floor(i / 12)
      const x = (i % 12 - 5.75 + 0.5 * layer) * 0.137
      const radial = Math.sqrt(1 - x * x) * (1 - 0.058 * ease(0.32, 0.76, Math.abs(x)))
      const lift = 0.951 + 0.038 * layer + 0.021 * wave
      control.push([0.88 * x - 0.08, 0.57 * radial, 0.66 * radial - 0.11 * layer],
        [0.94 * x - 0.045, 0.90 * radial * lift, 0.42 * radial - 0.06 * layer],
        [x, radial * lift, 0.03 + 0.055 * wave],
        [x + 0.065, 0.86 * radial * lift, -0.55 * radial],
        [x + 0.10, 0.48 * radial, -0.91 * radial],
        [x * 0.92 + 0.14 + 0.05 * wave, -0.14 - 0.16 * layer + 0.11 * wave, -1.07 * radial])
    } else if (temple) {
      // Shorter ringlets curl in front of the ears. Each successive lock
      // sweeps further back, following the narrowing skull behind the ear.
      const rank = ((i - 24) % 16) / 15
      const z = 0.65 - 1.05 * rank
      const flank = side * Math.sqrt(1 - 0.82 * z * z)
      control.push([flank * 0.61, 0.54 + 0.06 * wave, 0.88 * z],
        [flank * 0.91, 0.36 + 0.055 * wave, z - 0.075],
        [flank * (0.99 + 0.026 * wave), 0.16 + 0.055 * wave, z - 0.14],
        [flank * (0.94 + 0.047 * wave), -0.08 - 0.13 * rank, z - 0.19 + 0.045 * wave],
        [flank * (0.76 + 0.06 * wave) + 0.023, -0.33 - 0.25 * rank + 0.08 * wave, z - 0.31],
        [flank * 0.71 + 0.045 + 0.064 * wave, -0.44 - 0.35 * rank + 0.11 * wave, z - 0.51])
    } else {
      const x = (i - 63.5) * 0.10
      const back = -Math.sqrt(1 - x * x)
      control.push([x, 0.47, back * 0.74],
        [x + 0.03, 0.20, back * 0.99],
        [x + 0.065, -0.13, back * (1.02 + 0.035 * wave)],
        [x * 0.91 + 0.07, -0.47, back * 0.91],
        [x * 0.87 + 0.15 + 0.05 * wave, -0.79 + 0.14 * wave, back - 0.10])
    }
    const path = new THREE.CatmullRomCurve3(control.map(point => new V(...point)))
    for (let row = 0; row < rows; row++) {
      const t = row / (rows - 1), center = path.getPoint(t), tangent = path.getTangent(t)
      // Follow the local scalp tangent plane even at the outer edges. A
      // horizontal cross section leaves squared corners above the curls.
      const across = studio ? new V(1, 0, 0).addScaledVector(tangent, -tangent.x)
        : new V().crossVectors(tangent, center)
      across.normalize().applyAxisAngle(tangent, (studio ? 0.22 : 0.105) * Math.sin(phase + t * 4.4))
      const arch = new V().crossVectors(across, tangent).normalize()
      const width = (studio ? 0.24 : temple ? 0.135 : 0.185) * (1.08 + 0.16 * wave) * (1 - 0.83 * t ** 2.7)
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1)
        const point = center.clone().addScaledVector(across, (u - 0.5) * width)
          .addScaledVector(arch, -0.12 * width * Math.sin(PI * u))
        p.push(point.x, point.y, point.z)
        flow.push(tangent.x, tangent.y, tangent.z)
        uv.push(u, t)
        lockId.push((0.5 + i * 0.61803398875) % 1)
        if (row && j) {
          const k = p.length / 3 - 1
          triangles.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols)
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.Float32BufferAttribute(p, 3)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('gowLock', new THREE.Float32BufferAttribute(lockId, 1))
  geo.setAttribute('gowFlow', new THREE.Float32BufferAttribute(flow, 3))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  const cards = mesh(parent, 'Warrior hair cards', geo, material)
  cards.userData.cardCount = count
  if (studio) return cards

  pos.setUsage(THREE.DynamicDrawUsage)
  const rest = pos.array.slice()
  // Move shared positions, so visible coverage, shadow coverage and the box
  // queried by the portrait camera always describe the same strands.
  let previousTime
  return time => {
    if (time === previousTime) return
    previousTime = time
    for (let i = 0; i < count; i++) {
      for (let row = 1; row < rows; row++) {
        const t = row / (rows - 1), phase = time * 2.7 + i * 0.39 - 4.2 * t
        const dx = (0.028 * Math.sin(phase) + 0.016 * Math.sin(0.74 * time)) * t * t
        const dz = 0.025 * Math.cos(1.38 * phase) * t * t
        for (let k = (i * rows + row) * cols * 3, end = k + cols * 3; k < end; k += 3) {
          pos.array[k] = rest[k] + dx
          pos.array[k + 2] = rest[k + 2] + dz
        }
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}

function addCrest(model, rig) {
  if (rig.hasHair) return null
  const anchor = rig.bone('headsocket') ?? rig.bone('head') ?? model
  const body = boundsOf(model)
  const height = body.max.y - body.min.y
  const head = rig.headMesh ? boundsOf(rig.headMesh) : null
  const size = head?.getSize(new V())
  const separateHead = size && size.y > 0.08 * height && size.y < 0.29 * height
  const center = separateHead ? head.getCenter(new V()) : new V(0, body.max.y, 0)
  const radii = separateHead ? new V(size.x * 0.49, size.y * 0.42, size.z * 0.50)
    : new V(0.059, 0.075, 0.071).multiplyScalar(height)
  center.y = (separateHead ? head.max.y : body.max.y) - radii.y
  const cap = group(anchor, 'Swept crest')
  cap.matrixAutoUpdate = false
  // Convert a neutral head ellipsoid into bone space once. Compensate full
  // scale and roll, including a rotated/scaled attachment empty.
  cap.matrix.makeScale(radii.x, radii.y, radii.z).setPosition(center)
  cap.matrix.premultiply(anchor.matrixWorld.clone().invert())
  cap.matrixWorldNeedsUpdate = true
  const hair = new THREE.MeshPhysicalMaterial({
    name: 'MAT_Hair_Cards', color: 0x22140d, roughness: 0.58, envMapIntensity: 0.65,
  })
  return locks(cap, hair, false)
}

async function abhimanyu(root, giBridge, froxelFog, resources, ps4, portrait=false, reference=null) {
  const hero = group(root, 'Abhimanyu')
  const fit = group(hero, 'Metre scale')
  const model = await loadHero(fit, ps4, resources, portrait)
  model.updateMatrixWorld(true)
  const rig = rigOf(model)
  const flutter = portrait ? null : addCrest(model, rig)
  await yieldTask()
  const features = portrait ? bindPortrait(model,giBridge,resources,portrait!=='Casting',portrait==='After') : null
  const idle = readyPose(model, rig, !ps4)
  idle(0)
  flutter?.(0)
  await prepareMaterials(model, giBridge, froxelFog)

  if(portrait)blendCollar(model)
  await yieldTask()
  const posed = boundsOf(fit)
  const height = posed.max.y - posed.min.y
  if (!(height > 0 && Number.isFinite(height))) throw new Error('Abhimanyu has no measurable posed height')
  const scale = reference?.scale ?? (1.78 / height)
  fit.scale.setScalar(scale)
  fit.position.y = reference?.y ?? (-posed.min.y * scale)
  hero.position.set(-0.25, 0, 0)
  hero.rotation.y = degToRad(24)
  hero.updateMatrixWorld(true)

  return {
    model, frame: {scale,y:fit.position.y}, root:hero, features,
    animate(time,camera,toggles) { idle(time); flutter?.(time); features?.update(time,camera,toggles) },
    bounds() {
      const box = boundsOf(hero)
      const head = rig.bone('head') ?? rig.bone('headsocket')
      box.headWorldPos = head?.getWorldPosition(new V()) ?? box.getCenter(new V()).setY(box.max.y - 0.17)
      return box
    },
  }
}

function tracks(terrain) {
  // Keep the inside rut off the hero's planted foot. Bend left before the
  // broken wheel and recover gradually toward the far end of the valley.
  const lane = z => 0.55 + 1.2 * ease(-2.86, 2.3, z) + 0.27 * ease(4, 11, -z)
    - 0.56 * ease(11, 22, -z)
  function axle(z) {
    // terrain's local forward vector is (sin(heading), -cos(heading)).
    const heading = Math.atan2(lane(z - 0.01) - lane(z + 0.01), 0.02)
    terrain?.stampWheelPair?.(lane(z), z, heading)
  }
  // Overlap even on the outside of the bend. Let the terrain fade the
  // final cuts into the -22 m texture boundary.
  const start = 4.0, end = -21.5, intervals = Math.ceil((start - end) / 0.30)
  for (let i = 0; i <= intervals; i++) axle(lerp(start, end, i / intervals))

  // Four uneven beats per gallop, followed by a longer airborne interval.
  // Vary reach and lateral drift independently as the horse rounds the bend.
  for (const [startZ, drift, reach] of [
    [-0.93, 0.23, 1.00], [-4.97, -0.10, 1.13], [-9.58, 0.12, 0.94],
    [-13.46, 0.01, 1.18], [-18.69, -0.14, 1.06],
  ]) {
    for (const [offset, beat] of [[0.12, 0], [-0.15, 0.39], [0.18, 1.49], [-0.10, 2.06]]) {
      const z = startZ - beat * reach
      const x = lane(z) + drift + offset + 0.055 * Math.sin(4.71 * z)
      terrain?.stampFootstep?.(x, z)
    }
  }
  // Join heel and toe into a longer boot sole. The warrior veers right
  // across the gap between gallops, turning the leading foot with the step.
  for (const [x, z, toeOut] of [
    [0.64, -0.67, 0.013], [0.37, -1.38, -0.019], [0.55, -2.06, 0.018],
    [0.36, -2.81, -0.008], [0.73, -3.46, 0.048], [0.81, -4.32, 0.023],
  ]) {
    terrain?.stampFootstep?.(x, z + 0.06)
    terrain?.stampFootstep?.(x + toeOut, z - 0.06)
  }

  let elapsed = 0, travel = 0
  return (dt, enabled) => {
    if (!enabled) return
    elapsed += dt
    if (elapsed >= 0.25) {
      elapsed %= 0.25
      axle(-13 + travel)
      travel = (travel + 0.4) % 10
    }
  }
}

function propMaterials(bridge) {
  const loader = new THREE.TextureLoader()
  function surface(set, name, color, metalness, roughness, strength) {
    const get = channel => {
      const map = bridge?.textures?.[set]?.[channel]
      if (map) return map
      const tex = loader.load('/charge-ultra/tex/' + set + '_' + channel + '.png')
      tex.flipY = false
      tex.colorSpace = channel === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.wrapS = tex.wrapT = set === 'shield' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
      tex.anisotropy = 8
      return tex
    }
    const orm = get('orm')
    return new THREE.MeshStandardMaterial({
      name, color, metalness, roughness, map: get('albedo'), normalMap: get('normal'),
      normalScale: new THREE.Vector2(strength, strength),
      roughnessMap: orm, metalnessMap: orm, aoMap: orm, aoMapIntensity: 0.62,
    })
  }
  return {
    wood: surface('wood', 'Sal timber', new THREE.Color(1.45, 1.16, 0.94), 0, 0.96, 0.83),
    brass: surface('bronze', 'GoW_AntiqueBronze', new THREE.Color(3.05, 2.22, 1.07), 1, 0.48, 0.63),
    hide: surface('shield', 'GoW_IndigoShieldLeather', new THREE.Color(1.2, 1.13, 1.3), 0.53, 1, 0.62),
    point: new THREE.MeshStandardMaterial({
      name: 'GoW_DamascusSteel', color: 0x979599, roughness: 0.31, metalness: 0.92,
    }),
  }
}

function wreckage(root, bridge) {
  const prop = group(root, 'Chariot wreck and dhal', 1.45, 0, -0.8)
  const { wood, brass, hide, point } = propMaterials(bridge)
  const wheel = group(prop, 'Bound timber wheel', 0.76, 0.505, -0.41)
  wheel.rotation.set(-0.17, -0.58, 0.074)
  const rim = new Carving()
  rim.ring(wood, 0, 0, 0, 0.464, 0.053, 96, 12)
  rim.ring(brass, 0, 0, 0, 0.509, 0.014, 96)
  rim.ring(brass, 0, 0, 0.046, 0.457, 0.009, 96)
  rim.ring(brass, 0, 0, 0.031, 0.424, 0.009, 96)
  rim.rod(wood, [0,0,-0.25], [0,0,0.108], 0.087, 0.097, 32)
  rim.rod(brass, [0,0,0.076], [0,0,0.137], 0.105, 0.064, 32)
  rim.oval(brass, 0, 0, 0.139, 0.045, 0.045, 0.024, 20)
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, x = Math.cos(a), y = Math.sin(a)
    const radial = (r, z = 0) => [r * x, r * y, z]
    rim.rod(wood, radial(0.064), radial(0.438), 0.031, 0.016, 8)
    rim.rod(brass, radial(0.101), radial(0.15), 0.033, 0.026)
    rim.rod(brass, radial(0.385), radial(0.421), 0.021, 0.025)
    rim.oval(brass, ...radial(0.478, 0.05), 0.013, 0.013, 0.01, 8)
    rim.oval(brass, ...radial(0.465, 0.053), 0.011, 0.034, 0.006, 10, [0, 0, a])
  }
  rim.mount(wheel)

  const shield = group(prop, 'Sunburst guard', 0.635, 0.324, -0.095)
  shield.rotation.set(-0.33, -0.47, -0.25)
  const boss = new Carving()
  const bowl = new THREE.CircleGeometry(0.327, 96)
  // Turn the flat disk into a lathed shell, keeping the painted roundel's
  // planar UV chart concentric with the brass bosses.
  const shell = new THREE.SphereGeometry(1, 96, 28, 0, TAU, 0, PI / 2).rotateX(PI / 2)
  shell.scale(0.327, 0.327, 0.108)
  const { position, uv } = shell.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / 0.654, 0.5 + position.getY(i) / 0.654)
  }
  boss.add(shell, hide)
  boss.add(bowl.rotateY(PI), wood)
  boss.ring(brass, 0, 0, 0.008, 0.325, 0.015)
  boss.ring(brass, 0, 0, 0.042, 0.305, 0.005)
  boss.ring(brass, 0, 0, 0.102, 0.111, 0.005)
  boss.oval(brass, 0, 0, 0.103, 0.071, 0.071, 0.052, 24)
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32, x = Math.cos(a), y = Math.sin(a)
    boss.oval(brass, x * 0.285, y * 0.285, 0.055, 0.008, 0.008, 0.007, 8)
    if (i % 8 === 4) boss.oval(brass, x * 0.174, y * 0.174, 0.09, 0.031, 0.031, 0.028, 16)
    if (i % 2 === 0) {
      boss.oval(brass, x * 0.09, y * 0.09, 0.106, 0.025, 0.009, 0.006, 10, [0,0,a])
    }
  }
  boss.mount(shield)

  const rack = new Carving()
  rack.add(new THREE.BoxGeometry(0.91, 0.115, 0.106), wood, 0.31, 0.145, 0.02, [0,0.07,0.17])
  rack.add(new THREE.BoxGeometry(0.83, 0.083, 0.082), wood, 0.32, 0.365, -0.25, [0,-0.08,0.56])
  for (let k = 0; k < 4; k++) {
    rack.add(new THREE.BoxGeometry(0.041, 0.123, 0.114), brass, 0.263 + 0.14 * k,
      0.139 + 0.024 * k, 0.024 - 0.01 * k, [0,0.07,0.17])
  }
  const butt = new V(0.15, 0.008, 0.265), axis = new V(0.17, 1, -0.21).normalize()
  const shaft = t => butt.clone().addScaledVector(axis, t).toArray()
  rack.rod(wood, shaft(0), shaft(1.84), 0.023, 0.017, 14)
  for (const t of [0.02,0.56,0.61,1.53,1.61,1.66]) rack.rod(brass, shaft(t), shaft(t + 0.039), 0.024, 0.023, 14)
  rack.rod(point, shaft(1.73), shaft(1.86), 0.027, 0.037, 8)
  rack.rod(point, shaft(1.86), shaft(2.17), 0.054, 0.001, 4)
  rack.rod(brass, shaft(1.82), shaft(1.87), 0.037, 0.039, 10)
  rack.mount(group(prop, 'Splintered rails', 0.45, 0, -0.285))
}

const umber = 0x39291e, iron = 0x29232a, copper = 0x916039, ochre = 0xd49138, madder = 0x972421

function warrior(detailed) {
  const f = new Carving()
  const sides = detailed ? 8 : 5
  f.rod(iron, [0,0.79,0], [0,1.37,0], 0.14, 0.225, sides)
  f.rod(madder, [0,0.57,0], [0,0.97,0], 0.25, 0.146, sides)
  f.oval(umber, 0, 1.52, 0, 0.123, 0.157, 0.124, sides)
  f.oval(copper, 0, 1.611, 0, 0.15, 0.108, 0.153, sides)
  f.rod(ochre, [0,1.68,0], [0,1.81,-0.037], 0.05, 0.007, 5)
  for (const s of [-1, 1]) {
    f.rod(umber, [0.161*s,0,-0.1*s], [0.09*s,0.76,0], 0.056, 0.091, 5)
    f.rod(umber, [s*0.178,1.322,0], [s*0.291,1.04,0.15], 0.079, 0.055, 5)
    if (detailed) f.oval(copper, s*0.172, 1.36, 0, 0.115, 0.096, 0.136, 7)
  }
  f.oval(copper, 0.159, 1.028, 0.234, 0.286, 0.286, 0.068, detailed ? 12 : 7, [0,0.3,0])
  if (detailed) {
    f.ring(ochre, 0.161, 1.028, 0.242, 0.275, 0.014, 16, 4, [0,0.3,0])
    f.oval(ochre, 0.18, 1.028, 0.297, 0.062, 0.062, 0.04, 7)
    f.rod(umber, [-0.29,1.04,0.15], [-0.33,1.34,0.22], 0.052, 0.038, 5)
  }
  return f.joined()
}

function elephant() {
  const f = new Carving()
  const hide = 0x3e393b, ivory = 0xd8bc8e
  f.oval(hide, 0, 2.02, -0.21, 1.02, 1.14, 1.68, 12)
  f.oval(hide, 0, 2.41, 1.2, 0.793, 0.804, 0.75, 12)
  f.oval(madder, 0, 2.76, -0.21, 0.96, 0.5, 1.23, 10)
  for (const s of [-1, 1]) {
    for (const z of [-1.13, 0.69]) {
      f.rod(hide, [s*0.63,0,z+s*0.16], [s*0.54,1.92,z], 0.25, 0.351, 7)
      f.rod(copper, [s*0.625,0.27,z+s*0.14], [s*0.625,0.37,z+s*0.14], 0.277, 0.289)
      f.rod(copper, [s*0.69,3.1,z], [s*0.69,4.21,z], 0.066, 0.055)
    }
    f.oval(hide, s * 0.7, 2.29, 0.95, 0.51, 0.79, 0.2, 9, [0,-s * 0.44,s * -0.28])
    f.rod(ivory, [s*0.36,2.18,1.65], [s*0.51,1.88,2.28], 0.112, 0.081)
    f.rod(ivory, [s*0.51,1.88,2.28], [s*0.66,2.08,2.89], 0.081, 0.002)
    f.add(new THREE.BoxGeometry(0.065, 0.93, 1.63), madder, s * 1.0, 2.1, -0.22)
    f.add(new THREE.BoxGeometry(0.086, 0.13, 1.67), ochre, s * 1.0, 1.69, -0.22)
  }
  f.rod(hide, [0,2.4,1.64], [0,1.38,2.02], 0.317, 0.185, 8)
  f.rod(hide, [0,1.45,2.01], [-0.21,0.76,2.18], 0.188, 0.136, 8)
  f.rod(hide, [-0.21,0.79,2.17], [-0.49,0.71,2.47], 0.13, 0.086, 8)
  f.oval(copper, 0, 2.68, 1.82, 0.462, 0.31, 0.105, 10)
  f.add(new THREE.BoxGeometry(1.63, 0.39, 2.05), copper, 0, 3.26, -0.2)
  f.add(new THREE.BoxGeometry(1.72, 0.105, 2.12), ochre, 0, 3.48, -0.2)
  f.rod(madder, [0,4.18,-0.2], [0,4.72,-0.2], 1.55, 0.37, 4)
  f.rod(ochre, [0,4.64,-0.2], [0,5.17,-0.2], 0.128, 0, 6)
  f.oval(iron, 0, 3.61, -0.15, 0.23, 0.44, 0.19)
  f.oval(ochre, 0, 4.0, -0.15, 0.14, 0.13, 0.14)
  return f.joined()
}

function distantCart() {
  const f = new Carving()
  for (const z of [-0.6, 0.6]) {
    f.ring(umber, 0, 0.68, z, 0.63, 0.059, 24, 6)
    f.rod(copper, [0,0.68,z-0.1], [0,0.68,z+0.1], 0.108)
    for (let i = 0; i < 6; i++) {
      const x = 0.62 * Math.cos(i * PI / 6), y = 0.62 * Math.sin(i * PI / 6)
      f.rod(umber, [-x,0.68-y,z], [x,0.68+y,z], 0.028, 0.028, 4)
    }
  }
  f.add(new THREE.BoxGeometry(1.47,0.17,1.12), umber, 0, 0.86, 0)
  f.add(new THREE.BoxGeometry(1.35,0.39,0.95), copper, 0, 1.15, 0)
  f.rod(umber, [-0.69,0.9,0], [-2.42,0.69,0], 0.074, 0.045)
  return f.joined()
}

// Sample the peer's actual static terrain grid without assuming its height
// function or adding any raycasts to the frame loop.
function groundSampler(terrain) {
  if(terrain?.height)return terrain.height
  const p = terrain?.group?.getObjectByName?.('Kurukshetra earth')?.geometry?.attributes.position
  if (!p) return () => 0
  let width = 1
  while (width < p.count && p.getZ(width) === p.getZ(0)) width++
  const height = p.count / width
  if (!Number.isInteger(height) || height < 2 || width < 2) return () => 0
  function lower(value, count, at) {
    let a = 0, b = count - 1
    while (b - a > 1) {
      const k = (a + b) >> 1
      if (at(k) <= value) a = k
      else b = k
    }
    return a
  }
  return (x, z) => {
    const i = lower(x, width, k => p.getX(k))
    const j = lower(z, height, k => p.getZ(k * width))
    const k = i + width * j
    const u = clamp((x - p.getX(k)) / (p.getX(k + 1) - p.getX(k)), 0, 1)
    const v = clamp((z - p.getZ(k)) / (p.getZ(k + width) - p.getZ(k)), 0, 1)
    return lerp(lerp(p.getY(k), p.getY(k + 1), u),
      lerp(p.getY(k + width), p.getY(k + width + 1), u), v)
  }
}

function formation(band, name, geo, mat, copies, cast) {
  if (!copies.length) return
  const draw = new THREE.InstancedMesh(geo, mat, copies.length)
  draw.name = name
  const t = new THREE.Object3D()
  copies.forEach(({ x, y, z, yaw, size, color, pitch = 0, roll = 0 }, i) => {
    t.position.set(x, y, z)
    t.rotation.set(pitch, yaw, roll, 'YXZ')
    t.scale.setScalar(size)
    t.updateMatrix()
    draw.setMatrixAt(i, t.matrix)
    if (color !== undefined) draw.setColorAt(i, new THREE.Color(color))
  })
  draw.castShadow = draw.receiveShadow = cast
  draw.computeBoundingSphere()
  band.add(draw)
}

async function armies(root, terrain, company) {
  const soil = groundSampler(terrain)
  const force=buildArmy(company)
  const infantry = warrior(true), distant = warrior(false), tuskers = elephant()
  const wheel = distantCart(), silk = Array.from({length:6},(_,i)=>cutSilk(i))
  const pole = new Carving()
  pole.rod(umber, [0,0,0], [0,4.35,0], 0.047, 0.028)
  pole.rod(ochre, [0,4.33,0], [0,4.68,0], 0.084, 0, 8)
  for(const h of [4.315,4.254,3.14,3.18,2.73,2.696]){
    pole.rod(ochre,[0,h,0],[0,h+.016,0],.049,.05,8)
  }
  pole.oval(ochre,0,4.366,0,.102,.051,.102)
  pole.oval(ochre,0,4.624,0,.037,.115,.037)
  const staff = pole.joined()
  const spear = new Carving()
  spear.rod(umber, [0,-1.06,0], [0,1.76,0], 0.021, 0.017, 5)
  spear.rod(ochre, [0,1.76,0], [0,2.06,0], 0.058, 0.001, 4)
  const lance = spear.joined()
  const ranks = new THREE.MeshStandardMaterial({
    name: 'Kaurava ranks', vertexColors: true, roughness: 0.64, metalness: 0.22,
  })
  const banner = new THREE.MeshStandardMaterial({
    name: 'MAT_Banner_Madder', roughness: 0.8,
  })
  let seed = 4181
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  // Interleave the two flanks in each draw. All depths are local to one of
  // four fixed roots, leaving an open, widening path toward the setting sun.
  const time={value:0}
  const bands = [
    { depth: 12, inner: 4.52, outer: 14, rows: 2, files: 13, flags: 3, bulls: 0 },
    { depth: 28, inner: 6.25, outer: 25, rows: 3, files: 31, flags: 5, bulls: 3 },
  ]
  for (const [index,{depth,inner,outer,rows,files,flags,bulls}] of bands.entries()){
    const band = group(root, 'Battleline ' + depth + ' m', 0, 0, -depth)
    const shadow = true
    const line = [], standards = [], beasts = [], carts = [], weapons = []
    const scale = [1, 1, 1.12, 1.38][index]
    const place = (x, z, yaw, size, color) => ({
      x, z, yaw, size, color, y: soil(x, z - depth) - 0.045,
    })
    function addSpearman(man) {
      line.push(man)
      const { x, z, yaw, size } = man
      // Pivot each lance in the fist, including in the shadow pass.
      weapons.push({
        x: x + size * (-0.32 * Math.cos(yaw) + 0.205 * Math.sin(yaw)),
        z: z + size * (0.32 * Math.sin(yaw) + 0.205 * Math.cos(yaw)),
        y: man.y + size * 1.22, yaw, size: size * (0.86 + random() * 0.24),
        pitch: random() * 0.33 - 0.11, roll: random() * 0.35 - 0.17,
      })
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < files; i++) {
          // Leave room for the inward tilt of the first man's spear and the
          // half-width of the outermost formation's position jitter.
          const fraction = (i + 0.3 * (j % 2)) / (files - 0.7)
          const x = s * lerp(inner, outer - 0.11, fraction) + (random() - 0.5) * 0.22
          const z = 0.6 - j * 0.84 + random() * 0.38 + fraction ** 2 * (index === 2 ? 5.6 : 0.55)
          const tint = [0xfff2e8, 0xc0a8a5, 0xb5a6af, 0xe8b186][Math.floor(random() * 4)]
          addSpearman(place(x, z, -s * (0.24 + random() * 0.6), scale * (0.88 + random() * 0.24), tint))
        }
      }
      for (let i = 0; i < bulls; i++) {
        const x = s * lerp(inner + 2.43, outer - 1, i / Math.max(1, bulls - 1))
        beasts.push(place(x, -0.78 - random() * 2.2, -s * (0.45 + 0.57 * random()), scale * (0.93 + 0.2 * random())))
      }
      for (let i = 0; i < flags; i++) {
        const x = s * (lerp(inner + 0.43, outer - 0.75, i / (flags - 1)) + 0.86 * random())
        const length = scale * ((index ? .95 : .77) + random() * 0.51)
        standards.push(place(x, -random() * 1.2, -.19 + .19*Math.sin(.55*x) + (random() - 0.5) * .66, length))
      }
      const plan=flank(index,s)
      for(const [i,p] of plan.standards.entries()){
        const at=standards.length-flags+i
        const old=standards[at]
        standards[at]=place(p.x,p.z+depth,old.yaw,old.size)
      }
      if (index === 0) carts.push(s < 0 ? place(-7.39, 1.24, -0.56, 0.93) : place(6.36, 1.58, 0.24, 1.06))
    }
    const old=group(band,'Original ranks')
    formation(old, 'Shield and spear ranks', index === 0 ? infantry : distant, ranks, line, shadow)
    formation(old, 'Raised lances', lance, ranks, weapons, shadow)
    formation(old, 'War elephants and howdahs', tuskers, ranks, beasts, shadow)
    const fresh=group(band,'Kaurava ranks')
    await force.populate({old,fresh,index,depth,rows,files,line,weapons,beasts,lance,shadow,formation,soil})
    formation(old, 'Chariot flank', wheel, ranks, carts, shadow)
    formation(band, 'Standards', staff, ranks, standards, shadow)
    const flagsAtTop = standards.map((p, i) => ({
      ...p, y: p.y + p.size * 4.27, color: [0xc86312,0xa42312,0x402434,0xb4140b,0x771712][(i*3+index)%5],
    }))
    silk.forEach((g,i)=>formation(band,'Company colours',g,banner,flagsAtTop.filter((_,j)=>(j+index)%6===i),shadow))
  }
  const ranksBeyond=spiral(root,soil,{formation,staff,banner,ranks,time,distant:company.distant,mounted:company.mounted})
  const volleys=company.live(root)
  const flights=ranksBeyond.flights
  return {...force,formation:ranksBeyond,flags:{staff,banner:{poles:ranks,silk:banner},silk},tick(t){time.value=t;force.tick(t);volleys(t);for(const f of flights)f.place()}}
}


export async function createKurukshetraStage(scene, giBridge, froxelFog, terrain,{reserves=false,campaignOnly=false,roadAssets,formations,onProgress=()=>{}}={}) {
  const root = group(null, 'Kurukshetra')
  const resources = stageResources(root, giBridge)
  const roll = tracks(terrain)
  terrain.sealTrails?.()
  let portrait
  const castReady=Promise.all([
    campaignOnly?null:abhimanyu(root,giBridge,froxelFog,resources,false,'After',{scale:1,y:0}),
    loadNative(root,giBridge,resources,campaignOnly?geometry=>{portrait=portraitSource(geometry)}:null),
    loadRelief(),gajaSource(),
    ratha(root,groundSampler(terrain),giBridge,'road',roadAssets),thermal(),retinueSource('Retinue',formations),loadRanges(),retinueSource('Yutha',formations),reserves?retinueSource('Reserve'):null,raiseStandards(resources),
  ])
  stageMedia('Enemies/Vanguard-Einherjar.glb')
  const [hero,nativeHero,relief,bull,car,heat,company,detail,mounted,advance]=await castReady
  resources.portraits.clear()
  onProgress(.30,'Forming the ranks')
  await yieldTask()
  const soil=groundSampler(terrain)
  const chariotWake=wheelwind(terrain)
  const locations=pyres.map(([x,z,s])=>new THREE.Vector4(x,soil(x,z)+.076,z,s))
  scene.userData.thermal={heat,locations}
  froxelFog.plumes(locations)
  giBridge.sharedUniforms.uHearth.value=[2,3,9,10].map(i=>locations[i])
  const army=await armies(root,terrain,retinue(company,resources,relief.hammer,terrain.plant,mounted))
  const {staff,banner,silk:cuts}=army.flags
  const closing=advance&&reserve(root,company,advance,resources,relief.hammer,soil,terrain.plant,staff,banner,cuts,formation,terrain,froxelFog)
  army.select(true)
  wreckage(group(root,'Chariot wreck',5.42,0,-.55),giBridge)
  onProgress(.36,'Fitting the armour')
  await yieldTask()
  const fight=await createCombat({hero,nativeHero,scene,root,soil:groundSampler(terrain),portraits:true})
  const silk=uttariya(root,nativeHero)
  const hem=dhoti(root,nativeHero,giBridge)
  stageMedia('Akasha/Striae.ktx2','Akasha/Patra.ktx2','Akasha/Cortex.ktx2',
    'Akasha/Banyan.bin','Dusk/Rail.glb','Dusk/Coals.glb')
  onProgress(.41,'Preparing the elephants')
  await yieldTask()
  const march=await elephants(root,bull,fight,car.driver,scene.userData.footing??soil)
  onProgress(.46,'Fitting the riders')
  await yieldTask()
  const cast=await muster(fight,giBridge,resources,[
    [7,{group:car.driver.root,node:k=>car.driver.root.getObjectByName(k)}],[5,car.archer],...march.crew,
  ],portrait)
  // Journey adds its teams after construction. Give them the same
  // expression rig and occlusion pass as the cast in the central ring.
  root.userData.attachDriver=async(driver,role)=>{
    const id=role==='prince'?10:9
    const unit={group:driver.root,node:k=>driver.root.getObjectByName(k)}
    await cast.board(id,unit)
    march.crew.push([id,unit])
    await prepareMaterials(driver.root,giBridge,froxelFog)
  }
  onProgress(.51,'Dressing the prince')
  const principals=hero?[hero,nativeHero]:[nativeHero]
  for(const actor of principals){
    await yieldTask()
    await groomPortrait(actor.model,giBridge,resources)
    await yieldTask()
    waterFilm(actor.model,resources)
    await yieldTask()
    await lashes(actor.model,resources)
  }
  await yieldTask()
  forgeTalwar(nativeHero.model)
  if(hero){forgeTalwar(hero.model);lineDhal(hero.model)}
  lineDhal(nativeHero.model)
  await yieldTask()
  await prepareMaterials(root,giBridge,froxelFog)
  await yieldTask()
  resources.textures.add(relief.hammer)
  resources.textures.add(relief.hide)
  resources.textures.add(relief.teak)
  resources.textures.add(relief.dermis)
  resources.textures.add(relief.folds)
  applyRelief(root,relief)
  const earrings=principals.map(actor=>kundala(actor,giBridge,resources))
  onProgress(.55,'Planting the grove')
  await yieldTask()
  const landscape=await surround(root,groundSampler(terrain),giBridge.sunLight,terrain.plant,giBridge)
  fight.addEffects({campaignOnly})
  await yieldTask()
  root.userData.pooled=await prepareStorage(root)
  const key=new THREE.PointLight(0xffe0c4,1.26,5.6,2)
  key.name='Bounce off the sand'
  const right=new THREE.Vector3(),towardEye=new THREE.Vector3()
  const rim=giBridge.rimLight
  // Keep the shape of the reflected sky and the sand bounce consistent
  // around the winding road. The sun and the field probe stay world-fixed.
  function lightActor(active,camera,toggles){
    const origin=active.root.position
    const view=camera.matrixWorld.elements
    right.set(view[0],0,view[2]).normalize()
    towardEye.set(-right.z,0,right.x)
    const close=1-THREE.MathUtils.smoothstep(camera.position.distanceTo(origin),2.3,3.8)
    key.intensity=(1.34-.39*close)*(toggles?.bounce??6.19)
    key.position.copy(origin).addScaledVector(right,-.92-.62*close).addScaledVector(towardEye,1.47-.26*close)
    key.position.y+=toggles?.lightY??2.67
    if(toggles?.lightX!=null)key.position.x=origin.x+toggles.lightX
    if(toggles?.lightZ!=null)key.position.z=origin.z+toggles.lightZ
    key.color.set(toggles?.sand??0xffdfc8)
    active.features.setLamp(key.position)
    rim.target.position.copy(origin)
    rim.target.position.y+=1.41
    rim.position.copy(rim.target.position).addScaledVector(right,1.96).addScaledVector(towardEye,-1.58)
    rim.position.y+=1.52
    giBridge.sharedUniforms.uGiRimDir.value.subVectors(rim.position,rim.target.position).normalize()
  }
  root.add(key)
  scene.add(root)
  return {
      root,fight,hero,nativeHero,army,silk,hem,car,detail,chariotWake,crew:march.crew,
      recordPerformance(name,t) {
        fight.poseHero(name,t,t)
        const frame=[]
        hero.model.traverse(o=>{
          if(o.userData.castIndex==null)return
          const i=o.userData.castIndex
          if(o.isBone || o.userData.portraitPiece==='eye'||[0,1,2].includes(i)||/LotusShield|Talwar|Quiver/.test(o.name)){
            frame.push([i,'rotation',o.quaternion.toArray()],[i,'translation',o.position.toArray()])
          }
          if(o.morphTargetInfluences?.length)frame.push([i,'weights',[...o.morphTargetInfluences]])
        })
        return frame
      },

      update(dt,time,camera,toggles,campaign) {
        // The journey poses the same cast and sets the camera before lighting.
        if(!campaign)fight.update(time,camera,dt)
        if(nativeHero.root.visible)nativeHero.plates()
        const state=campaign??fight.boss?.bout?.s
        silk.tick(dt,time,state)
        hem.tick(dt,time,state)
        const active=!hero||nativeHero.root.visible?nativeHero:hero
        cast(time,active)
        for(const tick of earrings)tick(time)
        lightActor(active,camera,toggles)
        landscape(time)
        army.tick(time)
        closing?.(fight.boss?.bout?.s,time,toggles)
        if(!campaign){
          car.update(time,!fight.boss?.active)
          chariotWake({time,elapsed:time,mounted:true},null,[car])
        }
        march(time)
        if(!campaign&&!fight.boss?.active)roll(dt,toggles?.groundTrails!==false)
      },
      dispose:resources.dispose
  }
}


