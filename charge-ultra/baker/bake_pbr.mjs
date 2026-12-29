// Node wrapper driving our C++ Multi-Scale Horizon-Based PBR Map Baker
// Reads source flat-diffuse textures -> outputs crisp 1024x1024 Albedo, Normal, ORM, Height PNGs
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'

const OUT_DIR = resolve('public/charge-ultra/tex')
mkdirSync(OUT_DIR, { recursive: true })
const BAKER = resolve('charge-ultra/baker/pbr_baker')
const SIZE = 1024

function saveRawToPng(rawPath, outPath, w, h) {
  const buf = readFileSync(rawPath)
  const canvas = createCanvas(w, h)
  const ctx = canvas.getContext('2d')
  const imgData = ctx.createImageData(w, h)
  imgData.data.set(buf)
  ctx.putImageData(imgData, 0, 0)
  writeFileSync(outPath, canvas.toBuffer('image/png'))
  unlinkSync(rawPath)
}

export async function bakeTexture(name, srcPath, preset, size = SIZE) {
  const img = await loadImage(srcPath)
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)
  const tmpIn = resolve(`/tmp/pbr_${name}_in.rgba`)
  const tmpPrefix = resolve(`/tmp/pbr_${name}_out`)
  writeFileSync(tmpIn, Buffer.from(data.buffer, data.byteOffset, data.byteLength))

  const t0 = Date.now()
  execFileSync(BAKER, [tmpIn, String(size), String(size), preset, tmpPrefix], { stdio: 'inherit' })
  unlinkSync(tmpIn)

  for (const map of ['albedo', 'normal', 'orm', 'height']) {
    saveRawToPng(`${tmpPrefix}_${map}.rgba`, resolve(OUT_DIR, `${name}_${map}.png`), size, size)
  }
  console.log(`[PBR Baker] ${name} (${preset}, ${size}x${size}) baked in ${Date.now() - t0} ms`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  for (const job of jobs) {
    await bakeTexture(job.name, job.src, job.preset, job.size || SIZE)
  }
}
