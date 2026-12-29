import * as T from 'three'

/**
 * Generates seamless tileable procedural micro-detail PBR normal + roughness textures
 * (skin pores, hammered bronze, woven linen, pebbled leather, Damascus steel, dusty earth)
 * so close-up lighting reveals crisp physical surface detail under HDR PMREM reflections.
 */
function makeNoiseCanvas(size, drawFn) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  drawFn(img.data, size)
  ctx.putImageData(img, 0, 0)
  return c
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function valueNoise(x, y, period) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const x0 = ((xi % period) + period) % period
  const y0 = ((yi % period) + period) % period
  const x1 = (x0 + 1) % period
  const y1 = (y0 + 1) % period
  const a = hash2(x0, y0)
  const b = hash2(x1, y0)
  const c = hash2(x0, y1)
  const d = hash2(x1, y1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbmTile(u, v, baseFreq, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let freq = baseFreq
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u * freq, v * freq, freq)
    freq *= 2
    amp *= 0.5
  }
  return sum
}

function heightToNormalTexture(size, heightFn, strength = 2.0, repeat = 4) {
  const h = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      h[y * size + x] = heightFn(x / size, y / size)
    }
  }
  const c = makeNoiseCanvas(size, (data) => {
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size
      const yp = (y + 1) % size
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size
        const xp = (x + 1) % size
        const dx = (h[y * size + xp] - h[y * size + xm]) * strength
        const dy = (h[yp * size + x] - h[ym * size + x]) * strength
        const dz = 1.0
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz)
        const idx = (y * size + x) * 4
        data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
        data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
        data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255)
        data[idx + 3] = 255
      }
    }
  })
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  return tex
}

export function createMicroDetailMaps() {
  const metalNormal = heightToNormalTexture(
    256,
    (u, v) => fbmTile(u, v, 8, 4) * 0.65 + fbmTile(u * 2, v * 0.5, 16, 3) * 0.35,
    2.6,
    6,
  )
  const skinNormal = heightToNormalTexture(
    256,
    (u, v) => fbmTile(u, v, 24, 3) * 0.55 + valueNoise(u * 64, v * 64, 64) * 0.45,
    0.85,
    10,
  )
  const clothNormal = heightToNormalTexture(
    256,
    (u, v) => {
      const weave = Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64) * 0.35
      return weave + fbmTile(u, v, 12, 3) * 0.5
    },
    1.9,
    12,
  )
  const steelNormal = heightToNormalTexture(
    256,
    (u, v) => {
      const warp = fbmTile(u, v, 6, 4) * 2.2
      return Math.sin((u * 14 + warp) * Math.PI * 2) * 0.22 + fbmTile(u, v, 20, 2) * 0.25
    },
    1.5,
    4,
  )
  const groundNormal = heightToNormalTexture(
    512,
    (u, v) => fbmTile(u, v, 6, 5) * 0.65 + fbmTile(u, v, 28, 3) * 0.35,
    6.2,
    16,
  )
  // Seamless photorealistic Kurukshetra baked battlefield earth: warm terracotta clay, dark soot/ash & fine gravel (ZERO contour squiggles!)
  const groundAlbedoCanvas = makeNoiseCanvas(512, (data, size) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size
        const v = y / size
        const macro = fbmTile(u, v, 4, 4)
        const mid = fbmTile(u + 0.27, v + 0.63, 12, 4)
        const grit = fbmTile(u, v, 28, 3)
        const pebble = valueNoise(u * 64, v * 64, 64)
        const ash = Math.max(0, Math.min(1, (macro - 0.46) * 2.1))
        const trample = 0.84 + 0.32 * mid
        const baseR = (0.28 + grit * 0.14 + pebble * 0.04) * trample * (1 - ash * 0.34)
        const baseG = (0.17 + grit * 0.09 + pebble * 0.03) * trample * (1 - ash * 0.36)
        const baseB = (0.11 + grit * 0.06 + pebble * 0.02) * trample * (1 - ash * 0.34)
        const idx = (y * size + x) * 4
        data[idx] = Math.round(Math.min(1, baseR) * 255)
        data[idx + 1] = Math.round(Math.min(1, baseG) * 255)
        data[idx + 2] = Math.round(Math.min(1, baseB) * 255)
        data[idx + 3] = 255
      }
    }
  })
  const groundAlbedo = new T.CanvasTexture(groundAlbedoCanvas)
  groundAlbedo.colorSpace = T.SRGBColorSpace
  groundAlbedo.wrapS = groundAlbedo.wrapT = T.RepeatWrapping
  groundAlbedo.repeat.set(16, 16)
  groundAlbedo.anisotropy = 8

  return { metalNormal, skinNormal, clothNormal, steelNormal, groundNormal, groundAlbedo }
}

/**
 * Generates a physical HDR Kurukshetra sunset PMREM environment map for real metal,
 * steel, leather, and eye-cornea reflections!
 */
export function buildKurukshetraHDRI(renderer, sunDir) {
  const pmrem = new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new T.Scene()
  const skyGeo = new T.SphereGeometry(40, 48, 28)
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSunDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float s=0.,a=.5;
        for(int i=0;i<4;i++){s+=a*noise(p);p*=2.05;a*=.5;}
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        // Deep stormy twilight zenith -> dusty burnt-rose midsky -> dramatic sunset ochre horizon (NO cream whiteout!)
        vec3 zenith = vec3(0.06, 0.09, 0.22);
        vec3 midSky = vec3(0.36, 0.17, 0.22);
        vec3 horizon = vec3(0.95, 0.42, 0.16);
        vec3 ground = vec3(0.14, 0.06, 0.03);

        vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.34, max(y, 0.0)));
        sky = mix(sky, zenith, smoothstep(0.22, 0.85, max(y, 0.0)));
        sky = mix(ground, sky, smoothstep(-0.18, 0.06, y));

        // Dramatic battle-smoke sunset cloud bands catching golden sun glow
        vec2 cuv = d.xz / (abs(y) + 0.26) * 1.45;
        float clouds = fbm(cuv + vec2(0.8, -0.4));
        float sunDot = max(0.0, dot(d, uSunDir));
        vec3 cloudLit = mix(vec3(0.10, 0.06, 0.12), vec3(1.45, 0.58, 0.18), pow(sunDot, 2.2) * 0.85 + 0.15);
        sky = mix(sky, cloudLit, smoothstep(0.42, 0.78, clouds) * smoothstep(0.0, 0.24, y) * 0.68);

        // Restrained blazing low sun disc + golden Mie halo (crisp without washing out frame!)
        float sunHalo = pow(sunDot, 9.0) * 0.85 + pow(sunDot, 55.0) * 2.2;
        float sunCore = smoothstep(0.9975, 0.9994, sunDot) * 7.5;
        sky += vec3(1.0, 0.54, 0.18) * sunHalo + vec3(1.0, 0.84, 0.56) * sunCore;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  })
  envScene.add(new T.Mesh(skyGeo, skyMat))

  const envRT = pmrem.fromScene(envScene, 0.02)
  pmrem.dispose()
  return { envMap: envRT.texture, skyMat }
}

/**
 * Builds the complete God-of-War-style Kurukshetra PBR arena:
 * - Physical HDR sky dome
 * - 3-point hero sunset lighting + crisp 2048px PCFSoft shadows
 * - Sculpted PBR Kurukshetra dust terrain with chariot ruts, stones, broken spears & distant war ranks
 * - Volumetric ground dust plumes, diagonal sunset god rays, and rising glowing embers
 */
export function buildGoWArena(scene, renderer, microMaps) {
  // Low golden-hour dramatic sun slightly behind & screen-left of Abhimanyu for cinematic sculpting!
  const sunDir = new T.Vector3(-0.56, 0.34, 0.75).normalize()
  const { envMap, skyMat } = buildKurukshetraHDRI(renderer, sunDir)
  scene.environment = envMap
  scene.environmentIntensity = 1.05
  scene.fog = new T.FogExp2(0x3a2422, 0.036)

  // Visible atmospheric sky dome
  const skyDome = new T.Mesh(new T.SphereGeometry(90, 48, 28), skyMat)
  skyDome.renderOrder = -10
  scene.add(skyDome)

  // 1. Key golden-hour directional sun with crisp tight 2048px soft shadows!
  const sunLight = new T.DirectionalLight(0xffb46e, 3.8)
  sunLight.position.copy(sunDir).multiplyScalar(14)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 2
  sunLight.shadow.camera.far = 32
  const d = 4.2
  sunLight.shadow.camera.left = -d
  sunLight.shadow.camera.right = d
  sunLight.shadow.camera.top = d
  sunLight.shadow.camera.bottom = -d
  sunLight.shadow.bias = -0.00025
  sunLight.shadow.normalBias = 0.016
  scene.add(sunLight)
  scene.add(sunLight.target)

  // 2. Cool twilight sky + warm burnt-earth bounce HemisphereLight
  const hemi = new T.HemisphereLight(0x6b82ba, 0x7b4222, 0.95)
  scene.add(hemi)

  // 3. Dedicated heroic sunset copper rim light sculpting curls, pauldrons & steel edge!
  const rimLight = new T.DirectionalLight(0xff7d2c, 2.4)
  rimLight.position.set(4.5, 3.2, -5.5)
  scene.add(rimLight)

  // 4. Subtle cool front-left fill so shadow side of Abhimanyu's face stays deeply sculpted, never black mud
  const fillLight = new T.DirectionalLight(0x8aa2d8, 0.62)
  fillLight.position.set(3.2, 1.8, 4.2)
  scene.add(fillLight)

  // 5. Dynamic localized impact spark point light (fires bright HDR on steel parry/counter!)
  const impactLight = new T.PointLight(0xffb452, 0, 5.5, 1.6)
  scene.add(impactLight)

  // 6. Sculpted PBR Kurukshetra Ground Plane with seamless cracked terracotta clay, battle ash & chariot ruts!
  const groundGeo = new T.PlaneGeometry(110, 110, 128, 128)
  groundGeo.rotateX(-Math.PI / 2)
  const gPos = groundGeo.attributes.position
  const gCol = new Float32Array(gPos.count * 3)
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i)
    const z = gPos.getZ(i)
    const r = Math.hypot(x, z)
    const outer = T.MathUtils.smoothstep(r, 2.4, 14.0)
    const rut = Math.exp(-Math.pow((r - 4.6) / 0.14, 2)) * -0.055 + Math.exp(-Math.pow((r - 5.1) / 0.14, 2)) * -0.04
    const dune = (Math.sin(x * 0.24) * Math.cos(z * 0.21) * 0.35 + Math.sin(x * 0.7 + z * 0.5) * 0.08) * outer
    gPos.setY(i, dune + rut)
    const patch = 0.78 + 0.22 * Math.sin(x * 0.45) * Math.cos(z * 0.42)
    const rutDark = 1.0 - Math.exp(-Math.pow((r - 4.6) / 0.24, 2)) * 0.42
    // Subtle dark battle-ring patina near center so Abhimanyu pops cleanly against the earth!
    const centerTone = 0.88 + 0.12 * T.MathUtils.smoothstep(r, 0.5, 5.5)
    gCol[i * 3 + 0] = patch * rutDark * centerTone
    gCol[i * 3 + 1] = patch * rutDark * centerTone
    gCol[i * 3 + 2] = patch * rutDark * centerTone
  }
  groundGeo.setAttribute('color', new T.BufferAttribute(gCol, 3))
  groundGeo.computeVertexNormals()

  const groundMat = new T.MeshStandardMaterial({
    map: microMaps.groundAlbedo,
    vertexColors: true,
    normalMap: microMaps.groundNormal,
    normalScale: new T.Vector2(1.45, 1.45),
    roughness: 0.94,
    metalness: 0.02,
  })
  const ground = new T.Mesh(groundGeo, groundMat)
  ground.receiveShadow = true
  scene.add(ground)

  // 7. Instanced Kurukshetra scattered battlefield rocks, splintered arrows & shattered Chakravyuha chariot wheels!
  let seed = 1337
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const rockGeo = new T.DodecahedronGeometry(1, 1)
  const rockMat = new T.MeshStandardMaterial({
    color: 0x3f271a,
    normalMap: microMaps.groundNormal,
    roughness: 0.94,
    metalness: 0.04,
  })
  const rocks = new T.InstancedMesh(rockGeo, rockMat, 160)
  rocks.castShadow = true
  rocks.receiveShadow = true
  const dummy = new T.Object3D()
  for (let i = 0; i < 160; i++) {
    const a = rand() * Math.PI * 2
    const rad = 2.4 + Math.pow(rand(), 0.72) * 18
    const sc = 0.02 + Math.pow(rand(), 2.8) * 0.18
    dummy.position.set(Math.sin(a) * rad, sc * 0.18, Math.cos(a) * rad)
    dummy.rotation.set(rand() * 3, rand() * 6, rand() * 3)
    dummy.scale.set(sc * (0.9 + rand() * 0.8), sc * (0.28 + rand() * 0.35), sc * (0.9 + rand() * 0.8))
    dummy.updateMatrix()
    rocks.setMatrixAt(i, dummy.matrix)
  }
  scene.add(rocks)

  // Embedded battlefield war arrows pushed beyond immediate portrait ring (organic angles, not vertical sticks!)
  const spearGeo = new T.CylinderGeometry(0.005, 0.007, 1.05, 6)
  const spearMat = new T.MeshStandardMaterial({ color: 0x2c1810, roughness: 0.84 })
  const spears = new T.InstancedMesh(spearGeo, spearMat, 48)
  spears.castShadow = true
  for (let i = 0; i < 48; i++) {
    const a = rand() * Math.PI * 2
    const rad = 6.8 + rand() * 14
    dummy.position.set(Math.sin(a) * rad, 0.28, Math.cos(a) * rad)
    dummy.rotation.set(0.30 + (rand() - 0.5) * 0.55, rand() * 6, (rand() - 0.5) * 0.55)
    dummy.scale.set(1, 0.65 + rand() * 0.55, 1)
    dummy.updateMatrix()
    spears.setMatrixAt(i, dummy.matrix)
  }
  scene.add(spears)

  // Shattered weathered wooden & bronze-rimmed Chakravyuha chariot wheels half-buried in the dust!
  const woodMat = new T.MeshStandardMaterial({
    color: 0x3a2113,
    normalMap: microMaps.groundNormal,
    roughness: 0.88,
    metalness: 0.05,
  })
  const rimBronzeMat = new T.MeshPhysicalMaterial({
    color: 0x6f4a24,
    normalMap: microMaps.metalNormal,
    roughness: 0.52,
    metalness: 0.82,
  })
  function makeChariotWheel() {
    const g = new T.Group()
    const rim = new T.Mesh(new T.TorusGeometry(0.62, 0.048, 10, 28), woodMat)
    const tire = new T.Mesh(new T.TorusGeometry(0.665, 0.018, 8, 28), rimBronzeMat)
    const hub = new T.Mesh(new T.CylinderGeometry(0.11, 0.12, 0.24, 14), rimBronzeMat)
    hub.rotation.x = Math.PI / 2
    g.add(rim, tire, hub)
    for (let s = 0; s < 12; s++) {
      if (s === 4 || s === 9) continue // missing broken spokes for battle authenticity!
      const ang = (s / 12) * Math.PI * 2
      const sp = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.56, 6), woodMat)
      sp.position.set(Math.cos(ang) * 0.31, Math.sin(ang) * 0.31, 0)
      sp.rotation.z = ang - Math.PI / 2
      g.add(sp)
    }
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return g
  }
  const wheelPlacements = [
    [-3.6, 0.22, -4.4, -0.95, 0.4, 0.2],
    [4.4, 0.38, -5.8, -0.45, -0.8, 0.3],
    [-6.2, 0.34, 3.8, -0.58, 1.2, -0.25],
    [5.8, 0.16, 4.9, -1.25, -0.4, 0.15],
  ]
  for (const [wx, wy, wz, rx, ry, rz] of wheelPlacements) {
    const w = makeChariotWheel()
    w.position.set(wx, wy, wz)
    w.rotation.set(rx, ry, rz)
    scene.add(w)
  }

  // ATMOSPHERIC SILHOUETTED KURUKSHETRA HORIZON RIDGE + DISTANT WAR SMOKE & BURNING BRAZIERS
  // 100% photorealistic dusk atmospheric perspective — zero cartoon matte clash or triple suns!
  const cycloGeo = new T.CylinderGeometry(42, 42, 22, 72, 1, true)
  const cycloMat = new T.ShaderMaterial({
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldDir;
      void main() {
        vUv = uv;
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float s=0.,a=.5;
        for(int i=0;i<5;i++){s+=a*noise(p);p*=2.05;a*=.5;}
        return s;
      }
      void main() {
        // Mathematically 360-degree seamless periodic coordinates (ZERO vertical sky-seam!)
        float ang = vUv.x * 6.28318530718;
        vec2 pLoop = vec2(cos(ang), sin(ang));
        float hills = 0.22 + 0.048 * sin(ang * 2.0 + 0.4) + 0.028 * cos(ang * 5.0 - 0.8) + 0.045 * fbm(pLoop * 2.2 + vec2(3.1, 1.7));
        float ridgeMask = smoothstep(hills + 0.008, hills - 0.008, vUv.y);

        // Rising dark battle-pyre smoke columns drifting softly across the dusk horizon (360-degree seamless!)
        float smokeCol = fbm(pLoop * 2.6 + vec2(-uTime * 0.03, vUv.y * 2.4 - uTime * 0.05));
        float smokeMask = smoothstep(0.48, 0.82, smokeCol) * smoothstep(0.86, 0.20, vUv.y) * smoothstep(0.05, 0.24, vUv.y);

        float sunBack = pow(max(0.0, dot(normalize(vWorldDir), uSunDir)), 2.5);
        vec3 ridgeCol = mix(vec3(0.09, 0.05, 0.06), vec3(0.28, 0.13, 0.07), sunBack);
        vec3 smokeColRGB = mix(vec3(0.14, 0.08, 0.08), vec3(0.58, 0.26, 0.12), sunBack * 0.75 + 0.15);

        vec3 col = mix(smokeColRGB, ridgeCol, ridgeMask);
        float alpha = clamp(ridgeMask * 0.88 + smokeMask * 0.44, 0.0, 0.92);
        alpha *= smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.96, 0.68, vUv.y);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const cyclorama = new T.Mesh(cycloGeo, cycloMat)
  cyclorama.position.y = 5.0
  cyclorama.renderOrder = -5
  scene.add(cyclorama)

  // Ancient Vedic Tapered Split-Tail War Pennants (Dhvaja) on weathered timber standards with bronze spear finials!
  const bannerMat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 4.5 - uTime * 3.8 + instanceMatrix[3].x) * 0.22 * uv.x;
        p.y += cos(p.x * 3.2 - uTime * 3.0 + instanceMatrix[3].z) * 0.08 * uv.x - 0.12 * uv.x * uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        // Tapered Vedic pennant triangle with weathered swallowtail notch at the tip!
        float halfH = mix(0.48, 0.08, vUv.x);
        float dy = abs(vUv.y - 0.5);
        if (dy > halfH) discard;
        if (vUv.x > 0.72 && dy < (vUv.x - 0.72) * 0.42) discard;
        // Battle-worn deep crimson silk darkening near the tattered edges + subtle antique gold trim
        vec3 col = mix(vec3(0.28, 0.05, 0.04), vec3(0.48, 0.11, 0.05), (1.0 - vUv.x) * 0.8 + 0.2);
        if (abs(dy - halfH) < 0.055) col = vec3(0.50, 0.31, 0.11);
        col *= 0.72 + 0.28 * smoothstep(0.0, 0.4, vUv.y);
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  })
  const poleGeo = new T.CylinderGeometry(0.032, 0.048, 4.9, 8)
  poleGeo.translate(0, 2.45, 0)
  const poleMat = new T.MeshStandardMaterial({ color: 0x24150f, roughness: 0.9 })
  const finialGeo = new T.ConeGeometry(0.06, 0.34, 6)
  finialGeo.translate(0, 5.05, 0)
  const bannerGeo = new T.PlaneGeometry(2.1, 0.82, 16, 6)
  bannerGeo.translate(1.05, 4.35, 0)
  const bannerCount = 9
  const poles = new T.InstancedMesh(poleGeo, poleMat, bannerCount)
  const finials = new T.InstancedMesh(finialGeo, rimBronzeMat, bannerCount)
  const banners = new T.InstancedMesh(bannerGeo, bannerMat, bannerCount)
  for (let i = 0; i < bannerCount; i++) {
    // Organic asymmetric battle-line spacing further back so standards frame the horizon, never sticking out behind hero's ears!
    const a = (i / bannerCount) * Math.PI * 2 + 0.52 + (rand() - 0.5) * 0.22
    const rad = 22.0 + (i % 3) * 3.8
    dummy.position.set(Math.sin(a) * rad, 0, Math.cos(a) * rad)
    dummy.rotation.set(0, a + 1.1, (rand() - 0.5) * 0.12)
    dummy.scale.setScalar(0.85 + rand() * 0.5)
    dummy.updateMatrix()
    poles.setMatrixAt(i, dummy.matrix)
    finials.setMatrixAt(i, dummy.matrix)
    banners.setMatrixAt(i, dummy.matrix)
  }
  scene.add(poles, finials, banners)

  // 8. Volumetric Rolling Ground Dust Clouds (soft drifting sunlit haze low over the battlefield!)
  const dustMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vSeed;
      attribute float aSeed;
      void main() {
        vUv = uv;
        vSeed = aSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vSeed;
      uniform float uTime;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float s=0.,a=.5;
        for(int i=0;i<4;i++){s+=a*noise(p);p*=2.1;a*=.5;}
        return s;
      }
      void main() {
        vec2 p = vUv - 0.5;
        float rad = length(p * vec2(1.0, 1.6));
        float mask = smoothstep(0.52, 0.08, rad);
        float n = fbm(vUv * vec2(3.2, 2.0) + vec2(uTime * 0.07 + vSeed, -uTime * 0.02));
        float alpha = mask * smoothstep(0.32, 0.78, n) * 0.16;
        vec3 col = mix(vec3(0.55, 0.28, 0.16), vec3(1.15, 0.65, 0.30), n);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const dustGroup = new T.Group()
  for (let i = 0; i < 18; i++) {
    const pGeo = new T.PlaneGeometry(5.5 + rand() * 5.0, 2.2 + rand() * 1.6)
    const seeds = new Float32Array(pGeo.attributes.position.count).fill(rand() * 20)
    pGeo.setAttribute('aSeed', new T.BufferAttribute(seeds, 1))
    const m = new T.Mesh(pGeo, dustMat)
    const a = rand() * Math.PI * 2
    const rad = 2.8 + rand() * 11
    m.position.set(Math.sin(a) * rad, 0.7 + rand() * 0.8, Math.cos(a) * rad)
    dustGroup.add(m)
  }
  scene.add(dustGroup)

  // 9. Rising Glowing Kurukshetra Battlefield Embers (HDR additive bloom particles!)
  const emberCount = 320
  const emberGeo = new T.BufferGeometry()
  const emberPos = new Float32Array(emberCount * 3)
  const emberPhase = new Float32Array(emberCount)
  for (let i = 0; i < emberCount; i++) {
    emberPos[i * 3 + 0] = (rand() - 0.5) * 14
    emberPos[i * 3 + 1] = rand() * 4.5
    emberPos[i * 3 + 2] = (rand() - 0.5) * 14
    emberPhase[i] = rand() * 100
  }
  emberGeo.setAttribute('position', new T.BufferAttribute(emberPos, 3))
  emberGeo.setAttribute('aPhase', new T.BufferAttribute(emberPhase, 1))
  const emberMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vGlow;
      void main() {
        vec3 p = position;
        p.x = mod(p.x + uTime * 0.45 + sin(uTime * 0.9 + aPhase) * 0.4 + 7.0, 14.0) - 7.0;
        p.y = mod(p.y + uTime * (0.22 + fract(aPhase) * 0.25), 4.8);
        p.z += cos(uTime * 0.8 + aPhase) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((14.0 + fract(aPhase * 3.1) * 12.0) / max(1.0, -mv.z), 1.5, 6.5);
        vGlow = 0.55 + 0.45 * sin(uTime * 6.5 + aPhase * 7.0);
      }
    `,
    fragmentShader: `
      varying float vGlow;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.04, r) * vGlow;
        vec3 col = mix(vec3(2.2, 0.45, 0.05), vec3(4.2, 2.2, 0.75), smoothstep(0.32, 0.02, r));
        gl_FragColor = vec4(col, a);
      }
    `,
  })
  const embers = new T.Points(emberGeo, emberMat)
  scene.add(embers)

  return {
    sunLight,
    impactLight,
    update(t, camera, heroPos) {
      cycloMat.uniforms.uTime.value = t
      bannerMat.uniforms.uTime.value = t
      dustMat.uniforms.uTime.value = t
      emberMat.uniforms.uTime.value = t
      // Keep directional shadow frustum tightly centered on hero for razor-crisp self-shadows!
      if (heroPos) {
        sunLight.target.position.copy(heroPos)
        sunLight.position.copy(heroPos).addScaledVector(sunDir, 14)
      }
      for (const m of dustGroup.children) {
        m.quaternion.copy(camera.quaternion)
      }
    },
  }
}
