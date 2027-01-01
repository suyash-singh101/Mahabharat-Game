import {assaultAir} from './akasha/stampede.mjs'
import {airScan,columns as COLUMNS} from './akasha/air.mjs'
import {cloudLight} from './akasha/shelf.mjs'
import {sites} from './akasha/agni.mjs'
import * as THREE from 'three'

const WIDTH = 176
const HEIGHT = 96
const SLICES = 72
const FAST_WIDTH = 128
const FAST_HEIGHT = 72
const FAST_SLICES = 48
const NEAR = 0.35
const FAR = 249
const LOG_RATIO = Math.log(FAR / NEAR)
const warmDust = new THREE.Color(1, 0.544, 0.193)

// Repeating, trilinearly interpolated scalar field. A 32 KiB texture lets
// an advected volume have several scales without repeated hashing per cell.
function turbulence(){
  const size=32,data=new Uint8Array(size**3)
  let seed=31417
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const grid=new THREE.Data3DTexture(data,size,size,size)
  grid.name='Drifting mineral dust'
  grid.format=THREE.RedFormat
  grid.wrapS=grid.wrapT=grid.wrapR=THREE.RepeatWrapping
  grid.minFilter=grid.magFilter=THREE.LinearFilter
  grid.unpackAlignment=1
  grid.needsUpdate=true
  return grid
}


const vertexShader = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const makeAtlasLayout = (w, h, slices) => /* glsl */ `
  const ivec2 tileSize = ivec2(${w}, ${h});
  const int columns = ${COLUMNS};
  const int layers = ${slices};
  ivec2 tileOrigin(int s) {
    return ivec2(s % columns, s / columns) * tileSize;
  }
`

const scatterBody = /* glsl */ `
  uniform mat4 uInvProjection;
  uniform mat4 uCameraWorld;
  ${assaultAir}
  uniform bool uOrtho;
  uniform mat4 uSunMatrix;
  uniform vec3 uSunDir;
  uniform vec3 uSunRadiance;
  uniform highp sampler2D tSunDepth;
  uniform mat4 hostProjection;
  uniform highp sampler2DShadow hostDepth;
  uniform float uHostShadow;
  uniform vec4 hearth[${sites.length}];
  uniform float smokeGain;
  uniform highp sampler3D tDust;
  uniform float uShadowStrength;
  uniform float uTime;
  uniform float uJitter;
  uniform float uFroxelNear;
  uniform float uFroxelFar;
  uniform float uFroxelLogRatio;
  uniform mat4 uPrevViewProj;
  uniform vec4 uPrevDepthRow;
  uniform sampler2D tHistory;
  uniform float uHistoryWeight;
  out vec4 outScatter;

  uniform highp sampler3D uProbeVolume;
  ${cloudLight}
  float visibility(vec3 positionWS) {
    if (uShadowStrength <= 0.0) return 1.0;
    vec4 clip = uSunMatrix * vec4(positionWS, 1.0);
    vec3 q = clip.xyz / clip.w;
    vec3 edge = min(q, 1.0 - q);
    float margin = min(min(edge.x, edge.y), edge.z);
    float farLight=1.;
    if(uHostShadow>.5){
      vec3 farQ=(hostProjection*vec4(positionWS,1.)).xyz*.5+.5;
      if(all(greaterThan(farQ,vec3(.002)))&&all(lessThan(farQ,vec3(.998))))
        farLight=mix(.081,1.,texture(hostDepth,farQ-vec3(0.,0.,.00011)));
    }
    if (margin <= 0.0) return farLight;
    // r188 BasicShadowMap: raw DepthTexture, already in the [0,1] convention
    // of LightShadow.matrix. A small axial transition softens quantization.
    float delta = textureLod(tSunDepth, q.xy, 0.0).r - q.z;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      delta = -delta;
    #endif
    float lit = smoothstep(-0.00065, 0.00010, delta);
    return min(farLight,mix(1.0, lit, uShadowStrength * smoothstep(0.0, 0.043, margin)));
  }

  float hg(float mu, float g) {
    float q = 1.0 + g * g - 2.0 * g * mu;
    return 0.07957747 * (1.0 - g * g) / (q * sqrt(q));
  }
  vec4 scatter(vec3 world, vec3 ray, float depth) {
    float radius=length(world.xz);
    float plain=.5+.5*sin(.063*world.x+.019*world.z)*cos(.046*world.z-.014*world.x);
    float bankHeight=smoothstep(21.,174.,radius)*(3.9+6.7*plain+1.3*sin(.116*world.x-.029*world.z+.94));
    float h=max(0.,world.y-bankHeight);
    float altitude=smoothstep(4.,38.,uCameraWorld[3].y);
    // Remove sub-pixel dust variation as the projected froxel footprint
    // widens. The wind shears with height, lifting fine material over ranks.
    vec3 wind=vec3(-1.12-.152*min(h,5.),.055,.174);
    vec3 p=(world-uTime*wind)*vec3(.128,.49,.16)/32.;
    vec3 q=vec3(dot(p,vec3(.74,.0,-.67)),p.y,dot(p,vec3(.67,.0,.74)));
    float roll=textureLod(tDust,p,0.).r-.5;
    float curl=textureLod(tDust,q*2.53+.027*roll,0.).r-.5;
    float eddy=textureLod(tDust,p*6.18+.015*(roll+curl),0.).r-.5;
    float bank=roll+.51*curl+.265*eddy*(1.-smoothstep(13.,48.,depth));
    float low=exp(-h*.359);
    float sheet=exp(-h*.84)*smoothstep(-.11,.325,bank);
    float density=.00137+.0113*low*(1.+1.42*bank);
    // Deeper banks beyond the duelling circle, kept clear around the lens.
    float ranks=smoothstep(3.9,10.4,length(world.xz));
    float plume=exp(-h*h*.226)*smoothstep(.105,.39,bank);
    density+=sheet*(.012+.066*ranks)+ranks*.033*plume;
    density+=ranks*(.0032+.006*low)*smoothstep(.03,.27,bank);
    // A wind-sheared belt of fighting dust behind the first line.
    float wave=sin(.38*world.x+.27*world.z+roll*3.2-.24*uTime);
    density+=ranks*exp(-h*h*.136)*(.007+.015*smoothstep(-.1,.84,wave+bank*1.4));
    float mass=smoothstep(22.,156.,length(world.xz));
    density=density*(1.-.30*mass)+mass*(.0059+.0052*low+.0045*roll)*exp(-.053*h);
    // From above, dust stays in the last metres above the host. Keep the
    // extinction of clear air separate from the suspended silt.
    density*=mix(1.,.53,altitude)*(1.-.78*smoothstep(9.,39.,h));
    density*=smoothstep(.75,4.2,depth)*mix(.21,1.,smoothstep(2.1,10.,depth));

    float mu=clamp(dot(ray,uSunDir),-1.,1.);
    float phase=mix(hg(mu,.48),hg(mu,.80),.27);
    float forward=phase/(1.+4.1*phase);
    vec3 transmission=fieldLight(world);
    vec3 beam=visibility(world)*transmission*uSunRadiance*forward;
    vec3 mineral=vec3(.063,.069,.083);
    vec3 air=vec3(.049,.09,.147);
    vec3 ambient=mix(air,mineral,low);
    // In a denser plume, light scatters multiple times and warms in the grit.
    vec3 secondary=vec3(.092,.043,.012)*(.5+.5*mu)*min(1.,sheet+plume);
    vec3 light=(ambient+beam*mix(vec3(1.),vec3(1.,.91,.75),low)+secondary)*density;
    if(radius>6.&&radius<24.){
      float grit=shoeDust(world,bank,eddy);
      vec3 bounce=vec3(.164,.098,.048)*(.756+.49*mu);
      light+=grit*(ambient+bounce+beam*vec3(1.19,.942,.65));
      density+=grit;
    }
    if(smokeGain>0.&&radius>2.8&&h<69.&&radius<154.){
     for(int i=0;i<${sites.length};i++){
      vec4 fire=hearth[i];
      vec3 d=(world-fire.xyz)/max(.01,fire.w);
      float hot=dot(d-vec3(-.116,.748,0.),d-vec3(-.116,.748,0.));
      if(hot<6.)light+=smokeGain*vec3(.23,.043,.0033)*exp(-1.38*hot)*(.83+.15*cos(uTime*14.+fire.x));
     }
    }
    return vec4(light,density);
  }

  vec4 previousAt(int s, vec2 pos) {
    vec2 texel = vec2(tileOrigin(s)) + pos;
    return textureLod(tHistory, texel / vec2(textureSize(tHistory, 0)), 0.0);
  }

  vec4 reproject(vec4 current, vec3 world) {
    if (uHistoryWeight <= 0.0) return current;
    vec4 point = vec4(world, 1.0);
    vec4 clip = uPrevViewProj * point;
    float depth = dot(uPrevDepthRow, point);
    if (clip.w <= 0.0 || depth < uFroxelNear || depth > uFroxelFar) return current;
    vec2 uv = clip.xy * (0.5 / clip.w) + 0.5;
    vec2 edge = min(uv, 1.0 - uv);
    if (min(edge.x, edge.y) <= 0.0) return current;
    float layer = clamp(log(depth / uFroxelNear) * (float(layers - 1) / uFroxelLogRatio),
                        0.0, float(layers - 1));
    int lower = int(floor(layer));
    // Clamp within both tiles before bilinear filtering. The adjacent atlas
    // texel beyond an edge belongs to a completely different depth.
    vec2 pos = clamp(uv * vec2(tileSize), vec2(0.5), vec2(tileSize) - 0.5);
    vec4 history = mix(previousAt(lower, pos), previousAt(min(lower + 1, layers - 1), pos), fract(layer));
    float valid = smoothstep(0.0, 0.02, min(edge.x, edge.y));
    float delta = abs(current.a - history.a) / max(0.0001, max(current.a, history.a));
    valid *= 1.0 - smoothstep(0.26, 0.82, delta);
    // Fast changes to sun visibility (a shield crossing the shaft) need
    // faster response than the slowly drifting dust density alone suggests.
    float lightDelta = abs(current.g - history.g) / (0.0004 + max(current.g, history.g));
    valid *= 1.0 - 0.48 * smoothstep(0.45, 0.93, lightDelta);
    return mix(current, history, uHistoryWeight * valid);
  }

  void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    ivec2 tile = pixel / tileSize;
    int s = tile.y * columns + tile.x;
    if (s == 0) {
      outScatter = vec4(0.0);
      return;
    }
    vec2 uv = (vec2(pixel - tile * tileSize) + 0.5) / vec2(tileSize);
    // A unit of this ray is one meter of -view.z, including off-axis pixels.
    vec4 projected = uInvProjection * vec4(uv * 2.0 - 1.0, 0.5, 1.0);
    vec3 viewPoint = projected.xyz / projected.w;
    vec3 origin = uOrtho ? vec3(viewPoint.xy, 0.0) : vec3(0.0);
    vec3 ray = uOrtho ? vec3(0.0, 0.0, -1.0) : viewPoint / -viewPoint.z;
    origin = (uCameraWorld * vec4(origin, 1.0)).xyz;
    ray = mat3(uCameraWorld) * ray;
    float stepLog = uFroxelLogRatio / float(layers - 1);
    float zPrev = uFroxelNear * exp(float(s - 1) * stepLog);
    float zCurr = uFroxelNear * exp(float(s) * stepLog);
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float z = mix(zPrev, zCurr, fract(ign + uJitter));
    vec4 sampleValue;
    if(origin.y>9.&&zCurr-zPrev>1.7&&origin.y+ray.y*zCurr<32.){
      // Split the final long steps into strata before the exponential
      // integration. Prevent a few dirty ground cells from filling the sky.
      sampleValue=vec4(0.);
      float jitter=fract(ign+uJitter);
      for(int i=0;i<5;i++){
        float d=mix(zPrev,zCurr,(float(i)+jitter)*.2);
        sampleValue+=scatter(origin+ray*d,normalize(ray),d)*.2;
      }
    }else sampleValue = scatter(origin + ray * z, normalize(ray), z);
    // Reproject the unjittered layer center, never the random sample depth.
    outScatter = reproject(sampleValue, origin + ray * zCurr);
  }
`

function pass(name, fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({
    name, glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  })
}

export function createFroxelFog(renderer, camera, sunLight, initialFast = false) {
  const options = {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  }
  const dustTex = turbulence()
  const dims = new THREE.Vector3(WIDTH, HEIGHT, SLICES)
  const uniforms = {
    tFroxelVolume: { value: null },
    uFroxelNear: { value: NEAR },
    uFroxelFar: { value: FAR },
    uFroxelDims: { value: dims },
    uFroxelEnabled: { value: 1 },
    uFroxelLogRatio: { value: LOG_RATIO },
  }
  const u = {
    ...sunLight.userData.shelf,
    uFroxelNear: uniforms.uFroxelNear,
    uFroxelFar: uniforms.uFroxelFar,
    uFroxelLogRatio: uniforms.uFroxelLogRatio,
    uInvProjection: { value: new THREE.Matrix4() },
    uCameraWorld: { value: new THREE.Matrix4() },
    uOrtho: { value: false },
    uPrevViewProj: { value: new THREE.Matrix4() },
    uPrevDepthRow: { value: new THREE.Vector4() },
    uSunMatrix: { value: new THREE.Matrix4() },
    uSunDir: { value: new THREE.Vector3(0.24, 0.21, -0.95).normalize() },
    uSunRadiance: { value: new THREE.Color() },
    uShadowStrength: { value: 0 },
    tSunDepth: { value: null },
    hearth:{value:sites.map(()=>new THREE.Vector4())},smokeGain:{value:0},
    uHostShadow:{value:0},hostProjection:{value:new THREE.Matrix4()},hostDepth:{value:null},
    tDust: {value:dustTex},tAdvance:{value:null},advanceLit:{value:0},
    tHistory: { value: null },
    uHistoryWeight: { value: 0 },
    uTime: { value: 0 },
    uJitter: { value: 0 },
  }
  function makeRig(w, h, slices) {
    const rigDims = new THREE.Vector3(w, h, slices)
    const layout = makeAtlasLayout(w, h, slices)
    const thickness = new Float32Array(slices)
    const air = airScan(pass, layout, options, thickness, rigDims)
    const scatterAtlas = [0, 1].map(i => {
      const rt = new THREE.WebGLRenderTarget(w * COLUMNS, h * slices / COLUMNS, options)
      rt.texture.name = `Froxel scatter ${w}x${h}x${slices} ${i}`
      return rt
    })
    const scatter = pass(`Froxel injection ${w}x${h}x${slices}`, layout + scatterBody, u)
    return { dims: rigDims, slices, thickness, air, scatterAtlas, scatter, lastNear: -1, lastFar: -1 }
  }
  const rigs = { full: null, fast: null }
  let activeKey = null
  let active = null
  let history = -1
  let frame = 0
  function ensureRig(fast) {
    const key = fast ? 'fast' : 'full'
    if (activeKey === key && active) return active
    if (!rigs[key]) {
      rigs[key] = fast ? makeRig(FAST_WIDTH, FAST_HEIGHT, FAST_SLICES) : makeRig(WIDTH, HEIGHT, SLICES)
    }
    activeKey = key
    active = rigs[key]
    dims.copy(active.dims)
    uniforms.tFroxelVolume.value = active.air.texture
    history = -1
    return active
  }
  // Allocate the active default volume immediately so bindings are ready at boot with zero frame-1 compile spike.
  ensureRig(Boolean(initialFast))
  function setRange(rig, near, far) {
    if (rig.lastNear === near && rig.lastFar === far) return
    rig.lastNear = near; rig.lastFar = far
    uniforms.uFroxelNear.value = near; uniforms.uFroxelFar.value = far
    const log = uniforms.uFroxelLogRatio.value = Math.log(far / near)
    let previousZ = near
    for (let s = 1; s < rig.slices; s++) {
      const z = near * Math.exp(log * s / (rig.slices - 1))
      rig.thickness[s] = z - previousZ
      previousZ = z
    }
  }
  setRange(active, NEAR, FAR)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const triangle = new THREE.Mesh(geometry, active.scatter)
  triangle.frustumCulled = false
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const projection = new THREE.Matrix4()
  const previousProjection = new THREE.Matrix4()
  const targetPosition = new THREE.Vector3()
  const viewport = new THREE.Vector4()

  function renderVolume(rig, write) {
    const target = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace()
    const level = renderer.getActiveMipmapLevel()
    const autoClear = renderer.autoClear
    if (target) renderer.getCurrentViewport(viewport)
    try {
      renderer.autoClear = false
      triangle.material = rig.scatter
      renderer.setRenderTarget(write)
      renderer.render(triangle, screenCamera)
      rig.air.integrate(renderer, triangle, screenCamera, write.texture)
    } finally {
      renderer.autoClear = autoClear
      renderer.setRenderTarget(target, face, level)
      if (target) {
        if (!viewport.equals(target.viewport)) renderer.setViewport(viewport)
      }
    }
  }

  function update(view = camera, sun = sunLight, time = 0, toggles = {}) {
    u.smokeGain.value=toggles?.smoke??1
    const enabled = toggles?.froxelFog !== false
    uniforms.uFroxelEnabled.value = enabled ? 1 : 0
    if (!enabled) {
      history = -1
      return
    }
    const rig = ensureRig(Boolean(toggles?.fastFroxel))
    view.updateWorldMatrix(true, false)
    const altitude=Math.max(0,view.matrixWorld.elements[13]-6)
    setRange(rig, NEAR+.48*altitude, Math.max(FAR,altitude*1.33+75))
    projection.copy(view.projectionMatrix)
    // TAA offsets these two terms on a symmetric perspective camera. Keep
    // authored off-axis frusta (film shift, tiled display) intact.
    if (view.isPerspectiveCamera && !view.view?.enabled && !view.filmOffset) {
      projection.elements[8] = projection.elements[9] = 0
    }
    const depth = sun?.shadow?.map?.depthTexture
    const rawDepth = depth?.isDepthTexture && depth.compareFunction === null &&
      sun.castShadow && sun.visible && renderer.shadowMap.enabled ? depth : null
    const world = view.matrixWorld.elements
    const prev = u.uCameraWorld.value.elements
    const distance = Math.hypot(world[12] - prev[12], world[13] - prev[13], world[14] - prev[14])
    let turn = 0
    for (let i = 0; i < 11; ++i) turn = Math.max(turn, Math.abs(world[i] - prev[i]))
    const cut = history < 0 || distance > 1.5 || turn > 0.32 || !projection.equals(previousProjection) ||
      rawDepth !== u.tSunDepth.value || time < u.uTime.value || time - u.uTime.value > 0.5
    if (cut) frame = 0
    const write = history === 0 ? 1 : 0
    u.tHistory.value = cut ? null : rig.scatterAtlas[history].texture
    u.uHistoryWeight.value = cut ? 0 : 0.88 * Math.exp(-distance * 0.68 - turn * 2.4)
    u.uJitter.value = (frame * 0.61803398875) % 1
    u.uTime.value = time
    u.uInvProjection.value.copy(projection).invert()
    u.uCameraWorld.value.copy(view.matrixWorld)
    u.uOrtho.value = view.isOrthographicCamera === true
    u.tSunDepth.value = rawDepth
    u.uShadowStrength.value = rawDepth ? sun.shadow.intensity : 0
    if (rawDepth) u.uSunMatrix.value.copy(sun.shadow.matrix)
    if (sun?.visible) {
      sun.getWorldPosition(u.uSunDir.value).sub(sun.target.getWorldPosition(targetPosition)).normalize()
      u.uSunRadiance.value.copy(sun.color).lerp(warmDust, 0.36).multiplyScalar(sun.intensity)
    } else {
      u.uSunRadiance.value.setRGB(0, 0, 0)
    }
    rig.air.rayScale.set(view.isOrthographicCamera?0:1/projection.elements[0],view.isOrthographicCamera?0:1/projection.elements[5])
    renderVolume(rig, rig.scatterAtlas[write])
    const v = view.matrixWorldInverse.elements
    u.uPrevDepthRow.value.set(-v[2], -v[6], -v[10], -v[14])
    u.uPrevViewProj.value.multiplyMatrices(projection, view.matrixWorldInverse)
    previousProjection.copy(projection)
    history = write
    ++frame
  }

  function dispose() {
    uniforms.uFroxelEnabled.value = 0
    geometry.dispose()
    dustTex.dispose()
    for (const rig of Object.values(rigs)) {
      if (!rig) continue
      rig.scatter.dispose()
      rig.air.dispose()
      for (const rt of rig.scatterAtlas) rt.dispose()
    }
  }

  function horizon(handles) { Object.assign(u,handles);u.uHostShadow.value=1 }
  function plumes(fires){ u.hearth.value=fires }
  function prewarm(){
    // This pass uses a single triangle without normals. The post-process
    // quad would link a different set of WebGL programs.
    return renderer.compileAsync(new THREE.Mesh(geometry,[active.scatter,...active.air.materials]),screenCamera)
  }
  return { prewarm, get texture3D(){return active.air.texture}, dims, uniforms, illumination:u, update, dispose, horizon, plumes }
}

