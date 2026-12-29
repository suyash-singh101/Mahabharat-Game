// Build seamless, edge-padded projection textures for the multi-view material.
// Run from the project root. The reference art is retained losslessly in art/.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
for (const name of ['face', 'head', 'suit', 'torso']) {
  const src = await loadImage('art/abhimanyu-casting/' + name + '.png')
  const { width: w, height: h } = src
  const c = createCanvas(w, h),
    ctx = c.getContext('2d')
  ctx.drawImage(src, 0, 0)
  const image = ctx.getImageData(0, 0, w, h),
    data = image.data
  // Expand valid surface colors into the UV gutter. This avoids white
  // outlines under mipmapping, and fills small registration gaps.
  if (name !== 'face') {
    let q = new Int32Array(w * h),
      valid = new Uint8Array(w * h),
      end = 0
    for (let i = 0; i < w * h; i++) {
      const v = i * 4
      if (Math.min(data[v], data[v + 1], data[v + 2]) < 164) {
        valid[i] = 1
        q[end++] = i
      }
    }
    for (let i = 0; i < end; i++) {
      const p = q[i]
      for (const n of [p - 1, p + 1, p + w, p - w]) {
        if (n < 0 || n >= w * h || valid[n]) continue
        valid[n] = 1
        q[end++] = n
        for (let k = 0; k < 3; k++) data[4 * n + k] = data[4 * p + k]
      }
    }
    ctx.putImageData(image, 0, 0)
  }
  console.log(name, w, h)
  writeFileSync('archer/assets/' + name + '.webp', c.toBuffer('image/webp', 96))
}
