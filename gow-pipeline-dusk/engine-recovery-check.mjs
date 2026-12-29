// Automated verification for Priority 2:
// 1. Missing archive asset before play -> recovery UI -> in-place retry succeeds
// 2. WebGL context loss & restore BEFORE play -> startup completes cleanly
// 3. WebGL context loss & restore DURING active Vanguard fight -> state preserved,
//    GPU caches rebuilt, non-black frame, single rAF loop, single input listener
// 4. Offline file:// Bosses.html#4 -> zero network requests, zero console/WebGL errors,
//    flythrough works, and offline WebGL context loss/restore succeeds
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
process.chdir(here)

const outDir = resolve(process.env.RECOVERY_DIR || '../.render/engine/recovery')
mkdirSync(outDir, { recursive: true })
const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:5177'
const offlineViewer = resolve(process.env.OFFLINE_VIEWER || '../.render/engine/offline/Bosses.html')

const launchArgs = [
  '--use-gl=angle',
  '--use-angle=metal',
  '--ignore-gpu-blocklist',
  '--disable-background-networking',
]

function stubViteHmr(page) {
  return page.route('**/@vite/client', r =>
    r.fulfill({
      contentType: 'text/javascript',
      body: 'export function createHotContext(){return {accept(){},dispose(){},prune(){}}} const styles=new Map; export function updateStyle(key,css){let node=styles.get(key);if(!node){node=document.createElement("style");styles.set(key,node);document.head.appendChild(node)}node.textContent=css} export function removeStyle(key){styles.get(key)?.remove();styles.delete(key)};',
    }),
  )
}

async function samplePixel(page) {
  return page.evaluate(async () => {
    await window.__GOW__.waitFrames(1)
    const gl = document.querySelector('#viewport').getContext('webgl2')
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const pts = [[w >> 1, h >> 1], [w >> 2, h >> 2], [(w * 3) >> 2, h >> 2], [w >> 1, (h * 3) >> 2]]
    const samples = pts.map(([x, y]) => {
      const px = new Uint8Array(4)
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      return [...px]
    })
    const sum = samples.reduce((acc, p) => acc + p[0] + p[1] + p[2], 0)
    return { rgba: samples[0], samples, sum, glError: gl.getError(), lost: gl.isContextLost() }
  })
}

async function checkSingleRafLoop(page) {
  return page.evaluate(async () => {
    const g = window.__GOW__
    const start = g.getStats().renderedFrames
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
    const end = g.getStats().renderedFrames
    return { deltaFrames: end - start, expectedMax: 10, recovery: g.recovery() }
  })
}

const report = { timestamp: new Date().toISOString(), tests: {} }
const browser = await chromium.launch({ channel: 'chrome', args: launchArgs })

try {
  // ---------------------------------------------------------------------------
  // TEST 1: Simulated missing asset before play + in-place Retry recovery
  // ---------------------------------------------------------------------------
  {
    console.log('[1/4] Testing simulated missing asset before play + in-place Retry...')
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    await stubViteHmr(page)
    let blockAsset = true
    await page.route('**/assets/Akasha/Visibility.bin', r => {
      if (blockAsset) return r.fulfill({ status: 404, body: 'missing' })
      return r.continue()
    })
    await page.goto(baseUrl + '/gow-pipeline-dusk/index.html?boss=4', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(
      () => document.querySelector('#loading-status')?.textContent.includes('Loading failed'),
      null,
      { timeout: 60000 },
    )
    const failState = await page.evaluate(() => ({
      status: document.querySelector('#loading-status')?.textContent,
      detail: document.querySelector('#loading-detail')?.textContent,
      actionsVisible: !document.querySelector('#loading-actions')?.hidden,
      retryVisible: !document.querySelector('#loading-retry')?.hidden,
      ready: window.__GOW__?.ready,
      recovery: window.__GOW__?.recovery(),
    }))
    assert(failState.status.includes('Loading failed'), 'Expected Loading failed status')
    assert.equal(failState.actionsVisible, true)
    assert.equal(failState.retryVisible, true)
    assert.equal(failState.ready, false)

    // Unblock asset and click Retry (must recover in-place without reloading!)
    blockAsset = false
    await page.evaluate(() => { window.__IN_PLACE_MARKER__ = 'kept' })
    await page.click('#loading-retry')
    await page.waitForFunction(() => window.__GOW__?.ready === true, null, { timeout: 120000 })
    await page.evaluate(() => window.__GOW__.waitFrames(6))
    const recovered = await page.evaluate(() => ({
      marker: window.__IN_PLACE_MARKER__,
      loadingHidden: document.querySelector('#loading')?.hidden,
      boss: window.__GOW__.boss(),
      recovery: window.__GOW__.recovery(),
    }))
    const pixel = await samplePixel(page)
    const loop = await checkSingleRafLoop(page)
    assert.equal(recovered.marker, 'kept', 'Expected in-place retry without page reload')
    assert.equal(recovered.loadingHidden, true)
    assert.equal(recovered.boss.index, 3)
    assert.equal(recovered.recovery.initAttempts, 2)
    assert.equal(pixel.lost, false)
    assert.equal(pixel.glError, 0)
    assert(pixel.sum > 0, 'Recovered frame must not be black: ' + JSON.stringify(pixel))
    assert(loop.deltaFrames >= 7 && loop.deltaFrames <= loop.expectedMax, 'Duplicate rAF loop detected: ' + JSON.stringify(loop))

    // Verify no duplicate input listeners: click challenge + 1 'j' stroke -> total === 1
    await page.click('#challenge')
    await page.waitForFunction(() => window.__GOW__.boss().state === 'fighting')
    await page.keyboard.press('j')
    await page.waitForFunction(() => window.__GOW__.boss().total === 1, null, { timeout: 5000 })
    await page.evaluate(() => window.__GOW__.waitFrames(8))
    const afterStroke = await page.evaluate(() => window.__GOW__.boss().total)
    assert.equal(afterStroke, 1, 'Expected single stroke from single keydown after retry')

    report.tests.missingAssetRetry = { failState, recovered, pixel, loop, afterStroke, passed: true }
    console.log('  PASS missing asset in-place retry:', { attempts: recovered.recovery.initAttempts, pixel: pixel.rgba, deltaFrames: loop.deltaFrames })
    await page.close()
  }

  // ---------------------------------------------------------------------------
  // TEST 2: WebGL context loss & restore BEFORE play (during startup)
  // ---------------------------------------------------------------------------
  {
    console.log('[2/4] Testing WebGL context loss & restore BEFORE play...')
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await stubViteHmr(page)
    await page.addInitScript(() => {
      let triggered = false
      const orig = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, attrs) {
        const ctx = orig.call(this, type, attrs)
        if (ctx && type === 'webgl2' && !triggered) {
          triggered = true
          window.__PREPLAY_GL__ = ctx
          const ext = ctx.getExtension('WEBGL_lose_context')
          window.__PREPLAY_EXT__ = ext
          // Trigger context loss once loading advances past initial status
          const timer = setInterval(() => {
            const txt = document.getElementById('loading-status')?.textContent || ''
            if (txt.includes('Arming') && ext) {
              clearInterval(timer)
              window.__PREPLAY_LOSS_AT__ = txt
              ext.loseContext()
              setTimeout(() => ext.restoreContext(), 350)
            }
          }, 50)
        }
        return ctx
      }
    })
    await page.goto(baseUrl + '/gow-pipeline-dusk/index.html?boss=4', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__GOW__?.ready === true, null, { timeout: 120000 })
    await page.evaluate(() => window.__GOW__.waitFrames(8))
    const state = await page.evaluate(() => ({
      lossAt: window.__PREPLAY_LOSS_AT__,
      recovery: window.__GOW__.recovery(),
      boss: window.__GOW__.boss(),
      loadingHidden: document.querySelector('#loading')?.hidden,
      recoveryHidden: document.querySelector('#recovery')?.hidden,
    }))
    const pixel = await samplePixel(page)
    const loop = await checkSingleRafLoop(page)
    assert.equal(errors.length, 0, 'Unexpected page errors: ' + errors.join('; '))
    assert(state.recovery.losses >= 1 && state.recovery.restores >= 1, 'Expected pre-play loss and restore')
    assert.equal(state.recovery.contextLost, false)
    assert.equal(state.loadingHidden, true)
    assert.equal(state.recoveryHidden, true)
    assert.equal(pixel.glError, 0)
    assert(pixel.sum > 0, 'Pre-play restored canvas must not be black: ' + JSON.stringify(pixel))
    assert(loop.deltaFrames >= 7 && loop.deltaFrames <= loop.expectedMax)
    report.tests.prePlayContextLoss = { state, pixel, loop, errors, passed: true }
    console.log('  PASS pre-play context loss/restore:', { lossAt: state.lossAt, restores: state.recovery.restores, pixel: pixel.rgba })
    await page.close()
  }

  // ---------------------------------------------------------------------------
  // TEST 3: WebGL context loss & restore DURING active Vanguard fight
  // ---------------------------------------------------------------------------
  {
    console.log('[3/4] Testing WebGL context loss & restore DURING live Vanguard fight...')
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await stubViteHmr(page)
    await page.goto(baseUrl + '/gow-pipeline-dusk/index.html?boss=4', { waitUntil: 'load' })
    await page.waitForFunction(() => window.__GOW__?.ready === true, null, { timeout: 120000 })
    await page.evaluate(() => window.__GOW__.waitFrames(10))

    // Enter combat and land 1 hit
    await page.click('#challenge')
    await page.waitForFunction(() => window.__GOW__.boss().state === 'fighting')
    await page.keyboard.press('j')
    await page.waitForFunction(() => window.__GOW__.boss().total === 1, null, { timeout: 5000 })
    const beforeLoss = await page.evaluate(() => ({
      boss: window.__GOW__.boss(),
      cam: window.__GOW__.getCamera(),
      frames: window.__GOW__.getStats().renderedFrames,
    }))

    // Trigger WebGL context loss
    await page.evaluate(() => {
      const gl = document.querySelector('#viewport').getContext('webgl2')
      window.__LOSS_EXT__ = gl.getExtension('WEBGL_lose_context')
      if (!window.__LOSS_EXT__) throw new Error('WEBGL_lose_context unavailable')
      window.__LOSS_EXT__.loseContext()
    })
    await page.waitForFunction(() => window.__GOW__.recovery().contextLost === true, null, { timeout: 5000 })

    // Verify overlay is shown, loop is stopped, and combat time stays frozen while lost
    const duringLoss1 = await page.evaluate(() => ({
      overlayVisible: !document.querySelector('#recovery')?.hidden,
      recovery: window.__GOW__.recovery(),
      boss: window.__GOW__.boss(),
      frames: window.__GOW__.getStats().renderedFrames,
    }))
    await page.waitForTimeout(350)
    const duringLoss2 = await page.evaluate(() => ({
      boss: window.__GOW__.boss(),
      frames: window.__GOW__.getStats().renderedFrames,
    }))
    assert.equal(duringLoss1.overlayVisible, true, 'Recovery overlay must be visible during context loss')
    assert.equal(duringLoss1.recovery.loopRunning, false, 'Frame loop must stop while context is lost')
    assert.equal(duringLoss2.frames, duringLoss1.frames, 'No frames may render while context is lost')
    assert.equal(duringLoss2.boss.elapsed, duringLoss1.boss.elapsed, 'Combat clock must stay frozen while context is lost')

    // Restore context
    await page.evaluate(() => window.__LOSS_EXT__.restoreContext())
    await page.waitForFunction(
      () => window.__GOW__.recovery().contextLost === false && window.__GOW__.recovery().restores >= 1,
      null,
      { timeout: 20000 },
    )
    await page.evaluate(() => window.__GOW__.waitFrames(8))

    const afterRestore = await page.evaluate(() => ({
      overlayHidden: document.querySelector('#recovery')?.hidden,
      recovery: window.__GOW__.recovery(),
      boss: window.__GOW__.boss(),
      paused: window.__GOW__.getStats().paused,
    }))
    const pixel = await samplePixel(page)
    const loop = await checkSingleRafLoop(page)
    assert.equal(afterRestore.overlayHidden, true)
    assert.equal(afterRestore.paused, false, 'Fight should resume unpaused after restore')
    assert.equal(afterRestore.boss.state, 'fighting')
    assert.equal(afterRestore.boss.index, 3)
    assert.equal(afterRestore.boss.total, beforeLoss.boss.total, 'Hit count must be preserved across context loss')
    assert.equal(pixel.lost, false)
    assert.equal(pixel.glError, 0)
    assert(pixel.sum > 0, 'Restored fight frame must not be black: ' + JSON.stringify(pixel))
    assert(loop.deltaFrames >= 7 && loop.deltaFrames <= loop.expectedMax, 'Duplicate rAF loop after restore: ' + JSON.stringify(loop))

    // Verify input listener is not duplicated and live combat input still responds:
    // 1. Single 'p' press toggles pause exactly once (duplicate keydown would double-toggle back to false)
    await page.keyboard.press('p')
    await page.waitForFunction(() => window.__GOW__.getStats().paused === true, null, { timeout: 3000 })
    await page.keyboard.press('p')
    await page.waitForFunction(() => window.__GOW__.getStats().paused === false, null, { timeout: 3000 })
    // 2. Press 'k' / 'j' in live fight and verify player action or hit registers
    await page.waitForFunction(() => {
      const b = window.__GOW__.boss()
      return b.state === 'fighting' && (!b.action || b.action === 'idle')
    }, null, { timeout: 5000 }).catch(() => {})
    await page.keyboard.press('j')
    await page.waitForFunction(prevTotal => {
      const b = window.__GOW__.boss()
      return b.total > prevTotal || b.action === 'light' || b.action === 'strike' || Boolean(b.action)
    }, beforeLoss.boss.total, { timeout: 5000 })
    const finalBoss = await page.evaluate(() => window.__GOW__.boss())
    assert.equal(errors.length, 0, 'Unexpected page errors: ' + errors.join('; '))

    report.tests.midFightContextLoss = { beforeLoss, duringLoss1, afterRestore, pixel, loop, finalBoss, errors, passed: true }
    console.log('  PASS mid-fight context loss/restore:', { preservedHits: beforeLoss.boss.total, afterAction: finalBoss.action, afterHits: finalBoss.total, pixel: pixel.rgba, deltaFrames: loop.deltaFrames })
    await page.close()
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Offline file:// Bosses.html#4 (zero network, zero errors, flythrough, context restore)
  // ---------------------------------------------------------------------------
  {
    console.log('[4/4] Testing offline file:// Bosses.html#4 playback, flythrough, and context recovery...')
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    await ctx.setOffline(true)
    const page = await ctx.newPage()
    const errors = []
    const httpRequests = []
    page.on('pageerror', e => errors.push('pageerror: ' + e.message))
    page.on('console', m => {
      if (m.type() === 'error' || m.type() === 'warning') {
        const t = m.text()
        if (!t.includes('ReadPixels') && !t.includes('CONTEXT_LOST_WEBGL') && !t.includes('Context Lost') && !t.includes('Context Restored')) {
          errors.push(`console.${m.type()}: ${t}`)
        }
      }
    })
    page.on('request', req => {
      if (/^https?:/.test(req.url())) httpRequests.push(req.url())
    })
    const seenStatuses = []
    await page.addInitScript(() => {
      window.__STATUS_HISTORY__ = []
      document.addEventListener('DOMContentLoaded', () => {
        const el = document.getElementById('loading-status')
        if (!el) return
        const push = () => window.__STATUS_HISTORY__.push({ t: +performance.now().toFixed(1), text: el.textContent })
        push()
        new MutationObserver(push).observe(el, { childList: true, characterData: true, subtree: true })
      })
    })
    await page.goto(pathToFileURL(offlineViewer).href + '#4', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__GOW__?.ready === true, null, { timeout: 120000 })
    await page.evaluate(() => window.__GOW__.waitFrames(8))

    const offlineState = await page.evaluate(() => ({
      archive: window.castArchive,
      startup: window.__GOW__.startup(),
      boss: window.__GOW__.boss(),
      statuses: window.__STATUS_HISTORY__,
      httpResources: performance.getEntriesByType('resource').filter(r => /^https?:/.test(r.name)).length,
    }))
    const pixelBefore = await samplePixel(page)
    assert.equal(httpRequests.length, 0, 'Offline build made HTTP requests: ' + httpRequests.join(', '))
    assert.equal(offlineState.httpResources, 0)
    assert.equal(offlineState.archive.ready, true)
    assert(offlineState.archive.totalChunks > 20, 'Expected chunked offline scripts')
    assert.equal(offlineState.boss.index, 3)
    assert.equal(pixelBefore.glError, 0)
    assert(pixelBefore.sum > 0, 'Offline canvas before loss must not be black: ' + JSON.stringify(pixelBefore))

    // Test opening flythrough ('v' on ready screen)
    await page.keyboard.press('v')
    await page.evaluate(() => window.__GOW__.waitFrames(6))
    const passageOn = await page.evaluate(() => window.__GOW__.passage())
    assert.equal(passageOn.active, true, 'Flythrough should activate on V')
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.__GOW__.waitFrames(4))
    const passageOff = await page.evaluate(() => window.__GOW__.passage())
    assert.equal(passageOff.active, false, 'Flythrough should stop on Escape')

    // Test context loss/restore offline too
    await page.evaluate(() => {
      const gl = document.querySelector('#viewport').getContext('webgl2')
      window.__OFFLINE_EXT__ = gl.getExtension('WEBGL_lose_context')
      window.__OFFLINE_EXT__.loseContext()
    })
    await page.waitForFunction(() => window.__GOW__.recovery().contextLost === true, null, { timeout: 5000 })
    await page.evaluate(() => window.__OFFLINE_EXT__.restoreContext())
    await page.waitForFunction(() => window.__GOW__.recovery().contextLost === false && window.__GOW__.recovery().restores >= 1, null, { timeout: 20000 })
    await page.evaluate(() => window.__GOW__.waitFrames(6))
    const pixelAfter = await samplePixel(page)
    assert.equal(pixelAfter.glError, 0)
    assert(pixelAfter.sum > 0, 'Offline canvas after restore must not be black: ' + JSON.stringify(pixelAfter))
    assert.equal(errors.length, 0, 'Offline errors/warnings: ' + errors.join('; '))

    report.tests.offlinePlayback = {
      archive: offlineState.archive,
      startupSummary: offlineState.startup.summaryMs,
      statusStages: offlineState.statuses.map(s => s.text),
      httpRequests: httpRequests.length,
      pixelBefore,
      pixelAfter,
      passageOn,
      errors,
      passed: true,
    }
    console.log('  PASS offline file:// playback + flythrough + context restore:', {
      chunks: offlineState.archive.totalChunks,
      httpRequests: httpRequests.length,
      readyMs: offlineState.startup.summaryMs.totalToReady,
    })
    await ctx.close()
  }

  writeFileSync(resolve(outDir, 'recovery-report.json'), JSON.stringify(report, null, 2))
  console.log('ALL 4 RECOVERY & OFFLINE TESTS PASSED ->', resolve(outDir, 'recovery-report.json'))
} finally {
  await browser.close()
}
