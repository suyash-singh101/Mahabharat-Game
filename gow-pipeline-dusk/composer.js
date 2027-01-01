import {yieldTask} from './akasha/loading.mjs'
import {waitForGPU} from './akasha/warmup.mjs'
import * as THREE from 'three'
import {flights} from './akasha/salvo.mjs'
import {visibility} from './akasha/visibility.mjs'
import {reflections} from './akasha/glass.mjs'
import {lens} from './akasha/lens.mjs'
import {exposureBlur} from './akasha/shutter.mjs'
import {transfer,indirectResolve} from './akasha/bounce.mjs'
import {tissueTransport} from './akasha/diffusion.mjs'
import {motion} from './akasha/motion.mjs'
import {cartPlume} from './akasha/cart-plume.mjs'
import {siltPass} from './akasha/rajas.mjs'
import {wakes} from './akasha/soot.mjs'
import {pyres} from './akasha/agni.mjs'
import {rainSpray} from './akasha/spray.mjs'
import {rainMirror,planarWater} from './akasha/mirror.mjs'
import {reflection} from './akasha/water.mjs'
import { preparePoses } from './akasha/pose-volume.mjs'
import { voxelLight } from './akasha/voxel.mjs'
import { darkroom } from './akasha/aperture.mjs'
import { createTAAPass } from './taa.js'
import { createPostGradePass, createFroxelBindings, FROXEL_SAMPLING_GLSL } from './post-grade.js'

const FULLSCREEN_VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  in vec2 vUv;
  out vec4 outHdr;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform mat4 uInvCurViewProj;
  uniform vec3 uCameraPos;
  ${FROXEL_SAMPLING_GLSL}

  // Recover local position in view space from the same depth buffer used by
  // the mist. A rotating spiral is accumulated by the temporal resolve.
  uniform vec2 uProjection;
  uniform float uSequence;
  uniform float uContact;
  ${planarWater}
  ${reflection}
  ${tissueTransport}
  ${indirectResolve}
  float cavity(vec2 uv,float z) {
    vec2 resolution=vec2(textureSize(tDepth,0));
    vec2 stepPx=1./resolution;
    vec3 ray=vec3((uv*2.-1.)/uProjection,-1.);
    vec3 point=ray*z;
    vec3 dx=dFdx(point),dy=dFdy(point);
    vec3 normal=cross(dx,dy);
    if(uContact<.01 || z>26.) return 1.;
    float nn=dot(normal,normal);
    normal*=inversesqrt(max(nn,1.e-17));
    float mpp=2.*z*stepPx.y/uProjection.y;
    float steep=max(abs(dx.z),abs(dy.z));
    float reliable=1.-smoothstep(mpp*8.,mpp*20.,steep);
    // A wide search at floor height, a tight radius inside the armour.
    float worldRadius=mix(.105,.36,smoothstep(1.7,9.0,z));
    float footprint=min(39.,worldRadius/mpp);
    float phase=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+.125*uSequence);
    vec2 d=vec2(cos(phase),sin(phase));
    float obscurance=0.;
    const mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
    int taps=uContact>.01&&uContact<.98?6:9;
    float invTaps=1./float(taps);
    for(int i=0;i<9;i++){
      if(i>=taps)break;
      float f=(float(i)+.51)*invTaps;
      vec2 q=round(d*(2.+footprint*f*f))*stepPx;
      float dd=linearDepth(textureLod(tDepth,uv+q,0.).r);
      vec3 delta=vec3(2.*q/uProjection*dd,0.)+ray*(dd-z);
      float r2=dot(delta,delta);
      float w=max(0.,1.-r2/(worldRadius*worldRadius));
      obscurance+=w*w*max(0.,(dot(normal,delta)-.44*mpp)*inversesqrt(r2+.000001)-.086);
      d=turn*d;
    }
    float gain=taps==6?.228:.152;
    return 1.-uContact*min(.48,obscurance*gain)*reliable*(1.-smoothstep(12.,26.,z));
  }

  void main() {
    vec4 surface=textureLod(tScene,vUv,0.);
    vec3 hdr=surface.rgb;
    float waveMask=0.;
    if (uFroxelEnabled > 0.5) {
      float rawD = textureLod(tDepth, vUv, 0.0).r;
      float ao=uOcclusion<0.?cavity(vUv,linearDepth(rawD)):1.;
      if(uTransport>.0&&surface.a>1.98&&surface.a<3.01)
        hdr=throughTissue(surface,vUv,linearDepth(rawD));
      float water=clamp((1.-surface.a)*uWaterGain,0.,1.);
      if(water>.02&&rawD<.9994)hdr=wetSurface(hdr,water,linearDepth(rawD),waveMask);
      hdr *= mix(ao,1.,smoothstep(.43,1.77,dot(hdr,vec3(.2126,.7152,.0722)))*.54);
      if(uOcclusion>=0.)hdr=transport(hdr,surface,linearDepth(rawD));
      bool sky = rawD >= 0.999987;
      float w = sky ? 1.0 - 0.5 / uFroxelDims.z
                    : froxelDepthToW(linearDepth(rawD), uFroxelNear, uFroxelFar, uFroxelDims.z);
      vec4 fog = froxelRead(vUv,w);
      if (sky) {
        vec4 farH = uInvCurViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 rayDir = normalize(farH.xyz - uCameraPos * farH.w);
        // Every low ray, including the last strip of land next to
        // the sky, sees the same integrated volume.
        float horizonWeight=1.-smoothstep(.035,.224,rayDir.y);
        hdr = mix(hdr, hdr * fog.a + fog.rgb, max(horizonWeight,smoothstep(.24,.75,1.-fog.a)));
      } else {
        hdr = hdr * fog.a + fog.rgb;
      }
    }
    outHdr = vec4(hdr, 1.-waveMask);
  }
`

const FEATURES = [
  'taa', 'froxelFog', 'skinSSS', 'specOcclusion', 'microDetail',
  'anisoHair', 'groundTrails', 'gi3D', 'heroRim', 'filmGrade',
]

function normalizeToggles(toggles) {
  const normalized = { ...toggles, exposure: toggles?.exposure ?? 1.0, splitPos: toggles?.splitPos ?? 0.5 }
  for (const key of FEATURES) normalized[key] = Boolean(toggles?.[key] ?? true)
  return normalized
}

function dimension(value) {
  return Number.isFinite(value) ? Math.max(2, Math.floor(value)) : 2
}

export async function createGoWComposer(renderer, scene, camera, giBridge, froxelFog, stage) {
  const bufferSize = renderer.getDrawingBufferSize(new THREE.Vector2())
  const cssSize = new THREE.Vector2()
  let dw = dimension(bufferSize.x)
  let dh = dimension(bufferSize.y)
  let renderScale = 1
  let rw = dw
  let rh = dh

  const hdrOptions = {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    stencilBuffer: false,
  }
  const sceneRT = new THREE.WebGLRenderTarget(rw, rh, hdrOptions)
  sceneRT.texture.name = 'Scene.HDR'
  sceneRT.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType)
  sceneRT.depthTexture.format = THREE.DepthFormat
  sceneRT.depthTexture.minFilter = sceneRT.depthTexture.magFilter = THREE.NearestFilter
  // Match the common sample count of both attachments. The query is
  // deliberately outside the draw loop. Most depth-dependent passes
  // still run just once on the resolved image.
  let supported, supportedSamples
  function edgeQuality(enable) {
    if (supported === undefined) {
      const gl = renderer.getContext()
      const sColor = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
      const sDepth = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES)
      const has = n => renderer.capabilities.maxSamples >= n && sColor?.includes(n) && sDepth?.includes(n)
      supportedSamples = { 2: has(2), 4: has(4) }
      supported = supportedSamples[4]
    }
    if (!supported && !supportedSamples?.[2]) return null
    if (enable !== undefined) {
      const want = typeof enable === 'number'
        ? (enable >= 4 && supportedSamples[4] ? 4 : enable >= 2 && supportedSamples[2] ? 2 : 0)
        : (enable && supportedSamples[4] ? 4 : 0)
      if (want !== sceneRT.samples) {
        // Retain the attachment objects already referenced by water, fog,
        // skin transport and velocity, just like WebGLRenderTarget.setSize.
        sceneRT.dispose()
        sceneRT.samples = want
        resetHistory()
      }
    }
    return sceneRT.samples === 4
  }
  let foggedRT = new THREE.WebGLRenderTarget(rw, rh, { ...hdrOptions, depthBuffer: false })
  foggedRT.texture.name = 'Scene.Fogged'

  const raster = new THREE.Matrix4()
  const savedProj = new THREE.Matrix4()
  const curViewProj = new THREE.Matrix4()
  const invCurViewProj = new THREE.Matrix4()
  const prevViewProj = new THREE.Matrix4()
  const cameraPos = new THREE.Vector3()
  let hasPrevViewProj = false
  let frameIndex = 0
  let lastCalls = 0
  let lastTriangles = 0
  let lastTaaActive = true
  let lastFogActive = false

  const fog = createFroxelBindings()
  const cloudOfArrows=flights(stage?.army?.formation?.flights,fog.uniforms,sceneRT.depthTexture)
  const fire=scene.userData.thermal
  const fumes=fire&&wakes(fire.locations,fog.uniforms,sceneRT.depthTexture)
  const hearth=fire&&pyres(fire.heat,fire.locations,fog.uniforms,sceneRT.depthTexture)
  const room=transfer(sceneRT)
  await yieldTask()
  if(stage)stage.poses=await preparePoses(scene)
  await yieldTask()
  await stage?.detail?.prepare(scene)
  await yieldTask()
  const drawField=visibility(scene,giBridge.sharedUniforms.uSunDir.value)
  const cells=stage&&await voxelLight(renderer,stage,giBridge)
  await yieldTask()
  const actors=stage&&motion(scene,stage,drawField)
  const mirror=rainMirror(scene,drawField,giBridge)
  const carriage=cartPlume(stage?.chariotWake,fog.uniforms,froxelFog?.illumination,sceneRT.depthTexture)
  const silt=siltPass(scene.userData.spray,fog.uniforms,froxelFog?.illumination,sceneRT.depthTexture)
  const spray=rainSpray(scene,giBridge,sceneRT,stage?.chariotWake,stage?.fight.soil)
  const fogMaterial = new THREE.ShaderMaterial({
    name: 'FroxelComposite',
    glslVersion: THREE.GLSL3,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    uniforms: {
      ...fog.uniforms,...mirror.uniforms,
      tReturn:{value:room.texture},uTransfer:{value:0},uOcclusion:{value:0},uCheck:{value:0},
      uProjection:{value:new THREE.Vector2(1,1)},uSequence:{value:0},uContact:{value:1},uTransport:{value:1},
      tWaterHeat:{value:fire?.heat??null},uFireWater:{value:0},uPools:giBridge.sharedUniforms.uHearth,
      uWaterGain:{value:1},uFastWater:{value:0},
      tScene: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      uInvCurViewProj: { value: invCurViewProj },
      uCameraPos: { value: cameraPos },
    },
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  })
  const screen = new THREE.Scene()
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fogMaterial)
  quad.frustumCulled = false
  screen.add(quad)
  const taaPass = createTAAPass(rw, rh, stage?.nativeHero?.root)
  const still=darkroom()
  const shutter=exposureBlur(rw,rh)
  const glass=lens(rw,rh)
  const optics=reflections(rw,rh,giBridge.sharedUniforms.uSunDir.value,scene.userData.psf)
  const postGrade = createPostGradePass(rw, rh,scene.userData.print)

  function resetHistory() {
    hasPrevViewProj = false
    frameIndex = 0
    mirror.reset()
    taaPass.resetHistory()
  }

  // The HDR colour and depth pair have many consumers. Keep those
  // references stable and prepare the two independent post-process
  // buffers ahead of a likely change, one per frame.
  let spareFog = null, spareVelocity = null
  function discardSpare() {
    spareFog?.dispose()
    spareVelocity?.dispose()
    spareFog = spareVelocity = null
  }
  function prepareScale(scale) {
    if (scale === null) return discardSpare()
    const w = dimension(Math.round(dw * scale)), h = dimension(Math.round(dh * scale))
    if (Math.abs(scale - renderScale) <= .004) return
    if (spareFog && (spareFog.width !== w || spareFog.height !== h)) discardSpare()
    if (!spareFog) {
      spareFog = new THREE.WebGLRenderTarget(w, h, { ...hdrOptions, depthBuffer: false })
      spareFog.texture.name = 'Scene.Fogged'
      renderer.initRenderTarget(spareFog)
    } else if (!spareVelocity) {
      spareVelocity = new THREE.WebGLRenderTarget(w, h, { ...hdrOptions, depthBuffer: false,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
      spareVelocity.texture.name = 'TAA.Velocity'
      renderer.initRenderTarget(spareVelocity)
    }
  }

  function resize(w, h, scale = renderScale) {
    renderer.getDrawingBufferSize(bufferSize)
    renderer.getSize(cssSize)
    const dpr = renderer.getPixelRatio()
    // The host owns canvas sizing. Accept either unit without doubling DPR.
    const physical = w === bufferSize.x && h === bufferSize.y
    const logical = w === cssSize.x && h === cssSize.y
    const scaled = Math.floor(w * dpr) === bufferSize.x && Math.floor(h * dpr) === bufferSize.y
    const useBuffer = physical || logical || scaled || !Number.isFinite(w) || !Number.isFinite(h)
    const oldWidth = dw, oldHeight = dh
    dw = dimension(useBuffer ? bufferSize.x : w)
    dh = dimension(useBuffer ? bufferSize.y : h)
    renderScale = THREE.MathUtils.clamp(Number.isFinite(scale) ? scale : 1, 0.5, 1)
    rw = dimension(Math.round(dw * renderScale))
    rh = dimension(Math.round(dh * renderScale))
    sceneRT.setSize(rw, rh)
    // Keep the attached depth image in sync even before the next GPU bind.
    sceneRT.depthTexture.image.width = rw
    sceneRT.depthTexture.image.height = rh
    if (spareFog && spareFog.width === rw && spareFog.height === rh) {
      foggedRT.dispose()
      foggedRT = spareFog
      spareFog = null
    } else {
      discardSpare()
      foggedRT.setSize(rw, rh)
    }
    shutter.resize(dw, dh)
    glass.resize(dw, dh)
    optics.resize(dw, dh)
    taaPass.resize(dw, dh, rw, rh, spareVelocity)
    spareVelocity = null
    postGrade.resize(dw, dh)
    // UV motion, eye depth and the resolved image are all in display space.
    // Preserve the last presented frame on a raster-only scale change.
    if (dw !== oldWidth || dh !== oldHeight) resetHistory()
  }

  function setRenderScale(scale) {
    const next = THREE.MathUtils.clamp(Number.isFinite(scale) ? scale : 1, 0.5, 1)
    if (Math.abs(next - renderScale) > 0.004) resize(dw, dh, next)
  }

  function render(time, dt, toggles = {}, debugMode = 'final') {
    const normToggles = normalizeToggles(toggles)
    normToggles.fineEdges = sceneRT.samples >= 2
    const aperture=camera.userData.aperture
    const targetScale = aperture != null ? 1 : (toggles?.renderScale ?? 1)
    setRenderScale(targetScale)
    if (stage?.detail) stage.detail.start(toggles)
    camera.updateMatrixWorld()
    scene.userData.cameraPos = cameraPos.setFromMatrixPosition(camera.matrixWorld)
    savedProj.copy(camera.projectionMatrix)
    curViewProj.multiplyMatrices(savedProj, camera.matrixWorldInverse)
    invCurViewProj.copy(curViewProj).invert()
    if (!hasPrevViewProj) prevViewProj.copy(curViewProj)

    const savedTarget = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace?.() ?? 0
    const level = renderer.getActiveMipmapLevel?.() ?? 0
    const prevAutoClear = renderer.autoClear
    const sunShadow = giBridge?.sunLight?.shadow
    const baseShadowRadius = sunShadow ? Math.abs(sunShadow.radius) % 1 : 0
    stage?.poses?.start()
    try {
      if(!aperture)cells?.update(toggles)
      giBridge?.skyMesh?.userData?.updateSky?.(renderer,camera,!hasPrevViewProj||aperture!=null,normToggles)
      // Only the scene rasterization sees the subpixel projection.
      try {
        if (normToggles.taa && aperture==null) {
          taaPass.jitterProjection(camera, frameIndex)
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
        }
        if (sunShadow && aperture == null && normToggles.taa && toggles?.fastShadow) {
          sunShadow.radius = 1 + (frameIndex & 7) + baseShadowRadius
        } else if (sunShadow) {
          sunShadow.radius = baseShadowRadius
        }
        raster.copy(camera.projectionMatrix)
        renderer.autoClear = true
        renderer.setRenderTarget(sceneRT)
        renderer.clear(true, true, true)
        drawField(renderer,camera,normToggles)
        lastCalls = renderer.info.render.calls
        lastTriangles = renderer.info.render.triangles
      } finally {
        if (sunShadow) sunShadow.radius = baseShadowRadius
        camera.projectionMatrix.copy(savedProj)
        camera.projectionMatrixInverse.copy(savedProj).invert()
      }

      // The scene draw has just populated the sun's shadow map.
      froxelFog?.update?.(camera, giBridge?.sunLight, time, normToggles)
      renderer.autoClear = false
      const fogActive = normToggles.froxelFog && Boolean(froxelFog?.texture3D)
      let taaInputTex = sceneRT.texture
      if (fogActive) {
        mirror.draw(renderer,camera,raster,rw,rh,time,normToggles)
        fog.sync(froxelFog, camera, true)
        fogMaterial.uniforms.uSequence.value = normToggles.taa ? frameIndex%8 : 0
        fogMaterial.uniforms.uProjection.value.set(savedProj.elements[0],savedProj.elements[5])
        fogMaterial.uniforms.uContact.value = toggles?.contact??1
        fogMaterial.uniforms.uOcclusion.value=toggles?.occlusion??1.29
        fogMaterial.uniforms.uTransfer.value=toggles?.returnLight??.51
        fogMaterial.uniforms.uCheck.value=toggles?.showBounce??0
        if(fogMaterial.uniforms.uOcclusion.value>=0&&fogMaterial.uniforms.uContact.value>.001)
          room.draw(renderer,camera,fogMaterial.uniforms.uSequence.value,fogMaterial.uniforms.uProjection.value)
        fogMaterial.uniforms.uFireWater.value=fire&&toggles?.flame!==false?1:0
        fogMaterial.uniforms.uTransport.value=normToggles.skinSSS?(toggles?.diffusion??1):0
        fogMaterial.uniforms.uWaterGain.value=toggles?.waterReflection===false?0:1
        fogMaterial.uniforms.uFastWater.value=toggles?.fastWater?1:0
        cameraPos.setFromMatrixPosition(camera.matrixWorld)
        renderer.setRenderTarget(foggedRT)
        renderer.render(screen, quadCamera)
        cloudOfArrows?.draw(renderer,camera,raster,toggles)
        fumes?.draw(renderer,camera,time,frameIndex,toggles?.smoke??1)
        if(toggles?.flame!==false)hearth?.draw(renderer,camera,time,frameIndex)
        carriage?.draw(renderer,camera,raster,frameIndex,toggles)
        silt?.draw(renderer,camera,raster,frameIndex,toggles)
        spray?.draw(renderer,camera,raster,toggles)
        taaInputTex = foggedRT.texture
      }

      // Neither nested pass needs to rebind the HDR attachments on return.
      renderer.setRenderTarget(null)
      // A fog toggle changes the input radiance, but camera motion is continuous.
      if (hasPrevViewProj && fogActive !== lastFogActive) taaPass.resetHistory()
      let result
      if(aperture!=null)result=still.integrate(renderer,taaInputTex,dw,dh,aperture)
      else{
        taaPass.render(renderer, taaInputTex, sceneRT.depthTexture, camera, prevViewProj, frameIndex, { ...normToggles, waterMask:fogActive, debugVelocity: debugMode==='velocity', motionCrowd: toggles?.motionCrowd, motionLite: toggles?.motionLite },
          toggles?.objectMotion===false?null:actors, raster, time)
        result=taaPass.outputTexture
        if(debugMode==='final'&&normToggles.taa&&lastTaaActive&&normToggles.filmGrade)
          result=shutter.render(renderer,result,taaPass.velocityTexture,dt,frameIndex,toggles?.shutter)
      }
      if(normToggles.filmGrade&&normToggles.taa&&debugMode==='final'&&normToggles.lens!==false)
        result=glass.render(renderer,result,camera,{...normToggles,fastLens:toggles?.fastLens})
      const glare=normToggles.filmGrade&&debugMode==='final'&&!toggles?.showFocus&&!toggles?.showBounce?
        optics.render(renderer,camera,taaInputTex,sceneRT.depthTexture,normToggles):null
      postGrade.setDebugContext({velocityTexture:taaPass.velocityTexture,camera,glare})
      postGrade.render(renderer, result, sceneRT.texture, sceneRT.depthTexture,
        froxelFog, time, { ...normToggles, lens: toggles?.lens, fastLens: toggles?.fastLens, renderScale, fxaa: toggles?.fxaa, taaDepth: aperture == null && normToggles.taa }, debugMode)
      lastFogActive = fogActive
    } catch (error) {
      // A failed presentation may have already advanced the ping-pong pair.
      taaPass.resetHistory()
      throw error
    } finally {
      stage?.poses?.end()
      renderer.autoClear = prevAutoClear
      renderer.setRenderTarget(savedTarget, face, level)
    }

    prevViewProj.copy(curViewProj)
    hasPrevViewProj = true
    lastTaaActive = normToggles.taa
    ++frameIndex
  }

  function getStats() {
    const dims = froxelFog?.dims
    return {
      calls: lastCalls,mirror:mirror.stats(),motion:actors?.stats(),
      triangles: lastTriangles,
      width: dw,
      height: dh,
      renderWidth: rw,
      renderHeight: rh,
      renderScale,
      frameIndex,
      taaActive: lastTaaActive,
      coverageSamples: sceneRT.samples || 1,
      froxelDims: !dims ? [128, 72, 48] : Array.isArray(dims) ? [...dims] : { ...dims },
    }
  }

  function dispose() {
    discardSpare()
    sceneRT.dispose()
    sceneRT.depthTexture.dispose()
    foggedRT.dispose()
    fog.dispose()
    hearth?.dispose()
    fumes?.dispose()
    cloudOfArrows?.dispose()
    quad.geometry.dispose()
    fogMaterial.dispose()
    room.dispose()
    mirror.dispose()
    carriage?.dispose()
    silt?.dispose()
    spray?.dispose()
    shutter.dispose()
    glass.dispose()
    optics.dispose()
    stage?.poses?.dispose()
    cells?.dispose()
    actors?.dispose()
    taaPass.dispose()
    still.dispose()
    postGrade.dispose()
  }

  async function prewarm(view = camera) {
    // The field warm-up only sees scene materials. Compile post effects
    // with their real output colour spaces, without advancing temporal
    // history, writing the display or allocating full-size targets.
    const saved = renderer.getRenderTarget()
    const fullscreen = new THREE.Mesh(quad.geometry, [
      fogMaterial, ...taaPass.hdrMaterials, ...postGrade.hdrMaterials, ...shutter.hdrMaterials
    ])
    try {
      await froxelFog?.prewarm?.()
      await renderer.compileAsync(fullscreen, quadCamera)
      renderer.setRenderTarget(null)
      await renderer.compileAsync(new THREE.Mesh(quad.geometry, postGrade.displayMat), quadCamera)
    } finally {
      renderer.setRenderTarget(saved)
    }
    // Prepare the same atmosphere and display transform that the first
    // field shot will use. Keep the volume uploads out of that first draw.
    if (scene.userData.print) renderer.initTexture(scene.userData.print)
    await cloudOfArrows?.prewarm(renderer, view)
    await waitForGPU(renderer)
    await fumes?.prewarm(renderer, view)
    await waitForGPU(renderer)
    await hearth?.prewarm(renderer, view)
    await waitForGPU(renderer)
    await cells?.prewarm()
    await yieldTask()
    silt?.prewarm?.(renderer, view)
    carriage?.prewarm(renderer, view)
    await waitForGPU(renderer)
    await spray?.prewarm?.(renderer, view)
    await waitForGPU(renderer)
    await actors?.prewarm?.(renderer, view)
    await waitForGPU(renderer)
    glass?.prewarm?.(renderer)
    await waitForGPU(renderer)
    optics.prewarm(renderer, sceneRT.texture, sceneRT.depthTexture)
  }

  const cov = new URLSearchParams(globalThis.location?.search).get('coverage')
  if (cov === '4') edgeQuality(4)
  else if (cov === '2') edgeQuality(2)
  return { render, resize, prepareScale, setRenderScale, resetHistory, getStats, dispose, edgeQuality, prewarm, releaseStill:still.release }
}

