import {buildSteps,finishSteps} from './akasha/loading.mjs'
import {flutter,standardWind,windTextures} from './akasha/flying-silk.mjs'
import {standards} from './akasha/pataka.mjs'
import * as THREE from 'three'
import {SUN_DIR, SUN_COLOR} from './gi-bridge.js'

// One set of uniform *records* for all programs, including the shadow pass.
// Shader variants depend on the surface and its maps, never on a HUD setting.
const live = {
  uGowSkinSSS: { value: 1 },
  uGowSpecOcclusion: { value: 1 },
  uGowMicroDetail: { value: 1 },
  uGowAnisoHair: { value: 1 },
  uGowHeroRim: { value: 1 },
  uGowGI3D: { value: 1 },
  uGowTAA: { value: 1 },
  uGowTime: { value: 0 },
  uGowFrameIndex: { value: 0 },
  uGowSunDir: { value: SUN_DIR.clone() },
  uGowSunColor: { value: SUN_COLOR.clone() },
  uGowCameraPos: { value: new THREE.Vector3() },
  uGowResolution: { value: new THREE.Vector2(1, 1) },
}

export function updateMaterialUniforms(time, camera, toggles, frameIndex = 0) {
  live.uGowSkinSSS.value = Number(toggles?.skinSSS ?? true)
  live.uGowSpecOcclusion.value = Number(toggles?.specOcclusion ?? true)
  live.uGowMicroDetail.value = Number(toggles?.microDetail ?? true)
  live.uGowAnisoHair.value = Number(toggles?.anisoHair ?? true)
  live.uGowHeroRim.value = Number(toggles?.heroRim ?? true)
  live.uGowGI3D.value = Number(toggles?.gi3D ?? true)
  live.uGowTAA.value = Number(toggles?.taa ?? true)
  windTextures.uBreeze.value.fromArray(toggles?.breeze??[.922,1,1.443,1])
  live.uGowTime.value = time ?? 0
  live.uGowFrameIndex.value = frameIndex
  if (camera?.getWorldPosition) camera.getWorldPosition(live.uGowCameraPos.value)
  else if (camera?.position) live.uGowCameraPos.value.copy(camera.position)
  const viewport = camera?.viewport
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
  live.uGowResolution.value.set(
    viewport?.z ?? camera?.view?.width ?? Math.floor((globalThis.innerWidth || 1) * dpr),
    viewport?.w ?? camera?.view?.height ?? Math.floor((globalThis.innerHeight || 1) * dpr),
  )
}

const TAU = 2 * Math.PI
const sat = x => Math.min(1, Math.max(0, x))
const byte = x => Math.round(255 * sat(x))
function smooth(a, b, x) {
  const f = sat((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}

function dataMap(name, pixels, width, height, tiled = false, mipmaps = tiled) {
  const tex = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.name = name
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = tex.wrapT = tiled ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = mipmaps
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  tex.anisotropy = mipmaps ? 8 : 1
  tex.needsUpdate = true
  return tex
}

// Integrate irradiance along a curved surface. Light travels the chord through
// the tissue, but area is measured along the arc. Quadratic spacing resolves
// both the narrow blue kernel on flat cheeks and the red tail at the ear.
function skinTable() {
  // Variance (mm²), then channel weights. Each channel has unit total energy.
  const profile = [
    [0.0064, 0.233, 0.455, 0.649], [0.0484, 0.100, 0.336, 0.344],
    [0.1870, 0.118, 0.198, 0.000], [0.5670, 0.113, 0.007, 0.007],
    [1.9900, 0.358, 0.004, 0.000], [7.4100, 0.078, 0.000, 0.000],
  ]
  const data = new Uint8Array(256 * 64 * 4)
  const taps = 96
  const mmPerUnit = 4
  const kernel = new Float64Array(taps * 5)
  for (let y = 0; y < 64; y++) {
    const curvature = 0.05 + 1.75 * y / 63
    const radius = 1 / curvature
    const sum = [0, 0, 0]
    for (let j = 0; j < taps; j++) {
      const t = (j + 0.5) / taps
      const a = Math.PI * t * t
      const r = 2 * radius * Math.sin(a * 0.5) * mmPerUnit
      const k = 5 * j
      kernel[k] = Math.cos(a)
      kernel[k + 1] = Math.sin(a)
      kernel.fill(0, k + 2, k + 5)
      for (const [variance, red, green, blue] of profile) {
        const g = t * Math.exp(-0.5 * r * r / variance) / Math.sqrt(variance)
        kernel[k + 2] += red * g
        kernel[k + 3] += green * g
        kernel[k + 4] += blue * g
      }
      for (let c = 0; c < 3; c++) sum[c] += 2 * kernel[k + 2 + c]
    }
    for (let x = 0; x < 256; x++) {
      const nl = 2 * x / 255 - 1
      const sl = Math.sqrt(1 - nl * nl)
      let red = 0, green = 0, blue = 0
      for (let k = 0; k < kernel.length; k += 5) {
        const center = nl * kernel[k], offset = sl * kernel[k + 1]
        const light = Math.max(0, center - offset) + Math.max(0, center + offset)
        red += light * kernel[k + 2]
        green += light * kernel[k + 3]
        blue += light * kernel[k + 4]
      }
      const i = (y * 256 + x) * 4
      data[i] = byte(red / sum[0])
      data[i + 1] = byte(green / sum[1])
      data[i + 2] = byte(blue / sum[2])
      data[i + 3] = byte(8 * (red / sum[0] - blue / sum[2]))
    }
  }
  return dataMap('Skin diffusion integral', data, 256, 64)
}

// Integer noise on a torus. Wrapping the lattice as well as the height
// differences avoids both a seam in the normal and a seam in its mip chain.
function noise(x, y, period, salt = 0) {
  x = (x + period) % period
  y = (y + period) % period
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ salt
  n = Math.imul(n ^ (n >>> 16), 2246822519)
  n = Math.imul(n ^ (n >>> 13), 3266489917)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function grain(u, v, count) {
  const x = Math.floor(u * count), y = Math.floor(v * count)
  const fx = smooth(0, 1, u * count - x), fy = smooth(0, 1, v * count - y)
  const row = j => (1 - fx) * noise(x, j, count) + fx * noise(x + 1, j, count)
  return row(y) * (1 - fy) + row(y + 1) * fy
}

function pebbles(u, v) {
  const x = 26 * u, y = 26 * v
  let first = 10, second = 10
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const dx = x - i - noise(i, j, 26), dy = y - j - noise(i, j, 26, 3917)
      const d = dx * dx + dy * dy
      if (d < first) { second = first; first = d }
      else if (d < second) second = d
    }
  }
  return smooth(0.01, 0.42, second - first) - 0.24 * first
}

function microMap(kind) {
  const heights = new Float32Array(256 * 256)
  const pixels = new Uint8Array(heights.length * 4)
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x / 256, v = y / 256, i = y * 256 + x
      const tooth = noise(x, y, 256) - 0.5
      const low = grain(u, v, 8), fine = grain(u, v, 64)
      let h
      if (kind === 'skin') {
        const wrinkle = Math.sin(TAU * (5 * u + 14 * v + low * 0.52))
        const pore = smooth(0.6, 0.97, grain(u, v, 82))
        h = 0.6 - 0.44 * pore - 0.12 * wrinkle ** 12 + 0.12 * (fine - 0.5)
      } else if (kind === 'metal') {
        const scratch = Math.sin(TAU * (3 * u + 42 * v + 0.1 * low))
        h = 0.39 + 0.35 * grain(u, v, 17) - 0.35 * smooth(0.68, 1, fine)
          - 0.22 * scratch ** 16 * low + 0.13 * noise(0, y, 256)
      } else if (kind === 'leather') {
        const crease = Math.sin(TAU * (4 * u - 3 * v + low * 0.7))
        h = 0.31 + 0.42 * pebbles(u + 0.012 * low, v) - 0.19 * crease ** 14 + 0.12 * fine
      } else {
        const warp = TAU * (36 * u + 0.13 * low), weft = TAU * (32 * v + 0.08 * low)
        const over = 0.5 + 0.5 * Math.cos(warp / 2) * Math.cos(weft / 2)
        h = 0.54 + 0.27 * (over * Math.cos(warp) + (1 - over) * Math.cos(weft))
          + 0.05 * Math.sin(2 * warp + weft)
      }
      heights[i] = h + tooth * 0.075
      pixels[i * 4 + 2] = byte(0.5 + 0.92 * (0.55 - h) + 0.19 * tooth)
      pixels[i * 4 + 3] = byte(heights[i])
    }
  }
  const height = (x, y) => heights[(y & 255) * 256 + (x & 255)]
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = height(x - 1, y) - height(x + 1, y)
      const dy = height(x, y - 1) - height(x, y + 1)
      const scale = 0.5 / Math.hypot(dx, dy, 0.58)
      const i = 4 * (y * 256 + x)
      pixels[i] = byte(0.5 + dx * scale)
      pixels[i + 1] = byte(0.5 + dy * scale)
    }
  }
  return dataMap(kind + 'MicroTex', pixels, 256, 256, true)
}

function strandMap() {
  const pixels = new Uint8Array(256 * 512 * 4)
  for (let y = 0; y < 512; y++) {
    const v = y / 511
    // Store the longitudinal signal even in gaps. Mip filtering should
    // soften coverage without turning the ends of locks back into roots.
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4
      pixels[i + 1] = byte(v)
      pixels[i + 2] = 128
      pixels[i + 3] = 155
    }
    // Follow clumps first, then split the clumps into independent flyaways.
    for (let s = 0; s < 216; s++) {
      const tuft = Math.floor(s / 12), id = noise(s, 7, 256)
      const phase = TAU * noise(tuft, 5, 256)
      const end = 0.68 + 0.32 * noise(s, 22, 256)
      const taper = 1 - smooth(end - 0.18, end, v)
      if (taper <= 0) continue
      const root = 5 + (s + id) * 246 / 216
      const center = root + Math.sin(phase + 5 * v) * v * 7 + (id - 0.5) * v * v * 13
      const width = (1.15 + id * 0.85) * (1 - v * 0.54) * taper
      for (let x = Math.max(0, Math.floor(center - 3)); x <= Math.min(255, center + 3); x++) {
        const edge = smooth(0, 14, Math.min(x, 255 - x))
        const a = edge * taper * sat(width + 0.5 - Math.abs(x - center))
        if (a === 0) continue
        const i = (y * 256 + x) * 4
        pixels[i] = byte(a + (1 - a) * pixels[i] / 255)
        pixels[i + 1] = byte(v + (id - 0.5) * v * (1 - v) * 0.24)
        pixels[i + 2] = byte(id)
        pixels[i + 3] = byte(0.54 + 0.46 * noise(s, 14, 256))
      }
    }
  }
  return dataMap('Warrior locks RGBA', pixels, 256, 512, false, true)
}

// Both stages can be mounted at once. Release the procedural GPU allocations
// only after the final consumer goes away. Bridge-owned maps are never leased.
const cache = new Map()
function lookup(name, create) {
  if (!cache.has(name)) cache.set(name, { value: create() })
  return cache.get(name)
}

function detailArray() {
  // A single WebGL2 sampler for the hybrid keeps room for all six SH volumes,
  // DFG, PMREM, shadows, skin table and the legacy material inputs.
  const pixels = new Uint8Array(4 * 256 * 256 * 4)
  for (const [i, kind] of ['skin', 'metal', 'leather', 'cloth'].entries()) {
    pixels.set(lookup(kind, () => microMap(kind)).value.image.data, i * 256 * 256 * 4)
  }
  const tex = new THREE.DataArrayTexture(pixels, 256, 256, 4)
  tex.name = 'Abhimanyu micro layers'
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

let consumers = 0
function surfaceMaps(kind, material) {
  const maps = {}
  if (kind === 'skin' || kind === 'hybrid') {
    maps.uGowSkinLUT = lookup('lut', skinTable)
    maps.uGowDelightStrength = { value: kind === 'hybrid' ? 0.48 : 0 }
  }
  if (kind === 'banner') maps.uStandard=lookup('pataka',standards)
  if (kind === 'hair') maps.uGowHairAlpha = lookup('hair', strandMap)
  if (kind === 'hybrid') maps.uGowLayers = lookup('layers', detailArray)
  if (['skin', 'metal', 'cloth', 'leather','banner'].includes(kind)) {
    maps.uGowMicro = lookup(kind, () => microMap(kind))
  }
  if (Object.keys(maps).length) {
    consumers++
    const release = () => {
      material.removeEventListener('dispose', release)
      if (--consumers === 0) {
        for (const { value } of cache.values()) value.dispose()
        cache.clear()
      }
    }
    material.addEventListener('dispose', release)
  }
  return maps
}

// uv is always declared by WebGLProgram even when a material has no color map.
// Use the final view transform so skinning, morphs and nonuniform instances
// contribute to curvature and the rim in the same coordinate space.
const varyings = /* glsl */ `
  varying vec2 vGowUv;
  varying vec3 vGowWorldPos;
  varying vec3 vGowWorldNorm;
  varying vec3 vGowSurface;
  #ifdef GOW_EYE
    varying vec3 vGowEyeAxis;
  #endif
  #ifdef GOW_HAIR
    varying vec3 vGowFlow;
  #endif
`

const vertexData = /* glsl */ `
  #include <project_vertex>
  vGowUv = uv;
  vGowWorldPos = cameraPosition + mvPosition.xyz * mat3(viewMatrix);
  vGowWorldNorm = normalize(transformedNormal * mat3(viewMatrix));
  vGowSurface = gowSurface;
  #ifdef GOW_EYE
    vGowEyeAxis = dot(gowEyeDir, gowEyeDir) > 0.5 ? gowEyeDir : normal;
  #endif
  #ifdef GOW_HAIR
    vGowLock = gowLock;
    vGowFlow = mat3(modelViewMatrix) * gowFlow;
  #endif
`

const hairUniforms = /* glsl */ `
  varying float vGowLock;
  uniform sampler2D uGowHairAlpha;
  uniform float uGowAnisoHair;
  uniform float uGowFrameIndex;
  uniform float uGowTAA;
`

const hairCoverage = /* glsl */ `
  vec4 gowLocks = texture2D(uGowHairAlpha, vGowUv);
  float gowAlpha = gowLocks.r * diffuseColor.a;
  float gowIGN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float gowRotation = fract(uGowFrameIndex * 0.61803398875) * uGowTAA;
  float gowCut = uGowAnisoHair > 0.5 ? fract(gowIGN + gowRotation + vGowLock) : 0.49;
`

const hairTest = /* glsl */ `
  if (gowAlpha <= 0.0 || gowAlpha < gowCut) discard;
  diffuseColor.a = 1.0;
`

const surfaceHeader = /* glsl */ `
  uniform float uGowSkinSSS;
  uniform float uGowSpecOcclusion;
  uniform float uGowMicroDetail;
  uniform float uGowHeroRim;
  uniform float uGowGI3D;
  uniform vec3 uGowCameraPos;
  uniform vec2 uGowResolution;
  uniform vec3 uGowSunDir;
  uniform vec3 uGowSunColor;
  #ifdef GOW_BANNER
    uniform sampler2D uStandard;
    uniform vec4 uBreeze;
    float yarnWeight; vec3 sailTint;
  #endif

  #if defined(GOW_SKIN) || defined(GOW_HYBRID)
    #define GOW_TISSUE
    uniform sampler2D uGowSkinLUT;
    uniform float uGowDelightStrength;
    float gowCurvature, gowThickness;
  #endif
  #if defined(GOW_TISSUE) || defined(GOW_CLOTH) || defined(GOW_METAL) || defined(GOW_LEATHER) || defined(GOW_BANNER)
    #define GOW_DETAIL
    #ifdef GOW_HYBRID
      uniform highp sampler2DArray uGowLayers;
    #else
      uniform sampler2D uGowMicro;
    #endif
  #endif
  #ifdef GOW_HAIR
    vec3 gowStrand;
    float gowShift, gowTip, gowHairAO, gowGleam;
  #endif
  #ifdef GOW_EYE
    float gowCornea, gowTear;
  #endif
  float gowSkinMask, gowFabricMask;

  vec3 gowUnit(vec3 v) {
    return v * inversesqrt(max(1e-20, dot(v, v)));
  }

  // Invert the UV Jacobian, preserving the sign of mirrored charts. Select a
  // stable local frame at UV poles or when a triangle has collapsed UVs.
  mat3 gowFrame(vec3 p, vec3 n, vec2 st) {
    vec3 dx = dFdx(p), dy = dFdy(p);
    vec2 sx = dFdx(st), sy = dFdy(st);
    float det = sx.x * sy.y - sy.x * sx.y;
    vec3 b = (dy * sx.x - dx * sy.x) * sign(det);
    b -= n * dot(n, b);
    if (dot(b,b) < 1e-18) {
      vec3 axis = abs(n.y) < 0.95 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0);
      b = axis - n * dot(axis, n);
    }
    b = normalize(b);
    vec3 t = cross(b, n);
    if (dot(t, (dx * sy.y - dy * sx.y) * sign(det)) < 0.0) t = -t;
    return mat3(t, b, n);
  }

  #ifdef GOW_DETAIL
    vec3 gowRNM(mat3 frame, vec3 base, vec2 slope) {
      vec3 t = transpose(frame) * base + vec3(0.0, 0.0, 1.0);
      vec3 u = vec3(-slope, sqrt(max(0.001, 1.0 - dot(slope, slope))));
      return normalize(frame * (t * dot(t, u) / max(t.z, 0.001) - u));
    }
  #endif

  #ifdef GOW_HAIR
    // Interpolate across fibers, keeping the noise attached to the ribbon
    // as the camera moves. Attenuate each octave at its own pixel footprint.
    float gowFiberNoise(float u, float width) {
      vec2 cells = floor(u) + vec2(0.0, 1.0);
      vec2 h = fract(cells * 0.1031);
      h *= h + 33.33;
      h = fract((h + h) * h);
      float x = mix(h.x, h.y, smoothstep(0.0, 1.0, fract(u)));
      return (2.0 * x - 1.0) * (1.0 - smoothstep(0.38, 1.15, width));
    }

    float gowKajiya(vec3 tangentV, vec3 h, float exponent) {
      float th = dot(tangentV, h);
      float sinTH = sqrt(max(0.0, 1.0 - th * th));
      return pow(sinTH, exponent) * smoothstep(-0.85, 0.0, th);
    }
  #endif
`

// Wrap the physical closure, not the light loop. IncidentLight.color already
// includes distance, spot cones and PCSS. Swap just this light's contribution,
// preserving the other lights and r188's DFG-compensated GGX on conductors.
const directClosure = /* glsl */ `
  #if defined(GOW_TISSUE) || defined(GOW_CLOTH) || defined(GOW_HAIR) || defined(GOW_EYE) || defined(GOW_BANNER)
    void gowDirect(const in IncidentLight light, const in vec3 p, const in vec3 n,
                   const in vec3 v, const in vec3 coat, const in PhysicalMaterial m,
                   inout ReflectedLight result) {
      vec3 priorDiffuse = result.directDiffuse;
      vec3 priorSpecular = result.directSpecular;
      RE_Direct_Physical(light, p, n, v, coat, m, result);
      vec3 l = light.direction;
      vec3 h = gowUnit(v + l);
      float nl = dot(n, l);
      float nv = saturate(dot(n, v));
      float sun = smoothstep(0.94, 0.995, dot(l, mat3(viewMatrix) * uGowSunDir));

      #ifdef GOW_TISSUE
        if (gowSkinMask > 0.001) {
          if (uGowSkinSSS > 0.5) {
            vec4 tissue = textureLod(uGowSkinLUT, vec2(nl * 0.5 + 0.5, gowCurvature), 0.0);
            vec3 wrap = tissue.rgb + vec3(0.058,0.009,0.002) * tissue.a;
            float through = pow(clamp(dot(v, -l + n * 0.35), 0.0, 1.0), 2.8) * gowThickness;
            float edge = 0.12 + 0.88 * pow2(1.0 - nv);
            wrap += vec3(1.0,0.22,0.065) * through * edge * (0.28 + 0.72 * sun);
            vec3 fresnel = F_Schlick(m.specularColor, m.specularF90, saturate(dot(v,h)));
            vec3 scatter = BRDF_Lambert(m.diffuseContribution) * wrap * light.color * (1.0 - fresnel);
            result.directDiffuse = mix(result.directDiffuse, priorDiffuse + scatter, gowSkinMask);
          }
          PhysicalMaterial oil = m;
          oil.roughness = 0.22;
          vec3 tight = saturate(nl) * light.color * BRDF_GGX(l, v, n, oil);
          result.directSpecular = mix(result.directSpecular, priorSpecular + tight, 0.20 * gowSkinMask);
        }
      #endif

      #if defined(GOW_CLOTH) || defined(GOW_HYBRID)
        // Charlie normal distribution with Neubelt visibility for the nap.
        float invAlpha = 1.0 / (0.58 * 0.58);
        float sin2h = max(0.0, 1.0 - pow2(saturate(dot(n, h))));
        float charlie = (2.0 + invAlpha) * pow(sin2h, 0.5 * invAlpha) * RECIPROCAL_PI2;
        float cosine = saturate(nl);
        float vis = 0.25 / max(0.04, nv + cosine - nv * cosine);
        result.directSpecular += vec3(0.52,0.205,0.066) * light.color
          * (gowFabricMask * charlie * vis * cosine);
      #endif

      #ifdef GOW_HAIR
        if (uGowAnisoHair > 0.5) {
          vec3 t1 = normalize(gowStrand + (gowShift - 0.11) * n);
          vec3 t2 = normalize(gowStrand + (0.82 * gowShift + 0.17) * n);
          float sharp = gowKajiya(t1, h, 48.0);
          float wide = gowKajiya(t2, h, 17.0);
          vec3 auburn = mix(vec3(0.043,0.014,0.005), vec3(0.082,0.031,0.010), gowTip);
          vec3 sheen = gowGleam * (vec3(0.079,0.062,0.039) * sharp + auburn * wide);
          float gate = smoothstep(-0.32, 0.62, nl) * smoothstep(0.0, 0.32, nv);
          float scatter = gowTip * pow(saturate(dot(-v,l)), 3.0) * (1.0 - abs(nl)) * sun;
          result.directSpecular = priorSpecular + light.color * gowHairAO *
            (sheen * gate + vec3(0.14,0.054,0.014) * scatter);
        }
      #endif

      #ifdef GOW_BANNER
        // Single scattering through dyed yarn. Let a fold lower its own
        // flux at grazing angles. Metal-wrapped threads block more light.
        float back=saturate(-nl);
        float across=pow(saturate(dot(-l,v)),6.);
        float path=.582/(back+.169)+.53/(nv+.218);
        float trans=exp(-path*yarnWeight);
        vec3 transmission=sailTint*trans*(.075+.274*across);
        float shine=exp(-abs(nl)*3.54)*(.2+.8*pow2(1.-nv));
        vec3 tint=mix(sqrt(max(m.diffuseColor,vec3(0.))),vec3(1.),.54);
        result.directDiffuse+=light.color*transmission*back*uBreeze.z;
        result.directSpecular+=light.color*tint*(.0143*shine+.0018*back)*uBreeze.z;
      #endif
      #ifdef GOW_EYE
        // The high window reflects in the cornea above the refracted iris.
        // A finite source keeps the glint resolved when GGX is subpixel.
        float nh = saturate(dot(n, h));
        float glint = 3.4 * smoothstep(0.9984, 0.99972, nh) + 0.18 * pow(nh, 230.0);
        float bead = exp(-28.0 * pow2(n.x - h.x));
        result.directSpecular += light.color * (gowCornea * glint * saturate(nl)
          + gowTear * (0.085 + 0.47 * bead) * saturate(l.z));
      #endif
    }
    #undef RE_Direct
    #define RE_Direct gowDirect
  #endif
`

const eyeSurface = /* glsl */ `
  // The local normal encodes gaze even on skinned eyes whose origin is at
  // the feet. Bend the incident view ray into the corneal chamber.
  vec3 gowPole = normalize(vGowEyeAxis);
  mat3 gowEyeFrame = gowFrame(-vViewPosition, nonPerturbedNormal, gowPole.xy);
  vec3 gowEyeView = transpose(gowEyeFrame) * normalize(vViewPosition);
  vec3 gowRay = refract(-gowEyeView, vec3(0.0, 0.0, 1.0), 1.0 / 1.376);
  vec2 gowIris = gowPole.xy + gowRay.xy * (0.105 / max(0.4, -gowRay.z));
  float gowRadius = length(gowIris) / 0.54;
  float gowAngle = atan(gowIris.y, gowIris.x + 1e-7);
  float gowAA = clamp(fwidth(gowRadius), 0.004, 0.065);
  float gowFibers = sin(71.0 * gowAngle + 3.0 * sin(11.0 * gowAngle + gowRadius));
  float gowFine = sin(173.0 * gowAngle + 7.0 * gowRadius + 2.0 * gowFibers);
  float gowBand = sin(27.0 * gowAngle + 1.6 * sin(gowAngle * 9.0));
  float gowStriae = 0.54 + (0.16 * gowFibers + 0.13 * gowFine + 0.14 * gowBand)
    * (1.0 - smoothstep(0.015, 0.07, gowAA));
  vec3 gowStroma = mix(vec3(0.045,0.011,0.003), vec3(0.41,0.169,0.034), gowStriae);
  gowStroma *= 1.1 - 0.58 * smoothstep(0.52, 0.94, gowRadius);
  float gowRing = gowRadius - 0.51 - 0.033 * gowBand - 0.018 * gowFibers;
  gowStroma += vec3(0.165,0.067,0.01) * exp(-650.0 * gowRing * gowRing);
  gowStroma = mix(vec3(0.002,0.001,0.0006), gowStroma,
                  smoothstep(0.344 - gowAA, 0.355 + gowAA, gowRadius));
  gowStroma = mix(gowStroma, vec3(0.021,0.009,0.006), smoothstep(0.85, 0.97, gowRadius));
  float gowEdge = 1.0 - smoothstep(0.0, 0.75, gowPole.z);
  float gowVessels = pow(abs(sin(19.0 * gowAngle + sin(47.0 * gowPole.z))), 22.0);
  vec3 gowWhite = mix(vec3(0.81,0.715,0.57), vec3(0.53,0.27,0.20),
                      gowEdge * (0.5 + 0.18 * gowVessels));
  gowWhite *= 1.0 - 0.66 * gowEdge - 0.16 * max(gowPole.y, 0.0);
  float gowLimbus = smoothstep(0.99 - gowAA, 1.02 + gowAA, gowRadius);
  gowCornea = (1.0 - gowLimbus) * step(0.0, gowPole.z);
  diffuseColor.rgb = mix(gowWhite, gowStroma, gowCornea);
  float gowLid = gowPole.y + 0.58 - 0.33 * pow2(gowPole.x);
  float gowWetWidth = max(0.012, 0.65 * fwidth(gowLid));
  gowTear = (1.0 - smoothstep(0.002, 0.009 + gowWetWidth, abs(gowLid)))
    * smoothstep(0.43, 0.78, gowPole.z);
  metalnessFactor = 0.0;
  roughnessFactor = 0.045;
`

const surfaceInputs = /* glsl */ `
  float gowAO = 1.0 - 0.86 * saturate(vGowSurface.z);
  #ifdef USE_AOMAP
    #ifdef GOW_ORM
      gowAO *= saturate(1.0 + (gowORM.r - 1.0) * aoMapIntensity);
    #else
      gowAO *= saturate(1.0 + (texture2D(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity);
    #endif
  #endif
  gowSkinMask = 0.0;
  gowFabricMask = 0.0;
  float gowMetalMask = 0.0;
  #ifdef GOW_HYBRID
    vec3 gowAlbedo = diffuseColor.rgb;
    float gowLuma = dot(gowAlbedo, vec3(0.2126, 0.7152, 0.0722));
    gowMetalMask = smoothstep(0.32, 0.58, metalnessFactor);
    // Gate chromaticity in linear light. Dark crown, indigo and saturated
    // saffron have no epidermal lobe, even on the combined head/body atlas.
    float gowWarm = smoothstep(0.0, 0.035, gowAlbedo.r - 1.15 * gowAlbedo.b);
    gowWarm *= smoothstep(0.060, 0.105, gowLuma);
    gowWarm *= smoothstep(0.08, 0.23, gowAlbedo.b / max(gowAlbedo.r, 0.001));
    gowSkinMask = (1.0 - gowMetalMask) * gowWarm;
    gowFabricMask = clamp(1.0 - gowMetalMask - gowSkinMask, 0.0, 1.0);
    // Compress only the high end of the legacy atlas. A common RGB gain
    // preserves hue and leaves the entire midtone range alone.
    float gowPeak = max3(gowAlbedo);
    float gowExcess = max(gowPeak - 0.43, 0.0);
    float gowKnee = 0.43 + gowExcess / (1.0 + 5.0 * gowExcess);
    diffuseColor.rgb *= mix(1.0, min(1.0, gowKnee / max(gowPeak, 0.001)),
                            uGowDelightStrength * gowSkinMask);
  #elif defined(GOW_SKIN)
    gowSkinMask = 1.0;
  #elif defined(GOW_METAL)
    gowMetalMask = 1.0;
    // The antique bronze set includes a mostly oxidized dielectric top
    // layer. Reveal the underlying conductor through its authored B channel.
    metalnessFactor = 0.76 + 0.24 * metalnessFactor;
  #elif defined(GOW_CLOTH)
    gowFabricMask = 1.0;
    diffuseColor.rgb *= 1.0 - 0.22 * saturate(vGowSurface.z);
  #elif defined(GOW_BANNER)
    // Wear follows the yarn in pattern space, staying put in a gust.
    vec2 mark=vGowSurface.xy;
    float pattern=floor(vGowSurface.z+.5);
    float stream=step(5.5,pattern)*(1.-step(7.5,pattern));
    float device=pattern>7.5?6.:pattern;
    vec2 size=vec2(4.,2.);
    vec2 cell=vec2(mod(device,4.),floor(device/4.));
    vec3 silk=textureGrad(uStandard,(clamp(mark,.012,.988)+cell)/size,
       dFdx(mark)/size,dFdy(mark)/size).rgb;
    float limit=max(abs(mark.x-.5),abs(mark.y-.5));
    silk*=(1.-stream)*(1.-smoothstep(.426,.492,limit));
    float gowBand = min(min(vGowUv.y, 1.0-vGowUv.y),vGowUv.x*2.);
    float gowBlur = max(fwidth(gowBand)*.52,.0024);
    float thread=cos(vGowUv.x*275.)*cos(vGowUv.y*179.);
    float laceAA=1.-smoothstep(.002,.023,fwidth(vGowUv.x));
    float inside=abs(gowBand-.067);
    float stitch=1.-smoothstep(.013,.017+gowBlur,inside);
    float detail=1.-smoothstep(.001,.004+gowBlur,abs(inside-.034));
    float gilt=max(silk.r,min(1.,stitch*(.86+.14*thread*laceAA)+detail*.83));
    gilt=mix(gilt,step(6.5,pattern)*.83+.165*stitch,stream);
    float gowGilt=saturate(gilt+silk.g);
    // Both sides use the local drape of the displaced cloth. The tint along
    // the fly accounts for the thinner, weathered warp near its torn edges.
    vec3 foldN = normalize(cross(dFdx(vGowWorldPos), dFdy(vGowWorldPos)));
    normal = normalize(mix(normal,mat3(viewMatrix)*foldN,.157));
    float wear = .26*smoothstep(.62,1.,vGowUv.x)+.15*smoothstep(.36,.5,abs(vGowUv.y-.5));
    float selvage = 1. - smoothstep(.004,.008+gowBlur*.46,abs(gowBand-.028));
    float dyeRun=.611*sin(19.*vGowUv.x+6.*sin(15.*vGowUv.y)+1.31*pattern)+
                 .389*cos(32.12*vGowUv.y+cos(12.1*vGowUv.x));
    float fade=smoothstep(.27,.94,vGowUv.x)*(.471+.386*dyeRun);
    float fibre=texture2D(uGowMicro,vGowUv*vec2(.871,.649)+.273*pattern).b;
    float mottled=clamp(.5+1.59*(fibre-.5)+.25*dyeRun,.0,1.);
    wear=clamp(.69*wear+.264*fade+.103*mottled,.0,.94);
    vec3 brocade=mix(vec3(.904,.436,.092),vec3(.823,.843,.748),silk.g);
    vec3 dye=mix(diffuseColor.rgb,vec3(.061,.014,.007),.181);
    diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.791+.331*mottled+.127*dyeRun),uBreeze.w);
    float missing=smoothstep(.62,1.,mottled)*smoothstep(.167,.656,wear);
    gowGilt*=1.-.61*missing*uBreeze.w;
    diffuseColor.rgb = mix(diffuseColor.rgb,brocade,saturate(.94*gowGilt+.23*selvage));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.007,.098,.12),silk.b);
    roughnessFactor-=.434*gowGilt+.44*silk.b;
    metalnessFactor+=.56*gowGilt+.14*silk.b;
    float shadowFold=clamp(1.+1.47*vSilkFold,.27,1.);
    diffuseColor.rgb *= shadowFold*(1.-wear+.057*cos(vGowUv.y*32.));
    diffuseColor.rgb += vec3(.093,.049,.021)*wear*shadowFold;
    yarnWeight=(.974-.458*wear+.321*mottled)*(1.-.341*stream)+1.872*gowGilt;
    sailTint=mix(dye,brocade,.437*gowGilt)*shadowFold;
    sailTint+=vec3(.037,.017,.009)*wear;
    gowFabricMask=.83;
  #endif
  #ifdef GOW_TISSUE
    float gowBend = clamp(length(fwidth(vGowWorldNorm)) /
                    max(length(fwidth(vGowWorldPos)), 1e-4) * 0.14, 0.05, 0.96);
    gowCurvature = max(vGowSurface.x, smoothstep(0.0, 1.0, gowBend));
    gowThickness = max(vGowSurface.y, 0.08 + 0.26 * gowBend);
    roughnessFactor = mix(roughnessFactor, 0.50 + 0.12 * (roughnessFactor - 0.5), gowSkinMask);
    metalnessFactor *= 1.0 - gowSkinMask;
  #endif
  #ifdef GOW_DETAIL
    float gowDistance = distance(vGowWorldPos, uGowCameraPos);
    float gowAmount = uGowMicroDetail * (1.0 - smoothstep(1.5, 7.5, gowDistance));
    vec4 gowD;
    #ifdef GOW_HYBRID
      vec4 gowPores = texture(uGowLayers, vec3(vGowUv * 11.0, 0.0));
      vec4 gowHammer = texture(uGowLayers, vec3(vGowUv * 8.0, 1.0));
      vec4 gowGrain = texture(uGowLayers, vec3(vGowUv * 7.0, 2.0));
      vec4 gowWeave = texture(uGowLayers, vec3(vGowUv * 12.0, 3.0));
      vec4 gowTextile = mix(gowGrain, gowWeave, smoothstep(0.43, 0.78, roughnessFactor));
      gowD = gowPores * gowSkinMask + gowHammer * gowMetalMask + gowTextile * gowFabricMask;
    #else
      gowD = texture2D(uGowMicro, vGowUv * vec2(6.0, 3.0));
    #endif
    mat3 gowBasis = gowFrame(-vViewPosition, nonPerturbedNormal, vGowUv);
    float gowStrength = 0.54 - 0.26 * gowSkinMask - 0.14 * gowMetalMask;
    vec2 gowSlope = (gowD.rg * 2.0 - 1.0) * (gowAmount * gowStrength);
    normal = gowRNM(gowBasis, normal, gowSlope);
    roughnessFactor += (gowD.b - 0.5) * gowAmount * (0.53 - 0.27 * gowSkinMask);
    float gowPit = 1.0 - smoothstep(0.05, 0.54, gowD.a);
    gowAO *= 1.0 - gowPit * gowAmount * (0.22 - 0.13 * gowSkinMask);
    float gowPatina = (1.0 - gowAO) * (0.22 + 0.38 * gowPit * gowAmount);
    float gowWear = smoothstep(0.58, 0.86, gowD.a) * gowAO * gowAmount;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.38,0.76,0.68), gowMetalMask * gowPatina);
    diffuseColor.rgb *= 1.0 + gowMetalMask * gowWear * 0.20;
    roughnessFactor = clamp(roughnessFactor - 0.105 * gowWear * gowMetalMask, 0.12, 0.97);
  #endif
  #ifdef GOW_HAIR
    // Interpolate the spline tangent across triangle boundaries, then
    // project it onto the fluttering ribbon. Authored hair uses its UVs.
    vec3 gowAlong = vGowFlow - normal * dot(vGowFlow, normal);
    gowStrand = dot(gowAlong, gowAlong) > 1e-10
      ? normalize(gowAlong) : gowFrame(-vViewPosition, normal, vGowUv)[1];
    float gowU = vGowUv.x + 0.024 * sin(5.0 * vGowUv.y + 13.0 * vGowLock);
    float gowWidth = fwidth(gowU);
    float gowClump = gowFiberNoise(4.0 * gowU + 37.0 * vGowLock, 4.0 * gowWidth);
    float gowSilk = gowFiberNoise(17.0 * gowU + 71.0 * vGowLock, 17.0 * gowWidth);
    float gowFine = gowFiberNoise(83.0 * gowU + 19.0 * vGowLock, 83.0 * gowWidth);
    float gowId = gowLocks.b - 0.5;
    float gowCard = vGowLock - 0.5;
    gowShift = 0.44 * gowCard + 0.52 * gowId + 0.17 * gowClump + 0.12 * gowSilk + 0.08 * gowFine;
    gowGleam = mix(0.45, 1.15, saturate(0.5 + 0.96 * gowId + 0.32 * gowCard
      - 0.31 * gowClump + 0.39 * gowSilk - 0.23 * gowFine));
    gowTip = smoothstep(0.0, 1.0, gowLocks.g + 0.06 * gowCard + 0.035 * gowClump);
    gowHairAO = mix(0.51, 1.0, gowTip) * mix(0.65, 1.0, gowLocks.a);
    // Linear reflectance ratios for espresso (#22140d) to chestnut (#3c2214).
    #ifndef USE_MAP
      diffuseColor.rgb *= mix(vec3(1.0), vec3(2.825,2.287,1.738), gowTip);
    #endif
    diffuseColor.rgb *= gowHairAO * (1.0 + 0.24 * gowCard + 0.19 * gowId);
    roughnessFactor = mix(0.91, 0.59, uGowAnisoHair);
    metalnessFactor = 0.0;
    gowAO *= gowHairAO;
  #endif
`

const surfaceLighting = /* glsl */ `
  float gowNV = saturate(dot(geometryNormal, geometryViewDir));
  #if defined(GOW_CLOTH) || defined(GOW_HYBRID)
    reflectedLight.indirectSpecular += vec3(0.16,0.048,0.013) * gowFabricMask *
      IBLSheenBRDF(geometryNormal, geometryViewDir, 0.58) * (0.36 + 0.64 * uGowGI3D);
  #endif
  #ifdef GOW_BANNER
    vec3 gowV=gowUnit(uGowCameraPos-vGowWorldPos);
    float back=pow(saturate(dot(-gowV,uGowSunDir)),3.);
    float forward=abs(dot(geometryNormal,mat3(viewMatrix)*uGowSunDir));
    vec3 skyLeak=sailTint*(vec3(.121,.127,.142)+vec3(.861,.411,.178)*back)*(.25+.75*forward);
    reflectedLight.indirectDiffuse+=skyLeak*exp(-.6*yarnWeight)*(.71+.29*uBreeze.z);
  #endif
  #ifdef GOW_RIM
    vec3 gowN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
    vec3 gowV = gowUnit(uGowCameraPos - vGowWorldPos);
    float gowFresnel = pow(1.0 - gowNV, 3.25);
    float gowBack = pow2(saturate(dot(-gowV, uGowSunDir)));
    float gowAmber = smoothstep(-0.22, 0.42, dot(gowN, uGowSunDir)) * (0.045 + 0.225 * gowBack);
    #ifdef KURA_SOLAR_SHADOW
      gowAmber *= kuraSunVisibility;
    #endif
    float gowCool = smoothstep(0.03, 0.91, dot(gowN, normalize(vec3(-0.92,0.28,0.19))));
    reflectedLight.indirectSpecular += uGowHeroRim * gowFresnel *
      (uGowSunColor * gowAmber + vec3(0.043,0.069,0.117) * gowCool * (0.65 + 0.35 * uGowGI3D));
  #endif

  // Own this one chunk so stock AO cannot silently reapply specular
  // occlusion when the switch is off. r188's computeSpecularOcclusion is
  // Lagarde's saturate(pow(NdotV+ao, exp2(-16*roughness-1))-1+ao).
  reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(gowAO, material.diffuseContribution);
  if (uGowSpecOcclusion > 0.5) {
    reflectedLight.indirectSpecular *= computeSpecularOcclusion(gowNV, gowAO, material.roughness);
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= computeSpecularOcclusion(
        saturate(dot(geometryClearcoatNormal, geometryViewDir)), gowAO, material.clearcoatRoughness);
    #endif
    #ifdef USE_SHEEN
      sheenSpecularIndirect *= gowAO;
    #endif
  }
`

function hookWind(shader) {
  Object.assign(shader.uniforms,windTextures)
  shader.fragmentShader = 'varying float vSilkFold;\n' + shader.fragmentShader
  shader.vertexShader = flutter+'uniform float uGowTime; varying float vSilkFold;\n' +
    shader.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n objectNormal=silkNormal(uGowTime);')
        .replace('#include <begin_vertex>', standardWind)
}

function coverageDepth(kind, maps) {
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide,
  })
  depth.name = 'Kurukshetra ' + kind + ' shadow'
  depth.defaultAttributeValues = { gowLock: [0.5] }
  depth.customProgramCacheKey = () => 'gow-depth-r188-' + kind
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, live, maps)
    if (kind === 'banner') {
      shader.vertexShader='attribute vec3 gowSurface;\n'+shader.vertexShader
      return hookWind(shader)
    }
    shader.vertexShader = 'varying vec2 vGowUv; attribute float gowLock; varying float vGowLock;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vGowUv = uv; vGowLock = gowLock;')
    shader.fragmentShader = 'varying vec2 vGowUv;\n' + hairUniforms +
      shader.fragmentShader.replace('#include <alphahash_fragment>', hairCoverage + hairTest)
  }
  return depth
}

function namedSurface(name) {
  if (/mat_hair_|hair_?card/i.test(name)) return 'hair'
  if (/mat_skin_/i.test(name)) return 'skin'
  if (/mat_eye_/i.test(name)) return 'eye'
  if (/mat_metal_|gow_(?:antiquebronze|burnishedgold|damascussteel)/i.test(name)) return 'metal'
  if (/mat_leather_|gow_(?:weatheredleather|indigoshieldleather)/i.test(name)) return 'leather'
  if (/mat_cloth_|gow_arrowfeather/i.test(name)) return 'cloth'
  if (/mat_banner_/i.test(name)) return 'banner'
  if (/mat_stone_/i.test(name)) return 'stone'
}

function classify(mat, meshName) {
  if (/hair_?card/i.test(meshName)) return 'hair'
  // A group can have one mesh name and several explicit material slots.
  const kind = namedSurface(mat.name) ?? namedSurface(meshName)
  if (kind) return kind
  const legacy = /abhimanyu_(?:(?:head|body)pbr|gow(?:head|body))/i
  return legacy.test(mat.name) || legacy.test(meshName) ? 'hybrid' : 'base'
}

const installed = new WeakMap()

function install(material, kind, giBridge, froxelFog) {
  if (installed.has(material)) return material
  const hair = kind === 'hair', banner = kind === 'banner'
  const rim = !['base', 'stone', 'banner'].includes(kind)
  const packed = material.aoMap && material.aoMap === material.roughnessMap &&
    material.aoMap === material.metalnessMap
  if (hair || banner) {
    material.side = material.shadowSide = THREE.DoubleSide
    material.transparent = material.alphaHash = material.alphaToCoverage = false
    material.alphaTest = 0
    material.depthWrite = true
  }
  if (hair) {
    material.visible = true
    material.opacity = 1 // coverage comes from the card maps in both passes
    material.roughness = 0.56
    material.metalness = 0
    if (!material.map && material.color.getHex() === 0xffffff) material.color.setHex(0x22140d)
  }
  if (kind === 'eye') {
    material.roughness = 0.045
    material.metalness = 0
    if (material.isMeshPhysicalMaterial) {
      material.ior = 1.376
      material.transmission = 0 // iris parallax is analytic
    }
  }

  const giOpts = { sss: 0, rimSpec: 0, bounceBoost: rim ? 1.08 : 0.92 }
  giBridge?.injectGI?.(material, giOpts)
  const prevCompile = material.onBeforeCompile
  const prevKey = material.customProgramCacheKey?.bind(material)
  const defaultKey = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
    ? prevKey() : null
  // Froxels are composited from depth by the renderer. All surfaces, including
  // the surviving hashed strands, write ordinary opaque depth for that pass.
  const maps = surfaceMaps(kind, material)
  const depth = hair || banner ? coverageDepth(kind, maps) : null
  const variant = '#define GOW_' + kind.toUpperCase() + '\n' +
    (rim ? '#define GOW_RIM\n' : '') + (packed ? '#define GOW_ORM\n' : '')
  material.defaultAttributeValues = {
    ...material.defaultAttributeValues, gowSurface: [0, 0, 0], gowEyeDir: [0, 0, 0], gowLock: [0.5],
    gowFlow: [0, 0, 0],
  }
  material.onBeforeCompile = function (shader, renderer) {
    prevCompile?.call(material, shader, renderer)
    Object.assign(shader.uniforms, live, maps)
    if (banner) hookWind(shader)
    const attributes = 'attribute vec3 gowSurface;\n' +
      (hair ? 'attribute float gowLock; varying float vGowLock; attribute vec3 gowFlow;\n' : '') +
      (kind === 'eye' ? 'attribute vec3 gowEyeDir;\n' : '')
    shader.vertexShader = variant + attributes + varyings +
      shader.vertexShader.replace('#include <project_vertex>', vertexData)
    let fragment = shader.fragmentShader
    if (packed) {
      fragment = fragment
        .replace('#include <roughnessmap_fragment>', `
          vec3 gowORM = texture2D(roughnessMap, vRoughnessMapUv).rgb;
          float roughnessFactor = roughness * gowORM.g;`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * gowORM.b;')
    }
    // Calculate UV derivatives on complete pixel quads before rejecting
    // stochastic samples. A discarded neighbor must not rotate the strand.
    if (hair) fragment = fragment.replace('#include <alphahash_fragment>', hairCoverage)
    const inputs = surfaceInputs + (kind === 'eye' ? eyeSurface : '')
    const cornea = kind === 'eye' ? `
      material.roughness = 0.045;
      material.specularColor = material.specularColorBlended = vec3(0.025);` : ''
    shader.fragmentShader = variant + varyings + (hair ? hairUniforms : '') + surfaceHeader + fragment
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + directClosure)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + inputs)
      .replace('#include <lights_physical_fragment>', (hair ? hairTest : '') +
        '#include <lights_physical_fragment>\n' + cornea)
      .replace('#include <aomap_fragment>', surfaceLighting)
  }
  material.customProgramCacheKey = () => (defaultKey ?? prevKey?.() ?? '') + '|gow-r188|' + variant
  installed.set(material, { kind, depth })
  material.needsUpdate = true
  return material
}

// The legacy talwar, quiver and dhal have no UVs. A projection onto the
// largest two local axes gives them stable grain even while the hand moves.
function ensureUVs(geometry) {
  if (!geometry.attributes.uv && geometry.attributes.position) {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const size = geometry.boundingBox.getSize(new THREE.Vector3()).toArray()
    const min = geometry.boundingBox.min.toArray()
    const [a, b] = [0, 1, 2].sort((i, j) => size[j] - size[i])
    const pos = geometry.attributes.position
    const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2)
    const w = Math.max(size[a], 1e-5), h = Math.max(size[b], 1e-5)
    if (pos.itemSize === 3 && !pos.normalized && !pos.isInterleavedBufferAttribute && pos.array instanceof Float32Array) {
      const xyz = pos.array
      for (let i = 0, j = 0; i < xyz.length; i += 3) {
        uv.array[j++] = (xyz[i + a] - min[a]) / w
        uv.array[j++] = (xyz[i + b] - min[b]) / h
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getComponent(i, a) - min[a]) / w, (pos.getComponent(i, b) - min[b]) / h)
      }
    }
    geometry.setAttribute('uv', uv)
  }
  if (geometry.attributes.uv && !geometry.attributes.uv1) {
    // A fallback coordinate channel has identical static data. Both GL
    // attribute locations can bind the same buffer. Authored second UVs
    // stay untouched, and animated coordinates still get their own copy.
    const uv = geometry.attributes.uv
    geometry.setAttribute('uv1', uv.usage === THREE.StaticDrawUsage ? uv : uv.clone())
  }
}

export const upgradeGoWMaterials = (...args) => finishSteps(materialSteps(...args))
export const prepareMaterials = (...args) => buildSteps(materialSteps(...args))

function* materialSteps(root, giBridge, froxelFog, toggles = {}) {
  if (arguments.length >= 4) {
    updateMaterialUniforms(live.uGowTime.value, null, toggles, live.uGowFrameIndex.value)
  }
  // Resolve sharing before install changes side, color or the compile hooks.
  // A single anonymous GLB material may serve both armor and hair cards.
  const variants = new Map(), slots = []
  const objects = []
  root.traverse(obj => {
    if (obj.isMesh && obj.material && !obj.userData.portraitPiece) objects.push(obj)
  })
  for (const obj of objects) {
    ensureUVs(obj.geometry)
    yield
    const upgrade = src => {
      if (!src) return src
      const kind = classify(src, obj.name)
      if (!variants.has(src)) variants.set(src, new Map())
      const byKind = variants.get(src)
      let material = byKind.get(kind)
      if (!material) {
        material = src
        if (!src.isMeshStandardMaterial) {
          material = new THREE.MeshStandardMaterial({
            name: src.name, color: src.color ?? 0xffffff, map: src.map ?? null,
            side: src.side, vertexColors: src.vertexColors, opacity: src.opacity,
            alphaMap: src.alphaMap ?? null, alphaTest: src.alphaTest, transparent: src.transparent,
          })
        } else if (installed.has(src) ? installed.get(src).kind !== kind : byKind.size > 0) {
          material = src.clone()
          if (installed.has(src)) delete material.userData._giInjected
        }
        if (material !== src && !installed.has(src)) {
          // Three's Material.copy intentionally skips these callbacks.
          material.onBeforeCompile = src.onBeforeCompile
          material.customProgramCacheKey = src.customProgramCacheKey
        }
        byKind.set(kind, material)
      }
      slots.push({ obj, material, kind })
      return material
    }
    obj.material = Array.isArray(obj.material) ? obj.material.map(upgrade) : upgrade(obj.material)
  }
  // Avoid building all four procedural micro maps in the same task
  // when the first hybrid material asks for its array texture.
  if (slots.some(row => row.kind === 'hybrid')) {
    for (const kind of ['skin', 'metal', 'leather', 'cloth']) {
      lookup(kind, () => microMap(kind))
      yield
    }
  }
  for (const { obj, material, kind } of slots) {
    install(material, kind, giBridge, froxelFog)
    yield
    const { depth } = installed.get(material)
    if (depth) obj.customDepthMaterial = depth
    if (kind === 'hair' && !obj.userData.legacyHairCard) obj.visible = true
  }
  return root
}

export function createCalibrationMaterials(giBridge, froxelFog) {
  const loader = new THREE.TextureLoader()
  const texture = (name, channel) => {
    const borrowed = giBridge?.textures?.[name]?.[channel]
    if (borrowed) return borrowed
    const tex = loader.load('/charge-ultra/tex/' + name + '_' + channel + '.png')
    tex.flipY = false
    tex.colorSpace = channel === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    return tex
  }
  function pbr(name, intensity) {
    const orm = texture(name, 'orm')
    return {
      map: texture(name, 'albedo'), normalMap: texture(name, 'normal'),
      normalScale: new THREE.Vector2(intensity, intensity),
      roughnessMap: orm, metalnessMap: orm, aoMap: orm, aoMapIntensity: 0.66,
    }
  }
  function make(name, params) {
    const mat = new THREE.MeshPhysicalMaterial({ name, ...params })
    return install(mat, classify(mat, ''), giBridge, froxelFog)
  }
  const bronze = pbr('bronze', 0.56)
  return {
    skin: make('MAT_Skin_Head', {
      color: 0x99704b, roughness: 0.5, ior: 1.42, specularIntensity: 0.78,
    }),
    eye: make('MAT_Eye_Cornea', { ior: 1.376, roughness: 0.045 }),
    hair: make('MAT_Hair_Cards', { color: 0x22140d, roughness: 0.59, envMapIntensity: 0.7 }),
    bronze: make('MAT_Metal_Bronze', {
      ...bronze, color: new THREE.Color(2.6, 1.78, 1.14), metalness: 1, roughness: 0.51,
    }),
    gold: make('MAT_Metal_Gold', {
      ...bronze, color: new THREE.Color(5.3, 3.82, 1.44), metalness: 1, roughness: 0.32,
      normalScale: new THREE.Vector2(0.26, 0.26), aoMapIntensity: 0.45,
    }),
    leather: make('MAT_Leather_Strap', {
      color: 0x813f25, roughness: 0.55, metalness: 0.035, ior: 1.49,
    }),
    cloth: make('MAT_Cloth_Sash', {
      ...pbr('cloth', 0.53), color: new THREE.Color(1.19, 0.073, 0.40),
      roughness: 0.89, metalness: 0, side: THREE.DoubleSide,
    }),
    stone: make('MAT_Stone_Basalt', {
      color: 0x36333a, normalMap: texture('earth', 'normal'), normalScale: new THREE.Vector2(0.37, 0.37),
      aoMap: texture('earth', 'orm'), aoMapIntensity: 0.37, roughness: 0.79,
    }),
    neutralGray: make('Reference 18 percent', { color: new THREE.Color(0.18, 0.18, 0.18), roughness: 0.65 }),
    chrome: make('Reference polished silver', { color: 0xf2ede6, metalness: 1, roughness: 0.075 }),
  }
}


// Preserve the authored cutout UV atlas. The V derivative follows each curl
// and supplies its tangent without allocating a second set of hair cards.
export function prepareSkin(material,bridge) {
  return install(material,'skin',bridge,null)
}
import {bundle,strandLight,strandCoverage,strandSky} from './akasha/fibre-light.mjs'
const hairResponse=new THREE.Vector4(1.656,1.04,1.492,1.23)
export function updatePortraitHair(original,bridge) {
  const m=original.clone()
  bridge.injectGI(m,{rimSpec:0,bounceBoost:.9})
  const prev=m.onBeforeCompile, oldKey=m.customProgramCacheKey()
  m.userData.hairResponse=hairResponse
  m.customProgramCacheKey=()=>oldKey+'|portrait-wave'
  m.onBeforeCompile=function (s,r) {
    prev.call(m,s,r)
    s.uniforms.uWaveShine=live.uGowAnisoHair
    s.uniforms.uCurl={value:hairResponse}
    s.uniforms.coilFrame=live.uGowFrameIndex
    s.uniforms.coilAA=live.uGowTAA
    s.vertexShader='attribute vec3 coil; varying vec3 comb; varying float escape;\n'+s.vertexShader
     .replace('#include <begin_vertex>',`#include <begin_vertex>
      comb=mat3(modelViewMatrix)*coil;
      vec3 scalp=(position-vec3(0.,1.669,-.014))*vec3(8.8,7.44,7.48);
      escape=smoothstep(.73,1.14,length(scalp));
     `)
    s.fragmentShader=bundle+s.fragmentShader
     .replace('#include <lights_physical_pars_fragment>',strandLight)
     .replace('#include <alphatest_fragment>',strandCoverage)
     .replace('#include <aomap_fragment>',strandSky)
  }
  return m
}
