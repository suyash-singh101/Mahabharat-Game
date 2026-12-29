import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export function start({ dress, files, base, framings, lights, exposure = 1.03, envStrength = 0.29 }) {
  let animate
  const $ = (s) => document.querySelector(s)
  const canvas = $('canvas')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    lens = new T.PerspectiveCamera(22, 1, 5, 11000)
  const model = new T.Group()
  scene.add(model)
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment()
  const surroundings = pmrem.fromScene(room, 0.07)
  scene.environment = surroundings.texture
  scene.environmentIntensity = envStrength
  room.dispose()
  pmrem.dispose()

  let dirty = true
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        centre: { value: new T.Vector2(0.64, 0.53) },
        tone: { value: new T.Color() },
        aspect: { value: 1 },
      },
      vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: `varying vec2 st;
  uniform vec2 centre;
  uniform float aspect;
  uniform vec3 tone;
  void main(){
    vec2 v=(st-centre)*vec2(aspect,1.);
    float a=exp(-dot(v,v)*2.9);
    float g=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    vec3 bg=mix(vec3(.0025,.003,.0038),tone,a*(.6+st.y*.54));
    bg*=1.+g*.063;
    gl_FragColor=vec4(bg,1.);
    #include <colorspace_fragment>
  }`,
    }),
  )
  backdrop.renderOrder = -1000
  backdrop.frustumCulled = false
  scene.add(backdrop)
  const fill = new T.HemisphereLight()
  scene.add(fill)
  const sun = new T.DirectionalLight(),
    edge = new T.DirectionalLight(),
    bounce = new T.DirectionalLight()
  for (const l of [sun, edge, bounce]) scene.add(l, l.target)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -555, right: 555, top: 555, bottom: -555, near: 40, far: 3200 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00008
  sun.shadow.normalBias = 0.61
  sun.shadow.radius = 2.6
  const ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.ShadowMaterial({ opacity: 0.21 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = 1
  ground.receiveShadow = true
  scene.add(ground)
  const pool = new T.Mesh(
    new T.PlaneGeometry(690, 420),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){vec2 q=v-.5;gl_FragColor=vec4(.0,.0,.0,.6*exp(-dot(q,q)*20.));}',
    }),
  )
  pool.rotation.x = -Math.PI / 2
  pool.position.y = 0.5
  scene.add(pool)
  const lamps = lights ?? [
    [
      0x394959,
      0xd3e5ff,
      0.63,
      [0xffebd5, 2.65, -0.87, 1, 1],
      [0xd6edff, 3.65, 0.78, 0.66, -1],
      [0xd7e4ff, 0.46, 1, 0.05, 0.7],
    ],
    [
      0x814832,
      0xbdcbff,
      0.33,
      [0xffbf89, 2.04, 0.9, 0.51, 0.64],
      [0xff954e, 6.35, -1, 0.39, -1],
      [0x9ec8ff, 0.57, -1, 0.05, 0.5],
    ],
    [
      0x474341,
      0xffffff,
      0.48,
      [0xfff9f6, 2.36, 0.05, 0.54, 1],
      [0xfaf5ff, 2.94, -1, 0.57, -0.94],
      [0xf7f1ff, 0.8, 0.5, 0.4, 0.64],
    ],
  ]
  function relight(id) {
    dirty = true
    const [tone, sky, level, ...art] = lamps[id]
    backdrop.material.uniforms.tone.value.set(tone)
    fill.color.set(sky)
    fill.groundColor.set(0xe8b089)
    fill.intensity = level
    for (const [i, l] of [sun, edge, bounce].entries()) {
      const [hue, power, x, y, z] = art[i]
      l.color.set(hue)
      l.intensity = power
      l.position.set(x, y, z).normalize().multiplyScalar(1450)
      l.position.y += 535
      l.target.position.y = 535
    }
    renderer.shadowMap.needsUpdate = true
  }
  const clamp = T.MathUtils.clamp
  const pose = { rot: 0.27, tilt: 0.022, span: 338, aim: 863 },
    goal = { ...pose }
  let turning = false,
    mode = 0,
    view = 0,
    portrait = false,
    compact = false
  function reset(i = view) {
    view = i
    const [span, aim, rot] = framings[i]
    Object.assign(goal, { span, aim, rot, tilt: i === 2 ? 0.02 : 0.035 })
    spin(false)
    goal.rot += Math.round((pose.rot - goal.rot) / (Math.PI * 2)) * Math.PI * 2
  }
  function resize() {
    dirty = true
    const w = innerWidth,
      h = innerHeight,
      aspect = w / h
    portrait = aspect <= 1 || w <= 740
    compact = aspect > 1 && h <= 530
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3800000 / (w * h))))
    renderer.setSize(w, h, false)
    lens.aspect = aspect
    const u = backdrop.material.uniforms
    u.aspect.value = aspect
    u.centre.value.set(portrait && !compact ? 0.5 : 0.647, portrait && !compact ? 0.61 : 0.56)
  }
  addEventListener('resize', resize)
  resize()
  function spin(on) {
    turning = on
    $('#rotate').setAttribute('aria-pressed', String(on))
  }
  function toggle() {
    const show = $('#ui').hidden
    $('#ui').hidden = !show
    $('#restore').hidden = show
    if (!show) canvas.focus()
  }
  function choices(group, cb) {
    const buttons = [...document.querySelectorAll(group + ' button')]
    for (const [i, b] of buttons.entries())
      b.onclick = () => {
        buttons.forEach((s) => s.setAttribute('aria-pressed', String(s === b)))
        cb(i)
      }
  }
  choices('#view', reset)
  choices('#lights', relight)
  const clay = new T.MeshStandardMaterial({ color: 0xac9e8f, roughness: 0.72 })
  const wire = new T.MeshBasicMaterial({ color: 0xc4a476, wireframe: true })
  function finish(id) {
    dirty = true
    mode = id
    model.traverse((o) => {
      if (!o.isMesh && !o.isLine) return
      if (o.userData.detail) {
        o.visible = id === 0
        return
      }
      if (o.userData.surface) o.material = [o.userData.surface, clay, wire][id]
    })
  }
  choices('#finish', finish)
  $('#rotate').onclick = () => spin(!turning)
  $('#reset').onclick = () => reset()
  $('#clean').onclick = $('#restore').onclick = toggle
  const pointers = new Map()
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    spin(false)
  }
  canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const [x, y] = [e.clientX, e.clientY]
    if (pointers.size === 1) {
      goal.rot += (x - p[0]) * 0.009
      goal.tilt = clamp(goal.tilt + (y - p[1]) * 0.004, -0.44, 0.57)
    } else {
      const q = [...pointers.values()].find((a) => a !== p)
      const delta = ([i, j]) => Math.max(15, Math.hypot(i - q[0], j - q[1]))
      goal.span = clamp((goal.span * delta(p)) / delta([x, y]), 135, 1500)
    }
    pointers.set(e.pointerId, [x, y])
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    goal.span = clamp(goal.span * Math.exp(e.deltaY * 0.0013), 135, 1500)
  }
  canvas.ondblclick = () => reset()
  addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const k = e.key.toLowerCase()
    if (k === 'h') toggle()
    if (k === 'r') spin(!turning)
    if (k === '0' || k === 'escape') {
      reset()
      if ($('#ui').hidden) toggle()
    }
    if (k === 'arrowright' || k === 'arrowleft') goal.rot += k === 'arrowright' ? 0.14 : -0.14
    if (['+', '=', '-'].includes(k)) goal.span = clamp(goal.span * (k === '-' ? 1.14 : 0.88), 135, 1500)
    if (['1', '2', '3'].includes(k)) document.querySelectorAll('#view button')[Number(k) - 1].click()
  })
  let last = 0
  function draw(now) {
    const dt = Math.min(0.07, (now - last) * 0.001)
    last = now
    if (
      (!animate || mode !== 0) &&
      !turning &&
      !dirty &&
      Object.keys(goal).every(
        (k) => Math.abs(goal[k] - pose[k]) < (k === 'rot' || k === 'tilt' ? 0.00005 : 0.01),
      )
    )
      return
    dirty = false
    if (turning) goal.rot += dt * 0.28
    if (Math.abs(goal.rot) > Math.PI * 2) {
      const n = Math.sign(goal.rot) * Math.PI * 2
      goal.rot -= n
      pose.rot -= n
    }
    for (const k of Object.keys(goal))
      pose[k] += (goal[k] - pose[k]) * (1 - Math.exp(-dt * (k === 'rot' ? 14 : 8)))
    const mobile = portrait && !compact
    const { aim, rot, tilt } = pose
    const span = pose.span * (mobile ? Math.max(1.53, 0.78 / lens.aspect) : 1)
    const dx = mobile ? 0 : 0.139,
      dy = mobile ? -0.088 : 0
    const distance = (span * 0.5) / Math.tan(T.MathUtils.degToRad(lens.fov / 2))
    lens.position.set(0, aim + Math.sin(tilt) * distance, Math.cos(tilt) * distance + 20)
    lens.lookAt(0, aim, 20)
    lens.setViewOffset(
      innerWidth,
      innerHeight,
      -innerWidth * dx,
      -innerHeight * dy,
      innerWidth,
      innerHeight,
    )
    model.rotation.y = rot
    if (animate) animate(now * 0.001, mode, view)
    renderer.render(scene, lens)
  }
  async function init() {
    const embedded = JSON.parse(document.getElementById('bundle')?.textContent || 'null')
    const texLoader = new T.TextureLoader(),
      meshLoader = new GLTFLoader()
    let n = 0
    const load = async (name) => {
      const url = embedded?.[name] ?? base + name
      let item
      if (name.endsWith('.glb')) {
        const gltf = await meshLoader.loadAsync(url)
        gltf.scene.traverse((o) => {
          if (o.isMesh) item = o
        })
      } else {
        item = await texLoader.loadAsync(url)
        item.flipY = false
        item.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
      }
      $('progress').value = ++n
      return item
    }
    const assets = await Promise.all(files.map(load))
    animate = dress(model, ...assets)
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true
        o.userData.surface = o.material
      }
    })
    finish(mode)
    reset()
    Object.assign(pose, goal)
    await renderer.compileAsync(scene, lens)
    draw(performance.now())
    $('#loading').hidden = true
    renderer.setAnimationLoop(draw)
  }
  relight(0)
  init().catch((err) => {
    console.error(err)
    $('#loading').textContent = 'The model could not load. Reload the page to try again.'
  })
}
