import { start } from '../vijaya/viewer.js'
import { dress } from './surfaces.js'

start({
  dress,
  base: './archer/assets/',
  files: ['head.glb', 'suit.glb', 'head.webp', 'face.webp', 'suit.webp', 'torso.webp'],
  framings: [
    [307, 875, -0.38],
    [508, 799, 2.78],
    [1288, 497, -0.22],
  ],
  envStrength: 0.215,
  exposure: 1.0,
  lights: [
    [
      0x776f67,
      0xf1f3ff,
      0.66,
      [0xffebd1, 2.1, -0.45, 0.59, 1],
      [0xffdfb4, 3.4, -1, 0.78, -1],
      [0xc8dbff, 0.66, 1, 0.25, 0.4],
    ],
    [
      0x8d4327,
      0x9bb1de,
      0.36,
      [0xffb679, 1.82, 0.9, 0.49, 0.64],
      [0xff9346, 6.35, -1, 0.5, -1],
      [0xa3b7ff, 0.51, -1, 0.05, 0.5],
    ],
    [
      0x3e4854,
      0xeff6ff,
      0.59,
      [0xfbf1e7, 2.12, 0.1, 0.54, 1],
      [0xe6f2ff, 3.17, 1, 0.92, -0.94],
      [0xf9e7d6, 0.65, -1, 0.2, 0.33],
    ],
  ],
})
