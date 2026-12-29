// Offline build-time GPU texture transcoder: encodes pure-GPU PNG textures
// to UASTC + Zstandard .ktx2 (hardware-transcoded at load time to BC7/ASTC 4x4).
// Source PNGs stay untouched; CPU-read heightmaps (Loess, soil-loam) and
// logarithmic HDR / optical PSF plates (Monsoon, Star) remain lossless PNG.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpus } from 'node:os'

const execFileAsync = promisify(execFile)
const root = fileURLToPath(new URL('../', import.meta.url))
const basisu = process.env.BASISU || 'basisu'
const force = process.argv.includes('--force')

// [relativeDiskPath, { srgb, yFlip, rdo }]
// Keep rdo=0 on normal/ORM/height/packed-channel data maps so micro-relief stays razor-crisp.
export const KTX2_MANIFEST = [
  // Charge-ultra PBR material sets (all flipY=false)
  ...['earth', 'bronze', 'cloth', 'wood', 'shield', 'horse'].flatMap(name => [
    [`public/charge-ultra/tex/${name}_albedo.png`, { srgb: true, yFlip: false, rdo: 0.4 }],
    [`public/charge-ultra/tex/${name}_normal.png`, { srgb: false, yFlip: false, rdo: 0 }],
    [`public/charge-ultra/tex/${name}_orm.png`, { srgb: false, yFlip: false, rdo: 0 }],
    [`public/charge-ultra/tex/${name}_height.png`, { srgb: false, yFlip: false, rdo: 0 }],
  ]),
  // Character body ORM / bump maps (flipY=false)
  ['public/charge-ultra/models/abhimanyu_body_orm.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['public/charge-ultra/models/abhimanyu_body_bump.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['public/charge-ultra/models/sumitra_body_orm.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['public/charge-ultra/models/sumitra_body_bump.png', { srgb: false, yFlip: false, rdo: 0 }],
  // Akasha packed relief, armour, horse coat, foliage and scree maps
  ['gow-pipeline-dusk/assets/Akasha/Loess-NRA.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Callus.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Dermis.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Forge.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Hide.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Folds.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Teak.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Pile.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Patra.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Scree.png', { srgb: false, yFlip: false, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Scree-NH.png', { srgb: false, yFlip: false, rdo: 0 }],
  // Landscape bark & striae (loaded with Three.js default flipY=true -> pre-flip in KTX2)
  ['gow-pipeline-dusk/assets/Akasha/Striae.png', { srgb: false, yFlip: true, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Akasha/Cortex.png', { srgb: false, yFlip: true, rdo: 0 }],
  // Terrain secondary gravel layer (flipY=false)
  ['gow-pipeline-dusk/soil-gravel.png', { srgb: false, yFlip: false, rdo: 0 }],
  // Dusk foliage & smoke sprites (loaded with default flipY=true -> pre-flip in KTX2)
  ['gow-pipeline-dusk/assets/Dusk/boughs.png', { srgb: true, yFlip: true, rdo: 0.35 }],
  ['gow-pipeline-dusk/assets/Dusk/dust.png', { srgb: false, yFlip: true, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Dusk/cinder.png', { srgb: false, yFlip: true, rdo: 0 }],
  ['gow-pipeline-dusk/assets/Dusk/soot.png', { srgb: false, yFlip: true, rdo: 0 }],
]

async function encodeOne([relPath, opts]) {
  const src = resolve(root, relPath)
  const dst = src.replace(/\.png$/i, '.ktx2')
  if (!existsSync(src)) return { relPath, skipped: 'missing' }
  if (!force && existsSync(dst) && statSync(dst).mtimeMs >= statSync(src).mtimeMs) {
    return { relPath, skipped: 'up-to-date', srcBytes: statSync(src).size, dstBytes: statSync(dst).size }
  }
  const args = [
    '-ktx2',
    '-uastc',
    '-uastc_level', '2',
    '-mipmap',
    '-ktx2_zstandard_level', '16',
    opts.srgb ? '-srgb' : '-linear',
  ]
  if (opts.rdo > 0) args.push('-uastc_rdo_l', String(opts.rdo))
  if (opts.yFlip) args.push('-y_flip')
  args.push('-output_file', dst, src)
  await execFileAsync(basisu, args, { maxBuffer: 16 * 1024 * 1024 })
  return { relPath, encoded: true, srcBytes: statSync(src).size, dstBytes: statSync(dst).size }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now()
  const concurrency = Math.max(2, Math.min(6, cpus().length - 2))
  let next = 0
  const results = []
  async function worker() {
    while (next < KTX2_MANIFEST.length) {
      const idx = next++
      const r = await encodeOne(KTX2_MANIFEST[idx])
      results[idx] = r
      if (r.encoded) {
        console.log(`KTX2 ${r.relPath}: ${(r.srcBytes / 1048576).toFixed(2)} MB -> ${(r.dstBytes / 1048576).toFixed(2)} MB`)
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  const totalSrc = results.reduce((s, r) => s + (r.srcBytes || 0), 0)
  const totalDst = results.reduce((s, r) => s + (r.dstBytes || 0), 0)
  const encoded = results.filter(r => r.encoded).length
  console.log(`Done in ${((performance.now() - t0) / 1000).toFixed(1)}s: ${encoded} encoded, ${results.length} total. PNG ${(totalSrc / 1048576).toFixed(1)} MB -> KTX2 ${(totalDst / 1048576).toFixed(1)} MB (4x smaller VRAM on GPU).`)
}
