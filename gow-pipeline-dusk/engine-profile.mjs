// Diagnostic profiler for startup stages, memory, first-input latency,
// and live 1920x1080 Vanguard CPU + WebGL breakdown.
// Outputs JSON artifacts under .render/engine/.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { replayInputs } from './native-rig/pilot.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
process.chdir(here)

const outDir = resolve(process.env.PROFILE_DIR || '../.render/engine/profile-baseline')
mkdirSync(outDir, { recursive: true })

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:5177'
const offlineViewer = process.env.OFFLINE_VIEWER ? resolve(process.env.OFFLINE_VIEWER) : null
const mode = process.env.PROFILE_MODE || 'all' // 'startup', 'live', 'all'
const useCpuProfile = !process.env.NO_CPU_PROFILE
const targetUrl = offlineViewer
  ? pathToFileURL(offlineViewer).href + '#4'
  : baseUrl + '/gow-pipeline-dusk/index.html?boss=4'

const launchArgs = [
  '--use-gl=angle',
  '--use-angle=metal',
  '--ignore-gpu-blocklist',
  '--disable-background-networking',
  '--enable-precise-memory-info',
]

function summarizeCpuProfile(profile) {
  const nodes = new Map()
  for (const n of profile.nodes) nodes.set(n.id, n)
  const selfTimeUs = new Map()
  const totalTimeUs = new Map()
  const samples = profile.samples || []
  const deltas = profile.timeDeltas || []
  const parentOf = new Map()
  for (const n of profile.nodes) {
    for (const c of n.children || []) parentOf.set(c, n.id)
  }
  let totalUs = 0
  const aggSelf = new Map()
  const aggTotal = new Map()
  const keyOf = id => {
    const cf = nodes.get(id).callFrame
    const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '').replace(/^file:\/\/.*\/([^/]+)$/, 'file://$1')
    return `${cf.functionName || '(anonymous)'} @ ${url}:${cf.lineNumber + 1}`
  }
  const keyCache = new Map()
  for (const n of profile.nodes) keyCache.set(n.id, keyOf(n.id))
  for (let i = 0; i < samples.length; i++) {
    const id = samples[i]
    const dt = deltas[i] || 0
    totalUs += dt
    const selfKey = keyCache.get(id)
    aggSelf.set(selfKey, (aggSelf.get(selfKey) || 0) + dt)
    const seenKeys = new Set()
    const seenIds = new Set()
    let cur = id
    while (cur != null && !seenIds.has(cur)) {
      seenIds.add(cur)
      const k = keyCache.get(cur)
      if (!seenKeys.has(k)) {
        seenKeys.add(k)
        aggTotal.set(k, (aggTotal.get(k) || 0) + dt)
      }
      cur = parentOf.get(cur)
    }
  }
  const format = m =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 35)
      .map(([fn, us]) => ({ fn, ms: +(us / 1000).toFixed(2), pct: +((us * 100) / Math.max(1, totalUs)).toFixed(2) }))
  return {
    totalSampledMs: +(totalUs / 1000).toFixed(2),
    sampleCount: samples.length,
    topSelf: format(aggSelf),
    topTotal: format(aggTotal),
  }
}

const glHookScript = `(() => {
  const stats = {
    startedAt: performance.now(),
    statusLog: [],
    marks: [],
    gl: {
      compileShader: { calls: 0, ms: 0 },
      linkProgram: { calls: 0, ms: 0 },
      getProgramParameter: { calls: 0, ms: 0 },
      getShaderParameter: { calls: 0, ms: 0 },
      getError: { calls: 0, ms: 0 },
      readPixels: { calls: 0, ms: 0 },
      finish: { calls: 0, ms: 0 },
      flush: { calls: 0, ms: 0 },
      bufferData: { calls: 0, ms: 0, bytes: 0 },
      bufferSubData: { calls: 0, ms: 0, bytes: 0 },
      texImage2D: { calls: 0, ms: 0, bytes: 0 },
      texSubImage2D: { calls: 0, ms: 0, bytes: 0 },
      texImage3D: { calls: 0, ms: 0, bytes: 0 },
      texSubImage3D: { calls: 0, ms: 0, bytes: 0 },
      generateMipmap: { calls: 0, ms: 0 },
      drawElements: { calls: 0, ms: 0, count: 0 },
      drawElementsInstanced: { calls: 0, ms: 0, count: 0, instances: 0 },
      drawArrays: { calls: 0, ms: 0, count: 0 },
      drawArraysInstanced: { calls: 0, ms: 0, count: 0, instances: 0 },
      bindFramebuffer: { calls: 0, ms: 0 },
      useProgram: { calls: 0, ms: 0 },
      copyTexSubImage3D: { calls: 0, ms: 0 },
    },
    frameJsMs: [],
    snapshot() {
      return JSON.parse(JSON.stringify(this.gl))
    },
    resetGl() {
      for (const k of Object.keys(this.gl)) {
        for (const f of Object.keys(this.gl[k])) this.gl[k][f] = 0
      }
    }
  }
  window.__ENGINE_PROFILE__ = stats

  const origGetContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function(type, attrs) {
    const ctx = origGetContext.call(this, type, attrs)
    if (ctx && (type === 'webgl2' || type === 'webgl') && !ctx.__profileWrapped) {
      ctx.__profileWrapped = true
      const wrap = (name, extra) => {
        const fn = ctx[name]
        if (typeof fn !== 'function') return
        const bucket = stats.gl[name]
        ctx[name] = function(...args) {
          const t0 = performance.now()
          const r = fn.apply(this, args)
          bucket.calls++
          bucket.ms += performance.now() - t0
          if (extra) extra(bucket, args)
          return r
        }
      }
      wrap('compileShader')
      wrap('linkProgram')
      wrap('getProgramParameter')
      wrap('getShaderParameter')
      wrap('getError')
      wrap('readPixels')
      wrap('finish')
      wrap('flush')
      wrap('generateMipmap')
      wrap('bindFramebuffer')
      wrap('useProgram')
      wrap('copyTexSubImage3D')
      wrap('bufferData', (b, a) => { b.bytes += typeof a[1] === 'number' ? a[1] : (a[1]?.byteLength || 0) })
      wrap('bufferSubData', (b, a) => {
        const src = a[2]
        const len = a[4] ? a[4] * (src?.BYTES_PER_ELEMENT || 1) : (src?.byteLength || 0)
        b.bytes += len
      })
      wrap('texImage2D', (b, a) => {
        const last = a[a.length - 1]
        if (ArrayBuffer.isView(last)) b.bytes += last.byteLength
        else if (last && last.width && last.height) b.bytes += last.width * last.height * 4
      })
      wrap('texSubImage2D', (b, a) => {
        const last = a[a.length - 1]
        if (ArrayBuffer.isView(last)) b.bytes += last.byteLength
        else if (last && last.width && last.height) b.bytes += last.width * last.height * 4
      })
      wrap('texImage3D', (b, a) => {
        const src = a[9]
        if (ArrayBuffer.isView(src)) b.bytes += src.byteLength
      })
      wrap('texSubImage3D', (b, a) => {
        const src = a[10]
        if (ArrayBuffer.isView(src)) b.bytes += src.byteLength
      })
      wrap('drawElements', (b, a) => { b.count += a[1] || 0 })
      wrap('drawElementsInstanced', (b, a) => { b.count += (a[1] || 0) * (a[4] || 0); b.instances += a[4] || 0 })
      wrap('drawArrays', (b, a) => { b.count += a[2] || 0 })
      wrap('drawArraysInstanced', (b, a) => { b.count += (a[2] || 0) * (a[3] || 0); b.instances += a[3] || 0 })
    }
    return ctx
  }

  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('loading-status')
    if (!el) return
    const record = () => stats.statusLog.push({ t: +(performance.now()).toFixed(1), text: el.textContent, gl: stats.snapshot() })
    record()
    new MutationObserver(record).observe(el, { childList: true, characterData: true, subtree: true })
  })
})()`

function diffGl(a, b) {
  const out = {}
  for (const k of Object.keys(b)) {
    const entry = {}
    let nonzero = false
    for (const f of Object.keys(b[k])) {
      const d = b[k][f] - (a?.[k]?.[f] || 0)
      entry[f] = f === 'ms' ? +d.toFixed(2) : d
      if (d) nonzero = true
    }
    if (nonzero) out[k] = entry
  }
  return out
}

async function runStartupRun(context, label, withGlHook = true) {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const errors = []
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text())
  })
  if (!offlineViewer) {
    await page.route('**/@vite/client', r =>
      r.fulfill({
        contentType: 'text/javascript',
        body: 'export function createHotContext(){return {accept(){},dispose(){},prune(){}}} const styles=new Map; export function updateStyle(key,css){let node=styles.get(key);if(!node){node=document.createElement("style");styles.set(key,node);document.head.appendChild(node)}node.textContent=css} export function removeStyle(key){styles.get(key)?.remove();styles.delete(key)};',
      }),
    )
  }
  if (withGlHook) await page.addInitScript(glHookScript)

  if (useCpuProfile) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 })
    await cdp.send('Profiler.start')
  }

  const navStart = performance.now()
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(
    () => window.__GOW__?.ready || document.querySelector('#loading-status')?.textContent.includes('failed'),
    null,
    { timeout: 180000 },
  )
  const readyMs = +(performance.now() - navStart).toFixed(1)
  const startupProfile = useCpuProfile ? (await cdp.send('Profiler.stop')).profile : null

  const startupData = await page.evaluate(async () => {
    const nav = performance.getEntriesByType('navigation')[0]
    const resources = performance.getEntriesByType('resource')
    const httpCount = resources.filter(r => /^https?:/.test(r.name)).length
    const totalTransfer = resources.reduce((s, r) => s + (r.transferSize || 0), 0)
    const mem = performance.memory
      ? {
          usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
          totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
          limitMB: +(performance.memory.jsHeapSizeLimit / 1048576).toFixed(1),
        }
      : null
    const prof = window.__ENGINE_PROFILE__
    const stageTimings = window.__GOW__?.startup?.() || null

    // Measure first input latency: press Enter/click #challenge to start fight and wait until boss state changes + frame renders
    const tInput0 = performance.now()
    document.getElementById('challenge')?.click()
    const stateAfterClick = window.__GOW__.boss().state
    await new Promise(requestAnimationFrame)
    const firstFrameAfterInputMs = +(performance.now() - tInput0).toFixed(2)
    // Also test first combat stroke latency ('j')
    const tStroke0 = performance.now()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }))
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'j', bubbles: true }))
    await new Promise(requestAnimationFrame)
    const firstStrokeRafMs = +(performance.now() - tStroke0).toFixed(2)

    return {
      ready: window.__GOW__?.ready,
      stats: window.__GOW__?.getStats(),
      nav: nav
        ? {
            domInteractive: +nav.domInteractive.toFixed(1),
            domContentLoaded: +nav.domContentLoadedEventEnd.toFixed(1),
            loadEventEnd: +nav.loadEventEnd.toFixed(1),
          }
        : null,
      resourceCount: resources.length,
      httpRequests: httpCount,
      transferMB: +(totalTransfer / 1048576).toFixed(2),
      memory: mem,
      startupHook: stageTimings,
      statusLog: prof?.statusLog || [],
      totalGlAtReady: prof?.snapshot() || null,
      firstInput: { stateAfterClick, firstFrameAfterInputMs, firstStrokeRafMs },
    }
  })

  const heap = await cdp.send('Runtime.getHeapUsage').catch(() => null)
  const cpuSummary = startupProfile ? summarizeCpuProfile(startupProfile) : { topSelf: [], topTotal: [] }
  await page.close()
  return {
    label,
    url: targetUrl,
    wallReadyMs: readyMs,
    errors,
    heapMB: heap ? { used: +(heap.usedSize / 1048576).toFixed(1), total: +(heap.totalSize / 1048576).toFixed(1) } : null,
    ...startupData,
    cpuTopSelf: cpuSummary.topSelf.slice(0, 20),
    cpuTopTotal: cpuSummary.topTotal.slice(0, 20),
  }
}

async function runLiveProfile(browser) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  if (offlineViewer) await context.setOffline(true)
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const errors = []
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text())
  })
  if (!offlineViewer) {
    await page.route('**/@vite/client', r =>
      r.fulfill({
        contentType: 'text/javascript',
        body: 'export function createHotContext(){return {accept(){},dispose(){},prune(){}}} const styles=new Map; export function updateStyle(key,css){let node=styles.get(key);if(!node){node=document.createElement("style");styles.set(key,node);document.head.appendChild(node)}node.textContent=css} export function removeStyle(key){styles.get(key)?.remove();styles.delete(key)};',
      }),
    )
  }
  await page.addInitScript(glHookScript)
  await page.goto(targetUrl, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__GOW__?.ready, null, { timeout: 180000 })
  await page.evaluate(() => window.__GOW__.waitFrames(135))

  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
  await cdp.send('Profiler.start')

  const result = await page.evaluate(async keys => {
    const g = window.__GOW__
    const prof = window.__ENGINE_PROFILE__
    const gl = document.querySelector('#viewport').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const raf = () => new Promise(requestAnimationFrame)
    const press = key => {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }))
    }
    const read = () => gl.readPixels(50, 50, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))

    // Measure rAF callback JS execution time via wrapping requestAnimationFrame
    let last = await raf()
    read()
    prof.resetGl()
    const glStart = prof.snapshot()
    const started = performance.now()
    const startFrames = g.getStats().renderedFrames
    const base = g.boss().elapsed
    const samples = []
    const camCheckpoints = []
    let next = 1
    press(keys[0][1])
    let lastState
    for (let i = 0; i < 1800; i++) {
      const ts = await raf()
      samples.push(ts - last)
      last = ts
      const s = g.boss()
      lastState = s
      if (i % 30 === 0) camCheckpoints.push({ i, elapsed: +s.elapsed.toFixed(3), cam: g.getCamera(), hp: s.hp, remaining: s.remaining })
      if (s.state !== 'fighting') break
      while (next < keys.length && s.elapsed - base + 1e-4 >= (keys[next][0] - keys[0][0]) / 60) {
        press(keys[next++][1])
      }
    }
    read()
    const elapsedMs = performance.now() - started
    const glEnd = prof.snapshot()
    const after = g.getStats()
    const frames = after.renderedFrames - startFrames
    const sorted = samples.slice().sort((a, b) => a - b)
    const pct = p => +sorted[Math.ceil(sorted.length * p) - 1].toFixed(2)
    const perFrameGl = {}
    for (const [k, v] of Object.entries(glEnd)) {
      const d = {}
      for (const [f, val] of Object.entries(v)) {
        const diff = val - (glStart[k]?.[f] || 0)
        if (diff) d[f] = +(diff / Math.max(1, frames)).toFixed(2)
      }
      if (Object.keys(d).length) perFrameGl[k] = d
    }
    return {
      renderer: rendererName,
      width: after.width,
      height: after.height,
      native: after.native,
      frames,
      samples: samples.length,
      elapsedMs: +elapsedMs.toFixed(1),
      fps: +(frames * 1000 / elapsedMs).toFixed(2),
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
      max: pct(1),
      over20: samples.filter(n => n > 20).length,
      over35: samples.filter(n => n > 35).length,
      state: lastState.state,
      hp: lastState.hp,
      remaining: lastState.remaining,
      hits: lastState.total,
      parries: lastState.defended,
      evades: lastState.evaded,
      inputs: next,
      stats: after,
      glTotal: glEnd,
      glPerFrame: perFrameGl,
      camCheckpoints,
    }
  }, replayInputs)

  const { profile: liveProfile } = await cdp.send('Profiler.stop')
  const cpuSummary = summarizeCpuProfile(liveProfile)
  await context.close()
  return { errors, ...result, cpu: cpuSummary }
}

const browser = await chromium.launch({ channel: 'chrome', args: launchArgs })
try {
  const report = { mode, targetUrl, timestamp: new Date().toISOString() }
  if (mode === 'startup' || mode === 'all') {
    // Cold start in fresh context
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    if (offlineViewer) await ctx.setOffline(true)
    report.coldStart = await runStartupRun(ctx, 'cold')
    // Warm start in same context (HTTP disk/memory cache warm)
    report.warmStart = await runStartupRun(ctx, 'warm')
    await ctx.close()
  }
  if (mode === 'live' || mode === 'all') {
    report.live1080 = await runLiveProfile(browser)
  }
  writeFileSync(resolve(outDir, 'profile.json'), JSON.stringify(report, null, 2))
  console.log('Saved profile to', resolve(outDir, 'profile.json'))
  if (report.coldStart) {
    console.log('COLD START:', report.coldStart.wallReadyMs, 'ms | heap:', report.coldStart.heapMB, '| firstInput:', report.coldStart.firstInput)
    console.log('WARM START:', report.warmStart.wallReadyMs, 'ms | heap:', report.warmStart.heapMB, '| firstInput:', report.warmStart.firstInput)
    console.log('STARTUP TOP SELF CPU:', report.coldStart.cpuTopSelf.slice(0, 12))
  }
  if (report.live1080) {
    const l = report.live1080
    console.log('LIVE 1080p:', l.fps, 'fps | p50:', l.p50, 'ms | p95:', l.p95, 'ms | max:', l.max, 'ms | frames:', l.frames)
    console.log('GL PER FRAME:', l.glPerFrame)
    console.log('LIVE TOP SELF CPU:', l.cpu.topSelf.slice(0, 15))
    console.log('LIVE TOP TOTAL CPU:', l.cpu.topTotal.slice(0, 15))
  }
} finally {
  await browser.close()
}
