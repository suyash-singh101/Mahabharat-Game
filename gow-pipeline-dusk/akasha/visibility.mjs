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

function packStream(src, dst, ids, first, end, n) {
 if (n === 16) {
  for (let i = first, b = first * n; i < end; i++, b += 16) {
   const a = ids[i] * 16
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]; dst[b + 3] = src[a + 3]
   dst[b + 4] = src[a + 4]; dst[b + 5] = src[a + 5]; dst[b + 6] = src[a + 6]; dst[b + 7] = src[a + 7]
   dst[b + 8] = src[a + 8]; dst[b + 9] = src[a + 9]; dst[b + 10] = src[a + 10]; dst[b + 11] = src[a + 11]
   dst[b + 12] = src[a + 12]; dst[b + 13] = src[a + 13]; dst[b + 14] = src[a + 14]; dst[b + 15] = src[a + 15]
  }
 } else if (n === 4) {
  for (let i = first, b = first * n; i < end; i++, b += 4) {
   const a = ids[i] * 4
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]; dst[b + 3] = src[a + 3]
  }
 } else if (n === 3) {
  for (let i = first, b = first * n; i < end; i++, b += 3) {
   const a = ids[i] * 3
   dst[b] = src[a]; dst[b + 1] = src[a + 1]; dst[b + 2] = src[a + 2]
  }
 } else {
  for (let i = first, b = first * n; i < end; i++) {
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
  bindRecords(o, records, slot.attrs)
  swapped = true
  // A moving frustum often adds or drops just the last few ranks.
  // Preserve draw order and keep every unchanged row at its old offset.
  const prev = slot.lastIds, common = Math.min(kept, slot.lastKept)
  let first = 0, end = kept
  while (first < common && ids[first] === prev[first]) first++
  if (kept <= common) {
   while (end > first && ids[end - 1] === prev[end - 1]) end--
  }
  for (let i = first; i < end; i++) prev[i] = ids[i]
  slot.lastKept = kept
  for (let r = 0; r < records.length; r++) {
   const rec = records[r], version = rec.verAttr.version
   const refresh = slot.baseVersions[r] !== version
   const start = refresh ? 0 : first, stop = refresh ? kept : end
   if (start === stop) continue
   slot.baseVersions[r] = version
   packStream(rec.baseArr, slot.arrays[r], ids, start, stop, rec.n)
   const attr = slot.attrs[r]
   // Culling or a hidden pass may have skipped an earlier upload.
   // Its pending writes must reach WebGL along with this change.
   const pending = attr.updateRanges[0]
   if (pending) {
    const tail = Math.max(pending.start + pending.count, stop * rec.n)
    pending.start = Math.min(pending.start, start * rec.n)
    pending.count = tail - pending.start
   } else attr.addUpdateRange(start * rec.n, (stop - start) * rec.n)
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

// Foreground, middle and distant soldiers have the same phase, bank and
// footprint. Only their vertex streams and surface representation differ.
function retinueProxy(source, parts, material) {
 const geo = new T.BufferGeometry()
 for (const [k,a] of Object.entries(parts.attributes)) geo.setAttribute(k,a)
 for (const [k,a] of Object.entries(source.geometry.attributes)) {
  if (a.isInstancedBufferAttribute) geo.setAttribute(k,a.clone())
 }
 geo.setIndex(parts.index)
 geo.boundingSphere = parts.boundingSphere
 const mesh = new T.InstancedMesh(geo,material,source.count)
 mesh.name = source.name
 mesh.instanceMatrix = new T.InstancedBufferAttribute(source.instanceMatrix.array,16)
 mesh.instanceColor = source.instanceColor?.clone() ?? null
 mesh.castShadow = source.castShadow
 mesh.receiveShadow = source.receiveShadow
 mesh.customDepthMaterial = source.customDepthMaterial
 mesh.userData.regiment = source.userData.regiment
 mesh.userData.lodPeer = source
 mesh.layers.set(9)
 mesh.visible = false
 mesh.matrixAutoUpdate = false
 mesh.matrix.copy(source.matrix)
 source.parent.add(mesh)
 mesh.updateMatrixWorld(true)
 mesh.computeBoundingSphere()
 return mesh
}

function retinueGrades(source, light) {
 const {lowDetail,fieldDetail,arenaRows} = source.userData
 const mid = lowDetail && retinueProxy(source,lowDetail.geometry,source.material)
 const far = fieldDetail?.geometry && retinueProxy(source,fieldDetail.geometry,fieldDetail.material)
 const meshes = [source,mid,far]
 const targets = meshes.map(o=>o && makeTarget(o,source.instanceMatrix,o===source))
 const {extent,removed,bx,by,bz,br,maxRay,scaleInv} = buildExtents(source,light,true)
 const count = source.count
 const ids = meshes.map(()=>new Uint32Array(count))
 const kept = new Uint32Array(3), previous = new Uint8Array(count)
 const casts = source.castShadow
 let participating = false
 return {
  select(planes,shadow,layers,eye,pitch,options,unit,isMirror) {
   if (!source.visible || !source.layers.test(layers)) return
   participating = true
   kept.fill(0)
   const lod = options.retinueLod !== false && pitch !== 0
   const split = shadow && lod && options.retinueMainLod
   const shadowOnly = shadow && lod && !split && mid && casts
   const reflect = isMirror && lod && mid
   // Fast shadows omit these casters. Sweeping their bounding spheres
   // towards the sun still submitted entire invisible flanks to the eye.
   const sweep = shadow && !options.fastShadow && maxRay>0
   if (!batchReject(planes,bx,by,bz,br,sweep?maxRay:0)) {
    const inside = !removed && batchInside(planes,bx,by,bz,br)
    const rows=options.innerArena?arenaRows:null
    const length=rows?rows.length:count
    for (let j=0;j<length;j++) {
     const i=rows?rows[j]:j,k=i*5
     if (removed && removed[i*16+13]<-22) continue
     const x=extent[k],y=extent[k+1],z=extent[k+2]
     if (!inside && batchReject(planes,x,y,z,extent[k+3],sweep?extent[k+4]:0)) continue
     let tier=reflect?1:0
     if (split) {
      // Projected metres per pixel, with a dead band around each transition.
      const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z
      const texel=unit*Math.sqrt(dx*dx+dy*dy+dz*dz)*scaleInv[i]
      if (far && texel>(previous[i]===2?.009:.0105)) tier=2
      else if (mid && texel>(previous[i]===0?.0058:.0049)) tier=1
      previous[i]=tier
     }
     ids[tier][kept[tier]++]=i
    }
   }
   const slot=shadow?0:1
   source.castShadow=casts && !shadowOnly
   targets[0].apply(ids[0],kept[0],slot)
   if (mid) {
    mid.layers.set(shadowOnly?9:0)
    const i=shadowOnly?0:1
    targets[1].apply(ids[i],kept[i],slot)
   }
   if (far) {
    far.layers.set(0)
    targets[2].apply(ids[2],kept[2],slot)
   }
  },
  restore() {
   if (!participating) return
   source.castShadow=casts
   mid?.layers.set(9)
   far?.layers.set(9)
   for (const target of targets) target?.restore()
   participating=false
  }
 }
}

function ranges(source, light) {
 const { geometry: g } = source
 if (source.userData.collect) return source.userData.collect()
 if (source.userData.lowDetail || source.userData.fieldDetail?.geometry) return retinueGrades(source, light)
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
 const skipFast = isFastShadowSkip(source)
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
   const sweep = shadow && !(skipFast && options.fastShadow)
   if (batchReject(planes, bx, by, bz, br, sweep ? maxRay : 0)) {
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
   if (sweep) {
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
 const skipFast = isFastShadowSkip(o)
 function select(planes, shadow, layers, eye, pitch, options) {
  if (!o.visible || !o.layers.test(layers)) return
  const slotIdx = shadow ? 0 : 1
  const sweep = shadow && !(skipFast && options.fastShadow)
  if (batchReject(planes, bx, by, bz, br, sweep ? maxRay : 0)) {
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
  if (sweep && maxRay > 0) {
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
 const plain = scene.getObjectByName('Khadar • alluvial plain')
 const sectors = plain?.userData.sectors
 const eye = new T.Vector3()
 const vp = new T.Matrix4(), volume = new T.Frustum()
 const planes = new Float32Array(30)
 const mutedCasters = []
 return function draw(renderer, camera, options, secondary = false, passScene = scene) {
  if (options.culling === false) { renderer.render(passScene, camera); return }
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
  const drawPlain = sectors && plain.layers.test(camera.layers)
  const drawTerrain = Boolean(terrain && earth.visible && earth.layers.test(camera.layers))
  const isMirror = secondary && renderer.getRenderTarget()?.texture?.name === 'Rain • reflected field'
  mutedCasters.length = 0
  try {
   eye.setFromMatrixPosition(camera.matrixWorld)
   const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
   const weight = options.pixelError === 0 ? 0 : options.grassError ?? .44
   const unit = 2 * (camera.userData.aperture != null ? .39 : 1) / Math.abs(camera.projectionMatrix.elements[5]) / h
   if (drawPlain) sectors.select(volume)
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
   renderer.render(passScene, camera)
  } finally {
   for (let i = 0; i < mutedCasters.length; i++) mutedCasters[i].castShadow = true
   mutedCasters.length = 0
   if (drawPlain) sectors.restore()
   if (drawTerrain) terrain.restore()
   for (let i = 0; i < batches.length; i++) batches[i].restore()
  }
 }
}
