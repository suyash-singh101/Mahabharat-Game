import * as T from 'three'
import { surfaces, shadowPass } from '../duel3d/shading.js'
import { warrior } from '../duel3d/fighter.js'
import { field } from '../duel3d/field.js'
import { lens, impacts } from '../duel3d/lens.js'
import { deriveParryContact, deriveCounterContact } from '../duel3d/scene.js'
import { V, smooth, random, tau, sin, cos } from '../duel3d/mesh.js'
import { gusts } from './effects.js'
import { maxGuard } from './combat.mjs'
import { elephant } from './elephant.js'
import { animate, followCamera } from './motion.js'

function damageMarks(foe) {
  // Graduated splits follow the same domed profile as the Captain's dhal.
  const cracks = []
  const dark = new T.MeshBasicMaterial({ color: 0x220d0c })
  const copper = new T.MeshBasicMaterial({ color: 0xe59e50 })
  for (let i = 0; i < 6; i++) {
    const points = [0.32, 0.25, 0.201, 0.175, 0.13, 0.072].map((r, j) => {
      const a = i * 2.42 + 0.18 * Math.sin(j * 5 + i * 7)
      return new V(Math.cos(a) * r, Math.sin(a) * r, 0.069 + 0.079 * (1 - (r / 0.319) ** 2))
    })
    const path = new T.CatmullRomCurve3(points)
    const split = new T.Mesh(new T.TubeGeometry(path, 10, 0.009, 4), dark)
    const edge = new T.Mesh(new T.TubeGeometry(path, 10, 0.002, 4), copper)
    edge.position.set(0.005, 0.004, 0.007)
    split.add(edge)
    foe.dhal.add(split)
    cracks.push(split)
  }
  return (guard, capacity = maxGuard) =>
    cracks.forEach((mesh, i) => {
      mesh.visible = guard > 0 && guard / capacity < 1 - (i + 1) / 7
    })
}

function fragments(scene) {
  const rng = random(67)
  const wood = new T.MeshStandardMaterial({ color: 0x602a14, roughness: 0.86 })
  const gilding = new T.MeshStandardMaterial({ color: 0xe09c44, metalness: 0.78, roughness: 0.36 })
  const parts = Array.from({ length: 12 }, (_, i) => {
    const angle = (tau * i) / 12
    const shape = new T.Shape()
    shape.moveTo(-0.016, 0)
    shape.lineTo(-0.077, 0.31)
    shape.lineTo(0.078, 0.31)
    shape.lineTo(0.01, 0.12)
    shape.lineTo(0.036, 0.105)
    shape.lineTo(0, 0.025)
    shape.closePath()
    const piece = new T.Mesh(
      new T.ExtrudeGeometry(shape, { depth: 0.023, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 }),
      wood,
    )
    const rim = new T.Mesh(new T.BoxGeometry(0.158, 0.032, 0.048), gilding)
    rim.position.set(0, 0.31, 0.012)
    piece.add(rim)
    piece.layers.enable(1)
    scene.add(piece)
    return {
      piece,
      angle,
      velocity: new V(3.2 * sin(angle), 2.5 * cos(angle) + 1.4, rng() * 4 - 2),
      spin: rng() * 9 - 4.5,
    }
  })
  const start = new V()
  let broken = false
  return (s, foe) => {
    if (!s.guard && !broken) foe.guard.getWorldPosition(start)
    broken = !s.guard
    for (const { piece, angle, velocity, spin } of parts) {
      piece.visible = broken
      if (!broken) continue
      const age = s.time - s.broken
      const landing = (velocity.y + Math.sqrt(velocity.y ** 2 + 24 * start.y)) / 12
      const t = Math.min(age, landing)
      piece.position.copy(start).addScaledVector(velocity, t)
      piece.position.y = Math.max(0.018, piece.position.y - 6 * t * t)
      const flat = smooth(age, landing - 0.12, landing + 0.05)
      piece.rotation.set(
        (1 - flat) * t * spin + flat * Math.PI * 0.5,
        (1 - flat) * t * spin * 2,
        angle + t * spin,
      )
    }
  }
}

function telegraph(scene, foe) {
  const flare = new T.Sprite(new T.SpriteMaterial({ blending: T.AdditiveBlending, depthWrite: false }))
  const c = document.createElement('canvas')
  c.width = c.height = 192
  const ctx = c.getContext('2d')
  ctx.translate(96, 96)
  for (const scale of [1, 0.125, 0.038]) {
    ctx.save()
    ctx.scale(1, scale)
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 96)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.17, '#ffffffbf')
    grad.addColorStop(0.52, '#ffffff35')
    grad.addColorStop(1, '#ffffff00')
    ctx.fillStyle = grad
    ctx.fillRect(-96, -96, 192, 192)
    ctx.restore()
    ctx.rotate(Math.PI / 2)
  }
  flare.material.map = new T.CanvasTexture(c)
  scene.add(flare)
  const lane = new T.Mesh(
    new T.PlaneGeometry(1.35, 4.6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { progress: { value: 0 } },
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float progress;
      void main(){
        float x=abs(v.x-.5)*2.;
        float edge=1.-smoothstep(.01,.073,abs(x-.9));
        float fill=1.-smoothstep(progress-.045,progress+.04,v.y);
        float a=(.12+.24*fill+.55*edge)*(1.-smoothstep(.9,1.,v.y))*smoothstep(.0,.08,v.y);
        gl_FragColor=vec4(1.5,.003,.013,a);
      }`,
    }),
  )
  lane.rotation.order = 'YXZ'
  lane.rotation.x = -Math.PI / 2
  scene.add(lane)
  return (s) => {
    const a = s.attack
    flare.visible = !!a && !a.landed && a.hit - s.time < (a.red ? 0.85 : 0.53)
    lane.visible = !!a?.red && !a.landed
    if (!a) return
    const progress = (s.time - a.start) / a.wind
    if (flare.visible) {
      flare.position.set(0, 1.55, 0).applyMatrix4(foe.weapon.matrixWorld)
      flare.material.color.setRGB(4, a.red ? 0.025 : 2.05, a.red ? 0.022 : 0.18)
      flare.scale.setScalar(0.75 + sin(progress * 17) * 0.14 + 0.48 * smooth(progress, 0.67, 0.95))
    }
    if (lane.visible) {
      lane.rotation.y = Math.atan2(-s.aim.x, -s.aim.z)
      lane.scale.y = a.rush ? 1.85 : 1
      lane.position
        .copy(s.q)
        .addScaledVector(s.aim, 2.3 * lane.scale.y)
        .setY(0.014)
      lane.material.uniforms.progress.value = progress
    }
  }
}

export async function buildStage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  const camera = new T.PerspectiveCamera(40, 1, 0.04, 120)
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, 1920 / w, 1440 / h))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
  }
  resize()
  const render = lens(renderer)
  const worlds = new Map()
  const looks = import.meta.glob(['./paint.js', './ink.js', './grit.js'])
  let current, state, menu
  new ResizeObserver(() => {
    resize()
    if (current && state) current(state, menu)
  }).observe(canvas)
  return {
    async select(look) {
      if (!worlds.has(look)) {
        const mod = await looks['./' + look + '.js']()
        worlds.set(look, await buildWorld(new T.Scene(), renderer, camera, render, look, mod.createLook))
      }
      current = worlds.get(look)
    },
    draw(s, isMenu = false) {
      state = s
      menu = isMenu
      current?.(s, isMenu)
    },
  }
}

async function buildWorld(scene, renderer, camera, render, look, createLook) {
  const U = await surfaces(renderer)
  const C = warrior(U, true)
  scene.add(C.root)
  U.lightDir.value.set(0.28, 0.49, 0.96).normalize()
  const motion = new V(0, 1, 0)
  const { H, stage, update } = await createLook({
    scene,
    renderer,
    U,
    C,
    motion,
    elephantGeometry: elephant(),
    field,
  })
  H.root.traverse((obj) => {
    if (obj.isMesh) obj.layers.enable(1)
  })
  const flash = new T.PointLight(0xffb451, 0, 3.1)
  scene.add(flash)
  const shadows = shadowPass(renderer, scene, U),
    sparks = impacts(scene, U)
  const squad = new T.Group()
  scene.add(squad)
  let battleView
  const sweep = gusts(scene),
    cracks = damageMarks(C)
  const actors = animate(H, C),
    cameraRig = followCamera(camera),
    shatter = fragments(scene),
    warn = telegraph(scene, C)
  const pos = new V(),
    direction = new V(),
    center = new V(),
    head = new V()
  const burst = { kind: 'parry', direction, scale: 1 }
  let lastEvent
  return function draw(s, menu = false) {
    const { event: e, time: t, real, phase } = s
    actors(s, menu)
    cameraRig(s, menu)
    squad.visible = Boolean(s.soldiers) && !menu
    if (squad.visible) {
      battleView ??= s.createBattleView({ scene: squad, U, C, look })
      battleView(s, menu, camera, H)
    }
    warn(s)
    sweep(s)
    cracks(s.guard, s.guardMax)
    shatter(s, C)
    // Loading a different look between strikes must not replay an old impact.
    const justHit = e && e !== lastEvent && real - e.at < 0.09
    lastEvent = e
    const age = e ? real - e.at : 10
    motion.x =
      phase === 'clear'
        ? 1 - smooth(t - s.end, 0.65, 2.48)
        : phase === 'breach'
          ? smooth(t - s.end, 0.28, 2.2)
          : 0
    motion.y = phase === 'clear' ? 0 : 1 - motion.x
    motion.z =
      e && ['parry', 'break', 'kill', 'burst'].includes(e.kind)
        ? Math.sin(Math.min(1, age / 0.82) * Math.PI) ** 2
        : 0
    stage(t, H, C, justHit ? e.scale : 0)
    update?.(s, menu, camera)
    if (justHit) {
      burst.kind = e.kind === 'hurt' ? 'hit' : ['guard', 'parry'].includes(e.kind) ? 'parry' : 'counter'
      burst.scale = e.scale
      if (e.kind === 'parry') deriveParryContact(H, C, pos, direction)
      else if (e.kind === 'hurt') {
        pos.copy(s.p).addScaledVector(s.forward, 0.21).setY(1.26)
        direction.copy(s.aim).setY(0.25)
      } else {
        deriveCounterContact(H, C, pos, direction, camera)
        if (e.kind === 'guard' || e.kind === 'break') pos.set(0, 0.045, 0.18).applyMatrix4(C.guard.matrixWorld)
        else pos.lerp(C.chest.getWorldPosition(center).addScaledVector(s.aim, 0.25).setY(1.22), 0.66)
      }
    }
    sparks(age, pos, camera, burst)
    flash.position.copy(pos)
    flash.intensity = U.impactColor.value.x * 0.64
    flash.color.setHex(burst.kind === 'parry' ? 0xffedc3 : 0xff8731)
    shadows(center.lerpVectors(s.p, s.q, Math.max(0, Math.min(0.5, 1 - s.p.distanceTo(s.q) / 8))))
    H.head.getWorldPosition(head)
    render(scene, camera, head.distanceTo(camera.position))
  }
}
