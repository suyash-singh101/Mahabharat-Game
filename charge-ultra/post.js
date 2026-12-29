// Afterlight-Inspired Multi-Pass WebGL2 HDR Rendering Pipeline for Chakravyuha Ultra:
//   Pass 0: Full-res HDR Scene Render (RGBA16F + DepthTexture, PCSS shadows, Specular AA, Multi-Scatter GGX)
//   Pass 1: Half-res WebGL2 MRT:
//             - RT0: 3D Shadow-Marched Volumetric Golden Dust Shafts + 12-tap Golden-Angle Horizon AO + Contact Shadows
//             - RT1: Real-Time Screen-Space Contact GI (Afterlight contactReturn: bounces real HDR color into crevices!)
//   Pass 2: Full-res Depth-Aware Bilateral Upsample (Afterlight gatherAir) + HDR Resolve (RGB + Linear Depth in .a)
//   Pass 3: 5-Level Karis-Filtered HDR Bloom Pyramid (bloom0..bloom4 weighted 0.26 / 0.26 / 0.22 / 0.16 / 0.10)
//   Pass 4: Camera-Velocity Shutter Motion Blur (Afterlight exposed) + Optical sunFlare + Afterlight film() Tone Curve
//   Pass 5: Fast Luma FXAA to Screen

import * as T from 'three'
import { SUN_DIR } from './gi-engine.js'

const FULLSCREEN_VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

// ============================================================================
// PASS 1: Half-Res MRT — 12-Tap AO + Screen-Space Contact GI (contactReturn)
//         + Screen-Space Contact Shadows + 3D Shadow-Marched Volumetric Shafts
// ============================================================================
const AirContactGIFrag = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  layout(location = 0) out vec4 outAir;     // (shaft, visibility, transmittance, linearDepth)
  layout(location = 1) out vec4 outContact; // (contactGI.rgb, 1.0)

  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tSunDepth;
  uniform vec2 uHalfRes;
  uniform vec2 uFullRes;
  uniform float uNear;
  uniform float uFar;
  uniform mat4 uInvProj;
  uniform mat4 uProj;
  uniform mat4 uInvViewProj;
  uniform mat4 uSunMatrix;
  uniform vec3 uCameraPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunViewDir;
  uniform float uSSAOStrength;
  uniform float uContactShadowStrength;
  uniform float uBounceEnabled;
  uniform float uVolumetricEnabled;
  uniform float uHasSunDepth;
  uniform float uTime;

  float ign(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  float linearizeDepth(float z) {
    float ndc = z * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
  }

  vec3 viewPosAt(vec2 uv) {
    float z = textureLod(tDepth, uv, 0.0).r;
    vec4 clip = vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec4 vp = uInvProj * clip;
    return vp.xyz / vp.w;
  }

  vec3 nearer(vec3 a, vec3 b, float at, float spacing) {
    if (at < spacing) return a;
    if (at > 1.0 - spacing) return b;
    return dot(a, a) < dot(b, b) ? a : b;
  }

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec2 pixel = 1.0 / uFullRes;
    float rawD = textureLod(tDepth, vUv, 0.0).r;
    bool isSky = rawD >= 0.99985;
    vec3 P = viewPosAt(vUv);
    float linD = isSky ? uFar : -P.z;

    // ----------------------------------------------------------------------
    // 1. Afterlight 12-Tap Golden-Angle Horizon AO + Screen-Space Contact GI
    // ----------------------------------------------------------------------
    float aoVis = 1.0;
    float contactShadow = 1.0;
    vec3 contactGI = vec3(0.0);
    float jitter = ign(gl_FragCoord.xy);

    if (!isSky && linD < 38.0) {
      vec3 dx = nearer(viewPosAt(vUv + vec2(pixel.x, 0.0)) - P, P - viewPosAt(vUv - vec2(pixel.x, 0.0)), vUv.x, pixel.x);
      vec3 dy = nearer(viewPosAt(vUv + vec2(0.0, pixel.y)) - P, P - viewPosAt(vUv - vec2(0.0, pixel.y)), vUv.y, pixel.y);
      vec3 nCross = cross(dx, dy);
      float nLen = length(nCross);
      vec3 N = nLen > 1e-7 ? (nCross / nLen) : vec3(0.0, 0.0, 1.0);

      if (uSSAOStrength > 0.01) {
        float distFade = 1.0 - smoothstep(16.0, 38.0, linD);
        float radiusPx = clamp(24.0 / max(linD, 0.55), 3.5, 28.0);
        float phi = jitter * 6.2831853;
        vec2 dir = vec2(cos(phi), sin(phi));
        // Exact Afterlight golden-angle 2D rotation matrix (idx_23.glsl)
        const mat2 goldenRot = mat2(-0.73737, 0.67549, -0.67549, -0.73737);

        float occ = 0.0;
        float nearWeight = 0.0;
        vec3 inner = vec3(0.0);
        vec3 outer = vec3(0.0);
        float maxR = 0.58 + linD * 0.042;
        float invMaxR2 = 1.0 / (maxR * maxR);

        for (int i = 0; i < 12; i++) {
          float s = (float(i) + 0.51) / 12.0;
          vec2 offPx = floor(dir * (radiusPx * s * s + 1.5) + 0.5);
          vec2 suv = clamp(vUv + offPx * pixel, pixel * 0.5, 1.0 - pixel * 0.5);
          vec3 dp = viewPosAt(suv) - P;
          float q = dot(dp, dp) + 1e-5;
          float w = max(0.0, (dot(N, dp) - 0.004) * inversesqrt(q) - 0.11) * max(0.0, 1.0 - q * invMaxR2);
          occ += w;
          if (i < 6) {
            nearWeight += w;
            if (w > inner.z) inner = vec3(suv, w);
          } else if (w > outer.z) {
            outer = vec3(suv, w);
          }
          dir = goldenRot * dir;
        }

        aoVis = clamp(1.0 - min(0.74, occ * 0.168) * uSSAOStrength * distFade, 0.24, 1.0);

        // Afterlight contactReturn(): bounce real HDR color from occluding near/far patches
        // strictly into the occluded solid angle (1 - aoVis) — NEVER washes out open road shadows!
        if (uBounceEnabled > 0.01 && occ > 0.02) {
          float cover = (1.0 - aoVis) * (1.0 - smoothstep(10.0, 26.0, linD)) * uBounceEnabled;
          if (cover > 0.002) {
            vec3 recCol = max(textureLod(tScene, vUv, 0.0).rgb, vec3(0.0));
            float recL = luma(recCol);
            // Albedo-proportional reflectance estimate (keeps dark shadows & hair grounded)
            vec3 rho = clamp(vec3(0.065) + 0.44 * recCol / (0.032 + recL), vec3(0.035), vec3(0.72));
            float cap = 0.22 + recL * (2.35 / (1.0 + 2.4 * recL));
            float innerShare = nearWeight / max(occ, 1e-5);
            vec3 irr = vec3(0.0);
            if (inner.z > 0.002 && innerShare > 0.002) {
              vec3 sCol = max(textureLod(tScene, inner.xy, 0.0).rgb, vec3(0.0));
              irr += sCol * (cap / (cap + luma(sCol))) * innerShare;
            }
            if (outer.z > 0.002 && innerShare < 0.998) {
              vec3 sCol = max(textureLod(tScene, outer.xy, 0.0).rgb, vec3(0.0));
              irr += sCol * (cap / (cap + luma(sCol))) * (1.0 - innerShare);
            }
            contactGI = min(1.0, cover * 1.55) * rho * irr * 2.10;
          }
        }
      }

      // 6-step Screen-Space Contact Shadows toward low sunset sun (grounds hooves, wheels & boots!)
      if (uContactShadowStrength > 0.01 && linD < 20.0) {
        float ndl = dot(N, uSunViewDir);
        if (ndl > 0.04) {
          float csFade = 1.0 - smoothstep(11.0, 20.0, linD);
          float rayLen = clamp(0.15 + linD * 0.012, 0.14, 0.36);
          float csJit = ign(gl_FragCoord.xy + vec2(37.1, 19.3));
          float csOcc = 0.0;
          for (int i = 1; i <= 6; i++) {
            float t = (float(i) - 0.35 + 0.5 * csJit) / 6.0;
            vec3 sp = P + uSunViewDir * (rayLen * t);
            vec4 pr = uProj * vec4(sp, 1.0);
            vec2 suv = (pr.xy / pr.w) * 0.5 + 0.5;
            if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) break;
            float sceneD = linearizeDepth(textureLod(tDepth, suv, 0.0).r);
            float diff = (-sp.z) - sceneD;
            float thick = 0.042 + linD * 0.008;
            if (diff > 0.005 && diff < thick) {
              csOcc = max(csOcc, (1.0 - t * 0.5) * smoothstep(thick, 0.005, diff));
            }
          }
          contactShadow = mix(1.0, 1.0 - csOcc * uContactShadowStrength * csFade, smoothstep(0.04, 0.22, ndl));
        }
      }
    }

    // ----------------------------------------------------------------------
    // 2. True 3D Shadow-Marched Volumetric Golden Dust Shafts (Afterlight idx_23/idx_64)
    //    Marches 16 world-space rays through the live sun shadow map — stops strictly
    //    at geometry depth so sunbeams slice behind silhouettes with ZERO foreground veil!
    // ----------------------------------------------------------------------
    float shaft = 0.0;
    float transmittance = 1.0;

    if (uVolumetricEnabled > 0.01 && uHasSunDepth > 0.5) {
      vec4 farClip = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 worldFar = farClip.xyz / farClip.w;
      vec3 worldDir = normalize(worldFar - uCameraPos);

      float maxMarch = min(linD, 46.0);
      float startT = 1.4;
      if (maxMarch > startT + 0.25) {
        float align = clamp(dot(worldDir, uSunDir), -1.0, 1.0);
        // Afterlight 2-term Henyey-Greenstein: broad warm dust scatter + crisp forward golden sunbeams
        float wide = 1.24 - 0.96 * align;
        float narrow = 1.69 - 1.66 * align;
        float phase = 0.055 / (wide * sqrt(wide)) + 0.014 / (narrow * sqrt(narrow));
        phase = min(phase, 1.35);

        const int STEPS = 16;
        float span = maxMarch - startT;
        float ds = span / float(STEPS);
        float volJit = ign(gl_FragCoord.yx + vec2(23.0, 71.0));

        vec3 q0 = (uSunMatrix * vec4(uCameraPos + worldDir * startT, 1.0)).xyz;
        vec3 dq = (uSunMatrix * vec4(worldDir * ds, 0.0)).xyz;

        for (int i = 0; i < STEPS; i++) {
          float u = float(i) + volJit;
          float t = startT + u * ds;
          vec3 p = uCameraPos + worldDir * t;
          vec3 q = q0 + dq * u;

          // Sample live sun shadow map: elephants, banners, soldiers & chariots carve real 3D dark shafts!
          float lit = 1.0;
          float edge = max(abs(q.x - 0.5), abs(q.y - 0.5));
          if (edge < 0.495 && q.z > 0.0 && q.z < 1.0) {
            float dSun = textureLod(tSunDepth, q.xy, 0.0).r;
            float vis = step(q.z - 0.0006, dSun);
            lit = mix(vis, 0.65, smoothstep(0.45, 0.495, edge));
          } else {
            lit = 0.55;
          }

          // Height-stratified Kurukshetra dust density (thickest near hooves & chariot wheels!)
          float hDust = exp(-max(0.0, p.y) * 0.36);
          float wisp = 0.78 + 0.32 * sin(p.x * 0.42 + p.z * 0.22 + uTime * 0.75) * cos(p.z * 0.35 - p.y * 0.75);
          float rho = (0.0022 + 0.0095 * hDust) * wisp;
          float absorb = 1.0 - exp(-rho * ds);
          float nearFade = smoothstep(1.4, 5.2, t);

          shaft += transmittance * absorb * lit * phase * nearFade;
          transmittance *= (1.0 - absorb * 0.55);
        }
      }
    }

    outAir = vec4(shaft, aoVis * contactShadow, transmittance, linD);
    outContact = vec4(contactGI, 1.0);
  }
`

// ============================================================================
// PASS 2: Full-Res Depth-Aware Bilateral Upsample (Afterlight gatherAir) + DoF
//         Outputs linear HDR RGB + linear depth in .a (for velocity blur & bloom!)
// ============================================================================
const BilateralResolveFrag = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outResolved;

  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tAir;
  uniform sampler2D tContact;
  uniform vec2 uFullRes;
  uniform float uNear;
  uniform float uFar;
  uniform float uDofAmount;
  uniform float uFocusDist;
  uniform float uVolumetricStrength;

  float linearizeDepth(float z) {
    float ndc = z * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
  }

  void main() {
    vec3 hdr = max(textureLod(tScene, vUv, 0.0).rgb, vec3(0.0));
    float rawD = textureLod(tDepth, vUv, 0.0).r;
    bool isSky = rawD >= 0.99985;
    float depth = isSky ? uFar : linearizeDepth(rawD);

    // Afterlight gatherAir(): 2x2 depth-aware bilateral upsample preserving crisp silhouettes!
    ivec2 aSize = textureSize(tAir, 0);
    vec2 xy = vUv * vec2(aSize) - 0.5;
    ivec2 base = ivec2(floor(xy));
    ivec2 lo = max(base, ivec2(0));
    ivec2 hi = min(base + 1, aSize - 1);
    ivec2 b = ivec2(hi.x, lo.y);
    ivec2 c = ivec2(lo.x, hi.y);
    vec2 f = fract(xy);

    vec4 a0 = texelFetch(tAir, lo, 0);
    vec4 a1 = texelFetch(tAir, b, 0);
    vec4 a2 = texelFetch(tAir, c, 0);
    vec4 a3 = texelFetch(tAir, hi, 0);

    vec4 delta = (vec4(a0.w, a1.w, a2.w, a3.w) - depth) / (0.08 + 0.045 * depth);
    vec4 w = vec4(1.0 - f.x, f.x, 1.0 - f.x, f.x) * vec4(1.0 - f.y, 1.0 - f.y, f.y, f.y);
    w /= 1.0 + delta * delta;
    float wSum = max(1e-12, w.x + w.y + w.z + w.w);

    vec3 airAvg = (w.x * a0.rgb + w.y * a1.rgb + w.z * a2.rgb + w.w * a3.rgb) / wSum;
    vec3 contactGI = (
      w.x * texelFetch(tContact, lo, 0).rgb +
      w.y * texelFetch(tContact, b, 0).rgb +
      w.z * texelFetch(tContact, c, 0).rgb +
      w.w * texelFetch(tContact, hi, 0).rgb
    ) / wSum;

    float shaft = airAvg.x;
    float vis = airAvg.y;
    float trans = airAvg.z;

    if (!isSky) {
      // Cool deep crevice shade + real-time Screen-Space Contact GI bounce!
      vec3 shadeTint = mix(vec3(0.76, 0.70, 0.86), vec3(1.0), vis);
      hdr = hdr * vis * shadeTint + contactGI;
    }

    // Apply physical 3D volumetric golden dust shafts & atmospheric extinction
    if (uVolumetricStrength > 0.001) {
      vec3 shaftCol = vec3(1.48, 0.90, 0.38) * shaft * uVolumetricStrength;
      hdr = hdr * mix(1.0, trans, isSky ? 0.22 : 0.72) + shaftCol;
    }

    // Restrained close-up combat DoF (only during 35s spear / 51s boarding clashes)
    if (!isSky && uDofAmount > 0.02) {
      float coc = clamp((depth - uFocusDist) / 10.0, 0.0, 1.0) * uDofAmount;
      if (coc > 0.06) {
        vec2 texel = 1.0 / uFullRes;
        vec3 acc = hdr;
        float ws = 1.0;
        float rad = coc * 3.8;
        for (int k = 0; k < 6; k++) {
          float ang = float(k) * 1.0471975;
          vec2 suv = clamp(vUv + vec2(cos(ang), sin(ang)) * rad * texel, vec2(0.001), vec2(0.999));
          float sd = linearizeDepth(textureLod(tDepth, suv, 0.0).r);
          float bw = smoothstep(uFocusDist * 0.85, uFocusDist * 1.4, sd);
          acc += max(textureLod(tScene, suv, 0.0).rgb, vec3(0.0)) * bw;
          ws += bw;
        }
        hdr = mix(hdr, acc / ws, coc * 0.82);
      }
    }

    outResolved = vec4(max(hdr, vec3(0.0)), depth);
  }
`

// ============================================================================
// PASS 3: 5-Level Dual-Filter HDR Bloom Pyramid (Karis Prefilter + 13-Tap Down)
// ============================================================================
const BloomDownFrag = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outBloom;

  uniform sampler2D tSrc;
  uniform vec2 uSrcTexel;
  uniform float uPrefilter;
  uniform float uThreshold;
  uniform float uKnee;

  vec3 softThresh(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 1e-5);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
    return min(c * contrib, vec3(6.5));
  }

  float karis(vec3 c) {
    return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)));
  }

  void main() {
    vec2 t = uSrcTexel;
    vec3 a = textureLod(tSrc, vUv + vec2(-2.0,  2.0) * t, 0.0).rgb;
    vec3 b = textureLod(tSrc, vUv + vec2( 0.0,  2.0) * t, 0.0).rgb;
    vec3 c = textureLod(tSrc, vUv + vec2( 2.0,  2.0) * t, 0.0).rgb;
    vec3 d = textureLod(tSrc, vUv + vec2(-2.0,  0.0) * t, 0.0).rgb;
    vec3 e = textureLod(tSrc, vUv, 0.0).rgb;
    vec3 f = textureLod(tSrc, vUv + vec2( 2.0,  0.0) * t, 0.0).rgb;
    vec3 g = textureLod(tSrc, vUv + vec2(-2.0, -2.0) * t, 0.0).rgb;
    vec3 h = textureLod(tSrc, vUv + vec2( 0.0, -2.0) * t, 0.0).rgb;
    vec3 i = textureLod(tSrc, vUv + vec2( 2.0, -2.0) * t, 0.0).rgb;
    vec3 j = textureLod(tSrc, vUv + vec2(-1.0,  1.0) * t, 0.0).rgb;
    vec3 k = textureLod(tSrc, vUv + vec2( 1.0,  1.0) * t, 0.0).rgb;
    vec3 l = textureLod(tSrc, vUv + vec2(-1.0, -1.0) * t, 0.0).rgb;
    vec3 m = textureLod(tSrc, vUv + vec2( 1.0, -1.0) * t, 0.0).rgb;

    vec3 outC;
    if (uPrefilter > 0.5) {
      vec3 g0 = softThresh((j + k + l + m) * 0.25);
      vec3 g1 = softThresh((a + b + d + e) * 0.25);
      vec3 g2 = softThresh((b + c + e + f) * 0.25);
      vec3 g3 = softThresh((d + e + g + h) * 0.25);
      vec3 g4 = softThresh((e + f + h + i) * 0.25);
      float w0 = karis(g0) * 0.50;
      float w1 = karis(g1) * 0.125;
      float w2 = karis(g2) * 0.125;
      float w3 = karis(g3) * 0.125;
      float w4 = karis(g4) * 0.125;
      outC = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-5);
    } else {
      outC = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
    }
    outBloom = vec4(max(outC, vec3(0.0)), 1.0);
  }
`

// ============================================================================
// PASS 4: Afterlight Final Camera Lens Composite
//   - Per-pixel Velocity Shutter Motion Blur (road & passing flanks streak cleanly!)
//   - 5-Level Weighted HDR Bloom Pyramid (0.26, 0.26, 0.22, 0.16, 0.10)
//   - Procedural Optical sunFlare() (diffraction core + subtle lens ghost)
//   - Afterlight film() Extended-Shoulder Filmic Curve + Cool Shadow Toe
// ============================================================================
const AfterlightGradeFrag = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outLdr;

  uniform sampler2D tResolved; // .rgb = HDR, .a = linearDepth
  uniform sampler2D tBloom0;
  uniform sampler2D tBloom1;
  uniform sampler2D tBloom2;
  uniform sampler2D tBloom3;
  uniform sampler2D tBloom4;
  uniform vec2 uResolution;
  uniform float uAspect;
  uniform mat4 uInvViewProj;
  uniform mat4 uViewProj;
  uniform float uRoadSpeed;
  uniform vec2 uSunScreen;
  uniform float uSunVisible;
  uniform float uBloomStrength;
  uniform float uFlareStrength;
  uniform float uExposure;
  uniform float uTime;
  uniform float uWound;
  uniform float uGrain;
  uniform vec3 uCameraPos;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  // Exact Afterlight film() extended-shoulder tone curve (idx_66.glsl):
  // Smoothly bends SDR highlight shoulder above white so sunset clouds & gold rims NEVER clip harshly!
  vec3 film(vec3 x) {
    x = max(vec3(0.0), x - 0.0022);
    vec3 num = x * (2.51 * x + 0.03);
    vec3 den = x * (2.43 * x + 0.59) + 0.14;
    vec3 excess = max(vec3(0.0), x - 1.0);
    return clamp(num / (den + 0.08 * excess * excess), 0.0, 1.0);
  }

  // Afterlight optical sunFlare() — compact diffraction core + subtle internal lens reflections!
  vec3 sunFlare(vec2 st, float visible) {
    if (visible < 0.01) return vec3(0.0);
    vec2 sz = vec2(uAspect, 1.0);
    vec2 d = (st - uSunScreen) * sz;
    float r = length(d);
    float a = atan(d.y, d.x);
    float blade = pow(abs(cos(a * 5.0 + 0.32)), 76.0);
    float blades = blade * 0.42 / (1.0 + r * r * 640.0);
    float glow = 0.022 / (r * r * 260.0 + 0.022) + 0.12 * exp(-16.0 * r);
    vec3 col = vec3(1.0, 0.52, 0.16) * (blades + glow);
    // Subtle opposite-element optical lens ghosts
    vec2 v = (uSunScreen - 0.5) * sz;
    vec2 p = (st - 0.5) * sz;
    float ring = length(p + 0.74 * v);
    col += vec3(0.24, 0.42, 0.38) * 0.010 * (1.0 - smoothstep(0.026, 0.044, abs(ring - 0.072)));
    col += vec3(0.95, 0.48, 0.20) * 0.042 * (1.0 - smoothstep(0.0, 0.13, length(p - 0.42 * v)));
    return col * visible;
  }

  // Depth-aware road & flank shutter velocity motion blur (Afterlight exposed() adapted for chariot charge!)
  vec3 exposedVelocity(vec2 st, out float depth) {
    vec4 center = textureLod(tResolved, st, 0.0);
    depth = center.a;
    if (uRoadSpeed < 0.1 || depth > 90.0) return center.rgb;

    // Reconstruct world position of pixel along camera ray
    vec4 clipFar = uInvViewProj * vec4(st * 2.0 - 1.0, 1.0, 1.0);
    vec3 wRay = normalize(clipFar.xyz / clipFar.w - uCameraPos);
    // Perspective depth -> ray distance conversion
    vec4 clipN = uInvViewProj * vec4(0.0, 0.0, 1.0, 1.0);
    vec3 camFwd = normalize(clipN.xyz / clipN.w - uCameraPos);
    float rayDist = depth / max(dot(wRay, camFwd), 0.25);
    vec3 worldP = uCameraPos + wRay * rayDist;

    // Only streak passing environment (rushing ground + flanking armies/banners), keep chariot/heroes/horses razor sharp!
    float isGround = 1.0 - smoothstep(0.08, 0.38, worldP.y);
    float isFlank = smoothstep(3.1, 5.2, abs(worldP.x));
    float isFar = smoothstep(5.4, 8.5, -worldP.z);
    float moveMask = clamp(max(isGround * smoothstep(2.0, 5.5, rayDist), max(isFlank, isFar * 0.45)), 0.0, 1.0);
    if (moveMask < 0.02) return center.rgb;

    // Project pixel's position 1/110s earlier (world streams +Z past our chariot)
    vec3 prevWorld = worldP + vec3(0.0, 0.0, -uRoadSpeed * 0.011 * moveMask);
    vec4 prevClip = uViewProj * vec4(prevWorld, 1.0);
    if (prevClip.w <= 0.1) return center.rgb;
    vec2 prevUv = prevClip.xy / prevClip.w * 0.5 + 0.5;
    vec2 vel = st - prevUv;
    float velPx = length(vel * uResolution);
    if (velPx < 0.85) return center.rgb;

    // Clamp max streak length to clean film shutter (14px)
    vel *= min(1.0, 14.0 / velPx);
    vec3 acc = center.rgb;
    float wSum = 1.0;
    float jit = hash12(gl_FragCoord.xy) - 0.5;
    for (int i = 1; i <= 6; i++) {
      float t = (float(i) + jit * 0.6) / 6.5;
      for (int sgn = -1; sgn <= 1; sgn += 2) {
        vec2 suv = clamp(st + vel * (t * float(sgn) * 0.5), vec2(0.001), vec2(0.999));
        vec4 s = textureLod(tResolved, suv, 0.0);
        // Strict depth rejection: never bleed foreground heroes/horses into background streaks!
        float depthOk = 1.0 - smoothstep(0.12, 0.45, abs(depth - s.a) / (0.08 + depth));
        float w = (1.0 - 0.45 * t * t) * depthOk;
        acc += s.rgb * w;
        wSum += w;
      }
    }
    return acc / wSum;
  }

  void main() {
    float depth;
    vec3 hdr = exposedVelocity(vUv, depth);

    // 5-Level Afterlight Bloom Pyramid (exact weights: 0.26, 0.26, 0.22, 0.16, 0.10)
    if (uBloomStrength > 0.001) {
      vec3 b =
        textureLod(tBloom0, vUv, 0.0).rgb * 0.26 +
        textureLod(tBloom1, vUv, 0.0).rgb * 0.26 +
        textureLod(tBloom2, vUv, 0.0).rgb * 0.22 +
        textureLod(tBloom3, vUv, 0.0).rgb * 0.16 +
        textureLod(tBloom4, vUv, 0.0).rgb * 0.10;
      hdr += b * uBloomStrength;
    }

    // Subtle procedural optical solar lens flare
    if (uFlareStrength > 0.001) {
      hdr += sunFlare(vUv, uSunVisible) * uFlareStrength;
    }

    hdr *= uExposure;

    // Afterlight cool shadow toe + natural highlight shoulder desaturation (keeps skin & gold photographic!)
    float l = luma(hdr);
    float toe = 1.0 - smoothstep(0.030, 0.38, l);
    float shoulder = smoothstep(0.45, 2.2, l);
    vec3 balance = mix(vec3(1.02, 0.99, 0.96), vec3(0.84, 0.96, 1.18), toe * 0.78);
    hdr = max(vec3(0.0), mix(hdr, vec3(l), 0.16 * shoulder + 0.08 * toe) * balance);

    vec3 ldr = film(hdr);

    // Clean photographic contrast without oversaturating red/orange skin or flags
    ldr = pow(clamp(ldr, 0.0, 1.0), vec3(1.03));
    float lOut = luma(ldr);
    ldr = mix(vec3(lOut), ldr, 0.96);

    // Subtle cinematic vignette
    vec2 tc = vUv - 0.5;
    float vig = 1.0 - smoothstep(0.36, 1.06, dot(tc, tc) * 1.5);
    ldr *= mix(0.82, 1.0, vig);

    if (uWound > 0.01) {
      ldr = mix(ldr, ldr * vec3(1.24, 0.52, 0.44), uWound * (1.0 - vig) * 0.65);
    }

    float grain = (hash12(vUv * 1200.0 + fract(uTime * 17.1)) - 0.5) * uGrain;
    ldr = clamp(ldr + vec3(grain), 0.0, 1.0);
    ldr = pow(ldr, vec3(1.0 / 2.2));
    // Store sRGB luma in alpha for crisp single-pass FXAA!
    outLdr = vec4(ldr, luma(ldr));
  }
`

// ============================================================================
// PASS 5: Fast Luma-Guided FXAA to Screen
// ============================================================================
const FXAAFrag = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;

  uniform sampler2D tLdr;
  uniform vec2 uInvRes;

  void main() {
    vec4 cM = textureLod(tLdr, vUv, 0.0);
    float lM = cM.a;
    float lNW = textureLod(tLdr, vUv + vec2(-1.0, -1.0) * uInvRes, 0.0).a;
    float lNE = textureLod(tLdr, vUv + vec2( 1.0, -1.0) * uInvRes, 0.0).a;
    float lSW = textureLod(tLdr, vUv + vec2(-1.0,  1.0) * uInvRes, 0.0).a;
    float lSE = textureLod(tLdr, vUv + vec2( 1.0,  1.0) * uInvRes, 0.0).a;

    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < max(0.0312, lMax * 0.125)) {
      outColor = vec4(cM.rgb, 1.0);
      return;
    }

    vec2 dir;
    dir.x = -((lNW + lNE) - (lSW + lSE));
    dir.y =  ((lNW + lSW) - (lNE + lSE));
    float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
    float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * uInvRes;

    vec3 rgbA = 0.5 * (
      textureLod(tLdr, vUv + dir * (1.0 / 3.0 - 0.5), 0.0).rgb +
      textureLod(tLdr, vUv + dir * (2.0 / 3.0 - 0.5), 0.0).rgb
    );
    vec3 rgbB = rgbA * 0.5 + 0.25 * (
      textureLod(tLdr, vUv + dir * -0.5, 0.0).rgb +
      textureLod(tLdr, vUv + dir *  0.5, 0.0).rgb
    );
    float lB = dot(rgbB, vec3(0.2126, 0.7152, 0.0722));
    outColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
  }
`

export function createUltraPost(renderer, scene, camera) {
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quadGeo = new T.PlaneGeometry(2, 2)

  const makePass = (fragmentShader, uniforms) => {
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
    const sc = new T.Scene()
    sc.add(new T.Mesh(quadGeo, mat))
    return { scene: sc, mat, uniforms }
  }

  const rtOpts = {
    type: T.HalfFloatType,
    format: T.RGBAFormat,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  }

  // Pass 0: Full-res HDR scene + Hardware DepthTexture
  const sceneRT = new T.WebGLRenderTarget(1280, 720, {
    type: T.HalfFloatType,
    format: T.RGBAFormat,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  sceneRT.depthTexture = new T.DepthTexture(1280, 720, T.UnsignedIntType)
  sceneRT.depthTexture.format = T.DepthFormat

  // Pass 1: Half-res WebGL2 MRT (textures[0] = Air/AO/Depth, textures[1] = Screen-Space Contact GI)
  const airMRT = new T.WebGLRenderTarget(640, 360, {
    ...rtOpts,
    count: 2,
  })

  // Pass 2: Full-res Bilateral Resolved HDR + Linear Depth in .a
  const resolveRT = new T.WebGLRenderTarget(1280, 720, rtOpts)

  // Pass 3: 5-Level HDR Bloom Pyramid (bloom0..bloom4)
  const bloomRTs = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(64, 64, rtOpts))

  // Pass 4: LDR Grade target (feeds FXAA)
  const ldrRT = new T.WebGLRenderTarget(1280, 720, {
    type: T.UnsignedByteType,
    format: T.RGBAFormat,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  })

  const airPass = makePass(AirContactGIFrag, {
    tScene: { value: sceneRT.texture },
    tDepth: { value: sceneRT.depthTexture },
    tSunDepth: { value: null },
    uHalfRes: { value: new T.Vector2(640, 360) },
    uFullRes: { value: new T.Vector2(1280, 720) },
    uNear: { value: 0.058 },
    uFar: { value: 220.0 },
    uInvProj: { value: new T.Matrix4() },
    uProj: { value: new T.Matrix4() },
    uInvViewProj: { value: new T.Matrix4() },
    uSunMatrix: { value: new T.Matrix4() },
    uCameraPos: { value: new T.Vector3() },
    uSunDir: { value: SUN_DIR.clone() },
    uSunViewDir: { value: new T.Vector3(0.24, 0.21, -0.95) },
    uSSAOStrength: { value: 0.85 },
    uContactShadowStrength: { value: 0.68 },
    uBounceEnabled: { value: 1.0 },
    uVolumetricEnabled: { value: 1.0 },
    uHasSunDepth: { value: 0.0 },
    uTime: { value: 0.0 },
  })

  const resolvePass = makePass(BilateralResolveFrag, {
    tScene: { value: sceneRT.texture },
    tDepth: { value: sceneRT.depthTexture },
    tAir: { value: airMRT.textures[0] },
    tContact: { value: airMRT.textures[1] },
    uFullRes: { value: new T.Vector2(1280, 720) },
    uNear: { value: 0.058 },
    uFar: { value: 220.0 },
    uDofAmount: { value: 0.0 },
    uFocusDist: { value: 2.3 },
    uVolumetricStrength: { value: 0.85 },
  })

  const bloomPass = makePass(BloomDownFrag, {
    tSrc: { value: resolveRT.texture },
    uSrcTexel: { value: new T.Vector2(1 / 1280, 1 / 720) },
    uPrefilter: { value: 1.0 },
    uThreshold: { value: 1.28 },
    uKnee: { value: 0.45 },
  })

  const gradePass = makePass(AfterlightGradeFrag, {
    tResolved: { value: resolveRT.texture },
    tBloom0: { value: bloomRTs[0].texture },
    tBloom1: { value: bloomRTs[1].texture },
    tBloom2: { value: bloomRTs[2].texture },
    tBloom3: { value: bloomRTs[3].texture },
    tBloom4: { value: bloomRTs[4].texture },
    uResolution: { value: new T.Vector2(1280, 720) },
    uAspect: { value: 16 / 9 },
    uInvViewProj: { value: new T.Matrix4() },
    uViewProj: { value: new T.Matrix4() },
    uRoadSpeed: { value: 0.0 },
    uSunScreen: { value: new T.Vector2(0.6, 0.7) },
    uSunVisible: { value: 0.5 },
    uBloomStrength: { value: 0.24 },
    uFlareStrength: { value: 0.34 },
    uExposure: { value: 1.0 },
    uTime: { value: 0.0 },
    uWound: { value: 0.0 },
    uGrain: { value: 0.015 },
    uCameraPos: { value: new T.Vector3() },
  })

  const fxaaPass = makePass(FXAAFrag, {
    tLdr: { value: ldrRT.texture },
    uInvRes: { value: new T.Vector2(1 / 1280, 1 / 720) },
  })

  const sunWorld = new T.Vector3()
  const sunNdc = new T.Vector3()
  const camFwd = new T.Vector3()
  const sunView = new T.Vector3()
  const viewMat3 = new T.Matrix3()
  const viewProj = new T.Matrix4()
  const invViewProj = new T.Matrix4()

  let exposure = 0.98
  let exposureLocked = false
  let godRaysOn = true
  let bloomOn = true
  let ssaoOn = true
  let lastSceneStats = { calls: 0, triangles: 0 }
  let rw = 1280
  let rh = 720

  const hdrDisplaySupported =
    typeof window !== 'undefined' &&
    typeof matchMedia === 'function' &&
    matchMedia('(dynamic-range: high)').matches &&
    'gpu' in navigator

  return {
    gradePass,
    hdrDisplaySupported,
    getSceneStats: () => lastSceneStats,
    setSize(w, h, pixelRatio) {
      rw = Math.max(2, Math.floor(w * pixelRatio))
      rh = Math.max(2, Math.floor(h * pixelRatio))
      const hw = Math.max(2, Math.floor(rw * 0.5))
      const hh = Math.max(2, Math.floor(rh * 0.5))

      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(w, h, false)
      sceneRT.setSize(rw, rh)
      airMRT.setSize(hw, hh)
      resolveRT.setSize(rw, rh)
      ldrRT.setSize(rw, rh)

      let bw = hw
      let bh = hh
      for (let i = 0; i < bloomRTs.length; i++) {
        bloomRTs[i].setSize(bw, bh)
        bw = Math.max(2, Math.floor(bw * 0.5))
        bh = Math.max(2, Math.floor(bh * 0.5))
      }

      airPass.uniforms.uFullRes.value.set(rw, rh)
      airPass.uniforms.uHalfRes.value.set(hw, hh)
      resolvePass.uniforms.uFullRes.value.set(rw, rh)
      gradePass.uniforms.uResolution.value.set(rw, rh)
      gradePass.uniforms.uAspect.value = rw / Math.max(1, rh)
      fxaaPass.uniforms.uInvRes.value.set(1 / rw, 1 / rh)
    },
    setExposureLocked(locked, fixedVal = 0.98) {
      exposureLocked = Boolean(locked)
      if (locked) exposure = fixedVal
      gradePass.uniforms.uExposure.value = exposure
    },
    setOptions({ godRays, bloom, grain, ssao }) {
      if (godRays !== undefined) godRaysOn = Boolean(godRays)
      if (bloom !== undefined) bloomOn = Boolean(bloom)
      if (grain !== undefined) gradePass.uniforms.uGrain.value = grain
      if (ssao !== undefined) ssaoOn = Boolean(ssao)
    },
    render(dt, { time = 0, wound = 0, dof = 0.0, focusDist = 2.3, sun = null, bounceEnabled = true, speed = 0 } = {}) {
      // ----------------------------------------------------------------------
      // Pass 0: Render Full-Res HDR Scene + Live PCSS Sun Shadow Map
      // ----------------------------------------------------------------------
      renderer.setRenderTarget(sceneRT)
      renderer.clear()
      renderer.render(scene, camera)
      lastSceneStats = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      }

      // Compute exact camera matrices for world-space volumetric march & velocity blur
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      invViewProj.copy(viewProj).invert()
      viewMat3.setFromMatrix4(camera.matrixWorldInverse)
      sunView.copy(SUN_DIR).applyMatrix3(viewMat3).normalize()

      // ----------------------------------------------------------------------
      // Pass 1: Half-Res MRT (3D Shadow-Marched Dust Shafts + 12-Tap AO + Contact GI)
      // ----------------------------------------------------------------------
      const sunDepthTex = sun?.shadow?.map?.depthTexture || null
      airPass.uniforms.tSunDepth.value = sunDepthTex
      airPass.uniforms.uHasSunDepth.value = sunDepthTex ? 1.0 : 0.0
      if (sun?.shadow?.matrix) airPass.uniforms.uSunMatrix.value.copy(sun.shadow.matrix)
      airPass.uniforms.uNear.value = camera.near
      airPass.uniforms.uFar.value = camera.far
      airPass.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse)
      airPass.uniforms.uProj.value.copy(camera.projectionMatrix)
      airPass.uniforms.uInvViewProj.value.copy(invViewProj)
      airPass.uniforms.uCameraPos.value.copy(camera.position)
      airPass.uniforms.uSunViewDir.value.copy(sunView)
      airPass.uniforms.uSSAOStrength.value = ssaoOn ? 0.85 : 0.0
      airPass.uniforms.uContactShadowStrength.value = ssaoOn ? 0.68 : 0.0
      airPass.uniforms.uBounceEnabled.value = bounceEnabled ? 1.0 : 0.0
      airPass.uniforms.uVolumetricEnabled.value = godRaysOn ? 1.0 : 0.0
      airPass.uniforms.uTime.value = time

      renderer.setRenderTarget(airMRT)
      renderer.render(airPass.scene, quadCam)

      // ----------------------------------------------------------------------
      // Pass 2: Full-Res Depth-Aware Bilateral Upsample (gatherAir) + HDR Resolve
      // ----------------------------------------------------------------------
      resolvePass.uniforms.uNear.value = camera.near
      resolvePass.uniforms.uFar.value = camera.far
      resolvePass.uniforms.uDofAmount.value = dof
      resolvePass.uniforms.uFocusDist.value = focusDist
      resolvePass.uniforms.uVolumetricStrength.value = godRaysOn ? 1.25 : 0.0

      renderer.setRenderTarget(resolveRT)
      renderer.render(resolvePass.scene, quadCam)

      // ----------------------------------------------------------------------
      // Pass 3: 5-Level Karis-Filtered HDR Bloom Pyramid (bloom0..bloom4)
      // ----------------------------------------------------------------------
      if (bloomOn) {
        let srcTex = resolveRT.texture
        let sw = rw
        let sh = rh
        for (let i = 0; i < bloomRTs.length; i++) {
          bloomPass.uniforms.tSrc.value = srcTex
          bloomPass.uniforms.uSrcTexel.value.set(1 / sw, 1 / sh)
          bloomPass.uniforms.uPrefilter.value = i === 0 ? 1.0 : 0.0
          renderer.setRenderTarget(bloomRTs[i])
          renderer.render(bloomPass.scene, quadCam)
          srcTex = bloomRTs[i].texture
          sw = bloomRTs[i].width
          sh = bloomRTs[i].height
        }
      }

      // ----------------------------------------------------------------------
      // Pass 4: Velocity Motion Blur + 5-Mip Bloom + Optical sunFlare + film() Grade
      // ----------------------------------------------------------------------
      sunWorld.copy(camera.position).addScaledVector(SUN_DIR, 100.0)
      sunNdc.copy(sunWorld).project(camera)
      camera.getWorldDirection(camFwd)
      const facingSun = camFwd.dot(SUN_DIR)
      const sunVis = T.MathUtils.smoothstep(facingSun, 0.12, 0.72)

      gradePass.uniforms.uInvViewProj.value.copy(invViewProj)
      gradePass.uniforms.uViewProj.value.copy(viewProj)
      gradePass.uniforms.uCameraPos.value.copy(camera.position)
      gradePass.uniforms.uRoadSpeed.value = speed
      gradePass.uniforms.uSunScreen.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5)
      gradePass.uniforms.uSunVisible.value = sunVis
      gradePass.uniforms.uBloomStrength.value = bloomOn ? 0.22 : 0.0
      gradePass.uniforms.uFlareStrength.value = godRaysOn ? 0.30 : 0.0
      gradePass.uniforms.uTime.value = time
      gradePass.uniforms.uWound.value = wound

      if (!exposureLocked) {
        const targetExp = T.MathUtils.lerp(1.04, 0.96, sunVis)
        const rate = targetExp < exposure ? 3.5 : 1.2
        exposure += (targetExp - exposure) * (1 - Math.exp(-Math.min(dt, 0.1) * rate))
      }
      gradePass.uniforms.uExposure.value = exposure

      renderer.setRenderTarget(ldrRT)
      renderer.render(gradePass.scene, quadCam)

      // ----------------------------------------------------------------------
      // Pass 5: Luma-Guided FXAA directly to Screen
      // ----------------------------------------------------------------------
      renderer.setRenderTarget(null)
      renderer.render(fxaaPass.scene, quadCam)
    },
  }
}
