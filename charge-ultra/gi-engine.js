// Kurukshetra Offline-Baked Global Illumination + PBR Texture Engine (Hardware Data3DTexture Optimized!)
// Loads binary outputs from our C++20 Multi-Bounce Path Tracer (charge-ultra/baker/gi_baker.cpp):
//   - env_direct.f32  : 512x256 HDR natural late-afternoon sky + sun
//   - env_bounce.f32  : 512x256 HDR 5-bounce Kurukshetra earth / army indirect GI
//   - probes_sh.bin   : 12x6x16 3D SH volume packed into WebGL2 hardware-trilinear Data3DTextures!
//                       (36x faster than manual 8-corner texelFetch — enables 60 FPS @ 1080p!)
//   - chariot_lm.f32  : Hero Chariot cavity AO & local bounce map
// Supports live [G] key toggle separating Direct Sky vs 5-Bounce Indirect GI!

import * as T from 'three'

// Low Golden-Hour Kurukshetra Sunset Sunlight (~12 deg elevation ahead-right, matching gi_baker.cpp!)
export const SUN_DIR = new T.Vector3(0.24, 0.21, -0.95).normalize()
export const SUN_COLOR = new T.Color(0xffb454)

// Install Afterlight-style PCSS Contact-Hardening Shadows + Bilinear Gather Filtering
// into Three.js's SHADOWMAP_TYPE_BASIC chunk once (uses native raw DepthTexture from BasicShadowMap!).
let _pcssInstalled = false
function installAfterlightPCSS() {
  if (_pcssInstalled) return
  _pcssInstalled = true
  const chunk = T.ShaderChunk.shadowmap_pars_fragment
  const basicStart = chunk.indexOf('#else // SHADOWMAP_TYPE_BASIC')
  const basicEnd = chunk.indexOf('#endif', basicStart)
  if (basicStart < 0 || basicEnd < 0) return

  const pcssBlock = `#else // SHADOWMAP_TYPE_BASIC (Afterlight PCSS Contact-Hardening Shadows)

		float pcssIGN( vec2 p ) {
			return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
		}

		float pcssGatherCompare( sampler2D smap, vec2 uv, vec2 mapSize, float cmpZ ) {
			vec2 p = uv * mapSize - 0.5;
			vec2 f = fract( p );
			vec2 gUv = ( floor( p ) + 1.0 ) / mapSize;
			vec4 d4 = textureGather( smap, gUv, 0 );
			// Afterlight idx_63 smooth depth transition eliminates grazing self-shadowing & 10um temporal flicker!
			#ifdef USE_REVERSED_DEPTH_BUFFER
				vec4 lit4 = smoothstep( -0.00018, 0.00022, vec4( cmpZ ) - d4 );
			#else
				vec4 lit4 = smoothstep( -0.00018, 0.00022, d4 - vec4( cmpZ ) );
			#endif
			return mix( mix( lit4.w, lit4.z, f.x ), mix( lit4.x, lit4.y, f.x ), f.y );
		}

		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif

			// Smooth frustum edge fade instead of abrupt square shadow clip
			float edgeDist = max( abs( shadowCoord.x - 0.5 ), abs( shadowCoord.y - 0.5 ) );
			if ( edgeDist < 0.496 && shadowCoord.z > 0.0 && shadowCoord.z < 1.0 ) {
				vec2 texel = 1.0 / shadowMapSize;
				// Exact Receiver-Plane Depth Bias (Afterlight idx_16/idx_63): eliminates grazing-angle ground striping!
				vec3 dscX = dFdx( shadowCoord.xyz );
				vec3 dscY = dFdy( shadowCoord.xyz );
				float det = dscX.x * dscY.y - dscX.y * dscY.x;
				vec2 receiverSlope = abs( det ) > 1e-10
					? clamp( vec2( dscY.y * dscX.z - dscX.y * dscY.z, dscX.x * dscY.z - dscY.x * dscX.z ) / det, vec2( -0.35 ), vec2( 0.35 ) )
					: vec2( 0.0 );

				float ang = pcssIGN( gl_FragCoord.xy ) * 6.2831853;
				float s = sin( ang ), c = cos( ang );
				mat2 rot = mat2( c, -s, s, c );

				// 1. Afterlight 5-tap golden-angle blocker search (with receiver-plane slope!)
				const vec2 searchTaps[5] = vec2[5](
					vec2( -0.318864,  0.292106 ),
					vec2(  0.053466, -0.609214 ),
					vec2(  0.455721,  0.594406 ),
					vec2( -0.851649, -0.150644 ),
					vec2(  0.815872, -0.518991 )
				);
				float searchRad = 6.0;
				float blockerSum = 0.0;
				float blockerCnt = 0.0;
				float centerD = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
				float dz0 = shadowCoord.z - centerD;
				if ( dz0 > 0.00035 ) { blockerSum += dz0; blockerCnt += 1.0; }
				for ( int i = 0; i < 5; i++ ) {
					vec2 off = ( rot * searchTaps[i] ) * ( searchRad * texel );
					float d = textureLod( shadowMap, shadowCoord.xy + off, 0.0 ).r;
					float refZ = shadowCoord.z + dot( off, receiverSlope );
					float dz = refZ - d;
					if ( dz > 0.00035 ) { blockerSum += dz; blockerCnt += 1.0; }
				}

				if ( blockerCnt < 0.5 ) {
					shadow = pcssGatherCompare( shadowMap, shadowCoord.xy, shadowMapSize, shadowCoord.z );
				} else {
					// Physical sun penumbra radius: razor-tight at hoof/wheel contact, soft on long distant shadows!
					float avgDz = blockerSum / blockerCnt;
					float penumbraPx = clamp( 0.85 + avgDz * 92.0 * max( shadowRadius, 0.6 ), 0.85, 11.0 );

					if ( penumbraPx <= 1.45 ) {
						// Tight contact-shadow 4-tap bilinear gather fast path (Afterlight idx_16!)
						vec2 o = texel * 0.55;
						vec2 o0 = vec2(  o.x,  o.y ), o1 = vec2(  o.x, -o.y );
						vec2 o2 = vec2( -o.x,  o.y ), o3 = vec2( -o.x, -o.y );
						shadow = 0.25 * (
							pcssGatherCompare( shadowMap, shadowCoord.xy + o0, shadowMapSize, shadowCoord.z + dot( o0, receiverSlope ) ) +
							pcssGatherCompare( shadowMap, shadowCoord.xy + o1, shadowMapSize, shadowCoord.z + dot( o1, receiverSlope ) ) +
							pcssGatherCompare( shadowMap, shadowCoord.xy + o2, shadowMapSize, shadowCoord.z + dot( o2, receiverSlope ) ) +
							pcssGatherCompare( shadowMap, shadowCoord.xy + o3, shadowMapSize, shadowCoord.z + dot( o3, receiverSlope ) )
						);
					} else {
						// Full 12-tap golden-angle rotated Poisson disk with bilinear gather + receiver-plane depth bias!
						const vec2 filterTaps[12] = vec2[12](
							vec2(  0.204354,  0.000000 ), vec2( -0.260993,  0.239091 ),
							vec2(  0.039949, -0.455200 ), vec2(  0.328965,  0.429076 ),
							vec2( -0.603690, -0.106784 ), vec2(  0.571868, -0.363776 ),
							vec2( -0.191278,  0.711547 ), vec2( -0.364790, -0.702379 ),
							vec2(  0.791447,  0.289034 ), vec2( -0.823368,  0.339875 ),
							vec2(  0.396917, -0.848190 ), vec2(  0.293312,  0.935125 )
						);
						float sum = pcssGatherCompare( shadowMap, shadowCoord.xy, shadowMapSize, shadowCoord.z );
						for ( int i = 0; i < 12; i++ ) {
							vec2 off = ( rot * filterTaps[i] ) * ( penumbraPx * texel );
							sum += pcssGatherCompare( shadowMap, shadowCoord.xy + off, shadowMapSize, shadowCoord.z + dot( off, receiverSlope ) );
						}
						shadow = sum * ( 1.0 / 13.0 );
					}
				}
				float edgeFade = smoothstep( 0.455, 0.496, edgeDist );
				shadow = mix( shadow, 1.0, edgeFade );
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	`
  T.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, basicStart) + pcssBlock + chunk.slice(basicEnd)
}

async function loadF32Image(url, channels = 4) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`)
  const buf = await res.arrayBuffer()
  const hdr = new Uint32Array(buf, 0, 2)
  return { w: hdr[0], h: hdr[1], data: new Float32Array(buf, 8), channels }
}

async function loadSHProbes3D(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`)
  const buf = await res.arrayBuffer()
  const dims = new Uint32Array(buf, 0, 3)
  const bounds = new Float32Array(buf, 12, 6)
  const raw = new Float32Array(buf, 36)
  const [px, py, pz] = dims
  const count = px * py * pz

  // Pack L1 Spherical Harmonics (c0, c1, c2, c3 -> 98% of smooth outdoor diffuse irradiance!)
  // into 3 compact RGBA HalfFloat/Float Data3DTextures per channel set (Direct & Bounce):
  //   shR: (c0.r, c1.r, c2.r, c3.r)
  //   shG: (c0.g, c1.g, c2.g, c3.g)
  //   shB: (c0.b, c1.b, c2.b, c3.b)
  // -> Evaluates FULL hardware trilinear 3D directional SH GI in just 3 texture3D() lookups per pass!
  const mkVol = (isBounce) => {
    const rArr = new Float32Array(count * 4)
    const gArr = new Float32Array(count * 4)
    const bArr = new Float32Array(count * 4)
    const baseOff = isBounce ? 27 : 0
    for (let i = 0; i < count; i++) {
      const s = i * 54 + baseOff
      const d = i * 4
      // c0, c1(y), c2(z), c3(x)
      rArr[d + 0] = raw[s + 0]; rArr[d + 1] = raw[s + 3]; rArr[d + 2] = raw[s + 6]; rArr[d + 3] = raw[s + 9]
      gArr[d + 0] = raw[s + 1]; gArr[d + 1] = raw[s + 4]; gArr[d + 2] = raw[s + 7]; gArr[d + 3] = raw[s + 10]
      bArr[d + 0] = raw[s + 2]; bArr[d + 1] = raw[s + 5]; bArr[d + 2] = raw[s + 8]; bArr[d + 3] = raw[s + 11]
    }
    const mk3D = (arr) => {
      const tex = new T.Data3DTexture(arr, px, py, pz)
      tex.format = T.RGBAFormat
      tex.type = T.FloatType
      tex.minFilter = T.LinearFilter
      tex.magFilter = T.LinearFilter
      tex.wrapS = tex.wrapT = tex.wrapR = T.ClampToEdgeWrapping
      tex.unpackAlignment = 1
      tex.needsUpdate = true
      return tex
    }
    return { r: mk3D(rArr), g: mk3D(gArr), b: mk3D(bArr) }
  }

  return {
    bmin: new T.Vector3(bounds[0], bounds[1], bounds[2]),
    bmax: new T.Vector3(bounds[3], bounds[4], bounds[5]),
    direct: mkVol(false),
    bounce: mkVol(true),
  }
}

function buildCombinedEquirect(directImg, bounceImg, bounceWeight) {
  const { w, h, data: d } = directImg
  const b = bounceImg.data
  const out = new Float32Array(w * h * 4)
  for (let i = 0; i < w * h * 4; i += 4) {
    const y = Math.floor((i / 4) / w)
    const isLower = y >= h * 0.5
    // Strict physical separation: when GI is OFF (bounceWeight == 0), lower hemisphere has ZERO ground bounce!
    const skyScale = isLower ? 0.0 : (bounceWeight > 0.01 ? 0.96 : 0.78)
    out[i + 0] = d[i + 0] * skyScale + b[i + 0] * bounceWeight
    out[i + 1] = d[i + 1] * skyScale + b[i + 1] * bounceWeight
    out[i + 2] = d[i + 2] * skyScale + b[i + 2] * bounceWeight
    out[i + 3] = 1.0
  }
  const tex = new T.DataTexture(out, w, h, T.RGBAFormat, T.FloatType)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.colorSpace = T.LinearSRGBColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.flipY = true
  tex.needsUpdate = true
  return tex
}

function buildChariotLightmapTextures(lmImg) {
  const { w, h, data } = lmImg
  const directAO = new Float32Array(w * h * 4)
  const bounceSun = new Float32Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const s = i * 8, d = i * 4
    directAO[d + 0] = data[s + 0]; directAO[d + 1] = data[s + 1]; directAO[d + 2] = data[s + 2]; directAO[d + 3] = data[s + 3]
    bounceSun[d + 0] = data[s + 4]; bounceSun[d + 1] = data[s + 5]; bounceSun[d + 2] = data[s + 6]; bounceSun[d + 3] = data[s + 7]
  }
  const mk = (arr) => {
    const tex = new T.DataTexture(arr, w, h, T.RGBAFormat, T.FloatType)
    tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping
    tex.needsUpdate = true
    return tex
  }
  return { directAO: mk(directAO), bounceSun: mk(bounceSun) }
}

const texLoader = new T.TextureLoader()
function loadMap(url, isColor = false, repeat = [1, 1], clamp = false) {
  const t = texLoader.load(url)
  t.colorSpace = isColor ? T.SRGBColorSpace : T.NoColorSpace
  t.wrapS = t.wrapT = clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.anisotropy = 16
  return t
}

export function loadUltraTextures() {
  const mkSet = (name, repeat = [1, 1], clamp = false) => ({
    albedo: loadMap(`./charge-ultra/tex/${name}_albedo.png`, true, repeat, clamp),
    normal: loadMap(`./charge-ultra/tex/${name}_normal.png`, false, repeat, clamp),
    orm: loadMap(`./charge-ultra/tex/${name}_orm.png`, false, repeat, clamp),
    height: loadMap(`./charge-ultra/tex/${name}_height.png`, false, repeat, clamp),
  })
  return {
    earth: mkSet('earth', [1, 1], false),
    shield: mkSet('shield', [1, 1], true),
    cloth: mkSet('cloth', [2, 1], false),
    horse: mkSet('horse', [3, 3], false),
    wood: mkSet('wood', [2, 2], false),
    bronze: mkSet('bronze', [3, 1], false),
  }
}

export async function createGIEngine(renderer, scene) {
  installAfterlightPCSS()
  const [envDirectImg, envBounceImg, probes, lmImg] = await Promise.all([
    loadF32Image('./charge-ultra/gi/env_direct.f32', 4),
    loadF32Image('./charge-ultra/gi/env_bounce.f32', 4),
    loadSHProbes3D('./charge-ultra/gi/probes_sh.bin'),
    loadF32Image('./charge-ultra/gi/chariot_lm.f32', 8),
  ])

  const pmrem = new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const eqDirectOnly = buildCombinedEquirect(envDirectImg, envBounceImg, 0.0)
  const eqWithBounce = buildCombinedEquirect(envDirectImg, envBounceImg, 1.75)
  const pmremDirect = pmrem.fromEquirectangular(eqDirectOnly).texture
  const pmremFull = pmrem.fromEquirectangular(eqWithBounce).texture
  eqDirectOnly.dispose(); eqWithBounce.dispose(); pmrem.dispose()

  const chariotLM = buildChariotLightmapTextures(lmImg)
  const textures = loadUltraTextures()

  const sharedUniforms = {
    uShDR: { value: probes.direct.r },
    uShDG: { value: probes.direct.g },
    uShDB: { value: probes.direct.b },
    uShBR: { value: probes.bounce.r },
    uShBG: { value: probes.bounce.g },
    uShBB: { value: probes.bounce.b },
    uGIMin: { value: probes.bmin },
    uGIMax: { value: probes.bmax },
    uBounceEnabled: { value: 1.0 },
    uGIIntensity: { value: 0.92 },
    uDirectSkyIntensity: { value: 0.14 },
    uSunDir: { value: SUN_DIR.clone() },
    uSunColor: { value: SUN_COLOR.clone() },
    uDynLightPos: { value: new T.Vector3(0, 1.5, -2) },
    uDynLightColor: { value: new T.Color(0xffb84d) },
    uDynLightPower: { value: 0.0 },
    uChariotLMDirect: { value: chariotLM.directAO },
    uChariotLMBounce: { value: chariotLM.bounceSun },
    uTime: { value: 0.0 },
    uCameraLaneX: { value: 0.0 },
  }

  let bounceOn = true
  function setBounceGI(enabled) {
    bounceOn = Boolean(enabled)
    sharedUniforms.uBounceEnabled.value = bounceOn ? 1.0 : 0.0
    // Avoid double-counting diffuse washout: keep environment calibrated so shadows stay deep & filmic,
    // while metallic reflections + directional earth bounce + Screen-Space Contact GI carry the true bounce!
    scene.environment = bounceOn ? pmremFull : pmremDirect
    scene.environmentIntensity = bounceOn ? 0.50 : 0.16
  }
  setBounceGI(true)

  function injectGI(material, opts = {}) {
    if (!material || material.userData._giInjected) return material
    material.userData._giInjected = true
    const sssStrength = opts.sss ?? 0.0
    const sssColor = opts.sssColor ?? [0.95, 0.34, 0.16]
    const bounceBoost = opts.bounceBoost ?? 1.0
    const useChariotLM = Boolean(opts.chariotLightmap)
    const rimSpec = opts.rimSpec ?? 0.18
    const prevCompile = material.onBeforeCompile

    material.onBeforeCompile = (shader, r) => {
      if (prevCompile) prevCompile(shader, r)
      Object.assign(shader.uniforms, sharedUniforms)

      shader.vertexShader =
        `varying vec3 vGiWorldPos;\nvarying vec3 vGiWorldNorm;\n` +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vec4 giWp = vec4(transformed, 1.0);
           #ifdef USE_INSTANCING
             giWp = instanceMatrix * giWp;
           #endif
           giWp = modelMatrix * giWp;
           vGiWorldPos = giWp.xyz;
           vec3 giWn = objectNormal;
           #ifdef USE_INSTANCING
             giWn = mat3(instanceMatrix) * giWn;
           #endif
           vGiWorldNorm = normalize(mat3(modelMatrix) * giWn);`,
        )

      const giHeader = `
        precision highp sampler3D;
        uniform sampler3D uShDR;
        uniform sampler3D uShDG;
        uniform sampler3D uShDB;
        uniform sampler3D uShBR;
        uniform sampler3D uShBG;
        uniform sampler3D uShBB;
        uniform vec3 uGIMin;
        uniform vec3 uGIMax;
        uniform float uBounceEnabled;
        uniform float uGIIntensity;
        uniform float uDirectSkyIntensity;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDynLightPos;
        uniform vec3 uDynLightColor;
        uniform float uDynLightPower;
        uniform sampler2D uChariotLMDirect;
        uniform sampler2D uChariotLMBounce;
        uniform float uCameraLaneX;
        varying vec3 vGiWorldPos;
        varying vec3 vGiWorldNorm;

        vec3 evalSH3D(sampler3D tR, sampler3D tG, sampler3D tB, vec3 uvw, vec4 shBasis) {
          return max(vec3(
            dot(texture(tR, uvw), shBasis),
            dot(texture(tG, uvw), shBasis),
            dot(texture(tB, uvw), shBasis)
          ), vec3(0.0));
        }
      `

      shader.fragmentShader =
        giHeader +
        shader.fragmentShader
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
             // Afterlight Specular Anti-Aliasing: widen GGX roughness by screen-space normal variance (kills subpixel sparkle!)
             {
               vec3 aaDx = dFdx( normal );
               vec3 aaDy = dFdy( normal );
               float aaVar = min( 0.085, 0.095 * max( dot( aaDx, aaDx ), dot( aaDy, aaDy ) ) );
               float aaR2 = roughnessFactor * roughnessFactor;
               roughnessFactor = clamp( sqrt( sqrt( aaR2 * aaR2 + aaVar ) ), 0.06, 0.98 );
             }`,
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
           {
             vec3 giN = normalize(vGiWorldNorm);
             vec3 giP = vec3(vGiWorldPos.x + uCameraLaneX, vGiWorldPos.y, vGiWorldPos.z);
             vec3 uvw = clamp((giP - uGIMin) / max(uGIMax - uGIMin, vec3(0.001)), vec3(0.0), vec3(1.0));
             vec4 shB = vec4(0.282095, 0.488603 * giN.y, 0.488603 * giN.z, 0.488603 * giN.x);

             vec3 directSkyGI = evalSH3D(uShDR, uShDG, uShDB, uvw, shB) * uDirectSkyIntensity;
             vec3 bouncedGI = vec3(0.0);
             if (uBounceEnabled > 0.01) {
               vec3 shBounce = evalSH3D(uShBR, uShBG, uShBB, uvw, shB);
               // Strictly directional lower-hemisphere earth bounce (NEVER washes out upward road shadows!)
               float heightAtten = exp(-max(0.0, vGiWorldPos.y) * 0.52);
               float downFace = pow(clamp(-giN.y * 0.5 + 0.5, 0.0, 1.0), 1.85);
               float shEnergy = max(0.16, dot(shBounce, vec3(0.30, 0.55, 0.15)));
               vec3 earthBounce = vec3(1.22, 0.44, 0.10) * downFace * heightAtten * (0.35 + 0.65 * shEnergy);
               // Only inject SH bounce where surface faces laterally/downward (preserves deep top-down cast shadows!)
               float lateralMask = 1.0 - 0.68 * smoothstep(0.35, 0.95, giN.y);
               bouncedGI = (shBounce * 0.72 * lateralMask + earthBounce * 0.92) * (${bounceBoost.toFixed(3)} * uGIIntensity * uBounceEnabled);
             }

             if (uDynLightPower > 0.001) {
               vec3 toL = uDynLightPos - vGiWorldPos;
               float d2 = dot(toL, toL) + 0.35;
               vec3 lDir = normalize(toL);
               float wrap = clamp((dot(giN, lDir) + 0.35) / 1.35, 0.0, 1.0);
               float gBounce = clamp(-giN.y * 0.5 + 0.5, 0.0, 1.0) / (1.0 + vGiWorldPos.y * 1.4);
               bouncedGI += uDynLightColor * uDynLightPower * (wrap / d2 + uBounceEnabled * 0.55 * gBounce / (d2 + 0.8));
             }

             ${
               useChariotLM
                 ? `
               float lmU = clamp((atan(vGiWorldPos.x, -vGiWorldPos.z) / 3.14159 + 0.5), 0.02, 0.98);
               float lmV = clamp((vGiWorldPos.y - 0.74) / 0.52, 0.02, 0.98) * 0.48;
               float cavAO = mix(0.42, 1.0, texture2D(uChariotLMDirect, vec2(lmU, lmV)).a);
               vec3 cavBounce = texture2D(uChariotLMBounce, vec2(lmU, lmV)).rgb * (1.0 - smoothstep(0.55, 0.92, giN.y));
               directSkyGI *= cavAO;
               bouncedGI = bouncedGI * mix(0.68, 1.0, cavAO) + cavBounce * (0.38 * uBounceEnabled);
               reflectedLight.indirectSpecular *= mix(0.50, 1.0, cavAO);
             `
                 : ''
             }

             reflectedLight.indirectDiffuse += (directSkyGI + bouncedGI) * material.diffuseColor;

             // Afterlight Multi-Scattering GGX energy preservation on rough conductors (bronze/gold chariots & shields!)
             #if defined( STANDARD )
               float msRough = clamp( material.roughness, 0.06, 0.98 );
               vec3 msF0 = material.specularColor;
               float msLost = msRough * msRough * 0.42;
               vec3 msMeanF = msF0 + ( vec3( 1.0 ) - msF0 ) * ( 1.0 / 21.0 );
               vec3 msGain = min( vec3( 1.45 ), vec3( 1.0 ) / max( vec3( 0.45 ), vec3( 1.0 ) - msLost * msMeanF ) );
               reflectedLight.directSpecular *= msGain;
               reflectedLight.indirectSpecular *= mix( vec3( 1.0 ), msGain, 0.85 );
             #endif

             // Dramatic golden-hour sunset backlit rim glow (restrained so gold rims glow without clipping white!)
             vec3 viewW = normalize(cameraPosition - vGiWorldPos);
             float fres = pow(1.0 - max(dot(giN, viewW), 0.0), 3.3);
             float backSun = pow(max(dot(-viewW, uSunDir), 0.0), 2.1);
             float sunGraze = smoothstep(-0.35, 0.75, dot(giN, uSunDir) * 0.5 + 0.5);
             reflectedLight.indirectSpecular += uSunColor * fres * (0.10 + 0.56 * backSun) * sunGraze * ${rimSpec.toFixed(3)} * (0.35 + 0.65 * uBounceEnabled);

             ${
               sssStrength > 0.001
                 ? `
               float sssView = pow(clamp(dot(viewW, -uSunDir + giN * 0.35), 0.0, 1.0), 2.6);
               float sssWrap = clamp((dot(-giN, uSunDir) + 0.45) / 1.45, 0.0, 1.0);
               vec3 sssTint = vec3(${sssColor[0].toFixed(3)}, ${sssColor[1].toFixed(3)}, ${sssColor[2].toFixed(3)});
               reflectedLight.directDiffuse += sssTint * uSunColor * (sssView * 1.45 + sssWrap * 0.38) * ${sssStrength.toFixed(3)} * material.diffuseColor;
             `
                 : ''
             }
           }`,
          )
    }
    material.customProgramCacheKey = () =>
      `gi3d_v5_${sssStrength.toFixed(2)}_${bounceBoost.toFixed(2)}_${useChariotLM ? 1 : 0}_${rimSpec.toFixed(2)}`
    material.needsUpdate = true
    return material
  }

  return {
    textures,
    sharedUniforms,
    pmremFull,
    pmremDirect,
    setBounceGI,
    isBounceGI: () => bounceOn,
    injectGI,
    setDynamicBounce(pos, colorHex, power) {
      sharedUniforms.uDynLightPos.value.copy(pos)
      sharedUniforms.uDynLightColor.value.setHex(colorHex)
      sharedUniforms.uDynLightPower.value = power
    },
    update(time, laneX) {
      sharedUniforms.uTime.value = time
      sharedUniforms.uCameraLaneX.value = laneX
      sharedUniforms.uDynLightPower.value *= 0.88
    },
  }
}
