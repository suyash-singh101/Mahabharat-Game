// Real stage-driven startup telemetry and Dusk loading progress controller.
// Progress advances only from completed archive chunks, loaded Three.js assets,
// and finished GPU/bake stages—never from fake timers or interpolated guesses.
import * as THREE from 'three'

const $ = id => document.getElementById(id)

export function yieldPaint() {
  if (typeof document === 'undefined' || document.hidden) {
    return new Promise(resolve => setTimeout(resolve, 0))
  }
  return new Promise(resolve => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      resolve()
    }
    requestAnimationFrame(() => setTimeout(finish, 0))
    setTimeout(finish, 48)
  })
}

function shortAsset(url) {
  if (!url) return 'asset'
  if (/^blob:/.test(url)) return 'local archive asset'
  try {
    const clean = String(url).split('?')[0].split('#')[0]
    const parts = clean.split('/').filter(Boolean)
    return parts.slice(-2).join('/') || clean
  } catch {
    return String(url)
  }
}

export function createStartup({ onAssetError } = {}) {
  const navStart = performance.timeOrigin ? 0 : performance.now()
  const bootStart = performance.now()
  const archive = window.castArchive || null
  const hasOfflineArchive = Boolean(archive && archive.totalChunks > 0)

  // Real stage spans on [0, 1]. If offline scripts registered beforehand,
  // they already filled [0, 0.24]. Otherwise runtime stages own [0, 1].
  const base = hasOfflineArchive ? 0.24 : 0
  const span = 1 - base
  const ranges = {
    environmentAndTerrain: [base, base + span * 0.14],
    stageAndCast: [base + span * 0.14, base + span * 0.64],
    hostShadowBake: [base + span * 0.64, base + span * 0.74],
    shaderCompile: [base + span * 0.74, base + span * 0.88],
    reflectionBake: [base + span * 0.88, base + span * 0.94],
    firstPlayableFrame: [base + span * 0.94, 1],
  }

  const stages = {
    offlineArchive: hasOfflineArchive
      ? {
          startMs: +(archive.startMs || 0).toFixed(1),
          endMs: +(archive.endMs || bootStart).toFixed(1),
          durationMs: +Math.max(0, (archive.endMs || bootStart) - (archive.startMs || 0)).toFixed(1),
          chunks: archive.loadedChunks || 0,
          totalChunks: archive.totalChunks || 0,
          assets: archive.registeredAssets || 0,
          totalAssets: archive.totalAssets || 0,
          bytes: archive.loadedBytes || 0,
        }
      : { startMs: 0, endMs: 0, durationMs: 0, chunks: 0, totalChunks: 0, assets: 0, totalAssets: 0, bytes: 0 },
  }

  let currentStage = null
  let highestProgress = hasOfflineArchive ? base : 0
  let itemsLoaded = 0
  let itemsTotal = 0
  let stageStartLoaded = 0
  let readyMs = null
  const failedUrls = new Set()

  function renderUI(status, detail, progress) {
    const statusEl = $('loading-status')
    if (statusEl && status != null && statusEl.textContent !== status) {
      statusEl.textContent = status
    }
    const detailEl = $('loading-detail')
    if (detailEl && detail != null && detailEl.textContent !== detail) {
      detailEl.textContent = detail
    }
    if (progress != null) {
      highestProgress = Math.max(highestProgress, Math.min(1, Math.max(0, progress)))
      const fill = $('loading-fill')
      if (fill) fill.style.transform = `scaleX(${highestProgress.toFixed(4)})`
      const bar = $('loading-progress')
      if (bar) bar.setAttribute('aria-valuenow', String(Math.round(highestProgress * 100)))
    }
  }

  function beginStage(id, label, detail = '') {
    const now = performance.now()
    currentStage = id
    stageStartLoaded = itemsLoaded
    stages[id] = { startMs: +now.toFixed(1), endMs: null, durationMs: null, label }
    try { performance.mark(`kura:${id}:start`) } catch {}
    const [lo] = ranges[id] || [highestProgress, highestProgress]
    renderUI(label, detail, lo)
  }

  function endStage(id, extra = null) {
    const now = performance.now()
    const entry = stages[id]
    if (entry) {
      entry.endMs = +now.toFixed(1)
      entry.durationMs = +(now - entry.startMs).toFixed(1)
      if (extra) Object.assign(entry, extra)
    }
    try {
      performance.mark(`kura:${id}:end`)
      performance.measure(`kura:${id}`, `kura:${id}:start`, `kura:${id}:end`)
    } catch {}
    const [, hi] = ranges[id] || [highestProgress, highestProgress]
    renderUI(null, null, hi)
  }

  function updateStageDetail(detail, fraction = null) {
    let progress = null
    if (fraction != null && currentStage && ranges[currentStage]) {
      const [lo, hi] = ranges[currentStage]
      progress = lo + (hi - lo) * Math.max(0, Math.min(1, fraction))
    }
    renderUI(null, detail, progress)
  }

  // Hook Three.js DefaultLoadingManager once to reflect real completed asset reads/decodes.
  const manager = THREE.DefaultLoadingManager
  if (!manager.__kuraStartupHooked) {
    manager.__kuraStartupHooked = true
    const prevStart = manager.onStart
    const prevProgress = manager.onProgress
    const prevError = manager.onError
    manager.onStart = function (url, loaded, total) {
      prevStart?.call(this, url, loaded, total)
      itemsLoaded = loaded
      itemsTotal = Math.max(itemsTotal, total)
    }
    manager.onProgress = function (url, loaded, total) {
      prevProgress?.call(this, url, loaded, total)
      itemsLoaded = loaded
      itemsTotal = Math.max(itemsTotal, total)
      if ($('loading')?.classList.contains('failed')) return
      if (currentStage === 'environmentAndTerrain' || currentStage === 'stageAndCast') {
        const [lo, hi] = ranges[currentStage]
        const stageTotal = Math.max(1, total - stageStartLoaded)
        const stageDone = Math.max(0, loaded - stageStartLoaded)
        const frac = Math.min(0.96, stageDone / stageTotal)
        renderUI(null, `${loaded} / ${total} assets · ${shortAsset(url)}`, lo + (hi - lo) * frac)
      }
    }
    manager.onError = function (url) {
      prevError?.call(this, url)
      failedUrls.add(url)
      onAssetError?.(url)
    }
  }

  function resetAttempt() {
    failedUrls.clear()
    highestProgress = hasOfflineArchive ? base : 0
    readyMs = null
    const fill = $('loading-fill')
    if (fill) fill.style.transform = `scaleX(${highestProgress.toFixed(4)})`
    const bar = $('loading-progress')
    if (bar) bar.setAttribute('aria-valuenow', String(Math.round(highestProgress * 100)))
    const actions = $('loading-actions')
    if (actions) actions.hidden = true
    const loading = $('loading')
    if (loading) {
      loading.hidden = false
      loading.classList.remove('failed')
    }
  }

  function markReady() {
    readyMs = +performance.now().toFixed(1)
    renderUI('Entering Kurukshetra', '', 1)
    try { performance.mark('kura:ready') } catch {}
  }

  function report() {
    const readAndDecodeMs =
      (stages.environmentAndTerrain?.durationMs || 0) + (stages.stageAndCast?.durationMs || 0)
    const gpuUploadsMs = stages.hostShadowBake?.durationMs || 0
    const shaderCompileMs = stages.shaderCompile?.durationMs || 0
    const bakesMs =
      (stages.hostShadowBake?.hostBakeMs || 0) + (stages.reflectionBake?.durationMs || 0)
    return {
      mode: hasOfflineArchive ? 'offline' : 'http',
      navStartMs: navStart,
      bootStartMs: +bootStart.toFixed(1),
      readyMs,
      itemsLoaded,
      itemsTotal,
      failedAssets: [...failedUrls],
      summaryMs: {
        offlineArchive: stages.offlineArchive?.durationMs || 0,
        readAndDecode: +readAndDecodeMs.toFixed(1),
        gpuUploadsAndSetup: +gpuUploadsMs.toFixed(1),
        shaderCompile: +shaderCompileMs.toFixed(1),
        shadowAndReflectionBakes: +bakesMs.toFixed(1),
        firstPlayableFrame: stages.firstPlayableFrame?.durationMs || 0,
        totalToReady: readyMs,
      },
      stages: JSON.parse(JSON.stringify(stages)),
    }
  }

  return {
    beginStage,
    endStage,
    updateStageDetail,
    renderUI,
    resetAttempt,
    markReady,
    report,
    get failedAssets() { return [...failedUrls] },
    shortAsset,
  }
}
