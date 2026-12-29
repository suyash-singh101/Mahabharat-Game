import * as T from 'three'
import { surfaces, shadowPass } from '../duel3d/shading.js'
import { field } from '../duel3d/field.js'
import { warrior } from '../duel3d/fighter.js'
import { rehearse, abhimanyu as baselineAbhimanyu, spearman, pulse, rise } from '../duel3d/action.js'
import { lens, impacts } from '../duel3d/lens.js'
import { scarf as baselineScarf } from '../duel3d/cloth.js'
import { V, PI, sin, cos, smooth, sat, max, min } from '../duel3d/mesh.js'
import { buildAbhimanyuProceduralV2 } from './procedural-v2.js'
import { loadGlbAbhimanyu } from './glb-warrior.js'
import { solveAbhimanyuCombat, createBladeSmear, createUpgradedScarf } from './combat-anim.js'

const params = new URLSearchParams(location.search)
if (params.has('capture')) document.body.classList.add('capture')

const CONTENDER_DEFS = [
  { id: 'baseline', label: '0 · Baseline', tag: 'Current' },
  { id: 'procedural', label: '1 · Procedural v2', tag: 'Code-Only' },
  { id: 'hunyuan', label: '2 · Hunyuan3D-2mv', tag: 'AI 4-View GLB', glb: './abhimanyu-lab/abhimanyu_hunyuan.glb', ao: './abhimanyu-lab/hunyuan_ao.png' },
  { id: 'sculpt', label: '3 · Blender Sculpt', tag: 'Clean GLB', glb: './abhimanyu-lab/abhimanyu_blender_sculpt.glb', ao: './abhimanyu-lab/blender_sculpt_ao.png' },
  { id: 'hybrid', label: '4 · Hybrid Master', tag: 'AI Head+Body', glb: './abhimanyu-lab/abhimanyu_hybrid.glb', ao: './abhimanyu-lab/hybrid_ao.png', headAo: './abhimanyu-lab/hybrid_head_ao.png' },
]

function strides(t, origin, steps, enemy = false) {
  const pos = origin.clone()
  const feet = [
    [-0.219, 0.101, -0.214],
    [0.216, 0.101, 0.236],
  ]
  const sole = [0, 0]
  const sign = enemy ? -1 / 1.095 : 1
  let motion = 0
  for (const [a, b, x, z, lead, lift] of steps) {
    const u = sat((t - a) / (b - a))
    const travel = smooth(u, 0, 1)
    pos.x += travel * x
    pos.z += travel * z
    motion += sin(u * PI)
    for (let i = 0; i < 2; i++) {
      const v = i === lead ? sat(u / 0.62) : sat((u - 0.41) / 0.59)
      const d = sign * (smooth(v, 0, 1) - travel)
      feet[i][0] += x * d
      feet[i][2] += z * d
      feet[i][1] += lift * sin(PI * v)
      sole[i] += 0.26 * sin(PI * v) * cos(PI * v)
    }
  }
  return { pos, feet, sole, move: motion, phase: t * 8 }
}

const hitPulse = (v, t) => pulse(v, t - 0.018, t + 0.016, t + 0.045, t + 0.25)

export async function initLab(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(36, 1, 0.04, 120)

  function resize() {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, 1920 / w))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  const U = await surfaces()
  const stage = field(scene, U)
  const captain = warrior(U, true)
  scene.add(captain.root)

  const contenders = {}

  // 0: Baseline
  const baseHero = warrior(U, false)
  baseHero.id = 'baseline'
  baseHero.label = '0 · Baseline'
  baseHero.root.visible = false
  scene.add(baseHero.root)
  contenders.baseline = baseHero

  // 1: Procedural v2
  const procHero = buildAbhimanyuProceduralV2(U)
  procHero.root.visible = false
  scene.add(procHero.root)
  contenders.procedural = procHero

  // 2-4: Load GLB contenders gracefully (skips any still building without crashing!)
  for (const def of CONTENDER_DEFS) {
    if (!def.glb) continue
    try {
      const h = await loadGlbAbhimanyu(U, {
        id: def.id,
        label: def.label,
        glbUrl: def.glb,
        aoUrl: def.ao,
        headAoUrl: def.headAo || null,
        outlineThickness: 0.0022,
        faceSmooth: 0.22,
      })
      h.root.visible = false
      scene.add(h.root)
      contenders[def.id] = h
    } catch (e) {
      console.warn(`Contender ${def.id} not ready yet:`, e.message)
    }
  }

  const baseScarfUpdate = baselineScarf(scene, baseHero, U)
  // Find the baseline scarf mesh added to scene so we can toggle visibility cleanly
  const baseScarfMesh = scene.children[scene.children.length - 1]

  const upScarf = createUpgradedScarf(scene, U)
  const bladeSmear = createBladeSmear(scene)
  const lightPass = shadowPass(renderer, scene, U)
  const lensRender = lens(renderer)
  const fx = impacts(scene)

  const state = {
    variant: params.get('variant') || (contenders.hybrid ? 'hybrid' : contenders.sculpt ? 'sculpt' : 'procedural'),
    mode: params.get('mode') || 'duel',
    clip: params.get('clip') || 'combat',
    speed: 1.0,
    paused: false,
    time: Number(params.get('t') || 0),
    outline: true,
    smear: true,
    hitstop: true,
    orbitYaw: 0,
    orbitPitch: 0.08,
    orbitZoom: 1.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  }
  if (!contenders[state.variant]) state.variant = 'procedural'

  function applyVisibility() {
    const isLineup = state.mode === 'lineup'
    for (const [id, h] of Object.entries(contenders)) {
      h.root.visible = isLineup || id === state.variant
      h.setOutlineVisible?.(state.outline)
    }
    captain.root.visible = state.mode === 'duel'
    baseScarfMesh.visible = !isLineup && state.variant === 'baseline' && state.mode !== 'apose'
    upScarf.mesh.visible = !isLineup && state.variant !== 'baseline' && state.mode !== 'apose'
  }

  function poseHeroForDuel(h, t, heroStride, actionsState) {
    h.root.position.copy(heroStride.pos)
    h.root.rotation.y = 0.046 + 0.32 * actionsState.dodge - 0.053 * actionsState.parry
    if (h.id === 'baseline') {
      baselineAbhimanyu(h, t, { ...heroStride, ...actionsState, guard: actionsState.parry })
    } else {
      h.setClip?.(null)
      solveAbhimanyuCombat(h, t, {
        ...heroStride,
        ...actionsState,
        guard: actionsState.parry,
        disableHitstop: !state.hitstop,
      })
    }
  }

  function draw(t) {
    applyVisibility()
    const active = contenders[state.variant] || contenders.procedural

    if (state.mode === 'duel') {
      const dodge = pulse(t, 4.03, 4.407, 4.6, 5.19)
      const parry = pulse(t, 6.043, 6.41, 6.59, 7.35)
      const attack = (t - 7.44) / 1.59
      const drawAmt = pulse(t, 3.36, 3.94, 4.08, 4.47) + pulse(t, 5.43, 6.061, 6.125, 6.46)
      const jab = pulse(t, 4.058, 4.452, 4.634, 5.25) + pulse(t, 6.107, 6.46, 6.53, 6.912)
      const deflect = pulse(t, 6.481, 6.976, 7.155, 7.898)
      const stagger = pulse(t, 7.068, 7.53, 8.187, 8.33) + pulse(t, 8.71, 9.32, 9.45, 10.72)
      const recoil = pulse(t, 8.284, 8.544, 8.693, 9.33)

      const heroStride = strides(t, new V(0, 0, -1.43), [
        [2.17, 3.14, 0, 0.36, 1, 0.099],
        [4.02, 4.716, -0.877, -0.216, 0, 0.156],
        [4.98, 5.91, 0.715, 0.244, 1, 0.093],
        [7.59, 8.562, 0.108, 0.726, 0, 0.135],
      ])
      const foeStride = strides(
        t,
        new V(0.052, 0, 2.92),
        [
          [1.93, 2.632, 0, -0.632, 1, 0.1],
          [2.62, 3.36, 0, -0.541, 0, 0.081],
          [4.062, 4.687, 0, -0.624, 0, 0.107],
          [4.85, 5.48, -0.101, 0.974, 1, 0.086],
          [6.086, 6.712, 0.03, -0.231, 0, 0.117],
          [6.85, 7.56, 0, -0.462, 1, 0.065],
          [8.29, 8.93, 0.147, 0.777, 0, 0.153],
          [8.879, 9.422, 0.018, 0.31, 1, 0.078],
        ],
        true,
      )

      poseHeroForDuel(active, t, heroStride, { dodge, parry, attack, ready: rise(t, 1.04, 3.19) })
      captain.root.position.copy(foeStride.pos)
      captain.root.rotation.y = PI + 0.026 * parry + 0.055 * dodge
      spearman(captain, t, { ...foeStride, draw: drawAmt, jab, deflect, stagger, recoil, hurt: hitPulse(t, 8.29) })

      // Exact duel camera orbit (with optional user drag offset!)
      const orbit = smooth(t, 0, 3.28)
      const angle =
        -0.336 -
        2.279 * orbit +
        0.712 * smooth(t, 3.311, 6.597) +
        0.362 * pulse(t, 6.67, 8.21, 8.49, 9.695) -
        0.445 * smooth(t, 8.46, 10) +
        state.orbitYaw
      const look = heroStride.pos.clone().lerp(foeStride.pos, 0.46 * smooth(t, 1.38, 3.32))
      look.y = 1.572 - 0.61 * smooth(t, 0.27, 3.12) + 0.019 * pulse(t, 5.58, 6.46, 6.84, 7.59)
      const radius =
        (1.219 +
          3.584 * smooth(t, 0.09, 3.169) -
          0.763 * pulse(t, 5.372, 6.461, 6.752, 7.636) -
          0.334 * pulse(t, 7.754, 8.228, 8.42, 9.511)) *
        state.orbitZoom
      const shake = (hitPulse(t, 6.46) + hitPulse(t, 8.29)) * 0.029
      camera.position.copy(look).add(new V(sin(angle) * radius, 0, cos(angle) * radius))
      camera.position.y =
        1.461 -
        0.38 * pulse(t, 0.39, 1.68, 1.81, 2.718) +
        0.43 * orbit -
        0.57 * pulse(t, 5.172, 6.476, 6.71, 7.925) +
        shake * cos(93 * t)
      look.x += shake * sin(72 * t)
      camera.fov = (35 + 3 * orbit) * min(1.79, max(1, (0.87 + 0.59 * orbit) / camera.aspect))
      camera.updateProjectionMatrix()
      camera.lookAt(look)

      if (active.id === 'baseline') baseScarfUpdate(t)
      else upScarf.update(t, active)

      // Blade smear active during explosive counter-slash arc!
      const slashU = sat((attack - 0.31) / 0.24)
      const smearVal = state.smear && active.id !== 'baseline' && slashU > 0.03 && slashU < 0.94 ? sin(slashU * PI) : 0
      bladeSmear.update(t, active.weapon, smearVal)

      stage(t, active, captain)
      lightPass(active.root.position.clone().lerp(captain.root.position, 0.5))
      if (t < 8.29) fx(t - 6.46, new V(-0.094, 1.42, -0.46), camera)
      else fx(t - 8.29, new V(-0.42, 1.19, 0.976), camera, 0.79)
      const focusD = active.head.getWorldPosition(new V()).distanceTo(camera.position)
      lensRender(scene, camera, focusD)
      return
    }

    // STUDIO MODES: Bust 360, Full 360, Lineup, A-Pose Check
    const isLineup = state.mode === 'lineup'
    const isAPose = state.mode === 'apose'
    const ids = Object.keys(contenders)
    const spacing = 1.28

    ids.forEach((id, idx) => {
      const h = contenders[id]
      const xOff = isLineup ? (idx - (ids.length - 1) / 2) * spacing : 0
      h.root.position.set(xOff, 0, 0)
      h.root.rotation.y = 0

      if (isAPose) {
        h.setClip?.(null)
        if (h.id === 'baseline' || h.id === 'procedural') {
          h.pose(0, { hip: 0.93, yaw: 0, bend: 0, tilt: 0, grip: [-0.46, 0.88, 0.02], cover: [0.46, 0.88, 0.02], feet: [[-0.17, 0.1, 0], [0.17, 0.1, 0]] })
        } else {
          h.pose(0, { aPose: true })
        }
      } else if (state.clip !== 'combat' && h.actions?.[state.clip]) {
        h.setClip(state.clip)
        h.pose(t, {})
      } else {
        h.setClip?.(null)
        const loopT = t % 4.0
        const demoAtk = state.clip === 'CounterSlash' ? (loopT % 1.4) / 1.4 : -1
        const demoParry = state.clip === 'SwordParry' ? pulse(loopT % 1.2, 0.1, 0.35, 0.65, 1.0) : 0
        const demoDodge = state.clip === 'DodgeStep' ? pulse(loopT % 1.2, 0.1, 0.4, 0.65, 1.0) : 0
        if (h.id === 'baseline') {
          baselineAbhimanyu(h, t, { dodge: demoDodge, guard: demoParry, attack: demoAtk, ready: 1 })
        } else {
          solveAbhimanyuCombat(h, t, { dodge: demoDodge, guard: demoParry, attack: demoAtk, ready: 1, disableHitstop: true })
        }
      }
    })

    const autoYaw = params.has('angle') ? Number(params.get('angle')) : state.mode === 'bust' || state.mode === 'full' ? (t * 0.628) : 0
    const yaw = autoYaw + state.orbitYaw
    const look = new V(0, state.mode === 'bust' ? 1.54 : 0.96, 0)
    const baseR = state.mode === 'bust' ? 1.08 : isLineup ? 6.85 : 2.95
    const r = baseR * state.orbitZoom
    const pitch = state.mode === 'bust' ? 0.03 + state.orbitPitch : 0.10 + state.orbitPitch

    camera.position.set(
      look.x + sin(yaw) * cos(pitch) * r,
      look.y + sin(pitch) * r,
      look.z + cos(yaw) * cos(pitch) * r,
    )
    camera.fov = state.mode === 'bust' ? 32 : isLineup ? 34 : 36
    camera.updateProjectionMatrix()
    camera.lookAt(look)

    if (!isLineup && !isAPose) {
      if (active.id === 'baseline') baseScarfUpdate(t)
      else upScarf.update(t, active)
    }
    bladeSmear.update(t, active.weapon, 0)
    stage(t, active, captain)
    lightPass(new V(0, 0.9, 0))
    fx(-1, null, camera)
    lensRender(scene, camera, look.distanceTo(camera.position))
  }

  // Wire up interactive HUD controls
  const varHost = document.getElementById('variants')
  if (varHost) {
    CONTENDER_DEFS.forEach((def) => {
      const btn = document.createElement('button')
      const ready = !!contenders[def.id]
      btn.innerHTML = `<span>${def.label}</span><span class="tag">${ready ? def.tag : 'Missing'}</span>`
      btn.disabled = !ready
      if (def.id === state.variant) btn.classList.add('active')
      btn.onclick = () => {
        state.variant = def.id
        varHost.querySelectorAll('button').forEach((b) => b.classList.remove('active'))
        btn.classList.add('active')
        updateMeta()
      }
      varHost.appendChild(btn)
    })
  }

  document.querySelectorAll('#modes button').forEach((btn) => {
    if (btn.dataset.mode === state.mode) {
      document.querySelectorAll('#modes button').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')
    }
    btn.onclick = () => {
      state.mode = btn.dataset.mode
      state.orbitYaw = 0
      state.orbitPitch = 0.05
      state.orbitZoom = 1.0
      document.querySelectorAll('#modes button').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')
      updateMeta()
    }
  })

  document.querySelectorAll('#clips button').forEach((btn) => {
    btn.onclick = () => {
      state.clip = btn.dataset.clip
      document.querySelectorAll('#clips button').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')
      if (state.mode === 'duel' && state.clip !== 'combat') {
        state.mode = 'full'
        document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'full'))
      }
    }
  })

  document.querySelectorAll('#toggles button').forEach((btn) => {
    btn.onclick = () => {
      const k = btn.dataset.toggle
      if (k === 'ref') {
        const card = document.getElementById('ref-card')
        card.hidden = !card.hidden
        btn.classList.toggle('active', !card.hidden)
      } else {
        state[k] = !state[k]
        btn.classList.toggle('active', state[k])
      }
    }
  })

  const refs = ['/abhimanyu-lab/face-ortho.png', '/abhimanyu-lab/turnaround.png', '/cinema/abhimanyu.webp']
  let refIdx = 0
  const refSwitch = document.getElementById('ref-switch')
  if (refSwitch) {
    refSwitch.onclick = () => {
      refIdx = (refIdx + 1) % refs.length
      document.getElementById('ref-img').src = refs[refIdx]
    }
  }

  const speedEl = document.getElementById('speed')
  const scrubEl = document.getElementById('scrub')
  if (speedEl) {
    speedEl.oninput = () => {
      state.speed = Number(speedEl.value)
      document.getElementById('speed-val').textContent = state.speed.toFixed(2) + '×'
    }
  }
  if (scrubEl) {
    scrubEl.oninput = () => {
      state.time = Number(scrubEl.value)
      state.paused = true
      document.getElementById('time-val').textContent = state.time.toFixed(2) + 's'
      draw(state.time)
    }
  }

  // Mouse orbit & zoom
  canvas.addEventListener('pointerdown', (e) => {
    state.dragging = true
    state.lastX = e.clientX
    state.lastY = e.clientY
  })
  window.addEventListener('pointerup', () => (state.dragging = false))
  window.addEventListener('pointermove', (e) => {
    if (!state.dragging) return
    state.orbitYaw -= (e.clientX - state.lastX) * 0.008
    state.orbitPitch = Math.max(-0.5, Math.min(0.8, state.orbitPitch + (e.clientY - state.lastY) * 0.006))
    state.lastX = e.clientX
    state.lastY = e.clientY
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      state.orbitZoom = Math.max(0.45, Math.min(2.6, state.orbitZoom * (1 + e.deltaY * 0.001)))
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault()
      state.paused = !state.paused
    }
  })

  function updateMeta() {
    const el = document.getElementById('meta')
    if (!el) return
    const loaded = Object.keys(contenders).length
    const cur = CONTENDER_DEFS.find((d) => d.id === state.variant)
    el.textContent = `${cur?.label || state.variant} · ${loaded}/5 contenders loaded · Mode: ${state.mode}`
  }
  updateMeta()

  // Expose deterministic handle for automated Playwright comparison sheet & MP4 exports!
  window.lab = {
    state,
    contenders,
    renderer,
    scene,
    camera,
    draw,
    set(patch) {
      Object.assign(state, patch)
    },
  }

  let prev = performance.now()
  if (!params.has('capture')) {
    function loop(now) {
      requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      if (!state.paused) {
        state.time = (state.time + dt * state.speed) % 10
        if (scrubEl) {
          scrubEl.value = state.time.toFixed(2)
          document.getElementById('time-val').textContent = state.time.toFixed(2) + 's'
        }
      }
      draw(state.time)
    }
    requestAnimationFrame(loop)
  } else {
    draw(state.time)
  }
  return window.lab
}

initLab(document.getElementById('viewport'))
