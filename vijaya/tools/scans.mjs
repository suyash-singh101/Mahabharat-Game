// Prepare orthographic image tensors with a silhouette channel for shape inference.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
const kind = process.argv[2] || 'suit'
const sheet = await loadImage('art/vijaya/' + kind + '.png')
const cuts = kind === 'suit' ? [0, 447, 716, 1162, sheet.width] : process.argv.slice(3).map(Number)
for (let i = 0; i < 4; i++) {
  const name = ['front', 'left', 'back', 'right'][i]
  const c = createCanvas(cuts[i + 1] - cuts[i], sheet.height),
    ctx = c.getContext('2d')
  ctx.drawImage(sheet, -cuts[i], 0)
  const im = ctx.getImageData(0, 0, c.width, c.height),
    a = im.data
  for (let p = 0; p < a.length; p += 4) {
    const min = Math.min(a[p], a[p + 1], a[p + 2])
    a[p + 3] = Math.min(255, Math.max(0, (236 - min) * 10))
  }
  ctx.putImageData(im, 0, 0)
  writeFileSync('art/vijaya/scans/' + kind + '-' + name + '.png', c.toBuffer('image/png'))
}
