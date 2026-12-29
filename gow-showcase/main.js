import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createMicroDetailMaps, buildGoWArena } from './environment.js'
import { loadGoWAbhimanyu } from './hero-pbr.js'
import { solveAbhimanyuCombat, pulse, rise } from '../abhimanyu-lab/combat-anim.js'
import { V, PI, sin, cos, smooth, sat } from '../duel3d/mesh.js'

const params = new URLSearchParams(location.search)
if (params.has('capture')) document.body.classList.add('capture')

// Cinematic God-of-War-style subtle vignette, warm-highlight / cool-shadow split tone & 35mm film grain
const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5;
      // Subtle anamorphic edge chromatic shift
      float ca = dot(d, d) * 0.0045;
      float r = texture2D(tDiffuse, vUv + d * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - d * ca).b;
      vec3 col = vec3(r, g, b);

      // Filmic shadow/highlight split grade (deep cool twilight shadows, rich warm Kurukshetra highlights)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += vec3(0.008, 0.012, 0.026) * pow(1.0 - clamp(lum, 0.0, 1.0), 2.4);
      col *= mix(vec3(1.0), vec3(1.04, 1.01, 0.96), smoothstep(0.3, 0.9, lum));

      // Subtle cinematic vignette
      float vig = smoothstep(0.38, 0.88, length(d * vec2(1.12, 1.0)));
      col *= 1.0 - 0.30 * vig;

      // Ultra-fine 35mm grain
      col += (hash(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * 0.016;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
}

// Molten HDR Steel-Clash Spark Shower
function createMoltenSparks(scene) {
  const count = 90
  let seed = 404
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const dirs = Array.from({ length: count }, () =>
    new V(rand() - 0.5, 0.15 + rand() * 0.9, rand() - 0.5).normalize().multiplyScalar(2.2 + rand() * 6.5),
  )
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 9), 3)
  geo.setAttribute('position', pos)
  const mat = new T.MeshBasicMaterial({
    color: new T.Color(4.5, 2.2, 0.65),
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)

  const p0 = new V()
  const p1 = new V()
  const p2 = new V()
  const right = new V()

  return {
    update(age, origin, camera, impactLight) {
      if (!origin || age < 0 || age > 0.52) {
        mesh.visible = false
        if (impactLight) impactLight.intensity = 0
        return
      }
      mesh.visible = true
      mesh.position.copy(origin)
      const fade = 1 - smooth(age, 0.08, 0.50)
      mat.opacity = fade
      if (impactLight) {
        impactLight.position.copy(origin)
        impactLight.intensity = 9.5 * Math.exp(-age * 16)
      }
      const drag = (1 - Math.exp(-4.0 * age)) / 4.0
      right.set(1, 0.6, 0).normalize().applyQuaternion(camera.quaternion)
      for (let i = 0; i < count; i++) {
        const vel = dirs[i]
        p0.copy(vel).multiplyScalar(drag)
        p0.y -= 4.8 * age * age
        if (p0.y < -origin.y + 0.02) p0.y = -origin.y + 0.02
        p1.copy(p0).addScaledVector(right, 0.0045 * fade)
        p2.copy(p0).addScaledVector(vel, -0.020 * fade)
        pos.setXYZ(3 * i, p0.x, p0.y, p0.z)
        pos.setXYZ(3 * i + 1, p1.x, p1.y, p1.z)
        pos.setXYZ(3 * i + 2, p2.x, p2.y, p2.z)
      }
      pos.needsUpdate = true
    },
  }
}

// Forged Steel-and-Bronze Kaurava War Spear thrusting in during the parry clash!
function createIncomingSpear(scene, microMaps) {
  const g = new T.Group()
  const wood = new T.MeshStandardMaterial({ color: 0x3b2013, roughness: 0.78 })
  const bronze = new T.MeshPhysicalMaterial({ color: 0xb87e38, metalness: 0.92, roughness: 0.28, normalMap: microMaps.metalNormal })
  const steel = new T.MeshPhysicalMaterial({ color: 0xd4dbe8, metalness: 0.98, roughness: 0.14, normalMap: microMaps.steelNormal, envMapIntensity: 1.8 })
  const crimson = new T.MeshStandardMaterial({ color: 0x9b1818, roughness: 0.65 })

  const shaft = new T.Mesh(new T.CylinderGeometry(0.017, 0.020, 2.6, 12), wood)
  shaft.rotation.x = Math.PI / 2
  shaft.position.z = 1.3
  shaft.castShadow = true
  g.add(shaft)

  const collar = new T.Mesh(new T.CylinderGeometry(0.025, 0.023, 0.22, 16), bronze)
  collar.rotation.x = Math.PI / 2
  collar.position.z = 0.08
  g.add(collar)

  const ring = new T.Mesh(new T.TorusGeometry(0.028, 0.006, 8, 16), bronze)
  ring.position.z = 0.19
  g.add(ring)

  const wrap = new T.Mesh(new T.CylinderGeometry(0.023, 0.022, 0.14, 14), crimson)
  wrap.rotation.x = Math.PI / 2
  wrap.position.z = 0.26
  g.add(wrap)

  const tip = new T.Mesh(new T.ConeGeometry(0.044, 0.44, 6), steel)
  tip.scale.set(1.0, 1.0, 0.34)
  tip.rotation.x = -Math.PI / 2
  tip.position.z = -0.22
  tip.castShadow = true
  g.add(tip)

  g.visible = false
  scene.add(g)
  return g
}

async function init() {
  const canvas = document.getElementById('viewport')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.outputColorSpace = T.SRGBColorSpace

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(34, 1, 0.05, 160)

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  // Restrained HDR bloom: ONLY crisp molten sparks & blazing blade glints bloom (zero cream whiteout!)
  const bloomPass = new UnrealBloomPass(new T.Vector2(1280, 720), 0.18, 0.42, 1.55)
  composer.addPass(bloomPass)
  const gradePass = new ShaderPass(CinemaGradeShader)
  composer.addPass(gradePass)
  composer.addPass(new OutputPass())

  function resize() {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    const pr = Math.min(devicePixelRatio, 1.6, 1920 / w)
    renderer.setPixelRatio(pr)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(pr)
    composer.setSize(w, h)
    bloomPass.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  const microMaps = createMicroDetailMaps()
  const arena = buildGoWArena(scene, renderer, microMaps)
  const hero = await loadGoWAbhimanyu(scene, microMaps)
  const sparks = createMoltenSparks(scene)
  const enemySpear = createIncomingSpear(scene, microMaps)

  const state = {
    mode: params.get('mode') || 'reel', // reel | portrait | ots | turntable
    time: Number(params.get('t') || 0),
    paused: false,
    speed: 1.0,
    orbitYaw: 0,
    orbitPitch: 0.04,
    orbitZoom: 1.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  }

  function draw(t) {
    const mode = state.mode
    let sparkAge = -1
    let sparkPos = null
    enemySpear.visible = false

    if (mode === 'portrait') {
      hero.root.position.set(0, 0, 0)
      hero.root.rotation.y = 0
      hero.pose(t, { heroStand: true, blink: ((t + 0.5) % 3.8) < 0.13 ? Math.sin((((t + 0.5) % 3.8) / 0.13) * PI) : 0 })
      const yaw = -0.32 + Math.sin(t * 0.45) * 0.35 + state.orbitYaw
      const r = 1.04 * state.orbitZoom
      const look = new V(0, 1.56, 0.02)
      camera.fov = 30
      camera.position.set(
        look.x + sin(yaw) * r,
        look.y - 0.02 + state.orbitPitch * 0.8,
        look.z + cos(yaw) * r,
      )
      camera.lookAt(look)
      camera.updateProjectionMatrix()
    } else if (mode === 'turntable') {
      hero.root.position.set(0, 0, 0)
      hero.root.rotation.y = 0
      hero.pose(t, { heroStand: true })
      const yaw = t * 0.628 + state.orbitYaw
      const r = 2.85 * state.orbitZoom
      const look = new V(0, 0.96, 0)
      camera.fov = 34
      camera.position.set(sin(yaw) * r, 1.15 + state.orbitPitch * 1.4, cos(yaw) * r)
      camera.lookAt(look)
      camera.updateProjectionMatrix()
    } else if (mode === 'ots') {
      // Authentic God of War (2018) Tight Over-The-Shoulder Hero Camera!
      hero.root.position.set(0, 0, 0)
      hero.root.rotation.y = 0
      const loopT = t % 4.5
      const atk = loopT > 2.4 && loopT < 3.8 ? (loopT - 2.4) / 1.4 : -1
      const parry = pulse(loopT, 0.9, 1.22, 1.55, 2.0)
      solveAbhimanyuCombat(hero, t, {
        dodge: 0,
        guard: parry,
        attack: atk,
        ready: 1,
        feet: [[-0.22, 0.10, -0.22], [0.22, 0.10, 0.24]],
        sole: [0, 0],
      })
      if (loopT > 1.22 && loopT < 1.75) {
        sparkAge = loopT - 1.22
        sparkPos = new V(0.05, 1.45, 0.72)
      }
      const yaw = PI - 0.36 + state.orbitYaw
      const r = 1.95 * state.orbitZoom
      const look = new V(-0.22, 1.38, 0.65)
      camera.fov = 40
      camera.position.set(
        -0.55 + sin(yaw) * 0.45,
        1.54 + Math.sin(t * 1.7) * 0.012 + state.orbitPitch * 0.8,
        -1.55 * state.orbitZoom,
      )
      camera.lookAt(look)
      camera.updateProjectionMatrix()
    } else {
      // CINEMATIC 10-SECOND GOD-OF-WAR SHOWCASE REEL!
      // 0..3.5s: Dramatic low-angle portrait & armor reveal orbit
      // 3.5..6.8s: Coiled warrior battle stance + steel parry clash (sparks illuminating bronze armor!)
      // 6.8..10s: Explosive diagonal Damascus Talwar counter-slash + heroic settle
      hero.root.position.set(0, 0, 0)
      hero.root.rotation.y = 0
      const ready = rise(t, 1.4, 3.3)
      const dodge = pulse(t, 3.8, 4.18, 4.45, 5.0)
      const parry = pulse(t, 5.65, 6.02, 6.26, 6.95)
      const attack = t > 7.15 ? (t - 7.15) / 1.55 : -1
      const stanceX = -0.55 * dodge
      hero.root.position.set(stanceX, 0, 0.45 * smooth(t, 7.2, 8.2))
      hero.root.rotation.y = 0.28 * dodge

      if (t < 2.2) {
        hero.pose(t, { heroStand: true, blink: (t > 0.7 && t < 0.84) ? Math.sin(((t - 0.7) / 0.14) * PI) : 0 })
      } else {
        solveAbhimanyuCombat(hero, t, {
          dodge,
          guard: parry,
          attack,
          ready,
          feet: [[-0.22, 0.10, -0.22], [0.22, 0.10, 0.24]],
          sole: [0, 0],
        })
      }

      // Trigger forged enemy spear thrust meeting Abhimanyu's Damascus Talwar at 6.02s!
      if (t >= 5.35 && t < 7.1) {
        enemySpear.visible = true
        const thrustIn = smooth(t, 5.45, 6.02)
        const deflectOut = smooth(t, 6.06, 6.65)
        const bladeMid = hero.weapon.getWorldPosition(new V()).add(new V(0.14, 0.38, 0.14))
        enemySpear.position.set(
          bladeMid.x + 0.04 + deflectOut * 0.65,
          bladeMid.y - 0.02 + deflectOut * 0.45,
          bladeMid.z + 0.40 + (1 - thrustIn) * 1.65 + deflectOut * 0.35,
        )
        enemySpear.rotation.set(0.08 - deflectOut * 0.45, -0.06 + deflectOut * 0.55, 0)
      } else {
        enemySpear.visible = false
      }

      // Trigger molten sparks right on parry blade contact (6.02s) & heavy counter strike blade tip (7.82s)!
      if (t >= 6.02 && t < 6.6) {
        sparkAge = t - 6.02
        sparkPos = new V(0, 0.56, 0).applyMatrix4(hero.weapon.matrixWorld)
      } else if (t >= 7.82 && t < 8.4) {
        sparkAge = t - 7.82
        sparkPos = new V(0, 0.72, 0).applyMatrix4(hero.weapon.matrixWorld)
      }

      const orbitU = smooth(t, 0.0, 3.6)
      const combatU = smooth(t, 3.4, 6.2)
      const counterU = smooth(t, 6.6, 8.2)
      // Swing around front-3/4 for portrait -> dramatic side-3/4 parry clash -> heroic low front-right counter slash!
      const yaw = -0.34 - 1.30 * orbitU + 0.42 * combatU + 1.48 * counterU + state.orbitYaw
      const r = (1.12 + 1.85 * orbitU - 0.38 * pulse(t, 5.4, 6.05, 6.35, 7.1) - 0.32 * counterU) * state.orbitZoom
      const look = new V(stanceX * 0.6, 1.54 - 0.42 * orbitU + 0.04 * counterU, hero.root.position.z + 0.14 * combatU)
      const shake = (sparkAge >= 0 && sparkAge < 0.18 ? (1 - sparkAge / 0.18) * 0.032 : 0)
      camera.fov = 31 + 7 * orbitU - 3 * pulse(t, 5.6, 6.05, 6.25, 6.8)
      camera.position.set(
        look.x + sin(yaw) * r + shake * sin(t * 95),
        1.50 - 0.28 * orbitU + 0.18 * combatU - 0.18 * counterU + shake * cos(t * 82) + state.orbitPitch * 0.9,
        look.z + cos(yaw) * r,
      )
      camera.lookAt(look)
      camera.updateProjectionMatrix()
    }

    sparks.update(sparkAge, sparkPos, camera, arena.impactLight)
    arena.update(t, camera, hero.root.position)
    gradePass.uniforms.uTime.value = t
    composer.render()
  }

  // Interactive HUD
  document.querySelectorAll('#modes button').forEach((btn) => {
    if (btn.dataset.mode === state.mode) {
      document.querySelectorAll('#modes button').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')
    }
    btn.onclick = () => {
      state.mode = btn.dataset.mode
      state.orbitYaw = 0
      state.orbitPitch = 0.04
      state.orbitZoom = 1.0
      document.querySelectorAll('#modes button').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')
    }
  })

  canvas.addEventListener('pointerdown', (e) => {
    state.dragging = true
    state.lastX = e.clientX
    state.lastY = e.clientY
  })
  window.addEventListener('pointerup', () => (state.dragging = false))
  window.addEventListener('pointermove', (e) => {
    if (!state.dragging) return
    state.orbitYaw -= (e.clientX - state.lastX) * 0.008
    state.orbitPitch = Math.max(-0.5, Math.min(0.7, state.orbitPitch + (e.clientY - state.lastY) * 0.006))
    state.lastX = e.clientX
    state.lastY = e.clientY
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      state.orbitZoom = Math.max(0.55, Math.min(2.4, state.orbitZoom * (1 + e.deltaY * 0.001)))
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault()
      state.paused = !state.paused
    }
  })

  const statusEl = document.getElementById('status')
  if (statusEl) statusEl.textContent = 'PBR HDR Sunset · ACES Filmic · 2K Soft Shadows · Real-Time WebGL2'

  window.gow = { state, renderer, scene, camera, hero, draw }

  let prev = performance.now()
  if (!params.has('capture')) {
    function loop(now) {
      requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      if (!state.paused) state.time = (state.time + dt * state.speed) % 10
      draw(state.time)
    }
    requestAnimationFrame(loop)
  } else {
    draw(state.time)
  }
}

init()
