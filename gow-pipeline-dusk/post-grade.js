import * as THREE from 'three'
import {FROXEL_SAMPLING_GLSL} from './akasha/air.mjs'
export {FROXEL_SAMPLING_GLSL}

// Each consumer owns its fallback. The volume supplied by the fog pass is borrowed.
export function createFroxelBindings() {
  const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  dummy.format = THREE.RGBAFormat
  dummy.minFilter = dummy.magFilter = THREE.LinearFilter
  dummy.wrapS = dummy.wrapT = dummy.wrapR = THREE.ClampToEdgeWrapping
  dummy.needsUpdate = true

  const uniforms = {
    tFroxelVolume: { value: dummy },
    uFroxelNear: { value: 0.35 },
    uFroxelFar: { value: 140.0 },
    uFroxelDims: { value: new THREE.Vector3(128, 72, 48) },
    uFroxelEnabled: { value: 0 },
    uNear: { value: 0.2 },
    uFar: { value: 280 },
  }

  function sync(fog, camera, enabled) {
    const source = fog?.uniforms
    const volume = source?.tFroxelVolume?.value ?? fog?.texture3D
    const active = enabled && volume && (source?.uFroxelEnabled?.value ?? 1) > 0
    uniforms.tFroxelVolume.value = active ? volume : dummy
    uniforms.uFroxelEnabled.value = active ? 1 : 0
    uniforms.uFroxelNear.value = source?.uFroxelNear?.value ?? 0.35
    uniforms.uFroxelFar.value = source?.uFroxelFar?.value ?? 140.0
    const dims = source?.uFroxelDims?.value ?? fog?.dims
    uniforms.uFroxelDims.value.set(
      dims?.x ?? dims?.[0] ?? dims?.width ?? 128,
      dims?.y ?? dims?.[1] ?? dims?.height ?? 72,
      dims?.z ?? dims?.[2] ?? dims?.depth ?? 48,
    )
    uniforms.uNear.value = camera?.near ?? 0.2
    uniforms.uFar.value = camera?.far ?? 280
  }

  return { uniforms, sync, dispose: () => dummy.dispose() }
}

const FULLSCREEN_VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const BLOOM_DOWN_FRAG = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outBloom;
  uniform sampler2D tSource;
  uniform bool uPrefilter;
  const float threshold = 1.15;
  const float knee = 0.50;
  const float bloomLimit = 8.0;

  vec3 tap(vec2 offset) {
    vec2 texel = 1.0 / vec2(textureSize(tSource, 0));
    vec3 color = textureLod(tSource, vUv + offset * texel, 0.0).rgb;
    if (uPrefilter) {
      // A single hot texel can contribute to all five groups before weighting.
      float peak = max(color.r, max(color.g, color.b));
      const float limit = threshold + bloomLimit;
      color *= limit / max(peak, limit);
    }
    return color;
  }

  // A soft luminance weight on each group rejects isolated hot samples.
  // Limit the peak with a common scale to preserve the hue of bronze glints.
  vec4 karisGroup(vec3 color) {
    color = max(color, vec3(0.0));
    float peak = max(color.r, max(color.g, color.b));
    float t = clamp(peak - threshold + knee, 0.0, 2.0 * knee);
    float soft = t * t / (4.0 * knee);
    float excess = min(bloomLimit, max(soft, peak - threshold));
    color *= excess / max(peak, 1e-6);
    float weight = 1.0 / (1.0 + dot(color, vec3(0.2126, 0.7152, 0.0722)));
    return vec4(color * weight, weight);
  }

  void main() {
    // Jimenez 13-tap footprint. The inner four taps carry half the energy.
    vec3 nw = tap(vec2(-2,  2));
    vec3 n  = tap(vec2( 0,  2));
    vec3 ne = tap(vec2( 2,  2));
    vec3 w  = tap(vec2(-2,  0));
    vec3 c  = tap(vec2( 0,  0));
    vec3 e  = tap(vec2( 2,  0));
    vec3 sw = tap(vec2(-2, -2));
    vec3 s  = tap(vec2( 0, -2));
    vec3 se = tap(vec2( 2, -2));
    vec3 inner = (tap(vec2(-1, 1)) + tap(vec2(1, 1))
                + tap(vec2(-1,-1)) + tap(vec2(1,-1))) * 0.25;

    vec3 result;
    if (uPrefilter) {
      vec4 groups = 4.0 * karisGroup(inner)
                  + karisGroup((nw + n + w + c) * 0.25)
                  + karisGroup((ne + n + e + c) * 0.25)
                  + karisGroup((sw + s + w + c) * 0.25)
                  + karisGroup((se + s + e + c) * 0.25);
      result = groups.rgb / groups.a;
    } else {
      result = inner * 0.5 + c * 0.125
             + (n + w + e + s) * 0.0625 + (nw + ne + sw + se) * 0.03125;
    }
    outBloom = vec4(result, 1.0);
  }
`

const BLOOM_UP_FRAG = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outBloom;
  uniform sampler2D tFine;
  uniform sampler2D tCoarse;
  uniform float uCoarseWeight;

  vec3 tap(vec2 offset) {
    vec2 texel = 1.0 / vec2(textureSize(tCoarse, 0));
    return textureLod(tCoarse, vUv + offset * texel, 0.0).rgb;
  }

  void main() {
    // Four bilinear taps approximate the 3x3 tent on a 2x upsample.
    // A 3/4 texel offset keeps its second moment at quarter-texel phases.
    vec3 tent = 0.25 * (tap(vec2(-0.75, -0.75)) + tap(vec2(0.75, -0.75))
                      + tap(vec2(-0.75,  0.75)) + tap(vec2(0.75,  0.75)));
    vec3 fine = textureLod(tFine, vUv, 0.0).rgb;
    outBloom = vec4(mix(fine, tent, uCoarseWeight), 1.0);
  }
`

const DEBUG_MODES = ['final', 'velocity', 'froxel', 'depth', 'split-before-after']

import {displayTransform} from './akasha/display.mjs'
const DISPLAY_FRAG = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D tTaa;
  uniform sampler2D tRaw;
  uniform sampler2D tDepth;
  uniform sampler2D tVelocity;
  uniform sampler2D tBloom;
  uniform sampler2D tGlare;
  uniform vec2 uResolution;
  uniform float uSubject;
  uniform float uTaaDepth;
  uniform float uExposure;
  ${displayTransform}
  uniform float uTime;
  uniform float uSplitPos;
  uniform bool uFilmGrade;
  uniform bool uDeferGrain;
  uniform int uDebugMode;
  ${FROXEL_SAMPLING_GLSL}

  const int VELOCITY = 1;
  const int FROXEL = 2;
  const int DEPTH = 3;
  const int SPLIT = 4;

  float luma(vec3 rgb) {
    return dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 rawDisplay(vec3 color) {
    return pow(clamp(color * uExposure, 0.0, 1.0), vec3(1.0 / 2.2));
  }

  vec3 filmic(vec3 hdr) {
    float y = luma(hdr);
    float shadow = 1.0 - smoothstep(0.025, 0.28, y);
    float middle = (1.0 - shadow) * (1.0 - smoothstep(0.85, 3.2, y));
    vec3 balance = vec3(1.0) + shadow * vec3(-.11,.044,.15)
                             + middle * vec3(.008,.012,.01);
    hdr *= balance;

    // AgX-inspired log exposure and sigmoid. The inset matrix is expressed as
    // a mix toward equal-luminance grey. It preserves the entire neutral axis.
    vec3 inset = mix(vec3(luma(hdr)), hdr, 0.806);
    vec3 stops = log2(max(inset, vec3(1e-7)) / 0.18);
    // A smooth change of slope above diffuse white leaves room for the sun.
    vec3 shoulder = log2(1.0 + exp2(stops - 2.5));
    vec3 shaped = 1.375 * stops - .54 * shoulder - 1.78;
    vec3 curved = 0.993 / (1.0 + exp2(-shaped));

    // Invert the inset in the midrange, easing off toward bright clouds.
    float highlight = smoothstep(0.75, 6.0, y);
    float saturation = mix(1.059,1.079,highlight);
    vec3 mapped = mix(vec3(luma(curved)), curved, saturation);
    // Retain a toe in the blue-sensitive layer. Preserve small chromatic
    // variations in indigo and under the backlit black hair.
    mapped+=vec3(.0026,.0032,.0044)*shadow;
    return max(mapped, vec3(0.0));
  }

  float grainSample(vec2 pixel) {
    vec3 p = fract(vec3(pixel, floor(uTime * 60.0)) * vec3(0.1031, 0.11369, 0.13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.z) * p.y) * 2.0 - 1.0;
  }


  // Recover in-focus microcontrast after temporal reconstruction. Work
  // on linear luminance, preserve hue and suppress halos at silhouettes.
  vec3 focusedDetail(vec3 rgb) {
    vec2 d = 1.0 / uResolution;
    vec4 adjacent = vec4(
      luma(textureLod(tTaa, vUv - vec2(d.x, 0.), 0.).rgb),
      luma(textureLod(tTaa, vUv + vec2(d.x, 0.), 0.).rgb),
      luma(textureLod(tTaa, vUv - vec2(0., d.y), 0.).rgb),
      luma(textureLod(tTaa, vUv + vec2(0., d.y), 0.).rgb)
    );
    float y = luma(rgb), avg = dot(adjacent, vec4(.25));
    float lo = min(y, min(min(adjacent.x, adjacent.y), min(adjacent.z, adjacent.w)));
    float hi = max(y, max(max(adjacent.x, adjacent.y), max(adjacent.z, adjacent.w)));
    float gain = .78 * (1. - smoothstep(.28, .85, (hi - lo) / (.025 + hi)));
    float detail = clamp(gain * (y - avg), -.16 * (hi - lo), .16 * (hi - lo));
    return rgb * (1. + detail / (.018 + y));
  }

  // A far-field thin-lens approximation. Only gather samples farther than
  // the subject's rear plane, so steel and hair never bleed onto the sky.
  // When TAA is active, read its full-resolution temporally stabilized eye
  // depth from tTaa.a instead of raw jittered tDepth to prevent silhouette strobing.
  vec3 farLens(vec4 taaSample) {
    vec3 center = taaSample.rgb;
    float subj = abs(uSubject);
    if (subj <= 0.0) return center;
    float z = uTaaDepth > 0.5 ? taaSample.a : linearDepth(textureLod(tDepth, vUv, 0.).r);
    float limit = subj * 1.19 + .21;
    float radius = clamp(1. - limit / max(z, 0.01), 0., 1.) * min(6.5, 16. / subj) * uResolution.y / 1080.;
    if (radius < .48) return uTaaDepth > .5 ? focusedDetail(center) : center;
    vec2 d = radius / uResolution;
    vec3 sum = center * 1.05;
    float weights = 1.05;
    int taps = uSubject < 0.0 ? 8 : 15;
    float invTaps = 1.0 / float(taps);
    for (int i = 0; i < 15; i++) {
      if (i >= taps) break;
      float f = float(i) + .5;
      float a = f * 2.399963;
      vec2 uv = vUv + d * sqrt(f * invTaps) * vec2(cos(a), sin(a));
      vec4 tap = textureLod(tTaa, uv, 0.);
      float depth = uTaaDepth > 0.5 ? tap.a : linearDepth(textureLod(tDepth, uv, 0.).r);
      float weight = smoothstep(limit * .93, limit * 1.24, depth);
      sum += weight * tap.rgb;
      weights += weight;
    }
    return mix(center, sum / weights, smoothstep(.48, 1.3, radius));
  }
  vec3 gradedDisplay(vec3 taaCol) {
    vec3 bloom = textureLod(tBloom, vUv, 0.0).rgb;
    vec3 stray = textureLod(tGlare, vUv, 0.).rgb;
    vec3 hdr = max((taaCol + stray) * uExposure + bloom * 0.103, vec3(0.0));
    vec3 display = uPrint.x>0.?printFilm(hdr):pow(filmic(hdr), vec3(1.0 / 2.2));
    vec2 pos = vUv * 2.0 - 1.0;
    float vig = 1.0 - smoothstep(0.30, 2.0, dot(pos, pos));
    // Preserve bright cloud edges. Let broad light falloff darken corners
    // more than a sunlit horizon that enters the edge of the frame.
    display *= mix(.818,1.0,vig+.25*(1.-vig)*smoothstep(.35,.93,luma(display)));
    display=clamp(1.014*display-(uPrint.x>0.?.006:.013),0.,1.);
    if (uDeferGrain) return display;
    float y = luma(display);
    float amplitude = 0.0065 * smoothstep(0.0, 0.14, y) * (1.0 - 0.48 * smoothstep(0.65, 0.98, y));
    return clamp(display + grainSample(gl_FragCoord.xy) * amplitude, 0.0, 1.0);
  }

  vec3 velocityView() {
    vec3 velocity = textureLod(tVelocity, vUv, 0.0).xyz;
    vec2 motion = velocity.xy * uResolution;
    float velPx = length(motion);
    float angle = velPx > 1e-5 ? atan(motion.y, motion.x) / 6.28318530718 : 0.0;
    vec3 phase = fract(angle + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0));
    vec3 wheel = clamp(abs(phase * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    float strength = 1.0 - exp2(-0.65 * velPx);
    float sceneY = max(0.0, luma(textureLod(tTaa, vUv, 0.0).rgb));
    vec2 grid = mod(gl_FragCoord.xy, 64.0);
    float line = 1.0 - step(1.0, min(grid.x, grid.y));
    float base = 0.02 + 0.18 * sqrt(sceneY / (1.0 + sceneY)) + 0.04 * line;
    vec3 color = vec3(base) + (0.06 + 0.79 * wheel) * strength;
    return color + (velocity.z>1.5?vec3(.13,.019,.055):vec3(0.0,.15,.20)*velocity.z);
  }

  vec3 froxelView(float rawD) {
    if (uFroxelEnabled < 0.5) return vec3(0.018, 0.027, 0.045);
    float slices = uFroxelDims.z;
    float w = rawD >= 0.999987 ? 1.0 - 0.5 / slices
            : froxelDepthToW(linearDepth(rawD), uFroxelNear, uFroxelFar, slices);
    vec4 fog = froxelRead(vUv,w);
    float opacity = clamp(1.0 - fog.a, 0.0, 1.0);
    vec3 scatter = max(fog.rgb, vec3(0.0));
    // Separate a sunlit shaft from an equally dense patch of shadowed dust.
    float beam = mix(luma(scatter), max(0.0, scatter.r - scatter.b), 0.65);
    float light = smoothstep(0.18, 0.84, beam / max(opacity, 0.025));
    vec3 gold = (1.0 - exp(-scatter * vec3(4.5, 3.8, 2.5))) * vec3(1.0, 0.76, 0.19);
    vec3 atmosphere = vec3(0.012, 0.28, 0.64) * sqrt(opacity);
    vec3 color = gold * (0.23 + 0.77 * light) + atmosphere * (1.0 - 0.88 * light);
    float slice = w * slices - 0.5;
    float bandWidth = clamp(fwidth(slice), 0.012, 0.18);
    float distanceToSlice = abs(fract(slice + 0.5) - 0.5);
    float line = 1.0 - smoothstep(0.0, bandWidth, distanceToSlice);
    if (slice > 0.0 && slice < slices - 1.001) color += line * vec3(0.021, 0.042, 0.057);
    return pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  }

  vec3 depthView(float rawD) {
    float linD = linearDepth(rawD);
    float d = clamp(log(linD / uNear) / log(uFar / uNear), 0.0, 1.0);
    vec3 color = mix(vec3(1.0, 0.88, 0.58), vec3(0.94, 0.49, 0.24), smoothstep(0.08, 0.40, d));
    color = mix(color, vec3(0.34, 0.53, 0.88), smoothstep(0.36, 0.57, d));
    color = mix(color, vec3(0.20, 0.18, 0.46), smoothstep(0.55, 0.74, d));
    color = mix(color, vec3(0.032, 0.055, 0.092), smoothstep(0.73, 1.0, d));
    vec4 ticks = abs(linD / vec4(5.0, 15.0, 35.0, 70.0) - 1.0);
    float nearest = min(min(ticks.x, ticks.y), min(ticks.z, ticks.w));
    float width = clamp(fwidth(linD) / linD, 0.003, 0.025);
    float line = 1.0 - smoothstep(0.0, width, nearest);
    return mix(color, vec3(1.0, 0.93, 0.72), 0.34 * line);
  }

  void main() {
    vec3 color;
    if (uDebugMode == VELOCITY) {
      color = velocityView();
    } else if (uDebugMode == FROXEL) {
      color = froxelView(textureLod(tDepth, vUv, 0.0).r);
    } else if (uDebugMode == DEPTH) {
      color = depthView(textureLod(tDepth, vUv, 0.0).r);
    } else if (uDebugMode == SPLIT) {
      float divider = floor(uSplitPos * uResolution.x + 0.5);
      float distancePx = abs(gl_FragCoord.x - divider);
      if (distancePx < 1.0) {
        color = vec3(0.95, 0.78, 0.34);
      } else {
        color = vUv.x < uSplitPos ? rawDisplay(textureLod(tRaw, vUv, 0.0).rgb)
                                  : gradedDisplay(textureLod(tTaa, vUv, 0.0).rgb);
        if (distancePx < 2.0) color *= 0.46;
      }
    } else {
      vec4 taaSample = textureLod(tTaa, vUv, 0.0);
      color = uFilmGrade ? gradedDisplay(farLens(taaSample)) : rawDisplay(taaSample.rgb);
    }
    // Only the intermediate FXAA target needs luma. Sending it to the
    // premultiplied canvas leaks the page background through the grade.
    outColor = vec4(color, uDeferGrain ? luma(color) : 1.0);
  }
`

// Post-tonemap FXAA 3.11 Quality + edge-aware RCAS detail recovery + film grain.
// Catches disoccluded 1-frame silhouettes, thin spears, shield rims and hair
// edges that TAA must reset, without softening flat skin pores or fabric weaves.
const FXAA_FRAG = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D tSource;
  uniform vec2 uInvRes;
  uniform float uTime;
  uniform float uSharp;

  float grainSample(vec2 pixel) {
    vec3 p = fract(vec3(pixel, floor(uTime * 60.0)) * vec3(0.1031, 0.11369, 0.13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.z) * p.y) * 2.0 - 1.0;
  }

  void main() {
    vec4 center = textureLod(tSource, vUv, 0.0);
    float lumaM = center.a;
    float lumaN = textureLod(tSource, vUv + vec2(0.0, uInvRes.y), 0.0).a;
    float lumaS = textureLod(tSource, vUv - vec2(0.0, uInvRes.y), 0.0).a;
    float lumaE = textureLod(tSource, vUv + vec2(uInvRes.x, 0.0), 0.0).a;
    float lumaW = textureLod(tSource, vUv - vec2(uInvRes.x, 0.0), 0.0).a;

    float lumaMin = min(lumaM, min(min(lumaN, lumaS), min(lumaE, lumaW)));
    float lumaMax = max(lumaM, max(max(lumaN, lumaS), max(lumaE, lumaW)));
    float lumaRange = lumaMax - lumaMin;

    float edgeThresh = max(0.052, lumaMax * 0.135);
    float edgeBlend = smoothstep(edgeThresh * 0.80, edgeThresh * 1.45, lumaRange);

    vec3 rgb = center.rgb;
    if (edgeBlend > 0.001) {
      float lumaNW = textureLod(tSource, vUv + vec2(-uInvRes.x,  uInvRes.y), 0.0).a;
      float lumaNE = textureLod(tSource, vUv + vec2( uInvRes.x,  uInvRes.y), 0.0).a;
      float lumaSW = textureLod(tSource, vUv + vec2(-uInvRes.x, -uInvRes.y), 0.0).a;
      float lumaSE = textureLod(tSource, vUv + vec2( uInvRes.x, -uInvRes.y), 0.0).a;

      float lumaNS = lumaN + lumaS;
      float lumaEW = lumaE + lumaW;
      float lumaCorners = lumaNW + lumaNE + lumaSW + lumaSE;

      float edgeH = abs(-2.0 * lumaW + lumaNW + lumaSW)
                  + abs(-2.0 * lumaM + lumaNS) * 2.0
                  + abs(-2.0 * lumaE + lumaNE + lumaSE);
      float edgeV = abs(-2.0 * lumaN + lumaNW + lumaNE)
                  + abs(-2.0 * lumaM + lumaEW) * 2.0
                  + abs(-2.0 * lumaS + lumaSW + lumaSE);
      bool horizontal = edgeH >= edgeV;

      float luma1 = horizontal ? lumaS : lumaW;
      float luma2 = horizontal ? lumaN : lumaE;
      float grad1 = abs(luma1 - lumaM);
      float grad2 = abs(luma2 - lumaM);
      bool is1Steepest = grad1 >= grad2;
      float gradScaled = 0.25 * max(grad1, grad2);

      float stepLen = horizontal ? uInvRes.y : uInvRes.x;
      float lumaLocalAvg;
      if (is1Steepest) {
        stepLen = -stepLen;
        lumaLocalAvg = 0.5 * (luma1 + lumaM);
      } else {
        lumaLocalAvg = 0.5 * (luma2 + lumaM);
      }

      vec2 curUv = vUv;
      if (horizontal) curUv.y += stepLen * 0.5;
      else curUv.x += stepLen * 0.5;

      vec2 stepDir = horizontal ? vec2(uInvRes.x, 0.0) : vec2(0.0, uInvRes.y);
      vec2 uv1 = curUv - stepDir;
      vec2 uv2 = curUv + stepDir;

      float lumaEnd1 = textureLod(tSource, uv1, 0.0).a - lumaLocalAvg;
      float lumaEnd2 = textureLod(tSource, uv2, 0.0).a - lumaLocalAvg;
      bool reached1 = abs(lumaEnd1) >= gradScaled;
      bool reached2 = abs(lumaEnd2) >= gradScaled;
      const float STEPS[8] = float[8](1.0, 1.5, 2.0, 2.0, 2.0, 2.0, 4.0, 8.0);
      for (int i = 0; i < 8; i++) {
        if (reached1 && reached2) break;
        float s = STEPS[i];
        if (!reached1) {
          uv1 -= stepDir * s;
          lumaEnd1 = textureLod(tSource, uv1, 0.0).a - lumaLocalAvg;
          reached1 = abs(lumaEnd1) >= gradScaled;
        }
        if (!reached2) {
          uv2 += stepDir * s;
          lumaEnd2 = textureLod(tSource, uv2, 0.0).a - lumaLocalAvg;
          reached2 = abs(lumaEnd2) >= gradScaled;
        }
      }

      float dist1 = horizontal ? (vUv.x - uv1.x) : (vUv.y - uv1.y);
      float dist2 = horizontal ? (uv2.x - vUv.x) : (uv2.y - vUv.y);
      bool isDir1 = dist1 < dist2;
      float distMin = min(dist1, dist2);
      float edgeThick = max(dist1 + dist2, 1e-6);
      float pixelOffset = -distMin / edgeThick + 0.5;

      bool isLumaCenterSmaller = lumaM < lumaLocalAvg;
      bool correctVariation = ((isDir1 ? lumaEnd1 : lumaEnd2) < 0.0) != isLumaCenterSmaller;
      float finalOffset = correctVariation ? pixelOffset : 0.0;

      // Conservative sub-pixel blend (TAA already resolves sub-pixel AA; a high
      // cap causes 1px specular glints and hair strands to hunt frame-to-frame).
      float lumaAvg = (2.0 * (lumaNS + lumaEW) + lumaCorners) / 12.0;
      float subOff1 = clamp(abs(lumaAvg - lumaM) / lumaRange, 0.0, 1.0);
      float subOff2 = (-2.0 * subOff1 + 3.0) * subOff1 * subOff1;
      float subFinal = subOff2 * subOff2 * 0.28;
      finalOffset = max(finalOffset, subFinal);

      vec2 finalUv = vUv;
      if (horizontal) finalUv.y += finalOffset * stepLen;
      else finalUv.x += finalOffset * stepLen;
      vec3 aaRgb = textureLod(tSource, finalUv, 0.0).rgb;
      rgb = mix(center.rgb, aaRgb, edgeBlend);
    }
    // Smooth dead-zone handoff so pixels near the edge threshold never flip-flop
    // between FXAA blur and RCAS sharpening on consecutive frames.
    float sharpMask = 1.0 - smoothstep(edgeThresh * 0.42, edgeThresh * 0.95, lumaRange);
    if (uSharp > 0.001 && sharpMask > 0.001) {
      vec3 cN = textureLod(tSource, vUv + vec2(0.0, uInvRes.y), 0.0).rgb;
      vec3 cS = textureLod(tSource, vUv - vec2(0.0, uInvRes.y), 0.0).rgb;
      vec3 cE = textureLod(tSource, vUv + vec2(uInvRes.x, 0.0), 0.0).rgb;
      vec3 cW = textureLod(tSource, vUv - vec2(uInvRes.x, 0.0), 0.0).rgb;
      vec3 mn = min(rgb, min(min(cN, cS), min(cE, cW)));
      vec3 mx = max(rgb, max(max(cN, cS), max(cE, cW)));
      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);
      float w = -uSharp * sharpMask * 0.25 * sqrt(max(amp.r, max(amp.g, amp.b)));
      rgb = clamp((rgb + (cN + cS + cE + cW) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
    }

    float y = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    float amplitude = 0.0065 * smoothstep(0.0, 0.14, y) * (1.0 - 0.48 * smoothstep(0.65, 0.98, y));
    outColor = vec4(clamp(rgb + grainSample(gl_FragCoord.xy) * amplitude, 0.0, 1.0), 1.0);
  }
`

const BLOOM_WEIGHTS = [0.26, 0.26, 0.22, 0.16, 0.10]

function bloomTarget(name) {
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat, type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false,
  })
  rt.texture.name = name
  return rt
}

export function createPostGradePass(width, height,print) {
  const bloomDownRTs = BLOOM_WEIGHTS.map((_, i) => bloomTarget('Bloom.Down' + i))
  const bloomUpRTs = BLOOM_WEIGHTS.slice(1).map((_, i) => bloomTarget('Bloom.Up' + i))
  const fxaaRT = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false,
  })
  fxaaRT.texture.name = 'Display.PreAA'
  const fog = createFroxelBindings()
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  black.needsUpdate = true
  const down = { tSource: { value: null }, uPrefilter: { value: true } }
  const up = { tFine: { value: null }, tCoarse: { value: null }, uCoarseWeight: { value: 0 } }
  const display = {
    ...fog.uniforms,
    tAces:{value:print},uPrint:{value:new THREE.Vector4(1.86,0,0,0)},
    tTaa: { value: null },
    tRaw: { value: null },
    tDepth: { value: null },
    tVelocity: { value: black },
    tBloom: { value: black },tGlare:{value:black},
    uResolution: { value: new THREE.Vector2() },
    uSubject: {value:0},
    uTaaDepth: { value: 0 },
    uExposure: { value: 1.0 },
    uTime: { value: 0 },
    uSplitPos: { value: 0.5 },
    uFilmGrade: { value: true },
    uDeferGrain: { value: false },
    uDebugMode: { value: 0 },
  }
  const fxaa = {
    tSource: { value: fxaaRT.texture },
    uInvRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uSharp: { value: 0.16 },
  }

  const material = (name, fragmentShader, uniforms) => new THREE.ShaderMaterial({
    name, glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  })
  const downMat = material('BloomDown', BLOOM_DOWN_FRAG, down)
  const upMat = material('BloomUp', BLOOM_UP_FRAG, up)
  const displayMat = material('FilmDisplay', DISPLAY_FRAG, display)
  const fxaaMat = material('EdgeAA', FXAA_FRAG, fxaa)
  const screen = new THREE.Scene()
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), displayMat)
  quad.frustumCulled = false
  screen.add(quad)

  function draw(renderer, target, mat) {
    quad.material = mat
    renderer.setRenderTarget(target)
    renderer.render(screen, quadCamera)
  }

  function bloom(renderer, taaTex) {
    let source = taaTex
    for (let i = 0; i < bloomDownRTs.length; ++i) {
      down.tSource.value = source
      down.uPrefilter.value = i === 0
      draw(renderer, bloomDownRTs[i], downMat)
      source = bloomDownRTs[i].texture
    }

    // Normalize each partial sum. A constant field retains its brightness
    // through the whole pyramid, independent of its number of levels.
    let coarseWeight = BLOOM_WEIGHTS[BLOOM_WEIGHTS.length - 1]
    for (let i = bloomUpRTs.length - 1; i >= 0; --i) {
      up.tFine.value = bloomDownRTs[i].texture
      up.tCoarse.value = source
      up.uCoarseWeight.value = coarseWeight / (coarseWeight + BLOOM_WEIGHTS[i])
      coarseWeight += BLOOM_WEIGHTS[i]
      draw(renderer, bloomUpRTs[i], upMat)
      source = bloomUpRTs[i].texture
    }
    return source
  }

  const debugCtx = {}
  function setDebugContext({ velocityTexture, camera,glare } = {}) {
    display.tGlare.value=glare??black
    debugCtx.velocityTexture = velocityTexture
    debugCtx.camera = camera
  }

  function render(renderer, taaTex, hdrTex, depthTex, froxelFog, time, toggles = {}, debugMode = 'final', extra = {}) {
    const velTex = extra.velocityTexture ?? debugCtx.velocityTexture
    const cam = extra.camera ?? debugCtx.camera
    const filmGradeOn = toggles?.filmGrade !== false
    const doBloom = filmGradeOn && (debugMode === 'final' || debugMode === 'split-before-after')
    const savedTarget = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace?.() ?? 0
    const level = renderer.getActiveMipmapLevel?.() ?? 0
    const autoClear = renderer.autoClear
    try {
      renderer.autoClear = false
      display.tBloom.value = doBloom ? bloom(renderer, taaTex) : black
      display.tTaa.value = taaTex
      display.tRaw.value = hdrTex
      display.tDepth.value = depthTex
      display.tVelocity.value = velTex ?? black
      const subj = toggles?.lens===false||toggles?.taa===false?(cam?.userData.subject??0):0
      display.uSubject.value = toggles?.fastLens && subj > 0 ? -subj : subj
      display.uTaaDepth.value = toggles?.taaDepth ? 1 : 0
      display.uTime.value = time ?? 0
      display.uPrint.value.set(toggles?.print??1.88,toggles?.balance??.57,0,0)
      display.uExposure.value = toggles?.exposure ?? 1.0
      display.uSplitPos.value = toggles?.splitPos ?? 0.5
      display.uFilmGrade.value = filmGradeOn
      display.uDebugMode.value = Math.max(0, DEBUG_MODES.indexOf(debugMode))
      fog.sync(froxelFog, cam, toggles?.froxelFog !== false)
      // Post-tonemap FXAA uses discrete edge-direction switches that re-introduce
      // 3-10x temporal shimmer when layered over TAA. Keep it as fallback when
      // TAA is disabled, or when explicitly forced via toggles.fxaa === true.
      const doFxaa = filmGradeOn && debugMode === 'final' &&
        (toggles?.fxaa === true || (toggles?.fxaa !== false && toggles?.taa === false))
      display.uDeferGrain.value = doFxaa
      if (doFxaa) {
        draw(renderer, fxaaRT, displayMat)
        fxaa.uTime.value = time ?? 0
        const scale = toggles?.renderScale ?? 1
        fxaa.uSharp.value = scale < 0.99 ? Math.min(0.24, (1 - scale) * 0.65 + 0.04) : 0.04
        draw(renderer, null, fxaaMat)
      } else {
        draw(renderer, null, displayMat)
      }
    } finally {
      renderer.autoClear = autoClear
      renderer.setRenderTarget(savedTarget, face, level)
    }
  }

  function resize(w, h) {
    let rw = Number.isFinite(w) ? Math.max(2, Math.floor(w)) : 2
    let rh = Number.isFinite(h) ? Math.max(2, Math.floor(h)) : 2
    display.uResolution.value.set(rw, rh)
    fxaaRT.setSize(rw, rh)
    fxaa.uInvRes.value.set(1 / rw, 1 / rh)
    for (let i = 0; i < bloomDownRTs.length; ++i) {
      rw = Math.max(1, Math.floor(rw / 2))
      rh = Math.max(1, Math.floor(rh / 2))
      bloomDownRTs[i].setSize(rw, rh)
      bloomUpRTs[i]?.setSize(rw, rh)
    }
  }

  function dispose() {
    for (const rt of bloomDownRTs) rt.dispose()
    for (const rt of bloomUpRTs) rt.dispose()
    fxaaRT.dispose()
    fog.dispose()
    black.dispose()
    quad.geometry.dispose()
    downMat.dispose()
    upMat.dispose()
    displayMat.dispose()
    fxaaMat.dispose()
  }

  resize(width, height)
  return { setDebugContext, render, resize, dispose, hdrMaterials:[downMat,upMat], displayMat }
}


