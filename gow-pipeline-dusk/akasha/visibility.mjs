// Compact the static ranges in stable order. The eye and the puddle see
// different rows. Neither changes placement or the full host-shadow bake.
import * as T from 'three'

function collectRecords(o, matrixVersionSource = o.instanceMatrix) {
 const g = o.geometry
 const out = []
 out.push({ kind: 0, key: null, baseAttr: o.instanceMatrix, verAttr: matrixVersionSource, baseArr: o.instanceMatrix.array, n: o.instanceMatrix.itemSize })
 if (o.instanceColor) {
  out.push({ kind: 1, key: null, baseAttr: o.instanceColor, verAttr: o.instanceColor, baseArr: o.instanceColor.array, n: o.instanceColor.itemSize })
 }
 for (const [key, attr] of Object.entries(g.attributes)) {
  if (attr.isInstancedBufferAttribute) {
   out.push({ kind: 2, key, baseAttr: attr, verAttr: attr, baseArr: attr.array, n: attr.itemSize })
  }
 }
 const count = o.count
 if (out.some(r => r.baseAttr.meshPerAttribute !== 1 || r.baseAttr.count !== count)) {
  throw Error('Invalid instance span ' + o.name)
 }
 return out
}

function makeSlot(records, count) {
 const attrs = records.map(({ baseAttr, baseArr, n }) => {
  const arr = new baseArr.constructor(baseArr.length)
  const attr = new T.InstancedBufferAttribute(arr, n, baseAttr.normalized)
  attr.name = baseAttr.name
  attr.gpuType = baseAttr.gpuType
  attr.setUsage(T.DynamicDrawUsage)
  return attr
 })
 return {
  attrs,
  arrays: attrs.map(a => a.array),
  lastIds: new Uint32Array(count),
  lastKept: -1,
  baseVersions: new Int32Array(records.length).fill(-1),
 }
}

function bindRecords(o, records, attrs) {
 const gAttrs = o.geometry.attributes
 for (let r = 0; r < records.length; r++) {
  const rec = records[r]
  const attr = attrs ? attrs[r] : rec.baseAttr
  if (rec.kind === 0) o.instanceMatrix = attr
  else if (rec.kind === 1) o.instanceColor = attr
  else gAttrs[rec.key] = attr
 }
}

function packStream(src, dst, ids, kept, n) {
 if (n === 16) {
  for (let i = 0, b = 0; i < kept; i++, b += 16) {
   const a = ids[i] * 16
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]; dst[b + 3] = src[a + 3]
   dst[b + 4] = src[a + 4]; dst[b + 5] = src[a + 5]; dst[b + 6] = src[a + 6]; dst[b + 7] = src[a + 7]
   dst[b + 8] = src[a + 8]; dst[b + 9] = src[a + 9]; dst[b + 10] = src[a + 10]; dst[b + 11] = src[a + 11]
   dst[b + 12] = src[a + 12]; dst[b + 13] = src[a + 13]; dst[b + 14] = src[a + 14]; dst[b + 15] = src[a + 15]
  }
 } else if (n === 4) {
  for (let i = 0, b = 0; i < kept; i++, b += 4) {
   const a = ids[i] * 4
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]; dst[b + 3] = src[a + 3]
  }
 } else if (n === 3) {
  for (let i = 0, b = 0; i < kept; i++, b += 3) {
   const a = ids[i] * 3
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]
  }
 } else {
  for (let i = 0, b = 0; i < kept; i++) {
   const a = ids[i] * n
   for (let j = 0; j < n; j++) dst[b++] = src[a + j]
  }
 }
}

function makeTarget(o, matrixVersionSource, defaultVisible) {
 const records = collectRecords(o, matrixVersionSource)
 const count = o.count
 const slots = [makeSlot(records, count), makeSlot(records, count)]
 const before = o.frustumCulled
 let swapped = false
 let changed = false
 function apply(ids, kept, slotIdx) {
  changed = true
  o.frustumCulled = false
  if (!kept) {
   o.visible = false
   o.count = 0
   return
  }
  o.visible = true
  o.count = kept
  if (kept === count) {
   if (swapped) {
    bindRecords(o, records, null)
    swapped = false
   }
   return
  }
  const slot = slots[slotIdx]
  let same = kept === slot.lastKept
  if (same) {
   const bv = slot.baseVersions
   for (let r = 0; r < records.length; r++) {
    if (records[r].verAttr.version !== bv[r]) { same = false; break }
   }
  }
  if (same) {
   const prev = slot.lastIds
   for (let i = 0; i < kept; i++) {
    if (ids[i] !== prev[i]) { same = false; break }
   }
  }
  bindRecords(o, records, slot.attrs)
  swapped = true
  if (same) return
  slot.lastIds.set(ids.subarray(0, kept))
  slot.lastKept = kept
  for (let r = 0; r < records.length; r++) {
   const rec = records[r]
   slot.baseVersions[r] = rec.verAttr.version
   packStream(rec.baseArr, slot.arrays[r], ids, kept, rec.n)
   const attr = slot.attrs[r]
   attr.clearUpdateRanges()
   attr.addUpdateRange(0, kept * rec.n)
   attr.needsUpdate = true
  }
 }
 function restore() {
  if (!changed) return
  changed = false
  o.frustumCulled = before
  o.visible = defaultVisible
  o.count = count
  if (swapped) {
   bindRecords(o, records, null)
   swapped = false
  }
 }
 return { apply, restore }
}

function buildExtents(o, light, needScale) {
 const { geometry: g, instanceMatrix, count } = o
 // Three computes the sort centre lazily, even with frustumCulled off.
 // Seed it from all placements so a first partial draw cannot shrink it.
 if (!o.boundingSphere) o.computeBoundingSphere()
 if (!g.boundingSphere) g.computeBoundingSphere()
 const scaleInv = needScale ? new Float32Array(count) : null
 const extent = new Float32Array(count * 5)
 const m = new T.Matrix4(), s = new T.Sphere()
 const herb = o.name === 'Parched grass'
 const pad = o.userData.envelope
 let minX = Infinity, minY = Infinity, minZ = Infinity
 let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
 let maxRay = 0
 for (let i = 0; i < count; i++) {
  o.getMatrixAt(i, m)
  m.premultiply(o.matrixWorld)
  s.copy(g.boundingSphere).applyMatrix4(m)
  const scale = m.getMaxScaleOnAxis()
  if (scaleInv) scaleInv[i] = 1 / scale
  const margin = pad * scale + (herb ? .071 : .035)
  const r = s.radius + margin
  const k = i * 5
  const { x, y, z } = s.center
  extent[k] = x; extent[k + 1] = y; extent[k + 2] = z; extent[k + 3] = r
  // A stem outside the frame can still break up a beam on the mud. Sweep
  // the caster to the field's lower envelope and include the PCF footprint.
  const ray = o.castShadow ? Math.max(0, y + r + (Math.abs(x) < 6 && z > -17 ? .13 : .98)) / light.y : 0
  extent[k + 4] = ray
  if (ray > maxRay) maxRay = ray
  if (x - r < minX) minX = x - r
  if (x + r > maxX) maxX = x + r
  if (y - r < minY) minY = y - r
  if (y + r > maxY) maxY = y + r
  if (z - r < minZ) minZ = z - r
  if (z + r > maxZ) maxZ = z + r
 }
 const bx = .5 * (minX + maxX), by = .5 * (minY + maxY), bz = .5 * (minZ + maxZ)
 let br = 0
 for (let i = 0, k = 0; i < count; i++, k += 5) {
  const dx = extent[k] - bx, dy = extent[k + 1] - by, dz = extent[k + 2] - bz
  const reach = Math.sqrt(dx * dx + dy * dy + dz * dz) + extent[k + 3]
  if (reach > br) br = reach
 }
 return { extent, scaleInv, removed: o.userData.trunkBase ? instanceMatrix.array : null, bx, by, bz, br, maxRay }
}

function batchReject(planes, bx, by, bz, br, ray) {
 const extra = ray > 0 ? .12 : 0
 for (let j = 0; j < 30; j += 5) {
  const d = planes[j] * bx + planes[j + 1] * by + planes[j + 2] * bz + planes[j + 3] + br
  if (d < 0 && d + planes[j + 4] * ray + extra < 0) return true
 }
 return false
}

function batchInside(planes, bx, by, bz, br) {
 for (let j = 0; j < 30; j += 5) {
  if (planes[j] * bx + planes[j + 1] * by + planes[j + 2] * bz + planes[j + 3] < br) return false
 }
 return true
}

// Lower-detail stand-ins share immutable vertex buffers and the material.
// Instance matrices and attributes are different for each view and level.
function retinueGrades(source, light) {
 const { geometry: g } = source
 const { geometry: lowParts } = source.userData.lowDetail
 const lowGeo = new T.BufferGeometry()
 for (const [k, a] of Object.entries(lowParts.attributes)) lowGeo.setAttribute(k, a)
 for (const [k, a] of Object.entries(g.attributes)) {
  if (a.isInstancedBufferAttribute) lowGeo.setAttribute(k, a.clone())
 }
 lowGeo.setIndex(lowParts.index)
 lowGeo.computeBoundingSphere()
 const low = new T.InstancedMesh(lowGeo, source.material, source.count)
 low.name = source.name
 low.instanceMatrix = new T.InstancedBufferAttribute(source.instanceMatrix.array, 16)
 low.instanceColor = source.instanceColor?.clone() ?? null
 low.castShadow = source.castShadow
 low.receiveShadow = source.receiveShadow
 low.customDepthMaterial = source.customDepthMaterial
 low.userData.regiment = source.userData.regiment
 low.userData.envelope = source.userData.envelope
 low.userData.lodPeer = source
 low.layers.set(9)
 low.visible = false
 low.matrixAutoUpdate = false
 low.matrix.copy(source.matrix)
 source.parent.add(low)
 low.updateMatrixWorld(true)
 if (!low.boundingSphere) low.computeBoundingSphere()
 // Main pass draws full-detail source on layer 0; shadow map (layers 0+9)
 // casts from the 12K-tri low proxy on layer 9; mirror draws low on layer 0.
 const origCastShadow = source.castShadow
 const targets = [makeTarget(source, source.instanceMatrix, true), makeTarget(low, source.instanceMatrix, false)]
 const { extent, removed, bx, by, bz, br, maxRay } = buildExtents(source, light, false)
 const count = source.count
 const ids = new Uint32Array(count)
 const nearIds = new Uint32Array(count)
 const farIds = new Uint32Array(count)
 let participating = false
 return {
  select(planes, shadow, layers, eye, pitch, options, _unit, isMirror) {
   if (!source.visible || !source.layers.test(layers)) return
   participating = true
   const slotIdx = shadow ? 0 : 1
   if (batchReject(planes, bx, by, bz, br, shadow ? maxRay : 0)) {
    targets[0].apply(ids, 0, slotIdx)
    targets[1].apply(ids, 0, slotIdx)
    return
   }
   let kept = 0
   if (!removed && batchInside(planes, bx, by, bz, br)) {
    for (let i = 0; i < count; i++) ids[kept++] = i
   } else {
    const p0 = planes[0], p1 = planes[1], p2 = planes[2], p3 = planes[3], p4 = planes[4]
    const p5 = planes[5], p6 = planes[6], p7 = planes[7], p8 = planes[8], p9 = planes[9]
    const p10 = planes[10], p11 = planes[11], p12 = planes[12], p13 = planes[13], p14 = planes[14]
    const p15 = planes[15], p16 = planes[16], p17 = planes[17], p18 = planes[18], p19 = planes[19]
    const p20 = planes[20], p21 = planes[21], p22 = planes[22], p23 = planes[23], p24 = planes[24]
    const p25 = planes[25], p26 = planes[26], p27 = planes[27], p28 = planes[28], p29 = planes[29]
    if (shadow && maxRay > 0) {
     for (let i = 0, k = 0; i < count; i++, k += 5) {
      if (removed && removed[i * 16 + 13] < -22.) continue
      const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3], ray = extent[k + 4]
      const extra = ray > 0 ? .12 : 0
      let d = p0 * x + p1 * y + p2 * z + p3 + r
      if (d < 0 && d + p4 * ray + extra < 0) continue
      d = p5 * x + p6 * y + p7 * z + p8 + r
      if (d < 0 && d + p9 * ray + extra < 0) continue
      d = p10 * x + p11 * y + p12 * z + p13 + r
      if (d < 0 && d + p14 * ray + extra < 0) continue
      d = p15 * x + p16 * y + p17 * z + p18 + r
      if (d < 0 && d + p19 * ray + extra < 0) continue
      d = p20 * x + p21 * y + p22 * z + p23 + r
      if (d < 0 && d + p24 * ray + extra < 0) continue
      d = p25 * x + p26 * y + p27 * z + p28 + r
      if (d < 0 && d + p29 * ray + extra < 0) continue
      ids[kept++] = i
     }
    } else {
     for (let i = 0, k = 0; i < count; i++, k += 5) {
      if (removed && removed[i * 16 + 13] < -22.) continue
      const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3]
      if (p0 * x + p1 * y + p2 * z + p3 + r < 0) continue
      if (p5 * x + p6 * y + p7 * z + p8 + r < 0) continue
      if (p10 * x + p11 * y + p12 * z + p13 + r < 0) continue
      if (p15 * x + p16 * y + p17 * z + p18 + r < 0) continue
      if (p20 * x + p21 * y + p22 * z + p23 + r < 0) continue
      if (p25 * x + p26 * y + p27 * z + p28 + r < 0) continue
      ids[kept++] = i
     }
    }
   }
   const useProxy = options.retinueLod !== false && pitch !== 0
   if (isMirror && useProxy) {
    // Draw low-detail 12K proxy in the half-res rippled mirror reflection.
    low.layers.set(0)
    targets[0].apply(ids, 0, slotIdx)
    targets[1].apply(ids, kept, slotIdx)
   } else if (shadow && useProxy && options.retinueMainLod) {
    // Auto/Balanced: use full 52K mesh within 12 m, 12K proxy for distant outer-ring soldiers.
    const ex = eye.x, ey = eye.y, ez = eye.z
    let nNear = 0, nFar = 0
    for (let j = 0; j < kept; j++) {
     const id = ids[j], k = id * 5
     const dx = extent[k] - ex, dy = extent[k + 1] - ey, dz = extent[k + 2] - ez
     if (dx * dx + dy * dy + dz * dz < 144) nearIds[nNear++] = id
     else farIds[nFar++] = id
    }
    source.castShadow = origCastShadow
    low.castShadow = origCastShadow
    low.layers.set(0)
    targets[0].apply(nearIds, nNear, slotIdx)
    targets[1].apply(farIds, nFar, slotIdx)
   } else if (shadow && useProxy && origCastShadow) {
    // Main pass draws full 52K source (no shadow); shadow map draws 12K proxy on layer 9.
    source.castShadow = false
    low.layers.set(9)
    targets[0].apply(ids, kept, slotIdx)
    targets[1].apply(ids, kept, slotIdx)
   } else {
    source.castShadow = origCastShadow
    low.layers.set(9)
    targets[0].apply(ids, kept, slotIdx)
    targets[1].apply(ids, 0, slotIdx)
   }
  },
  restore() {
   if (!participating) return
   source.castShadow = origCastShadow
   low.layers.set(9)
   targets[0].restore()
   targets[1].restore()
   participating = false
  }
 }
}

function ranges(source, light) {
 const { geometry: g } = source
 if (source.userData.collect) return source.userData.collect()
 if (source.userData.lowDetail) return retinueGrades(source, light)
 const grades = g.userData.grades
 if (!grades) return packet(source, light)
 const meshes = [source]
 for (const { index } of grades) {
  const geo = new T.BufferGeometry()
  for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, a.isInstancedBufferAttribute ? a.clone() : a)
  geo.setIndex(index)
  const o = new T.InstancedMesh(geo, source.material, source.count)
  o.name = source.name
  // A road opening can hide an entire tree after the levels have been
  // created. Read the same unfiltered poses for every grade. Each still
  // keeps its own attribute and compact upload buffer.
  o.instanceMatrix = new T.InstancedBufferAttribute(source.instanceMatrix.array, 16)
  if (source.userData.trunkBase) o.userData.trunkBase = source.userData.trunkBase
  o.instanceColor = source.instanceColor?.clone() ?? null
  o.castShadow = source.castShadow
  o.receiveShadow = source.receiveShadow
  o.customDepthMaterial = source.customDepthMaterial
  o.userData.envelope = source.userData.envelope
  o.layers.mask = source.layers.mask
  o.visible = false
  o.matrixAutoUpdate = false
  o.matrix.copy(source.matrix)
  source.parent.add(o)
  o.updateMatrixWorld(true)
  meshes.push(o)
 }
 const original = g.index
 let casting = null, participating = false
 const count = source.count
 const targets = meshes.map((o, i) => {
  // One texel on the field shadow represents 13 mm on the ground.
  const base = o.geometry.index
  if (o.castShadow) {
   o.onBeforeShadow = () => { if (casting) o.geometry.index = casting }
   o.onAfterShadow = () => { o.geometry.index = base }
  }
  if (!o.boundingSphere) o.computeBoundingSphere()
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
  return makeTarget(o, source.instanceMatrix, i === 0)
 })
 const { extent, scaleInv, removed, bx, by, bz, br, maxRay } = buildExtents(source, light, true)
 const cuts = grades.map(gr => gr.pitch)
 const numGrades = meshes.length
 const gradeIds = meshes.map(() => new Uint32Array(count))
 const gradeKept = new Int32Array(numGrades)
 const cut0 = cuts[0] ?? Infinity
 const cut1 = cuts[1] ?? Infinity

 return {
  select(planes, shadow, layers, eye, pitch, options) {
   if (!source.visible || !source.layers.test(layers)) return
   const cast = g.userData.canopy ? (options.leafCaster ?? 2) : options.grassCaster
   casting = pitch === 0 || cast === 0 ? original : grades[cast === 2 ? 1 : 0].index
   participating = true
   const slotIdx = shadow ? 0 : 1
   if (batchReject(planes, bx, by, bz, br, shadow ? maxRay : 0)) {
    for (let m = 0; m < numGrades; m++) targets[m].apply(gradeIds[m], 0, slotIdx)
    return
   }
   gradeKept.fill(0)
   const p0 = planes[0], p1 = planes[1], p2 = planes[2], p3 = planes[3], p4 = planes[4]
   const p5 = planes[5], p6 = planes[6], p7 = planes[7], p8 = planes[8], p9 = planes[9]
   const p10 = planes[10], p11 = planes[11], p12 = planes[12], p13 = planes[13], p14 = planes[14]
   const p15 = planes[15], p16 = planes[16], p17 = planes[17], p18 = planes[18], p19 = planes[19]
   const p20 = planes[20], p21 = planes[21], p22 = planes[22], p23 = planes[23], p24 = planes[24]
   const p25 = planes[25], p26 = planes[26], p27 = planes[27], p28 = planes[28], p29 = planes[29]
   const ex = eye.x, ey = eye.y, ez = eye.z
   const ids0 = gradeIds[0], ids1 = gradeIds[1], ids2 = gradeIds[2]
   if (shadow) {
    for (let i = 0, k = 0; i < count; i++, k += 5) {
     if (removed && removed[i * 16 + 13] < -22.) continue
     const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3], ray = extent[k + 4]
     const extra = ray > 0 ? .12 : 0
     let d = p0 * x + p1 * y + p2 * z + p3 + r
     if (d < 0 && d + p4 * ray + extra < 0) continue
     d = p5 * x + p6 * y + p7 * z + p8 + r
     if (d < 0 && d + p9 * ray + extra < 0) continue
     d = p10 * x + p11 * y + p12 * z + p13 + r
     if (d < 0 && d + p14 * ray + extra < 0) continue
     d = p15 * x + p16 * y + p17 * z + p18 + r
     if (d < 0 && d + p19 * ray + extra < 0) continue
     d = p20 * x + p21 * y + p22 * z + p23 + r
     if (d < 0 && d + p24 * ray + extra < 0) continue
     d = p25 * x + p26 * y + p27 * z + p28 + r
     if (d < 0 && d + p29 * ray + extra < 0) continue
     const dx = x - ex, dy = y - ey, dz = z - ez
     const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - r * .32
     const error = pitch * (dist > .01 ? dist : .01) * scaleInv[i]
     if (numGrades === 3) {
      if (error < cut0) ids0[gradeKept[0]++] = i
      else if (error < cut1) ids1[gradeKept[1]++] = i
      else ids2[gradeKept[2]++] = i
     } else {
      let gIdx = 0
      while (gIdx < cuts.length && error >= cuts[gIdx]) gIdx++
      gradeIds[gIdx][gradeKept[gIdx]++] = i
     }
    }
   } else {
    for (let i = 0, k = 0; i < count; i++, k += 5) {
     if (removed && removed[i * 16 + 13] < -22.) continue
     const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3]
     if (p0 * x + p1 * y + p2 * z + p3 + r < 0) continue
     if (p5 * x + p6 * y + p7 * z + p8 + r < 0) continue
     if (p10 * x + p11 * y + p12 * z + p13 + r < 0) continue
     if (p15 * x + p16 * y + p17 * z + p18 + r < 0) continue
     if (p20 * x + p21 * y + p22 * z + p23 + r < 0) continue
     if (p25 * x + p26 * y + p27 * z + p28 + r < 0) continue
     const dx = x - ex, dy = y - ey, dz = z - ez
     const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - r * .32
     const error = pitch * (dist > .01 ? dist : .01) * scaleInv[i]
     if (numGrades === 3) {
      if (error < cut0) ids0[gradeKept[0]++] = i
      else if (error < cut1) ids1[gradeKept[1]++] = i
      else ids2[gradeKept[2]++] = i
     } else {
      let gIdx = 0
      while (gIdx < cuts.length && error >= cuts[gIdx]) gIdx++
      gradeIds[gIdx][gradeKept[gIdx]++] = i
     }
    }
   }
   for (let m = 0; m < numGrades; m++) targets[m].apply(gradeIds[m], gradeKept[m], slotIdx)
  },
  restore() {
   if (!participating) return
   for (let m = 0; m < numGrades; m++) targets[m].restore()
   participating = false
   casting = null
  }
 }
}

function packet(o, light) {
 const count = o.count
 const target = makeTarget(o, o.instanceMatrix, true)
 const { extent, removed, bx, by, bz, br, maxRay } = buildExtents(o, light, false)
 const ids = new Uint32Array(count)
 function select(planes, shadow, layers) {
  if (!o.visible || !o.layers.test(layers)) return
  const slotIdx = shadow ? 0 : 1
  if (batchReject(planes, bx, by, bz, br, shadow ? maxRay : 0)) {
   target.apply(ids, 0, slotIdx)
   return
  }
  if (!removed && batchInside(planes, bx, by, bz, br)) {
   target.apply(ids, count, slotIdx)
   return
  }
  let kept = 0
  const p0 = planes[0], p1 = planes[1], p2 = planes[2], p3 = planes[3], p4 = planes[4]
  const p5 = planes[5], p6 = planes[6], p7 = planes[7], p8 = planes[8], p9 = planes[9]
  const p10 = planes[10], p11 = planes[11], p12 = planes[12], p13 = planes[13], p14 = planes[14]
  const p15 = planes[15], p16 = planes[16], p17 = planes[17], p18 = planes[18], p19 = planes[19]
  const p20 = planes[20], p21 = planes[21], p22 = planes[22], p23 = planes[23], p24 = planes[24]
  const p25 = planes[25], p26 = planes[26], p27 = planes[27], p28 = planes[28], p29 = planes[29]
  if (shadow && maxRay > 0) {
   for (let i = 0, k = 0; i < count; i++, k += 5) {
    if (removed && removed[i * 16 + 13] < -22.) continue
    const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3], ray = extent[k + 4]
    const extra = ray > 0 ? .12 : 0
    let d = p0 * x + p1 * y + p2 * z + p3 + r
    if (d < 0 && d + p4 * ray + extra < 0) continue
    d = p5 * x + p6 * y + p7 * z + p8 + r
    if (d < 0 && d + p9 * ray + extra < 0) continue
    d = p10 * x + p11 * y + p12 * z + p13 + r
    if (d < 0 && d + p14 * ray + extra < 0) continue
    d = p15 * x + p16 * y + p17 * z + p18 + r
    if (d < 0 && d + p19 * ray + extra < 0) continue
    d = p20 * x + p21 * y + p22 * z + p23 + r
    if (d < 0 && d + p24 * ray + extra < 0) continue
    d = p25 * x + p26 * y + p27 * z + p28 + r
    if (d < 0 && d + p29 * ray + extra < 0) continue
    ids[kept++] = i
   }
  } else {
   for (let i = 0, k = 0; i < count; i++, k += 5) {
    if (removed && removed[i * 16 + 13] < -22.) continue
    const x = extent[k], y = extent[k + 1], z = extent[k + 2], r = extent[k + 3]
    if (p0 * x + p1 * y + p2 * z + p3 + r < 0) continue
    if (p5 * x + p6 * y + p7 * z + p8 + r < 0) continue
    if (p10 * x + p11 * y + p12 * z + p13 + r < 0) continue
    if (p15 * x + p16 * y + p17 * z + p18 + r < 0) continue
    if (p20 * x + p21 * y + p22 * z + p23 + r < 0) continue
    if (p25 * x + p26 * y + p27 * z + p28 + r < 0) continue
    ids[kept++] = i
   }
  }
  target.apply(ids, kept, slotIdx)
 }
 return { select, restore: target.restore }
}

const SHADOW_MICRO_PIECES = new Set([
 'waves', 'wisps', 'whorls', 'silhouette', 'roots', 'eyebrows', 'brows',
 'lashes', 'cilia', 'contact', 'oral', 'cavity', 'eye', 'beard', 'filaments', 'temples',
])

function isFastShadowSkip(o) {
 if (!o.isMesh) return false
 const n = o.name || ''
 return n === 'Parched grass' || n === 'Broken arrows' || n === 'Flint and sandstone' ||
  n.startsWith('Windbreak •') || n.startsWith('Thorn scrub') || n.startsWith('Guidons •') ||
  n.startsWith('Kuru file •') || SHADOW_MICRO_PIECES.has(o.userData?.portraitPiece)
}

export function visibility(scene, light) {
 scene.updateMatrixWorld(true)
 const meshes = []
 scene.traverse(o => {
  if (o.isInstancedMesh && o.userData.envelope != null) meshes.push(o)
 })
 const batches = meshes.map(o => ranges(o, light))
 // Collect AFTER ranges() so all generated LOD InstancedMesh clones are included.
 const fastShadowSkip = []
 scene.traverse(o => {
  if (isFastShadowSkip(o) && o.castShadow) fastShadowSkip.push(o)
 })
 const earth = scene.getObjectByName('Kurukshetra earth')
 const terrain = earth?.userData.terrain
 const eye = new T.Vector3()
 const vp = new T.Matrix4(), volume = new T.Frustum()
 const planes = new Float32Array(30)
 const mutedCasters = []
 return function draw(renderer, camera, options, secondary = false) {
  if (options.culling === false) { renderer.render(scene, camera); return }
  vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  volume.setFromProjectionMatrix(vp)
  const vpPlanes = volume.planes
  for (let j = 0; j < 6; j++) {
   const p = vpPlanes[j], n = p.normal, k = j * 5
   planes[k] = n.x; planes[k + 1] = n.y; planes[k + 2] = n.z
   planes[k + 3] = p.constant
   const dot = -(n.x * light.x + n.y * light.y + n.z * light.z)
   planes[k + 4] = dot > 0 ? dot : 0
  }
  const drawTerrain = Boolean(terrain && earth.visible && earth.layers.test(camera.layers))
  const isMirror = secondary && renderer.getRenderTarget()?.texture?.name === 'Rain • reflected field'
  mutedCasters.length = 0
  try {
   eye.setFromMatrixPosition(camera.matrixWorld)
   const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
   const weight = options.pixelError === 0 ? 0 : options.grassError ?? .44
   const unit = 2 * (camera.userData.aperture != null ? .39 : 1) / Math.abs(camera.projectionMatrix.elements[5]) / h
   if (drawTerrain) terrain.select(volume, eye, unit, options, camera)
   const pitch = weight * unit
   const shadow = !secondary
   const layers = camera.layers
   for (let i = 0; i < batches.length; i++) batches[i].select(planes, shadow, layers, eye, pitch, options, unit, isMirror)
   if (shadow && options.fastShadow) {
    for (let i = 0; i < fastShadowSkip.length; i++) {
     const o = fastShadowSkip[i]
     if (o.castShadow) { o.castShadow = false; mutedCasters.push(o) }
    }
   }
   renderer.render(scene, camera)
  } finally {
   for (let i = 0; i < mutedCasters.length; i++) mutedCasters[i].castShadow = true
   mutedCasters.length = 0
   if (drawTerrain) terrain.restore()
   for (let i = 0; i < batches.length; i++) batches[i].restore()
  }
 }
}
