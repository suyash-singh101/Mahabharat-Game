// Offline-safe GPU compressed texture loader (KTX2 UASTC -> native BC7 / ASTC 4x4).
// Uses local Three.js Basis transcoder assets routed through DefaultLoadingManager so
// Vite dev, dist/, and portable file:// bundles work identically with 0 network calls.
import * as T from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'

const KTX2_URLS = new Set([
  ...['earth', 'bronze', 'cloth', 'wood', 'shield', 'horse'].flatMap(name =>
    ['albedo', 'normal', 'orm', 'height'].map(k => `/charge-ultra/tex/${name}_${k}.png`)
  ),
  '/charge-ultra/models/abhimanyu_body_orm.png',
  '/charge-ultra/models/abhimanyu_body_bump.png',
  '/charge-ultra/models/sumitra_body_orm.png',
  '/charge-ultra/models/sumitra_body_bump.png',
  ...[
    'Loess-NRA', 'Callus', 'Dermis', 'Forge', 'Hide', 'Folds', 'Teak',
    'Pile', 'Patra', 'Scree', 'Scree-NH', 'Striae', 'Cortex',
  ].map(name => `/gow-pipeline-dusk/assets/Akasha/${name}.png`),
  '/gow-pipeline-dusk/soil-gravel.png',
  ...['boughs', 'dust', 'cinder', 'soot'].map(name => `/gow-pipeline-dusk/assets/Dusk/${name}.png`),
])

export const KTX2_ASSET_URLS = [...KTX2_URLS].map(u => u.replace(/\.png$/i, '.ktx2'))
export const BASIS_TRANSCODER_URLS = [
  '/gow-pipeline-dusk/assets/basis/basis_transcoder.js',
  '/gow-pipeline-dusk/assets/basis/basis_transcoder.wasm',
]

let ktx2Loader = null
let ktx2Supported = false
let lastRenderer = null
const pngLoader = new T.TextureLoader()

function ensureLoader() {
  if (ktx2Loader) return ktx2Loader
  if (!lastRenderer || typeof Worker === 'undefined') return null
  ktx2Loader = new KTX2Loader()
  ktx2Loader.setTranscoderPath('/gow-pipeline-dusk/assets/basis/')
  ktx2Loader.setWorkerLimit(Math.min(4, Math.max(2, (navigator?.hardwareConcurrency || 4) >> 1)))
  ktx2Loader.detectSupport(lastRenderer)
  const cfg = ktx2Loader.workerConfig || {}
  ktx2Supported = Boolean(cfg.bptcSupported || cfg.astcSupported || cfg.dxtSupported || cfg.etc2Supported)
  return ktx2Supported ? ktx2Loader : null
}

export function initKTX2(renderer) {
  if (!renderer || typeof Worker === 'undefined') return null
  lastRenderer = renderer
  if (!ktx2Loader) return ensureLoader()
  ktx2Loader.detectSupport(renderer)
  const cfg = ktx2Loader.workerConfig || {}
  ktx2Supported = Boolean(cfg.bptcSupported || cfg.astcSupported || cfg.dxtSupported || cfg.etc2Supported)
  return ktx2Supported ? ktx2Loader : null
}

export function releaseKTX2Workers() {
  if (!ktx2Loader) return
  ktx2Loader.dispose()
  ktx2Loader = null
}

export function isKtx2Url(url) {
  return KTX2_URLS.has(url)
}

export function ktx2UrlFor(url) {
  return KTX2_URLS.has(url) ? url.replace(/\.png$/i, '.ktx2') : url
}

export function loadGpuTexture(url, configure = null) {
  const loader = ktx2Supported && KTX2_URLS.has(url) ? ensureLoader() : null
  const targetUrl = loader ? url.replace(/\.png$/i, '.ktx2') : url
  const run = async () => {
    let tex
    if (loader) {
      try {
        tex = await loader.loadAsync(targetUrl)
      } catch (err) {
        console.warn('KTX2 fallback to PNG for', url, err?.message || err)
        tex = await pngLoader.loadAsync(url)
      }
    } else {
      tex = await pngLoader.loadAsync(url)
    }
    if (configure) configure(tex)
    return tex
  }
  return run()
}

export function disposeKTX2() {
  ktx2Loader?.dispose()
  ktx2Loader = null
  ktx2Supported = false
  lastRenderer = null
}
