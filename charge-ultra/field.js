// Grounded AAA Kurukshetra Battlefield (Ghost of Tsushima / Black Myth: Wukong / God of War Ragnarok):
//   - Natural late-afternoon raking North Indian sunlight (~5100K) + cool atmospheric blue-slate sky
//   - Rolling uneven Kurukshetra plains + distant horizon hill ridges (eliminates flat CG horizon!)
//   - Parallax Occlusion Mapped (POM) dusty alluvial earth with wheel ruts, hoofprints & compacted sheen
//   - Thousands of scattered stones, dirt clods, broken spears/arrows, shattered shields & dry scrub grass
//   - De-duplicated weathered Chakravyuha army using sculpted Kaurava Soldier LOD + real Asian War Elephants!
//   - Tattered sun-faded war banners + towering distant burning-camp smoke columns + realistic dry dust plumes!

import * as T from 'three'
import { random, sin, cos } from '../duel3d/mesh.js'
import { soldierGeometry } from '../duel3d/field.js'
import { elephant as procElephant } from '../breach/elephant.js'
import { colorGeometry, gild } from './models.js'
import { ease } from './run.mjs'
import { SUN_DIR, SUN_COLOR } from './gi-engine.js'
import { loadStaticGLB } from './ultra-assets.js'

export function radial(shadow = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.47, shadow ? '#ffffff9a' : '#ffffff36')
  grad.addColorStop(1, '#ffffff00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}

function softCloudTexture() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
    return h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u + (h(xi, yi + 1) - h(xi, yi)) * v +
           (h(xi, yi) - h(xi + 1, yi) - h(xi, yi + 1) + h(xi + 1, yi + 1)) * u * v
  }
  const fbm = (x, y) => {
    let s = 0, a = 0.5, f = 1
    for (let o = 0; o < 5; o++) { s += a * vn(x * f, y * f); f *= 2.05; a *= 0.5 }
    return s
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1, v = (y / size) * 2 - 1
      const r = Math.hypot(u, v)
      const n = fbm(u * 2.5 + 3.1, v * 2.5 + 1.7)
      const n2 = fbm(u * 5.4 + 8.3, v * 5.4 - 2.1)
      const mask = Math.max(0, 1 - r * (0.95 + 0.35 * (1 - n)))
      const alpha = Math.pow(mask, 1.55) * (0.42 + 0.58 * n)
      const topLight = Math.min(1, Math.max(0, 0.55 - v * 0.4 + (n2 - 0.5) * 0.45))
      const idx = (y * size + x) * 4
      img.data[idx] = Math.round(topLight * 255)
      img.data[idx + 1] = Math.round((0.5 + 0.5 * n) * 255)
      img.data[idx + 2] = Math.round(mask * 255)
      img.data[idx + 3] = Math.round(Math.min(1, alpha * 1.4) * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

export async function landscape(scene, r, gi) {
  // Rich warm golden-umber Kurukshetra dust haze — razor-crisp foreground, epic dusty sunset depth far back!
  scene.fog = new T.FogExp2(0x6e3218, 0.0072)

  // Warm Golden-Hour Sunset Sunlight (~12° elevation ahead-right) with Afterlight PCSS Contact-Hardening Shadows!
  const sun = new T.DirectionalLight(0xffb868, 4.85)
  sun.target.position.set(0, 0, -9)
  scene.add(sun.target)
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 44)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -19, right: 19, bottom: -14, top: 18, near: 6, far: 96 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00058
  sun.shadow.normalBias = 0.038
  sun.shadow.radius = 1.05
  scene.add(sun)

  // Deep cool twilight-violet sky fill (keeps cast shadows dark & crisp so GI's warm amber bounce stands out dramatically!)
  const hemi = new T.HemisphereLight(0x524c88, 0x1a0f0c, 0.22)
  scene.add(hemi)

  // --------------------------------------------------------------------------
  // 1. Epic Golden-Hour Kurukshetra Sunset Sky Dome
  //    Deep royal twilight violet zenith, crimson-plum clouds with molten-gold rims,
  //    blazing low horizon sun right down the battlefield corridor!
  // --------------------------------------------------------------------------
  const skyUniforms = {
    uSunDir: { value: SUN_DIR.clone() },
    uTime: { value: 0 },
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(180, 64, 32),
    new T.ShaderMaterial({
      uniforms: skyUniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform vec3 uSunDir;
        uniform float uTime;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
                     mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float s = 0.0, a = 0.5;
          mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = rot * p * 2.03 + vec2(3.1, 1.7); a *= 0.5; }
          return s;
        }

        void main() {
          vec3 d = normalize(vDir);
          float elev = max(0.0, d.y);
          float mu = clamp(dot(d, uSunDir), -1.0, 1.0);

          // Dramatic Mahabharat sunset gradient (deep royal indigo-violet zenith -> dusky rose-plum -> natural golden-amber horizon)
          vec3 zenith  = vec3(0.045, 0.038, 0.135);
          vec3 midSky  = vec3(0.28, 0.115, 0.215);
          vec3 horizon = vec3(0.86, 0.40, 0.135);

          vec3 col = mix(zenith, midSky, exp(-elev * 2.1));
          col = mix(col, horizon, exp(-elev * 7.2));

          // Compact golden-amber Mie glow near the low horizon sun
          float g1 = 0.88, g2 = 0.50;
          float hg1 = (1.0 - g1 * g1) / pow(max(0.002, 1.0 + g1 * g1 - 2.0 * g1 * mu), 1.5);
          float hg2 = (1.0 - g2 * g2) / pow(max(0.002, 1.0 + g2 * g2 - 2.0 * g2 * mu), 1.5);
          col += vec3(1.12, 0.62, 0.20) * (min(hg1, 14.0) * 0.014 + hg2 * 0.028) * (0.20 + 0.80 * exp(-elev * 4.5));

          // Sculpted epic sunset storm clouds (sweeping layered bands: deep purple-plum bellies, warm sunlit gold rims!)
          if (d.y > 0.008) {
            vec2 uv = d.xz / (d.y + 0.16) * vec2(0.42, 0.78) + vec2(uTime * 0.004, -uTime * 0.005);
            float warp = fbm(uv * 1.4 + vec2(1.4, 3.8));
            float cMain = fbm(uv * 1.35 + vec2(warp * 0.72, -warp * 0.35));
            float cBillow = fbm(uv * 3.4 - vec2(warp * 0.45));
            float cFine = fbm(uv * 7.2 + vec2(2.1, -1.3));
            float density = cMain * 0.62 + cBillow * 0.26 + cFine * 0.12;
            float cloud = smoothstep(0.40, 0.66, density);
            cloud *= smoothstep(0.010, 0.085, d.y) * (1.0 - smoothstep(0.65, 0.95, d.y) * 0.25);

            // Directional self-shadowing toward sunset sun for dramatic golden cloud linings!
            vec2 sunStep = uSunDir.xz / (uSunDir.y + 0.28) * 0.11;
            float cSun = fbm((uv + sunStep) * 1.35 + vec2(warp * 0.72, -warp * 0.35));
            float rimLight = clamp((density - cSun) * 5.2 + 0.32, 0.0, 1.0);
            float thinEdge = smoothstep(0.68, 0.42, density) * smoothstep(0.36, 0.50, density);

            vec3 darkBase = mix(vec3(0.08, 0.055, 0.145), vec3(0.18, 0.085, 0.14), exp(-elev * 5.0));
            vec3 crimsonMid = vec3(0.54, 0.21, 0.18);
            vec3 goldRim = vec3(1.52, 0.80, 0.28) * (0.28 + 1.10 * pow(max(0.0, mu), 2.4));
            vec3 cloudCol = mix(darkBase, crimsonMid, smoothstep(0.25, 0.75, rimLight) * 0.85);
            cloudCol = mix(cloudCol, goldRim, clamp(rimLight * 0.58 + thinEdge * 0.65 * pow(max(0.0, mu), 1.4), 0.0, 1.0));
            col = mix(col, cloudCol, cloud * 0.94);
          }

          // Distant low Kurukshetra ridge & warm dusty battle-haze horizon band
          float az = atan(d.x, -d.z);
          float ridgeH = 0.020 + 0.022 * fbm(vec2(az * 3.4, 1.5)) + 0.008 * sin(az * 8.0);
          if (d.y < ridgeH && d.y > -0.06) {
            float ridgeMask = smoothstep(ridgeH + 0.005, ridgeH - 0.006, d.y);
            vec3 ridgeCol = mix(vec3(0.26, 0.11, 0.07), horizon * 0.65, 0.40 + 0.50 * pow(max(0.0, mu), 3.0));
            col = mix(col, ridgeCol, ridgeMask);
          }

          // Compact, crisp jewel-like golden sunset solar orb + tight golden corona
          float sunAng = acos(mu);
          float disc = 1.0 - smoothstep(0.015, 0.023, sunAng);
          float corona = exp(-sunAng * 22.0) * 1.05 + exp(-sunAng * 6.5) * 0.16;
          col += vec3(1.32, 0.78, 0.26) * (disc * 4.6 + corona);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)

  // --------------------------------------------------------------------------
  // 2. Uneven Rolling Kurukshetra Terrain + Grounded Desaturated POM Earth
  // --------------------------------------------------------------------------
  const earthTex = gi.textures.earth
  const groundUniforms = {
    uEarthHeight: { value: earthTex.height },
    uGroundScroll: { value: new T.Vector2(0, 0) },
    uWheelTrackX: { value: 0.0 },
  }
  const groundMat = new T.MeshStandardMaterial({
    map: earthTex.albedo,
    normalMap: earthTex.normal,
    normalScale: new T.Vector2(0.40, 0.40),
    aoMap: earthTex.orm,
    aoMapIntensity: 0.68,
    roughnessMap: earthTex.orm,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.32,
  })
  groundMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, groundUniforms)
    shader.vertexShader =
      `varying vec3 vGroundWorld;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\n vGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      )
    shader.fragmentShader =
      `uniform sampler2D uEarthHeight;\nuniform vec2 uGroundScroll;\nuniform float uWheelTrackX;\nvarying vec3 vGroundWorld;\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec2 baseUv = (vGroundWorld.xz + uGroundScroll) * 0.22;
          vec3 viewW = normalize(cameraPosition - vGroundWorld);
          float camDist = length(cameraPosition - vGroundWorld);
          float distFade = 1.0 - smoothstep(6.0, 22.0, camDist);
          vec2 pomUv = baseUv;
          if (distFade > 0.02) {
            float pomScale = 0.036 * distFade;
            vec2 pStep = (viewW.xz / max(viewW.y, 0.26)) * pomScale / 8.0;
            float layerH = 1.0, dLayer = 1.0 / 8.0;
            vec2 curUv = baseUv;
            float curH = texture2D(uEarthHeight, curUv).r;
            for (int stepIdx = 0; stepIdx < 8; stepIdx++) {
              if (layerH <= curH) break;
              curUv -= pStep;
              curH = texture2D(uEarthHeight, curUv).r;
              layerH -= dLayer;
            }
            vec2 prevUv = curUv + pStep;
            float afterD = curH - layerH;
            float beforeD = texture2D(uEarthHeight, prevUv).r - (layerH + dLayer);
            pomUv = mix(curUv, prevUv, clamp(afterD / max(afterD - beforeD, 0.0001), 0.0, 1.0));
          }

          // Multi-scale anti-tiling + smooth far-plain transition (rich warm Kurukshetra ochre-sienna soil, ZERO white gravel!)
          vec4 eA = texture2D(map, pomUv);
          vec4 eB = texture2D(map, pomUv * 0.29 + vec2(0.41, 0.67));
          vec4 eC = texture2D(map, pomUv * 0.09 - vec2(0.19, 0.53));
          vec3 earthCol = mix(eA.rgb, eB.rgb * 0.94, 0.36);
          earthCol *= mix(0.86, 1.12, eC.r);
          float farBlend = smoothstep(16.0, 44.0, camDist);
          earthCol = mix(earthCol, vec3(0.56, 0.32, 0.16) * mix(0.92, 1.08, eC.g), farBlend * 0.88);
          // Warm sun-baked ochre-umber Kurukshetra soil (natural golden-brown, never red-orange!)
          float eLum = dot(earthCol, vec3(0.299, 0.587, 0.114));
          earthCol = mix(vec3(eLum), earthCol, 0.92) * vec3(0.68, 0.49, 0.30);

          // Live pressed chariot wheel tracks & dark churned soil
          float rutL = exp(-pow((vGroundWorld.x + 0.91) * 4.5, 2.0));
          float rutR = exp(-pow((vGroundWorld.x - 0.91) * 4.5, 2.0));
          float rutFoeL = exp(-pow((vGroundWorld.x - 1.32) * 3.8, 2.0));
          float rutFoeR = exp(-pow((vGroundWorld.x - 3.10) * 3.8, 2.0));
          float rutMask = clamp(rutL + rutR + (rutFoeL + rutFoeR) * 0.72, 0.0, 1.0);
          float flankShade = smoothstep(4.5, 8.2, abs(vGroundWorld.x + uWheelTrackX));
          earthCol *= (1.0 - 0.30 * rutMask) * (1.0 - 0.26 * flankShade);
          diffuseColor.rgb *= earthCol;
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #ifdef USE_NORMALMAP_TANGENTSPACE
            vec3 gMapN = texture2D(normalMap, pomUv).xyz * 2.0 - 1.0;
            gMapN.xy *= normalScale * (1.0 - farBlend * 0.92);
            normal = normalize( tbn * gMapN );
          #endif
          `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
          #ifdef USE_AOMAP
            float ambientOcclusion = (texture2D(aoMap, pomUv).r - 1.0) * aoMapIntensity * (1.0 - farBlend * 0.85) + 1.0;
            #if defined( STANDARD )
              reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
              float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
              float specularOcclusion = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
              reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( specularOcclusion, material.specularColorBlended );
            #else
              reflectedLight.indirectDiffuse *= ambientOcclusion;
            #endif
          #endif
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor *= mix(texture2D(roughnessMap, pomUv).g, 0.94, farBlend);
          #endif
          float rutShin = clamp(exp(-pow((vGroundWorld.x + 0.91) * 4.5, 2.0)) + exp(-pow((vGroundWorld.x - 0.91) * 4.5, 2.0)), 0.0, 1.0);
          float hVal = texture2D(uEarthHeight, pomUv).r;
          float dampClay = smoothstep(0.28, 0.10, hVal) * (0.25 + 0.75 * rutShin) * (1.0 - farBlend);
          roughnessFactor = mix(roughnessFactor, 0.66, dampClay * 0.42);
          `,
        )
  }
  gi.injectGI(groundMat, { bounceBoost: 0.72, rimSpec: 0.16 })

  // Uneven rolling terrain mesh (gently undulating plains + dusty earthen flanking ridges!)
  const groundGeo = new T.PlaneGeometry(220, 220, 110, 110)
  groundGeo.rotateX(-Math.PI / 2)
  const gPos = groundGeo.attributes.position
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i), z = gPos.getZ(i)
    const bank = Math.max(0, Math.abs(x) - 6.6)
    const hill = Math.min(3.8, bank * 0.095) + (bank > 0 ? Math.sin(x * 0.22 + z * 0.09) * 0.38 + Math.cos(x * 0.55 - z * 0.16) * 0.18 : 0)
    // Subtle micro-undulation on the distant horizon so it never reads as a flat plane
    const farRise = Math.max(0, (-z - 58) * 0.030) * (0.5 + 0.5 * Math.sin(x * 0.07))
    gPos.setY(i, hill + farRise)
  }
  groundGeo.computeVertexNormals()
  const ground = new T.Mesh(groundGeo, groundMat)
  ground.receiveShadow = true
  scene.add(ground)

  const rng = random(835)
  const o = new T.Object3D()
  const cTmp = new T.Color()
  const updates = []

  function batch(geometry, material, count, place, castShadow = false, colorFn = null) {
    const m = new T.InstancedMesh(geometry, material, count)
    m.frustumCulled = false
    m.castShadow = castShadow
    m.receiveShadow = true
    if (colorFn) {
      for (let i = 0; i < count; i++) {
        colorFn(i, cTmp)
        m.setColorAt(i, cTmp)
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    scene.add(m)
    return (game, gate) => {
      for (let i = 0; i < count; i++) {
        o.scale.setScalar(1)
        o.rotation.set(0, 0, 0)
        place(i, game, gate)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  }

  // --------------------------------------------------------------------------
  // 3. Dense Battlefield Debris: Stones, Flying Dirt Clods, Broken Weapons,
  //    Discarded Shields & Dry Kurukshetra Scrub Grass!
  // --------------------------------------------------------------------------
  const clodGeo = new T.DodecahedronGeometry(0.068, 0)
  const cp = clodGeo.attributes.position
  for (let i = 0; i < cp.count; i++) {
    const n = 0.68 + 0.62 * Math.abs(Math.sin(i * 19.7 + cp.getX(i) * 41))
    cp.setXYZ(i, cp.getX(i) * n * 1.25, cp.getY(i) * n * 0.62, cp.getZ(i) * n)
  }
  clodGeo.computeVertexNormals()
  const clodMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    normalMap: earthTex.normal,
    normalScale: new T.Vector2(0.85, 0.85),
  })
  gi.injectGI(clodMat, { bounceBoost: 1.0, rimSpec: 0.1 })

  const CLOD_COUNT = 440
  const clodSeeds = Array.from({ length: CLOD_COUNT }, () => [
    (rng() - 0.5) * 14.5, rng() * 44, 0.28 + rng() * 0.68, rng() * 6.28, rng() * 6.28,
  ])
  updates.push(
    batch(
      clodGeo, clodMat, CLOD_COUNT,
      (i, g) => {
        const [cx, cz, sc, ry, rx] = clodSeeds[i]
        const z = ((cz + g.distance) % 44) - 34
        // Shrink softly past -22m so distant road stays clean & natural without dark pepper banding!
        const distScale = z < -22 ? Math.max(0.0, 1.0 - (-22 - z) / 12) : 1.0
        const s = sc * distScale
        o.position.set(cx - g.x, 0.012 * s, z)
        o.rotation.set(rx, ry, rx * 0.5)
        o.scale.set(s, s * 0.55, s * 1.05)
      },
      false,
      (i, col) => col.setHSL(0.08 + rng() * 0.025, 0.24 + rng() * 0.12, 0.23 + rng() * 0.12),
    ),
  )

  // Wheel & hoof-kicked flying dry earth clods
  const FLY_CLODS = 130
  const flySeeds = Array.from({ length: FLY_CLODS }, () => [rng(), rng(), rng(), rng()])
  updates.push(
    batch(
      clodGeo, clodMat, FLY_CLODS,
      (i, g, rivalPos) => {
        const [a, b, c, d] = flySeeds[i]
        const life = (g.world * (2.6 + b * 1.8) + a * 7.3) % 1
        const src = i % 5
        let ox = 0.91, oz = 0.1
        if (src === 0) { ox = -0.92; oz = 0.15 }
        else if (src === 1) { ox = 0.92; oz = 0.15 }
        else if (src === 2) { ox = -0.46; oz = -3.1 }
        else if (src === 3) { ox = 0.46; oz = -3.1 }
        else { ox = (rivalPos?.x ?? 2.2) - 0.85; oz = (rivalPos?.z ?? -1.5) + 0.15 }
        const x = ox + ((c - 0.5) * 0.85 + (src === 4 ? -0.45 : src === 0 ? -0.35 : 0.35)) * life
        const y = Math.max(0.02, 0.05 + (1.7 + d * 2.1) * life - 4.9 * life * life)
        const z = oz + (3.0 + b * 4.0) * life
        o.position.set(x, y, z)
        o.rotation.set(life * 9 * (a + 0.5), life * 7 * (b + 0.5), life * 5)
        o.scale.setScalar((0.32 + c * 0.85) * (1 - life * 0.45))
      },
      false,
      (i, col) => col.setHSL(0.07, 0.24, 0.11 + rng() * 0.07),
    ),
  )

  // Embedded broken arrows & spears sticking out of the trampled earth
  const stuckGeo = new T.CylinderGeometry(0.010, 0.014, 1.05, 5)
  stuckGeo.translate(0, 0.52, 0)
  const stuckMat = new T.MeshStandardMaterial({ color: 0x5c432d, roughness: 0.82, metalness: 0.12 })
  gi.injectGI(stuckMat, { bounceBoost: 0.95 })
  const STUCK_N = 180
  const stuckSeeds = Array.from({ length: STUCK_N }, () => [
    (rng() > 0.5 ? 1 : -1) * (1.7 + rng() * 5.2), rng() * 60, 0.18 + rng() * 0.52, rng() * 6.28, 0.7 + rng() * 0.8,
  ])
  updates.push(
    batch(stuckGeo, stuckMat, STUCK_N, (i, g) => {
      const [ax, az, tilt, yaw, sc] = stuckSeeds[i]
      o.position.set(ax - g.x, -0.1, ((az + g.distance) % 60) - 48)
      o.rotation.set(tilt, yaw, tilt * 0.3)
      o.scale.setScalar(sc)
    }),
  )

  // Discarded battered shields & debris lying half-buried in the mud/dust!
  const fallenShieldGeo = new T.CylinderGeometry(0.32, 0.30, 0.04, 14)
  const fallenShieldMat = new T.MeshStandardMaterial({
    map: gi.textures.shield.albedo,
    normalMap: gi.textures.shield.normal,
    roughness: 0.68,
    metalness: 0.45,
    color: 0x8e8478,
  })
  gi.injectGI(fallenShieldMat, { bounceBoost: 1.0 })
  const FALLEN_N = 48
  const fallenSeeds = Array.from({ length: FALLEN_N }, () => [
    (rng() > 0.5 ? 1 : -1) * (2.0 + rng() * 4.2), rng() * 64, rng() * 6.28, (rng() - 0.5) * 0.45,
  ])
  updates.push(
    batch(fallenShieldGeo, fallenShieldMat, FALLEN_N, (i, g) => {
      const [fx, fz, yaw, tilt] = fallenSeeds[i]
      o.position.set(fx - g.x, 0.02, ((fz + g.distance) % 64) - 52)
      o.rotation.set(tilt, yaw, tilt * 0.6)
    }),
  )

  // Natural weathered Kurukshetra dry scrub grass blades (crossed slender blades strictly on outer banks — NO grey cones!)
  const g1 = new T.PlaneGeometry(0.07, 0.34, 1, 3).translate(0, 0.17, 0)
  const g2 = g1.clone().rotateY(Math.PI / 3)
  const g3 = g1.clone().rotateY((2 * Math.PI) / 3)
  const mergeBlades = (geos) => {
    const pos = [], norm = [], idx = []
    let off = 0
    for (const g of geos) {
      const p = g.attributes.position, n = g.attributes.normal
      for (let k = 0; k < p.count; k++) {
        // Taper grass blade cleanly to a fine tip!
        const y = p.getY(k), taper = Math.max(0.05, 1.0 - (y / 0.34) * 0.92)
        pos.push(p.getX(k) * taper, y, p.getZ(k) * taper)
        norm.push(n.getX(k), n.getY(k), n.getZ(k))
      }
      for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + off)
      off += p.count
    }
    const out = new T.BufferGeometry()
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    out.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
    out.setIndex(idx)
    return out
  }
  const grassGeo = mergeBlades([g1, g2, g3])
  const grassMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  gi.injectGI(grassMat, { sss: 0.25, sssColor: [0.65, 0.52, 0.28], bounceBoost: 0.9 })
  const GRASS_N = 420
  const grassSeeds = Array.from({ length: GRASS_N }, () => [
    (rng() > 0.5 ? 1 : -1) * (5.2 + rng() * 6.5), rng() * 60, 0.65 + rng() * 0.95, rng() * 6.28,
  ])
  updates.push(
    batch(
      grassGeo, grassMat, GRASS_N,
      (i, g) => {
        const [gx, gz, sc, ry] = grassSeeds[i]
        const z = ((gz + g.distance) % 60) - 48
        o.position.set(gx - g.x, 0.0, z)
        o.rotation.set(0.16 * Math.sin(g.world * 3.2 + i), ry, 0.12)
        o.scale.set(sc, sc, sc)
      },
      false,
      (i, col) => col.setHSL(0.11 + rng() * 0.03, 0.26 + rng() * 0.12, 0.17 + rng() * 0.10),
    ),
  )

  // --------------------------------------------------------------------------
  // 4. De-Duplicated Weathered Chakravyuha Army + Real Sculpted War Elephants!
  //    Tries loading our Blender-built Kaurava Soldier LOD & War Elephant GLBs first,
  //    with graceful fallback + rich per-instance weathering variation!
  // --------------------------------------------------------------------------
  const [soldierLOD, elephantGLB] = await Promise.all([
    loadStaticGLB('./charge-ultra/models/kaurava_soldier_lod.glb', gi, {
      bumpFromNormal: true,
      bumpScale: 0.012,
      bounceBoost: 1.0,
      rimSpec: 0.20,
    }).catch(() => null),
    loadStaticGLB('./charge-ultra/models/elephant_ultra.glb', gi, {
      bumpFromNormal: true,
      bumpScale: 0.020,
      bounceBoost: 1.0,
      rimSpec: 0.14,
    }).catch(() => null),
  ])

  const fallbackArmyMat = new T.MeshStandardMaterial({
    color: 0xc4956e,
    vertexColors: true,
    metalness: 0.40,
    roughness: 0.56,
    normalMap: gi.textures.bronze.normal,
    normalScale: new T.Vector2(0.65, 0.65),
    envMapIntensity: 0.88,
    side: T.DoubleSide,
  })
  gild(fallbackArmyMat)
  gi.injectGI(fallbackArmyMat, { bounceBoost: 1.05, rimSpec: 0.22 })

  const soldierParts = soldierLOD?.parts?.length ? soldierLOD.parts : [{ geometry: colorGeometry(soldierGeometry('spear')), material: fallbackArmyMat }]
  const vetGeo = colorGeometry(soldierGeometry('veteran'))
  const lowGeo = colorGeometry(soldierGeometry('far', false))
  const eleGeo = elephantGLB?.geometry || colorGeometry(procElephant())
  const eleMat = elephantGLB?.material || fallbackArmyMat

  // Give soldiers rich weathered warm bronze/iron variation (cohesive under sunset light!)
  const soldierColorVar = (i, col) => {
    const k = (i * 0.6180339887) % 1
    col.setRGB(0.84 + k * 0.22, 0.72 + ((i * 0.3819) % 1) * 0.20, 0.60 + ((i * 0.7548) % 1) * 0.18)
  }

  const edge = (z) => 5.74 + 1.25 * sin(z * 0.108) + 0.48 * cos(z * 0.52)
  function stream(geometry, material, count, spacing, offset, fn, castShadow = false, colorFn = null) {
    const offsets = Array.from({ length: count }, () => [rng(), rng(), rng(), rng()])
    updates.push(
      batch(
        geometry, material, count,
        (i, g) => {
          const [u, v, w, p] = offsets[i], s = i % 2 ? -1 : 1
          const range = (count / 2) * spacing
          const z = ((Math.floor(i / 2) * spacing + g.distance + v * 0.95) % range) - range * 0.72
          // Organic staggered ranks (not ruler-straight rows!)
          const x = (edge(z) + offset + (u - 0.35) * 1.15) * s
          o.position.set(x - g.x, 0, z)
          o.rotation.y = -s * 0.9 + (p - 0.5) * 0.75
          fn(s, u, v, w, g, i, z)
        },
        castShadow,
        colorFn,
      ),
    )
  }

  // Front rank: real sculpted weathered combat-posed Kaurava warriors — CASTING LONG SUNSET SHADOWS!
  const frontOffsets = Array.from({ length: 90 }, () => [rng(), rng(), rng(), rng()])
  for (const part of soldierParts) {
    updates.push(
      batch(
        part.geometry, part.material, 90,
        (i, g) => {
          const [u, v, w, p] = frontOffsets[i], s = i % 2 ? -1 : 1
          const range = 45 * 1.24
          const z = ((Math.floor(i / 2) * 1.24 + g.distance + v * 0.95) % range) - range * 0.72
          const x = (edge(z) + 0.15 + (u - 0.35) * 1.15) * s
          o.position.set(x - g.x, 0.02 * sin(g.world * 6.5 + i * 1.7), z)
          o.rotation.set(
            0.055 * sin(g.world * 3.8 + i) + 0.06 * ease(g.attack?.left ?? 4, 2, 0.7),
            -s * 0.9 + (p - 0.5) * 0.75,
            0.05 * sin(g.world * 2.1 + i * 1.3),
          )
          o.scale.set(0.92 + w * 0.18, 0.90 + u * 0.22, 0.92 + w * 0.18)
        },
        true,
        soldierColorVar,
      ),
    )
  }
  // Second & deep Chakravyuha phalanx ranks stretching wide across the golden plains!
  stream(vetGeo, fallbackArmyMat, 56, 2.05, 1.65, (s, u, v, w) => o.scale.setScalar(0.94 + w * 0.20), false, soldierColorVar)
  for (let j = 0; j < 4; j++) {
    stream(
      lowGeo, fallbackArmyMat, 84, 1.55, 3.2 + j * 2.1,
      (s, u, v, w) => {
        o.scale.setScalar(0.95 + w * 0.24)
        o.position.y = 0.18 + j * 0.38
      },
      false,
      soldierColorVar,
    )
  }
  // Massive Sculpted Armored Asian War Elephants looming & casting towering shadows through the golden dust haze!
  stream(
    eleGeo, eleMat, 12, 12.2, 5.9,
    (s, u, v, w, g, i) => {
      o.scale.setScalar(0.96 + 0.20 * u)
      o.position.y = 0.06 + 0.04 * sin(g.world * 2.6 + i)
      o.rotation.y = -s * 1.15 + (v - 0.5) * 0.55
      o.rotation.z = 0.03 * sin(g.world * 1.9 + i)
    },
    true,
    (i, col) => col.setRGB(0.84 + (i % 3) * 0.06, 0.74 + (i % 2) * 0.06, 0.66 + (i % 4) * 0.04),
  )

  // Tattered Sun-Faded War Banners (irregular torn trailing edges + realistic fabric weave!)
  const flagMat = new T.MeshPhysicalMaterial({
    side: T.DoubleSide,
    map: gi.textures.cloth.albedo,
    normalMap: gi.textures.cloth.normal,
    normalScale: new T.Vector2(1.2, 1.2),
    roughnessMap: gi.textures.cloth.orm,
    roughness: 0.90,
    metalness: 0.02,
    color: 0xffffff,
    sheen: 0.35,
    sheenColor: new T.Color(0x9a4838),
  })
  const flag = new T.PlaneGeometry(1.85, 0.82, 16, 5).translate(-0.925, 0, 0)
  const flagTime = { value: 0 }
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.clock = flagTime
    shader.vertexShader =
      'uniform float clock;\nvarying vec2 vFlagUv;\nvarying float vFlagSeed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 transformed = position;
        vFlagUv = uv;
        vFlagSeed = fract(sin(float(gl_InstanceID + 1) * 12.9898) * 43758.5453);
        float u = 1.0 - uv.x;
        float a = u * 8.5 + clock * (6.2 + vFlagSeed * 2.5) + vFlagSeed * 12.0;
        transformed.z += u * (0.24 * sin(a) + 0.08 * sin(a * 1.8 + uv.y * 4.5));
        transformed.y += u * 0.14 * cos(a) - 0.18 * u;
      `,
      )
    shader.fragmentShader =
      'varying vec2 vFlagUv;\nvarying float vFlagSeed;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         // Wind-frayed tattered cloth trailing edge (breaks rectangular polygon look!)
         float edgeNoise = sin(vFlagUv.y * 23.0 + vFlagSeed * 19.0) * 0.08 + cos(vFlagUv.y * 47.0) * 0.05;
         if (vFlagUv.x < 0.14 + edgeNoise) discard;
        `,
      )
  }
  gi.injectGI(flagMat, { sss: 0.92, sssColor: [1.0, 0.30, 0.08], bounceBoost: 1.15, rimSpec: 0.35 })

  const pole = new T.CylinderGeometry(0.018, 0.042, 1, 8).translate(0, 0.5, 0)
  const poleMat = new T.MeshStandardMaterial({
    map: gi.textures.wood.albedo, normalMap: gi.textures.wood.normal, roughness: 0.85, color: 0x6a4e38,
  })
  gi.injectGI(poleMat, { bounceBoost: 0.95 })

  const bannerColorFn = (i, col) => {
    // Rich translucent crimson, vermilion, and royal saffron Mahabharat war banners!
    const pal = [0x9c1c14, 0x821612, 0xb03a14, 0x76141a, 0xbd5418]
    col.setHex(pal[i % pal.length])
  }
  for (const [geo, mat, cFn] of [[flag, flagMat, bannerColorFn], [pole, poleMat, null]]) {
    stream(
      geo, mat, 78, 2.25, 2.05,
      (s, u, v, w, g, i) => {
        const h = 3.25 + 1.91 * Math.abs(sin(i * 72)) + 0.56 * sin(i)
        const dip = g.attack && !g.attack.spear ? 0.63 * ease(g.attack.left, 1.95, 0.6) : 0
        o.position.z = ((Math.floor(i / 2) * 2.25 + g.distance) % 86.0) - 61.0
        o.position.x = s * (edge(o.position.z) + 1.9 + 2.5 * (i % 3)) - g.x
        o.rotation.set(0, 0.42 * sin(i) + 0.59, 0)
        if (mat === flagMat) o.position.y = h - 0.46 - dip
        else o.scale.y = h - dip
      },
      false,
      cFn,
    )
  }

  // Moving shield wall across the chariot lane — casting long sunset shadows directly down the road toward the player!
  for (const part of soldierParts) {
    updates.push(
      batch(
        part.geometry, part.material, 32,
        (i, g, gate) => {
          const s = i % 2 ? 1 : -1
          const spread = g.gap === 'wide' ? 4.65 : g.gap ? 2.04 : g.reserve ? 1.55 : 0
          const open = spread * ease(g.time - g.opened, 0, 1.45)
          o.position.set(
            (0.44 + (Math.floor(i / 2) % 8) * 0.89 + open) * s - g.x * 0.45,
            0.012 * sin(i + g.world * 8),
            -gate - 0.99 * Math.floor(i / 16),
          )
          o.rotation.y = -s * 0.22
          o.scale.setScalar(1.06)
        },
        true,
        soldierColorVar,
      ),
    )
  }

  // Deep grounded contact occlusion under chariots & horse bellies
  const shadowMat = new T.MeshBasicMaterial({
    transparent: true, map: radial(true), opacity: 0.56, color: 0x160a08, depthWrite: false,
  })
  const floor = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const shade = batch(floor, shadowMat, 5, (i, g, rivalPos) => {
    const [x, z, w, h] = [
      [0, -2.5, 2.3, 5.8],
      [0, 0, 2.2, 3.0],
      [rivalPos.x, rivalPos.z - 2.0, 2.3, 5.8],
      [5.9 - g.x, 0, 3.0, 90],
      [-5.9 - g.x, 0, 3.0, 90],
    ][i]
    o.position.set(x, 0.014, z)
    o.scale.set(w, 1, h)
  })

  // --------------------------------------------------------------------------
  // 5. Realistic Dry Earth Dust Plumes & Distant War-Smoke Columns!
  //    (Muted pale ochre-grey soil dust & dark charcoal burning smoke — ZERO neon orange!)
  // --------------------------------------------------------------------------
  const cloudTex = softCloudTexture()
  const dustMat = new T.ShaderMaterial({
    uniforms: {
      uDustTex: { value: cloudTex },
      uSunDir: { value: SUN_DIR.clone() },
      uSunColor: { value: SUN_COLOR.clone() },
      uIsSmoke: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFade;
      void main() {
        vUv = uv;
        vec4 instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sx = length(vec3(instanceMatrix[0].xyz));
        float sy = length(vec3(instanceMatrix[1].xyz));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 upW = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 wp = instOrigin.xyz + right * (position.x * sx) + upW * (position.y * sy);
        vWorldPos = wp;
        float dist = length(cameraPosition - wp);
        vFade = smoothstep(1.3, 3.6, dist) * (1.0 - smoothstep(42.0, 95.0, dist));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDustTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uIsSmoke;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFade;
      void main() {
        vec4 d = texture2D(uDustTex, vUv);
        float alpha = d.a * vFade * (uIsSmoke > 0.5 ? 0.32 : 0.18);
        if (alpha < 0.004) discard;
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float mu = dot(viewDir, uSunDir);
        float g = 0.64;
        float hg = min(1.35, (1.0 - g * g) / (4.0 * 3.14159 * pow(max(0.03, 1.0 + g * g - 2.0 * g * mu), 1.5)));
        float topShade = mix(0.45, 1.08, d.r);
        vec3 dryDust = vec3(0.46, 0.24, 0.11);
        vec3 darkSmoke = vec3(0.12, 0.07, 0.08);
        vec3 base = mix(dryDust, darkSmoke, uIsSmoke);
        vec3 col = base * (0.55 + 0.45 * d.g) * topShade + uSunColor * hg * (uIsSmoke > 0.5 ? 0.14 : 0.46);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const smokeMat = dustMat.clone()
  smokeMat.uniforms = {
    uDustTex: { value: cloudTex },
    uSunDir: { value: SUN_DIR.clone() },
    uSunColor: { value: SUN_COLOR.clone() },
    uIsSmoke: { value: 1.0 },
  }

  // Wheel & hoof dust plumes (restrained, realistic pale dry soil dust)
  const dust = batch(new T.PlaneGeometry(1, 1), dustMat, 110, (i, g, rivalPos) => {
    if (i < 64) {
      const life = ((g.world * 1.65 + i * 0.137) % 1)
      const which = i % 4
      let sx = 0.92, sz = 0.1
      if (which === 0) { sx = -0.95; sz = 0.1 }
      else if (which === 1) { sx = 0.95; sz = 0.1 }
      else if (which === 2) { sx = (rivalPos?.x ?? 2.2) - 0.85; sz = (rivalPos?.z ?? -1.5) + 0.1 }
      else { sx = (i % 8 < 4 ? -0.48 : 0.48); sz = -3.3 }
      const size = 0.65 + life * 1.65
      o.position.set(sx + Math.sin(i * 11.3) * 0.45 * life, 0.16 + life * 0.62, sz + life * 6.0)
      o.scale.set(size * 1.35, size * 0.78, 1)
    } else {
      const k = i - 64
      const z = ((k * 7.11 + g.distance * 0.88) % 56) - 44
      const side = k % 2 ? 1 : -1
      const sz = 2.0 + sin(k * 31) * 0.9
      o.position.set(side * (4.2 + 5.2 * Math.abs(sin(k * 3))) - g.x, 0.42 + 0.25 * cos(k * 4 + g.world), z)
      o.scale.set(sz * 2.1, sz * 0.85, 1)
    }
  })

  // Towering distant battlefield smoke columns drifting in the wind (massive Kurukshetra scale!)
  const smokeCols = [
    [-28, -58], [32, -62], [-18, -74], [14, -78], [-42, -46], [44, -50], [2, -84],
  ]
  const SMOKE_N = smokeCols.length * 10
  const smoke = batch(new T.PlaneGeometry(1, 1), smokeMat, SMOKE_N, (i, g) => {
    const colIdx = Math.floor(i / 10)
    const pIdx = i % 10
    const [bx, bz] = smokeCols[colIdx]
    const rise = ((pIdx / 10) + g.world * 0.045) % 1
    const sz = 5.5 + rise * 14.0
    // Wind drifts smoke smoothly toward the left (-X)
    o.position.set(bx - rise * 14.0 - g.x * 0.3, 1.5 + rise * 26.0, bz + Math.sin(pIdx + g.world * 0.5) * 1.5)
    o.scale.set(sz * 1.2, sz, 1)
  })

  const updateField = (g, gate, rivalPos) => {
    groundUniforms.uGroundScroll.value.set(g.x, -g.distance)
    groundUniforms.uWheelTrackX.value = g.x
    skyUniforms.uTime.value = g.world
    flagTime.value = g.world
    for (const update of updates) update(g, gate)
    shade(g, rivalPos)
    dust(g, rivalPos)
    smoke(g)
  }
  updateField.sun = sun
  return updateField
}
