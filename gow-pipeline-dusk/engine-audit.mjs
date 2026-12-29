// Pinpoint exact per-frame WebGL bufferSubData / texSubImage2D / shader-compile
// culprits during live 1920x1080 Vanguard play. Writes .render/engine/audit-baseline.json.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replayInputs } from './native-rig/pilot.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
process.chdir(here)
const outPath = resolve(process.env.AUDIT_OUT || '../.render/engine/audit-baseline.json')
mkdirSync(resolve(outPath, '..'), { recursive: true })

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:5177'

const initScript = `(() => {
  const audit = {
    captureStacks: false,
    bufferSubData: [],
    texSubImage2D: [],
    texSubImage3D: [],
    lateCompiles: [],
    trackLateCompiles: false,
    bufferMeta: new WeakMap(),
    texMeta: new WeakMap(),
  }
  window.__AUDIT__ = audit
  const origGetContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function(type, attrs) {
    const ctx = origGetContext.call(this, type, attrs)
    if (ctx && (type === 'webgl2' || type === 'webgl') && !ctx.__auditWrapped) {
      ctx.__auditWrapped = true
      const origBindBuffer = ctx.bindBuffer.bind(ctx)
      let boundArrayBuf = null, boundElemBuf = null
      ctx.bindBuffer = function(target, buf) {
        if (target === ctx.ARRAY_BUFFER) boundArrayBuf = buf
        else if (target === ctx.ELEMENT_ARRAY_BUFFER) boundElemBuf = buf
        return origBindBuffer(target, buf)
      }
      const origBufferData = ctx.bufferData.bind(ctx)
      ctx.bufferData = function(target, srcOrSize, usage, ...rest) {
        const buf = target === ctx.ARRAY_BUFFER ? boundArrayBuf : boundElemBuf
        const size = typeof srcOrSize === 'number' ? srcOrSize : (srcOrSize?.byteLength || 0)
        if (buf) audit.bufferMeta.set(buf, { size, usage, target })
        return origBufferData(target, srcOrSize, usage, ...rest)
      }
      const origBufferSubData = ctx.bufferSubData.bind(ctx)
      ctx.bufferSubData = function(target, dstByteOffset, srcData, srcOffset = 0, length = 0) {
        const t0 = performance.now()
        const r = origBufferSubData(target, dstByteOffset, srcData, srcOffset, length)
        const dt = performance.now() - t0
        if (audit.captureStacks) {
          const buf = target === ctx.ARRAY_BUFFER ? boundArrayBuf : boundElemBuf
          const meta = buf ? audit.bufferMeta.get(buf) : null
          const bpe = srcData?.BYTES_PER_ELEMENT || 1
          const bytes = length ? length * bpe : (srcData?.byteLength || 0)
          const stack = (new Error().stack || '').split('\\n').slice(1, 8).map(s => s.trim())
          audit.bufferSubData.push({ target, dstByteOffset, bytes, bufSize: meta?.size || 0, dt: +dt.toFixed(3), stack })
        }
        return r
      }
      const origTexSub2D = ctx.texSubImage2D.bind(ctx)
      ctx.texSubImage2D = function(...args) {
        const t0 = performance.now()
        const r = origTexSub2D(...args)
        const dt = performance.now() - t0
        if (audit.captureStacks) {
          // WebGL2 signature: target, level, xoffset, yoffset, width, height, format, type, srcData[, srcOffset]
          const w = args[4], h = args[5], fmt = args[6], typ = args[7], src = args[8], off = args[9]
          const stack = (new Error().stack || '').split('\\n').slice(1, 8).map(s => s.trim())
          audit.texSubImage2D.push({ w, h, fmt, typ, srcLen: src?.byteLength || 0, off: off || 0, dt: +dt.toFixed(3), stack })
        }
        return r
      }
      const origTexSub3D = ctx.texSubImage3D.bind(ctx)
      ctx.texSubImage3D = function(...args) {
        const t0 = performance.now()
        const r = origTexSub3D(...args)
        const dt = performance.now() - t0
        if (audit.captureStacks) {
          const w = args[5], h = args[6], d = args[7], fmt = args[8], typ = args[9]
          const stack = (new Error().stack || '').split('\\n').slice(1, 8).map(s => s.trim())
          audit.texSubImage3D.push({ w, h, d, fmt, typ, dt: +dt.toFixed(3), stack })
        }
        return r
      }
      const origLink = ctx.linkProgram.bind(ctx)
      ctx.linkProgram = function(prog) {
        const t0 = performance.now()
        const r = origLink(prog)
        if (audit.trackLateCompiles) {
          const stack = (new Error().stack || '').split('\\n').slice(1, 10).map(s => s.trim())
          const shaders = ctx.getAttachedShaders(prog) || []
          const names = shaders.map(sh => {
            const src = ctx.getShaderSource(sh) || ''
            const m = src.match(/#define SHADER_NAME (.*)/)
            return m ? m[1] : src.slice(0, 80).replace(/\\s+/g, ' ')
          })
          audit.lateCompiles.push({ t: +performance.now().toFixed(1), ms: +(performance.now() - t0).toFixed(2), names, stack })
        }
        return r
      }
    }
    return ctx
  }
})()`

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-background-networking'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  await page.route('**/@vite/client', r =>
    r.fulfill({
      contentType: 'text/javascript',
      body: 'export function createHotContext(){return {accept(){},dispose(){},prune(){}}} const styles=new Map; export function updateStyle(key,css){let node=styles.get(key);if(!node){node=document.createElement("style");styles.set(key,node);document.head.appendChild(node)}node.textContent=css} export function removeStyle(key){styles.get(key)?.remove();styles.delete(key)};',
    }),
  )
  await page.addInitScript(initScript)
  await page.goto(baseUrl + '/gow-pipeline-dusk/index.html?boss=4', { waitUntil: 'load' })
  await page.waitForFunction(() => window.__GOW__?.ready, null, { timeout: 180000 })

  // Enable late compile tracking right after ready!
  await page.evaluate(() => { window.__AUDIT__.trackLateCompiles = true })
  await page.evaluate(() => window.__GOW__.waitFrames(10))

  // Click challenge & run a few strokes, then capture 3 frames of detailed buffer/texture stacks
  const summary = await page.evaluate(async keys => {
    const g = window.__GOW__
    const a = window.__AUDIT__
    const raf = () => new Promise(requestAnimationFrame)
    const press = key => {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }))
    }
    document.getElementById('challenge').click()
    const base = g.boss().elapsed
    let next = 1
    press(keys[0][1])
    for (let i = 0; i < 90; i++) {
      await raf()
      const s = g.boss()
      if (i === 40) a.captureStacks = true
      if (i === 43) a.captureStacks = false
      if (s.state !== 'fighting') break
      while (next < keys.length && s.elapsed - base + 1e-4 >= (keys[next][0] - keys[0][0]) / 60) {
        press(keys[next++][1])
      }
    }
    // Aggregate bufferSubData by caller stack + size
    const byBufStack = new Map()
    for (const item of a.bufferSubData) {
      const key = `${item.bytes}B (buf=${item.bufSize}B) | ${item.stack.slice(1, 5).join(' <- ')}`
      const prev = byBufStack.get(key) || { calls: 0, bytes: 0, dt: 0 }
      prev.calls++
      prev.bytes += item.bytes
      prev.dt += item.dt
      byBufStack.set(key, prev)
    }
    const topBuffers = [...byBufStack.entries()]
      .sort((x, y) => y[1].bytes - x[1].bytes)
      .slice(0, 30)
      .map(([k, v]) => ({ key: k, callsPerFrame: +(v.calls / 3).toFixed(1), kbPerFrame: +(v.bytes / 3072).toFixed(1), msPerFrame: +(v.dt / 3).toFixed(2) }))

    const byBufCalls = [...byBufStack.entries()]
      .sort((x, y) => y[1].calls - x[1].calls)
      .slice(0, 20)
      .map(([k, v]) => ({ key: k, callsPerFrame: +(v.calls / 3).toFixed(1), kbPerFrame: +(v.bytes / 3072).toFixed(1), msPerFrame: +(v.dt / 3).toFixed(2) }))

    const byTex2D = new Map()
    for (const item of a.texSubImage2D) {
      const key = `${item.w}x${item.h} fmt=${item.fmt} typ=${item.typ} | ${item.stack.slice(1, 5).join(' <- ')}`
      const prev = byTex2D.get(key) || { calls: 0, dt: 0, pixels: 0 }
      prev.calls++
      prev.dt += item.dt
      prev.pixels += (item.w || 0) * (item.h || 0)
      byTex2D.set(key, prev)
    }
    const topTex2D = [...byTex2D.entries()]
      .sort((x, y) => y[1].calls - x[1].calls)
      .slice(0, 20)
      .map(([k, v]) => ({ key: k, callsPerFrame: +(v.calls / 3).toFixed(1), pixelsPerFrame: Math.round(v.pixels / 3), msPerFrame: +(v.dt / 3).toFixed(2) }))

    const byTex3D = new Map()
    for (const item of a.texSubImage3D) {
      const key = `${item.w}x${item.h}x${item.d} | ${item.stack.slice(1, 5).join(' <- ')}`
      const prev = byTex3D.get(key) || { calls: 0, dt: 0 }
      prev.calls++
      prev.dt += item.dt
      byTex3D.set(key, prev)
    }
    const topTex3D = [...byTex3D.entries()].map(([k, v]) => ({ key: k, callsPerFrame: +(v.calls / 3).toFixed(1), msPerFrame: +(v.dt / 3).toFixed(2) }))

    // Also inspect scene meshes & attributes to see which InstancedMeshes have DynamicDrawUsage
    return {
      capturedFrames: 3,
      totalBufferSubDataCallsPerFrame: +(a.bufferSubData.length / 3).toFixed(1),
      totalBufferSubDataMBPerFrame: +(a.bufferSubData.reduce((s, x) => s + x.bytes, 0) / (3 * 1048576)).toFixed(2),
      totalBufferSubDataMsPerFrame: +(a.bufferSubData.reduce((s, x) => s + x.dt, 0) / 3).toFixed(2),
      topBuffersByBytes: topBuffers,
      topBuffersByCalls: byBufCalls,
      totalTexSub2DCallsPerFrame: +(a.texSubImage2D.length / 3).toFixed(1),
      topTex2D,
      topTex3D,
      lateCompileCount: a.lateCompiles.length,
      lateCompiles: a.lateCompiles.slice(0, 30),
    }
  }, replayInputs)

  writeFileSync(outPath, JSON.stringify(summary, null, 2))
  console.log('AUDIT SAVED:', outPath)
  console.log('bufferSubData/frame:', summary.totalBufferSubDataCallsPerFrame, 'calls,', summary.totalBufferSubDataMBPerFrame, 'MB,', summary.totalBufferSubDataMsPerFrame, 'ms')
  console.log('TOP BUFFERS BY BYTES:', summary.topBuffersByBytes.slice(0, 10))
  console.log('TOP TEX2D:', summary.topTex2D.slice(0, 10))
  console.log('LATE COMPILES AFTER READY:', summary.lateCompileCount, summary.lateCompiles.map(c => c.names))
} finally {
  await browser.close()
}
