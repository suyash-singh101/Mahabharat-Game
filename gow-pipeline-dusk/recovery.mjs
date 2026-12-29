// Asset load failure and WebGL context loss/restore recovery for Dusk.
// Owns the single guarded requestAnimationFrame loop, context-loss event
// lifecycle before and during play, GPU cache rebuilds on restore, and
// player-facing recovery controls.
import * as THREE from 'three'

const $ = id => document.getElementById(id)

// Loaders that cache their first Promise at module scope cannot reset in-place
// after rejection without reloading the page.
const MODULE_CACHED_ASSETS = [
  'Star.png',
  'Monsoon.png',
  'Squall.bin',
  'Fascia.bin',
  'Pile.png',
  'Pile.ktx2',
  'Arabian.bin',
  'warhorse_bay.glb',
]

function isModuleCachedFailure(text) {
  if (!text) return false
  return MODULE_CACHED_ASSETS.some(name => text.includes(name))
}

function shortLabel(url) {
  if (!url) return 'required asset'
  if (/^blob:/.test(url)) return 'local archive asset'
  const clean = String(url).split('?')[0].split('#')[0]
  const parts = clean.split('/').filter(Boolean)
  return parts.slice(-2).join('/') || clean
}

export function createRecovery({
  canvas,
  renderer,
  scene,
  camera,
  isReady,
  isPaused,
  getMode,
  getClock,
  pauseForLoss,
  restoreAfterLoss,
  onRestoreGpu,
  onTick,
  onRetryInit,
  onStartupStatus,
}) {
  let attached = false
  let rafId = 0
  let loopRunning = false
  let contextLost = false
  let contextGeneration = 0
  let losses = 0
  let restores = 0
  let initAttempts = 0
  let needsPostInitRestore = false
  let savedPlayState = null
  let restoreWaiters = []
  let lastError = null
  let poisonedModule = false
  const failedAssets = new Set()

  // Three.js r188 creates fresh WebGLProperties on context restore without
  // detaching old `dispose` listeners from pre-loss textures/render targets.
  // Later `.dispose()` calls (e.g. shadow map, PMREM field, composer resize)
  // invoke `gl.delete*(staleHandle)` from the lost context, triggering
  // GL_INVALID_OPERATION (1282). Guard lifecycle methods by context generation
  // (zero steady-state per-frame cost since create*/delete* are off the hot path).
  function installStaleDeleteGuard() {
    const gl = renderer.getContext()
    if (!gl || gl.__kuraGenGuard) return
    gl.__kuraGenGuard = true
    const owners = new WeakMap()
    const creators = [
      'createTexture', 'createFramebuffer', 'createRenderbuffer',
      'createBuffer', 'createVertexArray', 'createProgram', 'createShader',
    ]
    const deleters = [
      'deleteTexture', 'deleteFramebuffer', 'deleteRenderbuffer',
      'deleteBuffer', 'deleteVertexArray', 'deleteProgram', 'deleteShader',
    ]
    for (const name of creators) {
      const fn = gl[name]
      if (typeof fn !== 'function') continue
      gl[name] = function (...args) {
        const obj = fn.apply(this, args)
        if (obj) owners.set(obj, contextGeneration)
        return obj
      }
    }
    for (const name of deleters) {
      const fn = gl[name]
      if (typeof fn !== 'function') continue
      gl[name] = function (obj) {
        if (contextGeneration > 0 && obj && (owners.get(obj) ?? 0) !== contextGeneration) {
          return
        }
        return fn.call(this, obj)
      }
    }
  }

  function resolveRestoreWaiters() {
    const list = restoreWaiters
    restoreWaiters = []
    for (const resolve of list) resolve()
  }

  function waitIfContextLost() {
    if (!contextLost && !renderer.getContext()?.isContextLost?.()) {
      return Promise.resolve()
    }
    return new Promise(resolve => restoreWaiters.push(resolve))
  }

  function tick(ts) {
    rafId = 0
    if (!loopRunning || contextLost) return
    try {
      onTick(ts)
    } catch (err) {
      console.error('Frame error:', err)
      lastError = err?.message || String(err)
    }
    if (loopRunning && !contextLost) {
      rafId = requestAnimationFrame(tick)
    }
  }

  function startLoop() {
    if (loopRunning || contextLost) return
    loopRunning = true
    if (!rafId) rafId = requestAnimationFrame(tick)
  }

  function stopLoop() {
    loopRunning = false
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function showLoadingFailure(message, detail = '', allowRetry = true) {
    lastError = message
    const loading = $('loading')
    const statusEl = $('loading-status')
    const detailEl = $('loading-detail')
    const actions = $('loading-actions')
    const retryBtn = $('loading-retry')
    if (loading) {
      loading.hidden = false
      loading.classList.add('failed')
    }
    if (statusEl) statusEl.textContent = `Loading failed · ${message}`
    if (detailEl) detailEl.textContent = detail || 'Check local assets or reload to try again.'
    if (actions) actions.hidden = false
    if (retryBtn) {
      retryBtn.hidden = !allowRetry
      retryBtn.textContent = poisonedModule ? 'Reload & retry' : 'Retry loading'
    }
  }

  function showRuntimeAssetBanner(url) {
    const banner = $('asset-banner')
    const text = $('asset-banner-text')
    if (!banner || !text) return
    text.textContent = `Asset unavailable · ${shortLabel(url)}`
    banner.hidden = false
  }

  function showContextOverlay(title, detail, showActions = true) {
    const overlay = $('recovery')
    const titleEl = $('recovery-title')
    const detailEl = $('recovery-detail')
    const actions = $('recovery-actions')
    if (titleEl && title) titleEl.textContent = title
    if (detailEl && detail) detailEl.textContent = detail
    if (actions) actions.hidden = !showActions
    if (overlay) overlay.hidden = false
  }

  function hideContextOverlay() {
    const overlay = $('recovery')
    if (overlay) overlay.hidden = true
  }

  function recordAssetError(url) {
    const label = String(url || 'unknown asset')
    failedAssets.add(label)
    if (isModuleCachedFailure(label)) poisonedModule = true
    lastError = `Asset load failed: ${shortLabel(label)}`
    if (isReady()) {
      showRuntimeAssetBanner(label)
    }
  }

  function handleContextLost(event) {
    event.preventDefault()
    if (contextLost) return
    contextLost = true
    losses++
    stopLoop()

    if (!isReady()) {
      needsPostInitRestore = true
      onStartupStatus?.(
        'Graphics context interrupted · Waiting to restore',
        'WebGL was interrupted during startup. Waiting for recovery or reload below.',
      )
      const actions = $('loading-actions')
      const retryBtn = $('loading-retry')
      if (actions) actions.hidden = false
      if (retryBtn) retryBtn.hidden = true
      return
    }

    savedPlayState = {
      wasPaused: isPaused(),
      mode: getMode(),
      clock: getClock(),
    }
    pauseForLoss?.()
    showContextOverlay(
      'Graphics context interrupted',
      'WebGL stopped responding. Waiting for the browser to restore the battlefield while preserving your current state.',
      true,
    )
  }

  async function handleContextRestored() {
    contextGeneration++
    // Allow Three.js's own webglcontextrestored handler (registered earlier)
    // to finish initGLContext() before rebuilding cached GPU targets.
    await Promise.resolve()
    const gl = renderer.getContext()
    if (gl?.isContextLost?.()) return

    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.BasicShadowMap

    contextLost = false
    restores++

    if (!isReady()) {
      needsPostInitRestore = true
      const actions = $('loading-actions')
      if (actions) actions.hidden = true
      onStartupStatus?.('Graphics context restored · Resuming startup', '')
      resolveRestoreWaiters()
      return
    }

    showContextOverlay(
      'Restoring battlefield graphics',
      'Rebuilding lighting, shadows and reflections…',
      false,
    )

    try {
      await onRestoreGpu?.()
      hideContextOverlay()
      const state = savedPlayState
      savedPlayState = null
      restoreAfterLoss?.(state)
      startLoop()
    } catch (err) {
      console.error('Context restore failed:', err)
      lastError = err?.message || String(err)
      showContextOverlay(
        'Graphics restore failed',
        `${lastError}. Reload to restart the battlefield.`,
        true,
      )
    }
    resolveRestoreWaiters()
  }

  function wireControls() {
    const retryBtn = $('loading-retry')
    if (retryBtn) {
      retryBtn.onclick = () => {
        if (poisonedModule) {
          location.reload()
          return
        }
        onRetryInit?.()
      }
    }
    const reloadBtn = $('loading-reload')
    if (reloadBtn) reloadBtn.onclick = () => location.reload()
    const recReload = $('recovery-reload')
    if (recReload) recReload.onclick = () => location.reload()
    const bannerReload = $('asset-banner-reload')
    if (bannerReload) bannerReload.onclick = () => location.reload()
    const bannerDismiss = $('asset-banner-dismiss')
    if (bannerDismiss) {
      bannerDismiss.onclick = () => {
        const banner = $('asset-banner')
        if (banner) banner.hidden = true
      }
    }
  }

  function attach() {
    if (attached) return
    attached = true
    installStaleDeleteGuard()
    canvas.addEventListener('webglcontextlost', handleContextLost, false)
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false)
    wireControls()
  }

  function noteInitAttempt() {
    initAttempts++
    failedAssets.clear()
    lastError = null
  }

  function noteInitError(err) {
    const msg = err?.message || String(err || 'Unknown error')
    if (isModuleCachedFailure(msg)) poisonedModule = true
    const assets = [...failedAssets]
    const detail = assets.length
      ? `Missing or unreadable: ${assets.slice(0, 4).map(shortLabel).join(', ')}${assets.length > 4 ? ` (+${assets.length - 4} more)` : ''}`
      : 'Check local files or network access, then retry or reload.'
    showLoadingFailure(msg, detail, true)
  }

  function consumePostInitRestore() {
    const needed = needsPostInitRestore
    needsPostInitRestore = false
    return needed
  }

  // Rebuild sky environment probe safely from gi.skyMesh so fieldProbe has
  // valid sunset sky reflections on a freshly restored WebGL context.
  function rebuildSkyAndField({ gi, outer, imprint, fieldProbe, fog, stage, toggles, clock, resize, composer, present }) {
    const previousEnv = scene.environment
    scene.environment = null
    if (gi?.sunLight?.shadow?.map) {
      gi.sunLight.shadow.map.dispose()
      gi.sunLight.shadow.map = null
    }
    if (gi?.sunLight?.shadow?.mapPass) {
      gi.sunLight.shadow.mapPass.dispose()
      gi.sunLight.shadow.mapPass = null
    }
    const probeUniform = gi?.sharedUniforms?.uProbeVolume
    if (probeUniform?.atlases) {
      for (const a of probeUniform.atlases) renderer.initTexture(a)
    } else if (probeUniform?.value) {
      renderer.initTexture(probeUniform.value)
    }
    let tempSky = null
    let skyGen = null
    let skyMeshClone = null
    try {
      if (gi?.skyMesh) {
        gi.skyMesh.userData.invalidateSky?.()
        gi.skyMesh.userData.updateSky?.(renderer, camera, true, toggles)
        skyGen = new THREE.PMREMGenerator(renderer)
        const probeScene = new THREE.Scene()
        skyMeshClone = new THREE.Mesh(gi.skyMesh.geometry, gi.skyMesh.material)
        skyMeshClone.frustumCulled = false
        probeScene.add(skyMeshClone)
        const refl = gi.skyMesh.material?.uniforms?.reflecting
        if (refl) refl.value = 1
        try {
          tempSky = skyGen.fromScene(probeScene, 0, 0.1, 240, { size: 256 })
          scene.environment = tempSky.texture
        } finally {
          if (refl) refl.value = 0
        }
      }
      outer?.bake()
      imprint?.draw(camera, toggles)
      if (stage && gi) fieldProbe(renderer, scene, stage, gi)
    } catch (err) {
      scene.environment = previousEnv
      throw err
    } finally {
      skyGen?.dispose()
      tempSky?.dispose()
    }
    // Reset froxel temporal history so the first restored frame never blends an uninitialized target.
    if (fog && gi) {
      fog.update(camera, gi.sunLight, clock, { ...toggles, froxelFog: false })
    }
    renderer.shadowMap.needsUpdate = true
    gi?.update(clock, toggles)
    resize?.()
    composer?.resetHistory()
    present?.(0)
  }

  return {
    attach,
    startLoop,
    stopLoop,
    waitIfContextLost,
    recordAssetError,
    noteInitAttempt,
    noteInitError,
    consumePostInitRestore,
    rebuildSkyAndField,
    get contextLost() { return contextLost },
    get failedAssets() { return [...failedAssets] },
    status: () => ({
      attached,
      contextLost,
      loopRunning,
      rafScheduled: rafId !== 0,
      losses,
      restores,
      initAttempts,
      poisonedModule,
      failedAssets: [...failedAssets],
      lastError,
    }),
  }
}
