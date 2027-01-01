// Build time only. Treat channels as data, including RGB behind zero
// alpha. A canvas would premultiply them and change relief and mask maps.
import { cached, digest } from './cache.mjs'
import { PNG } from 'pngjs'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import encode, { init as startEncoder } from '@jsquash/webp/encode.js'
import decode, { init as startDecoder } from '@jsquash/webp/decode.js'

const module = path => new WebAssembly.Module(readFileSync(new URL(import.meta.resolve('@jsquash/webp/codec/'+path+'.wasm'))))
let ready
function init() {
  return ready ??= Promise.all([
    startEncoder(module('enc/webp_enc_simd')),
    startDecoder(module('dec/webp_dec')),
  ])
}

const version = digest(readFileSync(new URL(import.meta.url)))
export const lossless = png => cached(version, png, convert)

export async function packMap(data,width){
  return cached(version+'-'+width,data,async source=>{
    await init()
    const buffer=await encode({data:source,width,height:2*width},{quality:85,method:5,lossless:1,exact:1})
    return Buffer.from(buffer)
  })
}

export async function mapPixels(data){
  await init()
  return (await decode(data)).data
}

async function convert(png) {
  // PNGs with a palette or reduced precision still decode to the
  // browser's 8-bit texture. Leave higher precision images as supplied.
  if (png[24] > 8) return png
  await init()
  const image = PNG.sync.read(png)
  const binary = await encode(image, { lossless:1, exact:1, method:5, quality:83 })
  if (binary.byteLength >= png.length) return png
  const test = await decode(binary)
  assert.equal(test.width, image.width)
  assert.equal(test.height, image.height)
  assert.ok(image.data.equals(Buffer.from(test.data)), 'Lossless WebP changed texture channels')
  return Buffer.from(binary)
}
