import * as T from 'three'
import { noise } from '../duel3d/shading.js'

/**
 * Stylized Cel-Gouache shader designed to match the approved Mahabharata artwork:
 * - 2-band stepped warm-key / cool-violet shadow ramp with subtle gouache brush grain
 * - Warm terracotta subsurface edge bleed on skin shadow terminators
 * - Matte antique brushed bronze-gold BRDF (never neon lemon-yellow blowout)
 * - Narrow amber sunset rim light on backlit hair/shoulder silhouettes
 * - Optional face-sphere normal smoothing for clean 2D-like face shading at all orbit angles
 * - Works on both procedural meshes (vertex `surface` attr) and GLB meshes (standard `map` texture)
 */

export function createCelGouacheMaterial(uniforms, options = {}) {
  const {
    map = null,
    aoMap = null,
    useVertexSurface = true,
    skinned = true,
    morphTargets = false,
    materialKind = 0, // 0=cloth/leather, 1=antique gold/brass, 2=skin, 3=cloth matte, 4=hair, 5=steel, 6=portrait
    faceSmoothWeight = 0,
    faceCenter = new T.Vector3(0, 1.56, 0.01),
    faceRadius = 0.16,
    baseColor = new T.Color(0xffffff),
    doubleSide = true,
  } = options

  const mat = new T.ShaderMaterial({
    side: doubleSide ? T.DoubleSide : T.FrontSide,
    uniforms: {
      ...uniforms,
      heat: { value: 0 },
      uMap: { value: map },
      uHasMap: { value: map ? 1 : 0 },
      uAoMap: { value: aoMap },
      uHasAo: { value: aoMap ? 1 : 0 },
      uUseSurface: { value: useVertexSurface ? 1 : 0 },
      uKind: { value: materialKind },
      uBaseColor: { value: baseColor.clone() },
      uFaceSmooth: { value: faceSmoothWeight },
      uFaceCenter: { value: faceCenter.clone() },
      uFaceRadius: { value: faceRadius },
      uRimStrength: { value: 1.0 },
      uCelSharpness: { value: 1.0 },
    },
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      ${useVertexSurface ? 'attribute vec4 surface;' : ''}
      uniform vec3 uFaceCenter;
      varying vec4 vCol;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vLocal;
      varying vec3 vHeadLocal;
      varying vec3 vSphereWorldN;
      varying vec3 vPortraitWorldN;
      void main() {
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vNormal = mat3(modelMatrix) * objectNormal;
        vUv = uv;
        vLocal = position;
        vHeadLocal = transformed;
        vSphereWorldN = normalize(mat3(modelMatrix) * normalize((transformed - uFaceCenter) + vec3(0.0, 0.015, 0.02)));
        // For procedural head meshes, bone-skinned radial normal from local position smoothly rotates with head bone!
        vec3 pRad = normalize(position + vec3(0.0, 0.02, 0.03));
        #ifdef USE_SKINNING
          vec3 skinnedRad = (boneMatX * vec4(pRad, 0.0)).xyz * skinWeight.x
                          + (boneMatY * vec4(pRad, 0.0)).xyz * skinWeight.y
                          + (boneMatZ * vec4(pRad, 0.0)).xyz * skinWeight.z
                          + (boneMatW * vec4(pRad, 0.0)).xyz * skinWeight.w;
          vPortraitWorldN = normalize(mat3(modelMatrix) * skinnedRad);
        #else
          vPortraitWorldN = normalize(mat3(modelMatrix) * pRad);
        #endif
        ${useVertexSurface ? 'vCol = surface;' : 'vCol = vec4(1.0, 1.0, 1.0, 0.0);'}
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader:
      noise +
      `
      uniform sampler2D face, guard, arms;
      uniform sampler2D uMap, uAoMap;
      uniform float uHasMap, uHasAo, uUseSurface, uKind;
      uniform vec3 uBaseColor;
      uniform float heat, uFaceSmooth, uFaceRadius, uRimStrength, uCelSharpness;
      uniform vec3 uFaceCenter;
      varying vec4 vCol;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vLocal;
      varying vec3 vHeadLocal;
      varying vec3 vSphereWorldN;
      varying vec3 vPortraitWorldN;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 L = normalize(lightDir);
        if (dot(N, V) < 0.0) N = -N;

        float kind = uUseSurface > 0.5 ? vCol.a : uKind;
        // duel3d/lens.js expects linear RGB and encodes linear->sRGB in post;
        // decode sRGB vertex colors (paint()) to linear while keeping hardware-decoded sRGB textures linear!
        vec3 albedo = uUseSurface > 0.5 ? pow(max(vCol.rgb, vec3(0.0)), vec3(2.2)) : uBaseColor;

        if (uHasMap > 0.5) {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.15) discard;
          // Slight richness curve matching gouache pigment saturation in linear space
          albedo *= pow(max(tex.rgb, vec3(0.0001)), vec3(1.04));
        }

        bool portrait = kind > 5.5 && kind < 7.5;
        if (uUseSurface > 0.5 && portrait) {
          albedo *= kind < 6.5 ? texture2D(face, vUv).rgb : texture2D(guard, vUv).rgb;
        }
        if (uUseSurface > 0.5 && kind > 7.5 && kind < 8.5) {
          albedo *= texture2D(arms, vUv).rgb;
        }

        float ao = uHasAo > 0.5 ? mix(0.42, 1.0, texture2D(uAoMap, vUv).r) : 1.0;

        bool isMetal = abs(kind - 1.0) < 0.15 || (kind > 7.5 && kind < 8.5);
        bool isSkin  = abs(kind - 2.0) < 0.15 || portrait;
        bool isCloth = abs(kind - 3.0) < 0.15;
        bool isHair  = abs(kind - 4.0) < 0.15;
        bool isSteel = abs(kind - 5.0) < 0.15;

        // Smooth stylized anime face normal transfer (prevents harsh polygonal cheek shadows)
        vec3 shadeN = N;
        if (uFaceSmooth > 0.01) {
          vec3 headDir = vHeadLocal - uFaceCenter;
          float headDist = length(headDir);
          float faceMask = (1.0 - smoothstep(uFaceRadius * 0.65, uFaceRadius * 1.18, headDist));
          if (faceMask > 0.001) {
            shadeN = normalize(mix(N, normalize(vSphereWorldN), faceMask * uFaceSmooth));
          }
        } else if (portrait) {
          shadeN = normalize(mix(N, normalize(vPortraitWorldN), 0.52));
        }

        // Subtle gouache dry-brush texture & paper grain
        vec2 brushCoord = vec2(vLocal.x - vLocal.z * 0.78, vLocal.y + vLocal.z * 0.36) * 124.0;
        float stroke = fb(brushCoord * vec2(1.0, 0.34) + fb(brushCoord * 0.16) * 2.4) - 0.5;
        float grain = hash(floor(gl_FragCoord.xy)) - 0.5;

        float NdotL = dot(shadeN, L);
        float d = NdotL + stroke * (isSkin ? 0.04 : 0.085);

        // Shadow map lookup (softened for face so hair locks don't carve harsh diagonal shadows across cheeks)
        float sh = shade(vWorld, 0.0007 + 0.0008 * (1.0 - abs(NdotL)));
        if (portrait) sh = mix(sh, 1.0, 0.80);
        else if (isSkin) sh = mix(sh, 1.0, 0.45);

        // Two-band cel-gouache terminator (matches art/abhimanyu.png graphic light/shadow split)
        float bandHalf = mix(0.11, 0.045, clamp(uCelSharpness, 0.0, 1.0));
        float keyStep = smoothstep(-0.04 - bandHalf, 0.08 + bandHalf, d);
        float lit = keyStep * (0.28 + 0.72 * sh) * ao;

        // Linear-space warm-key vs deep muted violet-indigo shadow palette from art/abhimanyu.png
        vec3 coolShadow = isSkin
          ? vec3(0.38, 0.21, 0.24)
          : isHair
            ? vec3(0.24, 0.18, 0.30)
            : vec3(0.28, 0.22, 0.38);
        coolShadow += shadeN.y * 0.04;

        vec3 warmKey = isMetal
          ? vec3(1.10, 0.92, 0.68)
          : isSkin
            ? vec3(1.12, 0.96, 0.80)
            : vec3(1.08, 0.96, 0.84);

        vec3 lighting = mix(coolShadow, warmKey, lit);

        // Ground warm ochre bounce light on downward-facing planes (linear space!)
        float bounce = max(0.0, dot(shadeN, vec3(0.28, -0.84, -0.32))) * 0.45;
        vec3 rgb = albedo * lighting + vec3(0.006, 0.004, 0.015) * (1.0 - lit) + vec3(0.055, 0.020, 0.006) * bounce * albedo;

        // Skin warm terracotta subsurface scattering right along the cel shadow edge
        if (isSkin) {
          float sssBand = exp(-pow((d - 0.01) / 0.15, 2.0)) * (0.45 + 0.55 * sh);
          rgb += vec3(0.10, 0.024, 0.008) * sssBand;
          if (portrait) rgb = mix(rgb, albedo * mix(vec3(0.55, 0.36, 0.40), vec3(1.06, 0.98, 0.90), lit), 0.48);
        }

        // Antique brushed bronze-gold & cool forged steel (linear space, NO neon lemon-yellow blowout)
        if (isMetal || isSteel) {
          vec3 H = normalize(L + V);
          vec3 R = reflect(-V, N);
          float envBand = smoothstep(0.06, 0.14, R.y + stroke * 0.14) - smoothstep(0.32, 0.46, R.y + stroke * 0.14);
          float specPower = isSteel ? 32.0 : 16.0;
          float spec = smoothstep(0.22, 0.58, pow(max(dot(N, H), 0.0), specPower));
          vec3 specTint = isSteel ? vec3(0.86, 0.92, 1.0) : vec3(0.95, 0.62, 0.22);
          rgb *= 0.82 + 0.18 * smoothstep(-0.22, 0.12, R.y);
          rgb += (envBand * 0.065 + spec * (isSteel ? 0.28 : 0.18) * sh) * specTint;
          if (isSteel) rgb = mix(rgb, rgb * vec3(0.88, 0.92, 1.05) + vec3(0.025, 0.028, 0.04), 0.42);
        }

        // Hair anisotropic satin sheen band (subtle warm umber glint on curls)
        if (isHair) {
          vec3 H = normalize(L + V);
          float aniso = smoothstep(0.70, 0.86, max(dot(N, H), 0.0) + stroke * 0.08);
          rgb = rgb * 0.88 + vec3(0.028, 0.012, 0.005) * aniso * (0.4 + 0.6 * sh);
        }

        // Matte cloth fabric sheen
        if (isCloth) {
          float velvet = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.2);
          rgb += albedo * velvet * 0.10 * (0.35 + 0.65 * lit);
        }

        // Crisp narrow amber sunset rim light on the sunward edge (linear space!)
        float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), isHair ? 2.2 : 2.9);
        float sunSide = smoothstep(-0.22, 0.42, dot(N, L));
        float rimMask = smoothstep(0.36, 0.70, fresnel + stroke * 0.08) * sunSide * (0.32 + 0.68 * sh);
        vec3 rimCol = isHair ? vec3(0.88, 0.28, 0.04) : vec3(0.82, 0.30, 0.06);
        rgb += rimCol * rimMask * (isHair ? 0.92 : 0.56) * uRimStrength;

        // Subtle cool sky edge fill on opposite side so dark indigo/hair never turns muddy black
        rgb += vec3(0.025, 0.022, 0.055) * fresnel * (1.0 - sunSide) * 0.75;

        // Painterly micro-variation
        rgb *= 1.0 + stroke * (isSkin ? 0.032 : 0.068) + grain * 0.024;

        // Localized hit response & atmospheric distance blend (linear warm dust)
        rgb = mix(rgb, vec3(0.95, 0.22, 0.04), heat * 0.42);
        rgb = mix(rgb, vec3(0.56, 0.21, 0.12), smoothstep(4.5, 17.0, distance(cameraPosition, vWorld)) * 0.24);

        // Soft highlight compression in linear space
        rgb = rgb / (vec3(1.0) + max(vec3(0.0), rgb - vec3(0.85)) * 0.45);

        gl_FragColor = vec4(rgb, 1.0);
      }
    `,
  })

  if (morphTargets) {
    mat.morphTargets = true
  }
  return mat
}

/**
 * Subtle dark warm-umber/indigo inverted-hull ink outline material
 * matching the crisp painted contour lines of art/abhimanyu.png & art/ring/abhimanyu.png
 */
export function createInkOutlineMaterial(options = {}) {
  const {
    thickness = 0.0038,
    color = new T.Color(0x231521),
    skinned = true,
  } = options

  // Convert outline color into linear space since lens.js encodes linear -> sRGB!
  const linearColor = color.clone()
  linearColor.convertSRGBToLinear()

  return new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: linearColor },
    },
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      uniform float uThickness;
      void main() {
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
        float dist = distance(cameraPosition, wp.xyz);
        // Scale outline smoothly with camera distance so close-ups stay delicate and mid-shots stay crisp
        float scale = uThickness * clamp(dist * 0.42, 0.45, 1.85);
        wp.xyz += wn * scale;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  })
}

/**
 * Adds a synchronized back-face ink outline sibling mesh for any Mesh or SkinnedMesh.
 */
export function attachInkOutline(mesh, options = {}) {
  const outlineMat = createInkOutlineMaterial({
    thickness: options.thickness ?? 0.0032,
    color: options.color ?? new T.Color(0x231521),
    skinned: mesh.isSkinnedMesh,
  })
  let outline
  if (mesh.isSkinnedMesh) {
    outline = new T.SkinnedMesh(mesh.geometry, outlineMat)
    outline.bind(mesh.skeleton, mesh.bindMatrix)
    outline.frustumCulled = false
    if (mesh.morphTargetInfluences) {
      outline.morphTargetDictionary = mesh.morphTargetDictionary
      outline.morphTargetInfluences = mesh.morphTargetInfluences
    }
  } else {
    outline = new T.Mesh(mesh.geometry, outlineMat)
    outline.frustumCulled = false
  }
  outline.name = (mesh.name || 'mesh') + '_ink'
  outline.userData.isOutline = true
  outline.renderOrder = -1
  mesh.parent?.add(outline)
  outline.position.copy(mesh.position)
  outline.quaternion.copy(mesh.quaternion)
  outline.scale.copy(mesh.scale)
  return outline
}
