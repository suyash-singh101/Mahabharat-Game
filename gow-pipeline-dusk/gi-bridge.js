import {gameBytes} from './delivery/client.mjs'
import {yieldTask} from './akasha/loading.mjs'
import * as THREE from 'three'
import { loadGpuTexture } from './akasha/ktx2.mjs'
import { surfaceTiles, surfaceChannels } from './akasha/field-maps.mjs'
import {transport,gatherLight,lightStudy} from './akasha/cones.mjs'
import {cloudLight,prepareShelf,packWeather,setShelf,breakLight} from './akasha/shelf.mjs'
import { hostPCF } from './akasha/horizon.mjs'
import { sunSamples } from './akasha/sun-samples.mjs'
import { innerPCF } from './akasha/sun.mjs'
import {setWeather} from './akasha/squall.mjs'
import { cloudsReady, makeSky, primeSky } from './sky-dome.mjs'

export const SUN_DIR = new THREE.Vector3(0.294, 0.149, -0.944).normalize()
export const SUN_COLOR = new THREE.Color(1,.553,.226)

// r188 Basic shadows use an unsigned, nearest-filtered depth attachment, with
// compareFunction = null. The fog reads the very same normalized red channel.
const pcss = /* glsl */ `
  #else
    #ifdef USE_REVERSED_DEPTH_BUFFER
      const float kuraDepthSign = -1.0;
    #else
      const float kuraDepthSign = 1.0;
    #endif

    ${innerPCF}
    ${hostPCF}
    // Keep the field shadow independent of the foreground detail pass. Keep
    // the sampled visibility for the aureole and nearby occluders.
    #define KURA_SOLAR_SHADOW
    float kuraSunVisibility = 1.0;
    float kuraCloseBlocker = 0.0;

    ${sunSamples}

    // WebGL2 has no textureGather. Compare at each of the four *texel centers*
    // on the receiver plane, then interpolate the visibility, never the depths.
    vec3 kuraFootprint(sampler2D depths, vec2 p, float z, vec2 slope) {
      ivec2 base = ivec2(floor(p));
      vec2 f = fract(p);
      vec4 d = vec4(texelFetch(depths, base, 0).r,
                    texelFetch(depths, base + ivec2(1, 0), 0).r,
                    texelFetch(depths, base + ivec2(0, 1), 0).r,
                    texelFetch(depths, base + ivec2(1, 1), 0).r);
      vec4 ref = vec4(z - dot(slope, f)) + vec4(0.0, slope.x, slope.y, slope.x + slope.y);
      vec4 depth = (ref - d) * kuraDepthSign;
      vec4 weights = vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
      vec4 cover = smoothstep(.00010,.00027,depth)*weights;
      float light = dot(smoothstep(-.000052,.000084,-depth),weights);
      return vec3(dot(cover,vec4(1.)),dot(depth,cover),light);
    }

    // Exact texel-center receiver-plane comparison for wide blocker search and
    // broad penumbra disks (>1.7 texels), avoiding 4x redundant texelFetches.
    vec2 kuraBlocker1(sampler2D depths, vec2 p, float z, vec2 slope, vec2 offset) {
      ivec2 t = ivec2(floor(p + offset + 0.5));
      float d = texelFetch(depths, t, 0).r;
      float depth = (z + dot(slope, vec2(t) - p) - d) * kuraDepthSign;
      float cover = smoothstep(.00010, .00027, depth);
      return vec2(cover, depth * cover);
    }

    float kuraLit1(sampler2D depths, vec2 p, float z, vec2 slope, vec2 offset) {
      ivec2 t = ivec2(floor(p + offset + 0.5));
      float d = texelFetch(depths, t, 0).r;
      float depth = (z + dot(slope, vec2(t) - p) - d) * kuraDepthSign;
      return smoothstep(-.000052, .000084, -depth);
    }

    float getShadow(sampler2D depths, vec2 size, float intensity, float bias,
                    float radius, vec4 shadowCoord) {
      vec3 q = shadowCoord.xyz / shadowCoord.w;
      q.z += bias * kuraDepthSign;
      vec2 p = q.xy * size - 0.5;
      vec3 dx = dFdx(vec3(p, q.z));
      vec3 dy = dFdy(vec3(p, q.z));
      vec3 plane = cross(dx, dy);
      vec2 slope = abs(plane.z) > 1e-8 ? -plane.xy / plane.z : vec2(0.0);
      slope = clamp(slope, -4.0 / size, 4.0 / size);

      vec2 margin = min(q.xy, 1.0 - q.xy);
      float edge = min(margin.x, margin.y);
      // Leave room for the entire filter, even on smaller shadow maps.
      float guard = 15.5 / min(size.x, size.y);
      if (edge <= guard || q.z <= 0.0 || q.z >= 1.0) {
        float distant = 1.;
        #ifdef KURA_HOST
         distant = (radius < 0.0 || radius >= 1.0) ? hostShadowFast() : hostShadow();
        #endif
        kuraSunVisibility=distant;
        if (radius >= 0.0) {
         #ifdef KURA_INNER_SUN
          kuraSunVisibility=closeSun(distant,vec2(1.,0.));
          kuraCloseBlocker=max(kuraCloseBlocker,distant-kuraSunVisibility);
         #endif
        }
        return kuraSunVisibility;
      }
      float coverage = smoothstep(guard, guard + 0.038, edge);
      coverage *= smoothstep(0.0, 0.025, min(q.z, 1.0 - q.z));

      // Negative radius signals the half-resolution rippled planar reflection
      // pass, where a single receiver-plane depth sample and 1-tap hardware
      // host PCF replace the 37-tap PCSS and foreground detail cascade.
      if (radius < 0.0) {
        float lit = kuraLit1(depths, p, q.z, slope, vec2(0.0));
        float fieldVis = mix(1.0, lit, coverage * intensity);
        float distant = 1.;
        #ifdef KURA_HOST
         if (fieldVis > 0.001) distant = hostShadowFast();
        #endif
        kuraCloseBlocker = (1.0 - lit) * coverage;
        kuraSunVisibility = min(distant, fieldVis);
        return kuraSunVisibility;
      }

      float phase = floor(radius);
      float baseRadius = radius - phase;
      vec3 center=kuraFootprint(depths,p,q.z,slope);

      // A round light projects as an ellipse on the 40 x 21 metre map.
      // Accumulate the covered fraction and its first depth moment. Taking
      // a nearest blocker per tap makes daylight sparkle on moving faces.
      const vec2 shape=vec2(.725,1.38);
      const vec2 axis=vec2(.8731,.48755);
      vec2 found=center.xy;
      for(int j=0;j<6;j++){
        vec2 offset=shape*disk7[j]*6.99;
        found+=kuraBlocker1(depths,p,q.z,slope,offset);
      }
      float lit=center.z;
      if(found.x>.0001) {
        float blockers=found.x/7.;
        float gap=87.*found.y/found.x;
        // Same apparent solar radius as the sky, with the footprint
        // limited to stay inside the guard band at the shadow boundary.
        float spread=min(9.99,.16+gap*baseRadius*size.x/28.98);
        if(lit>.0001||blockers<.999||spread>4.5){
          float sum=0.;
          if(spread<1.71){
            for(int i=0;i<6;i++){
              vec2 offset=disk7[i]*shape*spread;
              sum+=kuraFootprint(depths,p+offset,q.z+dot(slope,offset),slope).z;
            }
            float penumbra=(lit+sum)*(1./7.);
            lit=mix(lit,penumbra,smoothstep(.001,.141,blockers));
          }else if(phase>=1.0){
            float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy+(phase-1.0)*5.588238,vec2(.06711056,.00583715))));
            float ang=ign*6.2831853;
            float ca=cos(ang),sa=sin(ang);
            mat2 rot=mat2(ca,sa,-sa,ca);
            for(int i=0;i<12;i++){
              vec2 offset=(rot*disk12[i])*shape*spread;
              sum+=kuraLit1(depths,p,q.z,slope,offset);
            }
            float penumbra=(lit+sum)*(1./13.);
            lit=mix(lit,penumbra,smoothstep(.001,.141,blockers));
          }else{
            for(int i=0;i<30;i++){
              vec2 offset=disk31[i]*shape*spread;
              sum+=kuraLit1(depths,p,q.z,slope,offset);
            }
            float penumbra=(lit+sum)*(1./31.);
            lit=mix(lit,penumbra,smoothstep(.001,.141,blockers));
          }
        }
        kuraCloseBlocker=(1.-lit)*blockers*(1.-smoothstep(.045,.61,gap))*coverage;
      }
      float fieldVis = mix(1.0, lit, coverage * intensity);
      float distant = 1.;
      #ifdef KURA_HOST
       if (fieldVis > 0.001) distant = phase >= 1.0 ? hostShadowFast() : hostShadow();
      #endif
      kuraSunVisibility = min(distant, fieldVis);
      #ifdef KURA_INNER_SUN
       float previousVisibility=kuraSunVisibility;
       kuraSunVisibility=closeSun(kuraSunVisibility,axis);
       kuraCloseBlocker=max(kuraCloseBlocker,previousVisibility-kuraSunVisibility);
      #endif
      return kuraSunVisibility;
    }
`

let pcssInstalled = false
function installPCSS() {
  const source = THREE.ShaderChunk.shadowmap_pars_fragment
  if (pcssInstalled || source.includes('kuraFootprint')) return
  // The built r188 chunk strips comments. Match only the final 2D Basic
  // overload, leaving the PCF, VSM, cascade and point-light functions intact.
  const basic = /#else\s+float getShadow\(\s*sampler2D shadowMap,[\s\S]*?(?=\s*#endif\s*#if NUM_SUN_LIGHT_SHADOWS > 0)/
  if (!basic.test(source)) throw new Error('Unexpected Three.js Basic shadow shader')
  THREE.ShaderChunk.shadowmap_pars_fragment = source.replace(basic, pcss)
  pcssInstalled = true
}

function binary(url) {
  return gameBytes(THREE.DefaultLoadingManager.resolveURL(url))
}

async function floatImage(url, channels) {
  const buffer = await binary(url)
  const [width, height] = new Uint32Array(buffer, 0, 2)
  if (!width || !height || buffer.byteLength !== 8 + width * height * channels * 4) {
    throw new Error(`Invalid float image ${url}`)
  }
  return { width, height, data: new Float32Array(buffer, 8) }
}

// RGBA16F is linearly filterable in WebGL2 even without OES_texture_float_linear.
function filtered(texture) {
  texture.type = THREE.HalfFloatType
  texture.format = THREE.RGBAFormat
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  if (texture.isData3DTexture) texture.wrapR = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

const half = THREE.DataUtils.toHalfFloat

function unpackProbes(buffer) {
  const [nx, ny, nz] = new Uint32Array(buffer, 0, 3)
  const bounds = new Float32Array(buffer, 12, 6)
  const raw = new Float32Array(buffer, 36)
  const count = nx * ny * nz
  if (!count || raw.length !== count * 54) throw new Error('Invalid Kurukshetra probe volume')

  // Each x-major cell has two arrays of nine RGB coefficients. The baker
  // already convolved them with the cosine lobe and divided by pi.
  // Six bricks share a sampler. Replicated end slices protect both edges
  // of each brick at the last half texel of trilinear interpolation.
  const pitch=nx*ny*(nz+2),data=new Uint16Array(6*pitch*4)
  for(const [brick,offset] of [0,1,2,27,28,29].entries()){
    for(let z=-1;z<=nz;z++)for(let i=0;i<nx*ny;i++){
      const from=(Math.max(0,Math.min(nz-1,z))*nx*ny+i)*54+offset
      const to=(brick*pitch+(z+1)*nx*ny+i)*4
      for(let k=0;k<4;k++)data[to+k]=half(raw[from+3*k])
    }
  }
  return {
    bmin: new THREE.Vector3().fromArray(bounds),
    bmax: new THREE.Vector3().fromArray(bounds, 3),
    atlas:filtered(new THREE.Data3DTexture(data,nx,ny,6*(nz+2))),
  }
}

function lightmap({ width, height, data }, offset) {
  const pixels = new Uint16Array(width * height * 4)
  for (let i = 0; i < width * height; ++i) {
    for (let c = 0; c < 4; ++c) pixels[i * 4 + c] = half(data[i * 8 + offset + c])
  }
  return filtered(new THREE.DataTexture(pixels, width, height))
}

// Capture each of the two lighting presets once at load. Use the visible
// sky's cloud radiance above the baked horizon and the remapped ground
// return beneath it, then prefilter the result into the GGX mip pyramid.
function environment(generator, sky, bounce) {
  const { width, height, data } = sky
  const pixels = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; ++y) {
    const elevation = (0.5 - (y + .5) / height) * Math.PI
    const edge = Math.exp(-Math.abs(elevation)*3.61)
    for (let x = 0; x < width; ++x) {
      const src = 4 * (y * width + (x + width / 4) % width)
      const dst = 4 * ((height - 1 - y) * width + x)
      if (elevation > 0 && data[src] > 0) continue
      if (bounce) {
        const flux = .38*bounce.data[src] + .53*bounce.data[src+1] + .09*bounce.data[src+2]
        const earth = Math.min(.98, flux*.55) * (1 + edge*.17)
        pixels[dst] = half(.014 + earth*.5)
        pixels[dst+1] = half(.015 + .318*earth + .012*edge)
        pixels[dst+2] = half(.018 + .211*earth + .024*edge)
      }
      pixels[dst + 3] = half(1)
    }
  }
  const image = filtered(new THREE.DataTexture(pixels, width, height))
  image.wrapS = THREE.RepeatWrapping
  image.colorSpace = THREE.LinearSRGBColorSpace
  const probe = new THREE.Scene()
  const dome = makeSky({uTime:{value:0}, uSunDir:{value:SUN_DIR}})
  const ground = new THREE.Mesh(dome.geometry, new THREE.ShaderMaterial({
    uniforms:{uGround:{value:image}},
    side:THREE.BackSide, depthWrite:false, depthTest:false, transparent:true,
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      #include <common>
      varying vec3 vRay;
      uniform sampler2D uGround;
      void main(){
        gl_FragColor = texture2D(uGround, equirectUv(normalize(vRay)));
      }`
  }))
  // The direct BRDF already evaluates the directional sun and PCSS.
  // Clamp only the disc in this secondary source to avoid doubling it.
  dome.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(/}\s*$/,
      '  outSky.rgb=min(outSky.rgb, vec3(6.8,4.4,2.3));\n}')
  }
  ground.frustumCulled = false
  probe.add(dome,ground)
  try {
    return generator.fromScene(probe,0,.1,240,{size:256})
  } finally {
    ground.material.dispose()
    dome.material.dispose()
    dome.geometry.dispose()
    image.dispose()
  }
}

async function loadPBR(renderer) {
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  const sets = {}
  const requests = []
  for (const [name, repeat] of Object.entries(surfaceTiles)) {
    const set = sets[name] = {}
    for (const kind of surfaceChannels) {
      requests.push(loadGpuTexture(`/charge-ultra/tex/${name}_${kind}.png`, texture => {
        texture.name = `${name}_${kind}`
        texture.colorSpace = kind === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
        texture.flipY = false
        texture.anisotropy = anisotropy
        texture.wrapS = texture.wrapT = name === 'shield' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
        texture.repeat.set(...repeat)
      }).then(texture => {
        set[kind] = texture
      }))
    }
  }
  await Promise.all(requests)
  return sets
}

const giHeader = /* glsl */ `
  uniform highp sampler3D uProbeVolume;
  uniform vec3 uGIMin;
  uniform vec3 uGIMax;
  uniform float uTime;
  uniform vec4 uHearth[4];
  uniform float uGIEnabled;
  uniform float uHeroRimEnabled;
  uniform float uSkyWindow;
  uniform vec4 uBreak;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uGiRimDir;
  uniform vec3 uDynLightPos;
  uniform vec3 uDynLightColor;
  uniform float uDynLightPower;
  uniform float uGiRimSpec;
  uniform float uGiBounceBoost;
  uniform vec3 uGiTransmission;
  #ifdef KURA_CHARIOT_LM
    uniform sampler2D uChariotLMDirect;
    uniform sampler2D uChariotLMBounce;
  #endif

  ${cloudLight}
  ${transport}
  vec3 kuraIrradiance(float base,vec3 p,vec4 basis) {
    vec3 stepZ=vec3(0.,0.,(uSkyGrid.z+2.)/float(textureSize(uProbeVolume,0).z));
    vec3 uv=p+base*stepZ;
    return max(vec3(0.), vec3(dot(texture(uProbeVolume,uv),basis),
                              dot(texture(uProbeVolume,uv+stepZ),basis),
                              dot(texture(uProbeVolume,uv+stepZ*2.),basis)));
  }
`

const specularAA = /* glsl */ `
  {
    vec3 dx = dFdx(normal), dy = dFdy(normal);
    float variance = min(0.075, 0.085 * (dot(dx, dx) + dot(dy, dy)));
    roughnessFactor = min(1.0, sqrt(sqrt(pow4(roughnessFactor) + variance)));
  }
  #include <lights_physical_fragment>
`

const giLighting = /* glsl */ `
  {
    // r188 geometryPosition comes from the final mvPosition (morph, skin,
    // displacement, batch and instance). Its final view normal already has
    // inverse scale, face orientation and the material's own normal mapping.
    vec3 P = cameraPosition + (vec4(geometryPosition, 0.0) * viewMatrix).xyz;
    vec3 N = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
    vec3 V = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix);
    vec3 grid=uSkyGrid.xyz;
    vec3 p = clamp((P - uGIMin) / (uGIMax - uGIMin), 0.0, 1.0);
    p=(p*(grid-1.)+vec3(.5,.5,1.5))/vec3(textureSize(uProbeVolume,0));
    vec4 basis = vec4(0.282095, 0.488603 * N.yzx);
    vec3 sky = kuraIrradiance(0.,p,basis) * vec3(.086, .186, .304);
    vec3 indirect = vec3(0.0);
    if (uGIEnabled > 0.5) {
      vec3 sh = kuraIrradiance(3.,p,basis);
      float side = 1.0 - smoothstep(0.24, 0.98, N.y);
      float ground = pow2(0.5 - 0.5 * N.y) * exp(-0.54 * max(P.y, 0.0));
      vec3 earth = vec3(.097, .063, .039) * ground;
      // Preserve the probe's spatial distribution while remapping
      // its old scarlet ground return to the lit alluvial plain.
      vec3 probe = mix(sh,vec3(dot(sh,vec3(.34,.55,.11))),.48);
      indirect = min(probe,vec3(1.,.61,.31)) * vec3(1.,1.12,.98) * (0.043 + .199 * side) + earth;
      if (uDynLightPower > 0.0) {
        vec3 toLight = uDynLightPos - P;
        float d2 = dot(toLight, toLight);
        float wrap = saturate((dot(N, toLight * inversesqrt(d2 + 0.0001)) + 0.32) / 1.32);
        indirect += uDynLightColor * uDynLightPower * (wrap + 0.32 * ground) / (0.38 + d2);
      }
    }
    #ifdef KURA_CHARIOT_LM
      // Wall profiles occupy the bottom half of the bake, the deck the top.
      float wall = 1.0 - smoothstep(0.55, 0.92, N.y);
      float y = clamp((P.y - 0.74) / 0.52, 0.01, 0.985);
      vec2 lmUV = vec2(0.5 + atan(P.x, -P.z + 0.0001) * RECIPROCAL_PI2,
                       wall > 0.5 ? 0.5 * y : 0.75);
      vec4 localSky = texture(uChariotLMDirect, lmUV);
      vec4 brass = texture(uChariotLMBounce, lmUV);
      irradiance *= localSky.a;
      radiance *= mix(0.35, 1.0, localSky.a);
      sky = sky * localSky.a + 0.08 * localSky.rgb;
      indirect = indirect * localSky.a + brass.rgb * (0.22 * wall * brass.a * uGIEnabled);
    #endif
    vec3 transfer = sky + indirect * (uGiBounceBoost*(.63+.37*cloudSun.y));
    radiance*=mix(vec3(1.),cloudSun,.25);
    // Feed both native physical closures. r188's DFG-based GGX path applies
    // multiScatteringCompensation to direct lights and the metallic multi-
    // scattering integral to radiance, including this low-frequency return.
    irradiance += PI * transfer;
    radiance += transfer * material.metalness * pow2(material.roughness);

    // Reflect the bright edge of the sky across polished metal and let the
    // integrated diffuse probe carry rough surfaces. Attenuate sky coming
    // from beneath the geometric tangent plane on steeply bumped surfaces.
    vec3 reflected = reflect(-V, N);
    float rough2 = pow2(material.roughness);
    radiance *= 1.0 + .46 * (1.0-rough2) * (1.0-rough2)
                      * (.27 + .73*material.metalness) * (.76 + .24*reflected.y);
    float horizon = saturate(1.0 + dot(nonPerturbedNormal,reflect(-geometryViewDir,geometryNormal)));
    radiance *= mix(vec3(horizon*horizon),vec3(1.),rough2);
    #ifdef KURA_SOLAR_SHADOW
      // When a nearby blocker covers the disc, mask its reflected
      // aureole too. A distant shadow still receives the open sky.
      float halo = pow(max(dot(reflected,uSunDir),0.),22.);
      radiance *= 1. - .76 * halo * (1. - kuraSunVisibility);
      irradiance *= 1. - .26 * kuraCloseBlocker;
      radiance *= 1. - .30 * kuraCloseBlocker;
    #endif
    // Fade the glossy return as well as irradiance. Both boundaries
    // cross the lane at grazing angles in the shallow pools.
    float localFire=1.-smoothstep(216.,324.,dot(P.xz,P.xz));
    if(localFire>.0){
     for(int j=0;j<4;j++){
       vec4 source=uHearth[j];
       vec3 r=source.xyz+vec3(-.138,.569,.026)*source.w-P;
       float rr=dot(r,r)+.001;
       if(rr>123.) continue;
       vec3 d=r*inversesqrt(rr);
       float blip=1.+.13*cos(18.8*uTime+source.x)+.17*sin(uTime*5.2+source.z)+.044*sin(uTime*48.52+source.x);
       vec3 orange=vec3(1.,.21,.019)*blip*source.w*source.w*localFire;
       irradiance+=orange*((.17+max(dot(N,d),0.))*5.1/(.47+rr))*(1.-smoothstep(34.,71.,rr));
       float cone=.028+.63*rough2+.47/(rr+1.);
       radiance+=orange*exp((dot(d,reflected)-1.)/cone)*4.7/(.78+rr*cone*5.)*(1.-smoothstep(27.,123.,rr));
     }
    }
    // The bright opening on the northern edge of the shelf reflects as
    // a broad strip in armour, with a much softer diffuse component.
    ${gatherLight}
    float skyOpening=1.-smoothstep(16.,128.,dot(P.xz,P.xz));
    vec3 north=normalize(vec3(.82,.55,.62));
    vec3 soft=vec3(.563,.818,1.12)*skyOpening*uSkyWindow*lid.z;
    float theta=dot(north,reflected)-1.;
    float spread=.043+.68*rough2;
    float window=exp(theta/spread)*(.19/spread);
    radiance+=soft*window*(1.-.86*glint.a)*(.25+.84*material.metalness);
    irradiance+=soft*(1.-.76*broadSky.a)*(.21+.965*max(0.,dot(N,north)));
    ${breakLight}
    float backlight = saturate(dot(-V, uSunDir));
    float transmit = saturate(0.38 - 0.62 * dot(N, uSunDir));
    reflectedLight.directDiffuse += uGiTransmission * material.diffuseContribution *
      uSunColor * cloudSun * (transmit * (0.18 + 0.92 * pow4(backlight)));
    float fresnel = pow(1.0 - saturate(dot(N, V)), 3.5);
    float keyEdge = smoothstep(-0.12, 0.77, dot(N, uSunDir)) * (0.15 + 0.65 * pow2(backlight));
    float coolEdge = smoothstep(-0.08, 0.85, dot(N, uGiRimDir));
    float silhouette = 1.0 - smoothstep(0.52, 0.99, N.y);
    reflectedLight.indirectSpecular += (uSunColor * keyEdge + vec3(0.18, 0.29, 0.47) * coolEdge)
      * (silhouette * fresnel * uHeroRimEnabled * uGiRimSpec);
    ${lightStudy}
  }
  #include <lights_fragment_end>
`

function attachGI(material, opts, shared) {
  if (!material?.isMeshStandardMaterial || material.userData._giInjected) return material
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  // The default key inspects this.onBeforeCompile at call time. Preserve the
  // original callback's identity before wrapping it. Custom keys can be live.
  const defaultKey = key === THREE.Material.prototype.customProgramCacheKey ? key.call(material) : null
  const chariot = Boolean(opts.chariotLightmap)
  const tint = opts.sssColor ?? [0.95, 0.34, 0.16]
  const transmission = Array.isArray(tint) ? new THREE.Color().fromArray(tint) : new THREE.Color(tint)
  transmission.multiplyScalar(Number(opts.sss ?? 0))
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, shared, {
      uGiBounceBoost: { value: opts.bounceBoost ?? 1 },
      uGiRimSpec: { value: opts.rimSpec ?? 0.18 },
      uGiTransmission: { value: transmission },
    })
    // Apply cloud extinction to the single directional source, leaving the
    // field fires and any lamp attached to the player out of this term.
    const lighting=THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=cloudSun;')
    // A preceding material extension can already declare shared lighting uniforms.
    const declared = new Set(Array.from(shader.fragmentShader.matchAll(
      /\buniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+(\w+)/g
    ), match => match[1]))
    const header = giHeader.replace(/uniform [^;]+ (\w+);/g, (line, name) => declared.has(name) ? '' : line)
    shader.fragmentShader = (chariot ? '#define KURA_CHARIOT_LM\n' : '') + header +
      shader.fragmentShader
        .replace('#include <lights_physical_fragment>', specularAA)
        .replace('#include <lights_fragment_begin>', `
          vec3 cloudSun=fieldLight(cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz);
          ${lighting}
        `)
        .replace('#include <lights_fragment_end>', giLighting)
        .replace('#include <tonemapping_fragment>',`
          #ifdef OPAQUE
           if(gl_FragColor.a==1.){
             const vec3 measure=vec3(.2126,.7152,.0722);
             vec3 envLight=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
             vec3 directLight=reflectedLight.directDiffuse+reflectedLight.directSpecular;
             float ratio=dot(measure,envLight)/max(.0001,dot(measure,envLight+directLight));
             gl_FragColor.a=1.01+.95*saturate(ratio);
           }
          #endif
          #include <tonemapping_fragment>
        `)
  }
  material.customProgramCacheKey = () =>
    `${defaultKey ?? key.call(material)}|kurukshetra-gi-r188:${Number(chariot)}`
  material.userData._giInjected = true
  material.needsUpdate = true
  return material
}

export async function createGIBridge(renderer, scene) {
  installPCSS()
  const [sky, bounce, probes, lm, textures, solar, shelf] = await Promise.all([
    floatImage('/charge-ultra/gi/env_direct.f32', 4),
    floatImage('/charge-ultra/gi/env_bounce.f32', 4),
    binary('/charge-ultra/gi/probes_sh.bin'),
    floatImage('/charge-ultra/gi/chariot_lm.f32', 8),
    loadPBR(renderer),
    cloudsReady(),
    prepareShelf(),
  ])
  if (sky.width !== bounce.width || sky.height !== bounce.height) {
    throw new Error('Mismatched direct and bounce environment dimensions')
  }
  await yieldTask()
  const probesSH = unpackProbes(probes)
  const directAO = lightmap(lm, 0)
  const bounceSun = lightmap(lm, 4)
  await primeSky(renderer)
  const generator = new THREE.PMREMGenerator(renderer)
  let directTarget, bounceTarget
  try {
    directTarget = environment(generator, sky, null)
    await yieldTask()
    bounceTarget = environment(generator, sky, bounce)
  } catch (error) {
    directTarget?.dispose()
    throw error
  } finally {
    generator.dispose()
  }
  const envDirect = directTarget.texture
  const envBounce = bounceTarget.texture
  const previousEnv = scene.environment
  const previousIntensity = scene.environmentIntensity
  const previousShadows = { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap

  const sunLight = new THREE.DirectionalLight(SUN_COLOR, 5.4)
  sunLight.name = 'Kurukshetra sun'
  sunLight.target.position.set(0, 1.28, -4)
  sunLight.position.copy(sunLight.target.position).addScaledVector(SUN_DIR, 41)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(3072, 3072)
  // The camera looks across the field at a low angle. The projected
  // height is much smaller than its width. A rectangular frustum gives
  // the same depth texture twice as much detail along the ground.
  Object.assign(sunLight.shadow.camera, { left: -20, right: 20, top: 10.5, bottom: -10.5, near: 1, far: 88 })
  sunLight.shadow.camera.layers.enable(9)
  sunLight.shadow.camera.updateProjectionMatrix()
  Object.assign(sunLight.shadow, { bias: -0.000064, normalBias: 0.0047, radius: 0.0061 })

  const rimPower = 12.45
  const rimLight = new THREE.SpotLight(0xaecfff, rimPower, 10.4, 1.12, 0.81, 2)
  rimLight.name = 'Sky bounce'
  rimLight.position.set(-3.49, 3.82, 2.58)
  rimLight.target.position.set(-.72, 1.12, -.61)
  const fill = new THREE.HemisphereLight(0x87baff, 0x9c6442, 0.275)
  const enabled = { value: 1 }
  await yieldTask()
  const sharedUniforms = {
    uGIEnabled: enabled,
    uBounceEnabled: enabled,
    uHeroRimEnabled: { value: 1 },
    uGridControl:{value:new THREE.Vector4(0,0,0,0)},uGridOrigin:{value:new THREE.Vector3()},
    uSkyWindow: {value:0},uBreak:{value:new THREE.Vector4()},
    uTime: { value: 0 },
    uSunDir: { value: SUN_DIR.clone() },
    uSunColor: { value: SUN_COLOR.clone() },
    uGiRimDir: { value: rimLight.position.clone().sub(rimLight.target.position).normalize() },
    uProbeVolume: { value: probesSH.atlas },
    uSkyGrid: {value:packWeather(probesSH.atlas,solar,shelf)},uFront:{value:new THREE.Vector4()},uShelf:{value:new THREE.Vector4()},
    uHearth:{value:Array.from({length:4},()=>new THREE.Vector4(0,0,0,0))},
    uGIMin: { value: probesSH.bmin },
    uGIMax: { value: probesSH.bmax },
    uChariotLMDirect: { value: directAO },
    uChariotLMBounce: { value: bounceSun },
    uDynLightPos: { value: new THREE.Vector3() },
    uDynLightColor: { value: new THREE.Color(0xffb84d) },
    uDynLightPower: { value: 0 },
  }
  sunLight.userData.shelf={uFront:sharedUniforms.uFront,uShelf:sharedUniforms.uShelf,uProbeVolume:sharedUniforms.uProbeVolume,uSkyGrid:sharedUniforms.uSkyGrid}
  const skyMesh = makeSky(sharedUniforms)
  const rig = [sunLight, sunLight.target, rimLight, rimLight.target, fill, skyMesh]
  scene.add(...rig)

  function injectGI(material, opts = {}) {
    return attachGI(material, opts, sharedUniforms)
  }

  function setDynamicBounce(pos, color, intensity) {
    sharedUniforms.uDynLightPos.value.copy(pos)
    sharedUniforms.uDynLightColor.value.set(color)
    sharedUniforms.uDynLightPower.value = Math.max(0, intensity)
  }

  let field=null
  function setField(value){
    field?.dispose()
    field=value
  }
  function applyLighting(toggles) {
    setShelf(sharedUniforms,toggles)
    setWeather(skyMesh,toggles)
    sharedUniforms.uBreak.value.set(toggles?.opening??3.68,toggles?.skySpec??1.05,toggles?.skyEdge??.915,toggles?.radius??.345)
    const gi = toggles?.gi3D !== false
    const rim = toggles?.heroRim !== false
    enabled.value = gi ? 1 : 0
    sharedUniforms.uHeroRimEnabled.value = rim ? 1 : 0
    const ground=gi&&field&&toggles?.fieldLight!==false
    scene.environment = ground ? field.texture : gi ? envBounce : envDirect
    scene.environmentIntensity = ground ? (toggles?.radiance??1.071) : gi ? 0.74 : 0.18
    const power=toggles?.fill??.796
    rimLight.intensity = rim ? rimPower*power : 0
    fill.intensity=.275*power
    sunLight.intensity=5.4*(toggles?.sun??2.035)
    sharedUniforms.uSkyWindow.value=toggles?.windowLight??.457
    if(toggles?.shadowMapSize)setShadowSize(toggles.shadowMapSize)
  }
  applyLighting()

  // The caller may start its clock at any epoch. Only decay across updates.
  let lastTime
  function update(t, toggles = {}) {
    sharedUniforms.uTime.value = t
    applyLighting(toggles)
    const dt = Math.max(0, t - (lastTime ?? t))
    lastTime = t
    const light = sharedUniforms.uDynLightPower
    light.value *= Math.exp(-7.2 * dt)
    if (light.value < 0.0001) light.value = 0
  }

  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    scene.remove(...rig)
    if (scene.environment === envDirect || scene.environment === envBounce || scene.environment === field?.texture) {
      scene.environment = previousEnv
      scene.environmentIntensity = previousIntensity
    }
    if (renderer.shadowMap.type === THREE.BasicShadowMap) Object.assign(renderer.shadowMap, previousShadows)
    skyMesh.userData.release?.()
    skyMesh.geometry.dispose()
    skyMesh.material.dispose()
    sunLight.dispose()
    rimLight.dispose()
    fill.dispose()
    directTarget.dispose()
    bounceTarget.dispose()
    directAO.dispose()
    bounceSun.dispose()
    field?.dispose()
    probesSH.atlas.dispose()
    for (const set of Object.values(textures)) {
      for (const texture of Object.values(set)) texture.dispose()
    }
  }

  function setShadowSize(size) {
    if (sunLight.shadow.mapSize.x === size && sunLight.shadow.mapSize.y === size) return
    sunLight.shadow.mapSize.set(size, size)
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null }
    if (sunLight.shadow.mapPass) { sunLight.shadow.mapPass.dispose(); sunLight.shadow.mapPass = null }
    renderer.shadowMap.needsUpdate = true
  }

  return {
    setField, setShadowSize, envDirect, envBounce, probesSH, textures, sunLight, rimLight, skyMesh, sharedUniforms,
    injectGI, setDynamicBounce, update, dispose,
  }
}

