import { start } from './viewer.js'
import { dress } from './surfaces.js'
const framings = [
  [335, 858, 0.31],
  [638, 726, -0.32],
  [1265, 496, 0.23],
]

start({
  dress,
  framings,
  base: './vijaya/assets/',
  files: ['head.glb', 'suit.glb', 'head.webp', 'face.webp', 'suit.webp', 'armor.webp'],
})
