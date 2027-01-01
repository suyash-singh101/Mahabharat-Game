import {delivery} from './gow-pipeline-dusk/delivery/build.mjs'
import { resolve } from 'node:path'
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { battleMedia } from './gow-pipeline-dusk/media.mjs'
import { morphCache } from './gow-pipeline-dusk/akasha/morph-cache.mjs'
const storyMediaDir = 'gow-pipeline-dusk/work/story-cinematics/media'
const packed = new Set()
const faceMediaFiles = [
  ['face-media/cuticle.png', 'gow-pipeline-dusk/work/face-lab/runtime/cuticle.png'],
  ['face-media/stroma.bin', 'gow-pipeline-dusk/work/face-lab/runtime/stroma.bin'],
  ['face-media/tissue.wasm', 'gow-pipeline-dusk/work/face-lab/runtime/volume/tissue.wasm'],
  ...['charge', 'boarding', 'disarm', 'splinter', 'fall'].map(id => [
    `face-media/takes/${id}-hero.bin`,
    `gow-pipeline-dusk/work/face-lab/runtime/takes/${id}-hero.bin`,
  ]),
]
export default {
  // The dev server can start up on any of the HTML entries. Import
  // the complete Three graph on its first pass, even after a media change.
  // Render studies and offline builds write files while a live fight runs.
  server: {
    watch: { ignored: [
      // Live portrait shaders sit next to several GiB of offline studies.
      /[/\\]gow-pipeline-dusk[/\\]work[/\\](?!face-lab(?:[/\\]runtime(?:[/\\]|$)|[/\\]?$))/,
      '**/gow-pipeline-dusk/offline/**', '**/.render/**',
    ] },
  },
  resolve: { dedupe: ['three'] },
  optimizeDeps: {
    rolldownOptions: { plugins: [morphCache()] },
    include: [
      'three', 'three/examples/jsm/controls/OrbitControls.js',
      ...['three/addons/', 'three/examples/jsm/'].flatMap(base =>
        ['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js','utils/SkeletonUtils.js'].map(name=>base+name)),
    ],
  },
  plugins: [morphCache(),delivery(faceMediaFiles,packed),{
    name: 'clean-game-routes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url) return next()
        const [pathname, query = ''] = req.url.split('?')
        const rewrites = { '/vanguard': '/vanguard.html', '/bosses': '/bosses.html', '/battlefield': '/battlefield.html' }
        if (rewrites[pathname]) req.url = rewrites[pathname] + (query ? '?' + query : '')
        next()
      })
    },
  }, {
    name: 'dusk-runtime-media',
    apply: 'build',
    // The standalone preview in public/ is not a game asset.
    writeBundle({ dir }) {
      if (dir && resolve(dir) === resolve('dist')) rmSync(resolve(dir, 'Chakravyuha.mp4'), { force: true })
    },
    generateBundle() {
      // Production readers already have a verified packet for these URLs.
      // Preserve unmapped assets and leave public/ shared with other entries.
      for (const url of Object.values(battleMedia).flat()) {
        if (packed.has(url)) continue
        const fileName = url.slice(1)
        this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(fileName)) })
      }
      for (const file of readdirSync(resolve(storyMediaDir))) {
        if (!/\.(?:webp|m4a)$/.test(file)) continue
        this.emitFile({ type: 'asset', fileName: 'story-media/' + file, source: readFileSync(resolve(storyMediaDir, file)) })
      }
      for (const [fileName, src] of faceMediaFiles) {
        if (packed.has('/' + fileName)) continue
        this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(src)) })
      }
    },
  }],
  build: {
    rollupOptions: {
      input: {
        game: resolve('index.html'),
        vanguard: resolve('vanguard.html'),
        bosses: resolve('bosses.html'),
        battlefieldRoot: resolve('battlefield.html'),
        journey: resolve('gow-pipeline-dusk/journey/index.html'),
        trials: resolve('ring-trials.html'),
        battlefield: resolve('gow-pipeline-dusk/index.html'),
        duel: resolve('duel.html'),
        charge: resolve('charge.html'),
        chargeUltra: resolve('charge-ultra.html'),
        breach: resolve('breach.html'),
        studio: resolve('studio.html'),
        promise: resolve('promise.html'),
        opening: resolve('opening.html'),
      },
    },
  },
}
