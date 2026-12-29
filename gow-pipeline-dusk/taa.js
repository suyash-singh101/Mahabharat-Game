import * as THREE from 'three'

const FULLSCREEN_VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const VELOCITY_FRAG = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outVelocity;

  uniform sampler2D tDepth;
  uniform mat4 uInvCurViewProj;
  uniform mat4 uPrevViewProj;
  uniform vec3 uCameraPos;
  uniform float uNear;
  uniform float uFar;
  uniform bool uStationary;

  float linearDepth(float rawD) {
    return uNear * uFar / mix(uFar, uNear, rawD);
  }

  float depthAt(ivec2 p) {
    ivec2 q = clamp(p, ivec2(0), textureSize(tDepth, 0) - 1);
    return linearDepth(texelFetch(tDepth, q, 0).r);
  }

  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    float rawD = texelFetch(tDepth, p, 0).r;
    float linD = linearDepth(rawD);
    vec4 neighbors = vec4(
      depthAt(p + ivec2(-1, 0)), depthAt(p + ivec2(1, 0)),
      depthAt(p + ivec2(0, -1)), depthAt(p + ivec2(0, 1))
    );
    vec4 diff = abs(neighbors - linD);
    float maxDiff = max(max(diff.x, diff.y), max(diff.z, diff.w));
    float depthDisc = clamp(maxDiff / (0.08 + 0.05 * linD), 0.0, 1.0);

    // An exact camera match avoids noisy subpixel motion from matrix roundoff.
    vec2 vel = vec2(0.0);
    // Reproject eye depth along with UV. Velocity and history already have
    // spare half-float alpha channels, avoiding a second depth history.
    float prevEyeDepth = linD;
    if (!uStationary) {
      vec3 world;
      if (rawD >= 0.999987) {
        vec4 farH = uInvCurViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        // Subtract the eye in homogeneous space. No division at the far plane.
        vec3 ray = normalize(farH.xyz - uCameraPos * farH.w);
        world = uCameraPos + ray * (uFar * 0.95);
      } else {
        vec4 clip = vec4(vUv * 2.0 - 1.0, rawD * 2.0 - 1.0, 1.0);
        vec4 worldH = uInvCurViewProj * clip;
        world = worldH.xyz / max(worldH.w, 1e-8);
      }

      vec4 prevClip = uPrevViewProj * vec4(world, 1.0);
      if (prevClip.w <= 1e-4) {
        depthDisc = 1.0;
      } else {
        if (rawD < 0.999987) prevEyeDepth = prevClip.w;
        vec2 prevUv = prevClip.xy / prevClip.w * 0.5 + 0.5;
        vel = clamp(vUv - prevUv, vec2(-65504.0), vec2(65504.0));
      }
    }
    outVelocity = vec4(vel, depthDisc, prevEyeDepth);
  }
`

const RESOLVE_FRAG = /* glsl */ `
  precision highp float;
  in vec2 vUv;
  out vec4 outHistory;

  uniform sampler2D tCurrent;
  uniform sampler2D tDepth;
  uniform sampler2D tVelocity;
  uniform sampler2D tHistory;
  uniform vec2 uResolution;
  uniform vec2 uInputRes;
  uniform vec2 uDepthRange;
  uniform bool uReset;

  vec3 RGBToYCoCg(vec3 c) {
    float rb = (c.r + c.b) * 0.5;
    return vec3((rb + c.g) * 0.5, (c.r - c.b) * 0.5, (c.g - rb) * 0.5);
  }

  vec3 YCoCgToRGB(vec3 c) {
    float rb = c.x - c.z;
    return vec3(rb + c.y, c.x + c.z, rb - c.y);
  }

  // Reversible Karis/Reinhard HDR tone-weighting prevents metallic specular
  // glints and bright high-contrast rims from buzzing or blowing up variance.
  float hdrLuma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 karisMap(vec3 c) {
    return c / (1.0 + hdrLuma(max(c, vec3(0.0))));
  }

  vec3 karisUnmap(vec3 c) {
    return c / max(1e-4, 1.0 - min(0.9999, hdrLuma(max(c, vec3(0.0)))));
  }

  vec4 historyTap(vec2 pixel) {
    vec2 safePixel = clamp(pixel, vec2(0.5), uResolution - 0.5);
    return textureLod(tHistory, safePixel / uResolution, 0.0);
  }

  // Merge the two positive cubic weights with hardware bilinear filtering.
  // Renormalize the cross after omitting its four small corner products.
  vec3 catmullRom5(vec2 uv, out float prevDepth) {
    vec2 pixel = uv * uResolution;
    vec2 base = floor(pixel - 0.5) + 0.5;
    vec2 f = pixel - base;
    vec2 w0 = -0.5 * f * (1.0 - f) * (1.0 - f);
    vec2 w1 = 1.0 + f * f * (1.5 * f - 2.5);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = -0.5 * f * f * (1.0 - f);
    vec2 w12 = w1 + w2;
    vec2 mid = base + w2 / w12;
    float center = w12.x * w12.y;
    vec4 sides = vec4(w0.x, w3.x, w0.y, w3.y) * w12.yyxx;
    // Use only positive weights for depth. Cubic overshoot at a silhouette
    // would reject valid samples on both sides of the edge.
    vec4 core = historyTap(mid);
    prevDepth = core.w;
    vec3 hist = core.rgb * center
              + historyTap(vec2(base.x - 1.0, mid.y)).rgb * sides.x
              + historyTap(vec2(base.x + 2.0, mid.y)).rgb * sides.y
              + historyTap(vec2(mid.x, base.y - 1.0)).rgb * sides.z
              + historyTap(vec2(mid.x, base.y + 2.0)).rgb * sides.w;
    hist /= center + dot(sides, vec4(1.0));
    return max(hist, vec3(0.0));
  }

  vec3 clipToBox(vec3 history, vec3 mean, vec3 extent) {
    vec3 ray = history - mean;
    vec3 distanceToSample = abs(ray);
    // A zero ray component imposes no limit, even for a zero-width slab.
    vec3 hit = mix(vec3(1.0), extent / max(distanceToSample, vec3(1e-20)),
                   greaterThan(distanceToSample, extent));
    return mean + ray * min(hit.x, min(hit.y, hit.z));
  }

  // Projection jitter means the current samples straddle the displayed
  // pixel centre. Undo it with a separable Mitchell-Netravali filter. The
  // three coefficients preserve a constant signal despite the cropped tail.
  uniform vec2 sampleAt;
  uniform bool fineEdges;
  vec3 kernel1D(float offset) {
    vec3 x = abs(vec3(-1., 0., 1.) + offset);
    // Multisampling already integrates part of the pixel footprint.
    // Use a narrower kernel and retain more of the new surface colour.
    float b=fineEdges?.18:.26, c=fineEdges?.47:.37;
    vec3 inner=(6.-2.*b)+x*x*((-18.+12.*b+6.*c)+(12.-9.*b-6.*c)*x);
    vec3 outer=(8.*b+24.*c)+x*((-12.*b-48.*c)+x*((6.*b+30.*c)+(-b-6.*c)*x));
    vec3 weights = mix(inner, outer, step(1., x));
    return weights / dot(weights, vec3(1.));
  }
  float eye(float raw) {
    return uDepthRange.x*uDepthRange.y / mix(uDepthRange.y,uDepthRange.x,raw);
  }

  void main() {
    ivec2 inBounds=ivec2(uInputRes)-1;
    bool upscaling=uInputRes.x<uResolution.x-0.5||uInputRes.y<uResolution.y-0.5;
    vec2 inCoord=upscaling?(vUv*uInputRes-0.5):vec2(ivec2(gl_FragCoord.xy));
    ivec2 pixel=clamp(ivec2(floor(inCoord+0.5)),ivec2(0),inBounds);
    vec2 sub=upscaling?(inCoord-vec2(pixel)):vec2(0.);
    vec3 wX=kernel1D(sampleAt.x-sub.x), wY=kernel1D(sampleAt.y-sub.y);
    float nearest=1., farthest=0., raw=0.;
    ivec2 closest=pixel;
    vec3 singleTap=vec3(0.), m1=vec3(0.), m2=vec3(0.), curr=vec3(0.);
    vec3 lower=vec3(1.), upper=vec3(0.);
    for(int y=0;y<3;y++) for(int x=0;x<3;x++) {
      ivec2 q=clamp(pixel+ivec2(x-1,y-1),ivec2(0),inBounds);
      float d=texelFetch(tDepth,q,0).r;
      if(d<nearest){ nearest=d; closest=q; }
      farthest=max(farthest,d);
      vec3 color=karisMap(max(texelFetch(tCurrent,q,0).rgb,vec3(0.)));
      if(x==1&&y==1){ singleTap=color; raw=d; }
      curr+=color*(wX[x]*wY[y]);
      lower=min(lower,color);
      upper=max(upper,color);
      vec3 c=RGBToYCoCg(color);
      m1+=c;
      m2+=c*c;
    }
    curr=clamp(curr,lower,upper);
    float nowZ=eye(raw), nearZ=eye(nearest), farZ=eye(farthest);
    float disc=smoothstep(.024,.13,(farZ-nearZ)/(.84+nowZ));
    // Dilate foreground velocity onto silhouette edges so moving weapons and
    // limbs carry crisp foreground motion rather than smearing background flow.
    ivec2 velCoord=(upscaling||disc>.2)?closest:pixel;
    vec4 flow=texelFetch(tVelocity,velCoord,0);
    vec2 before=vUv-flow.xy;
    float pixels=length(flow.xy*uResolution);
    float speed=smoothstep(.08,fineEdges?2.2:2.6,pixels);
    float still=1.-smoothstep(.014,fineEdges?.6:.628,pixels);
    if(!upscaling)curr=mix(curr,singleTap,(fineEdges?.62:.66)*still);
    if(uReset||any(lessThan(before,vec2(0.)))||any(greaterThan(before,vec2(1.)))) {
      outHistory=vec4(min(karisUnmap(curr),vec3(65504.)),nowZ);
      return;
    }

    float prevDepth;
    vec3 histMapped=karisMap(catmullRom5(before,prevDepth));
    vec3 hist=RGBToYCoCg(histMapped);
    m1/=9.;
    vec3 sigma=sqrt(max(vec3(.0),m2/9.-m1*m1));
    vec3 at=RGBToYCoCg(curr);
    float error=abs(hist.x-at.x)/(.016+sigma.x+.12*m1.x);
    float stable=1.-smoothstep(.26,1.65,error);
    float occluded=smoothstep(.012+.010*nowZ,.045+.048*nowZ,abs(prevDepth-flow.w));
    float broken=occluded*mix(.28,1.,speed)*(1.-stable*.45);

    vec2 centerVel=texelFetch(tVelocity,pixel,0).xy;
    float crossEdge=length((flow.xy-centerVel)*uResolution);
    float parallax=disc*smoothstep(.45,3.4,crossEdge);
    float miss=smoothstep(.95,2.65,error);
    float reset=max(miss,max(broken,parallax*(fineEdges?.64:.58)));
    // Tighter variance clipping during motion prevents ghosting while keeping
    // strong multi-frame accumulation on validly reprojected surfaces.
    float gamma=mix(fineEdges?1.36:1.28,fineEdges?2.05:1.95,still);
    gamma+=.16*stable-.36*reset;
    vec3 clipped=clipToBox(hist,m1,max(vec3(.000001),sigma*gamma));
    float clipSize=abs(hist.x-clipped.x)/(.018+m1.x+.42*sigma.x);
    reset=max(reset,smoothstep(.16,.88,clipSize));
    vec3 beforeRgb=max(YCoCgToRGB(mix(clipped,hist,(fineEdges?.38:.42)*stable*(1.-.5*speed))),vec3(0.));
    float tracked=step(1.5,flow.z);
    // Keep temporal AA active on smoothly reprojected moving surfaces instead
    // of flushing 70-85% of history above 1.7 px/frame. Only spike blend on
    // genuine disocclusions, parallax breaks, or reactive flashes.
    float baseMin=upscaling?.062:.058;
    float baseMove=upscaling?(fineEdges?.19:.16):(fineEdges?.18:.15);
    float a=mix(baseMin,baseMove+tracked*.035,speed);
    float outside=max(prevDepth-farZ,nearZ-prevDepth);
    float invalid=step(.102+.036*nowZ,outside)*occluded;
    reset*=1.-(1.-invalid)*still*(fineEdges?.806:.901);
    a=mix(a,fineEdges?.88:.84,reset);

    float swing=abs(at.x-max(.0,hist.x))/(.065+max(at.x,hist.x));
    float reactive=smoothstep(.38,.96,swing);
    float uncertain=(fineEdges?.36:.58)*smoothstep(.20,.48,sigma.x/(.018+m1.x));
    a=mix(a,min(a,.22),uncertain*stable*(1.-occluded)*speed);
    a+=(fineEdges?.18:.16)*reactive*(1.-a)*(1.-still);

    vec3 resolved=mix(beforeRgb,curr,clamp(a,0.04,0.95));
    outHistory=vec4(min(karisUnmap(resolved),vec3(65504.)),nowZ);
  }
`

function halton(index, base) {
  let result = 0
  let weight = 1
  while (index > 0) {
    weight /= base
    result += (index % base) * weight
    index = Math.floor(index / base)
  }
  return result
}

function getJitter(frameIndex = 0) {
  const frame = Number.isFinite(frameIndex) ? Math.trunc(frameIndex) : 0
  const index = ((frame % 16) + 16) % 16 + 1
  return { x: halton(index, 2) - 0.5, y: halton(index, 3) - 0.5 }
}

function dimension(value) {
  return Number.isFinite(value) ? Math.max(2, Math.floor(value)) : 2
}

export function createTAAPass(width, height) {
  let dw = dimension(width)
  let dh = dimension(height)
  let iw = dw
  let ih = dh
  const target = (name, filter, w = dw, h = dh) => {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType,
      minFilter: filter, magFilter: filter, depthBuffer: false, stencilBuffer: false,
    })
    rt.texture.name = name
    return rt
  }
  const velocityRT = target('TAA.Velocity', THREE.NearestFilter, iw, ih)
  const historyRTs = [target('TAA.History0', THREE.LinearFilter, dw, dh), target('TAA.History1', THREE.LinearFilter, dw, dh)]
  let readIdx = 0
  let needsReset = true
  let lastOutputTex = null

  const curViewProj = new THREE.Matrix4()
  const velocity = {
    tDepth: { value: null },
    uInvCurViewProj: { value: new THREE.Matrix4() },
    uPrevViewProj: { value: new THREE.Matrix4() },
    uCameraPos: { value: new THREE.Vector3() },
    uNear: { value: 0.1 },
    uFar: { value: 200 },
    uStationary: { value: true },
  }
  const resolve = {
    sampleAt: { value: new THREE.Vector2() },
    fineEdges: { value: false },
    tCurrent: { value: null },
    tDepth: { value: null },
    tVelocity: { value: velocityRT.texture },
    tHistory: { value: null },
    uResolution: { value: new THREE.Vector2(dw, dh) },
    uInputRes: { value: new THREE.Vector2(iw, ih) },
    uDepthRange: { value: new THREE.Vector2() },
    uReset: { value: true },
  }
  const material = (name, fragmentShader, uniforms) => new THREE.ShaderMaterial({
    name, glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  })
  const velocityMat = material('TAAVelocity', VELOCITY_FRAG, velocity)
  const resolveMat = material('TAAResolve', RESOLVE_FRAG, resolve)
  const screen = new THREE.Scene()
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), velocityMat)
  quad.frustumCulled = false
  screen.add(quad)

  function jitterProjection(camera, frameIndex) {
    const { x, y } = getJitter(frameIndex)
    camera.projectionMatrix.elements[8] += (2.0 * x) / Math.max(1, iw)
    camera.projectionMatrix.elements[9] += (2.0 * y) / Math.max(1, ih)
    return { x, y }
  }

  function render(renderer, hdrTex, depthTex, camera, prevViewProj, frameIndex, toggles = {},actors,raster,time) {
    curViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    velocity.uInvCurViewProj.value.copy(curViewProj).invert()
    velocity.uPrevViewProj.value.copy(prevViewProj ?? curViewProj)
    velocity.uStationary.value = curViewProj.equals(velocity.uPrevViewProj.value)
    velocity.uCameraPos.value.setFromMatrixPosition(camera.matrixWorld)
    velocity.uNear.value = camera.near
    velocity.uFar.value = camera.far
    velocity.tDepth.value = depthTex

    const savedTarget = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace?.() ?? 0
    const level = renderer.getActiveMipmapLevel?.() ?? 0
    const autoClear = renderer.autoClear
    try {
      renderer.autoClear = false
      quad.material = velocityMat
      renderer.setRenderTarget(velocityRT)
      renderer.render(screen, quadCamera)

      resolve.fineEdges.value = Boolean(toggles.fineEdges)
      actors?.draw(renderer,camera,raster,curViewProj,depthTex,time,needsReset||frameIndex===0,resolve.fineEdges.value,toggles)
      if (toggles?.taa === false) {
        needsReset = true
        lastOutputTex = hdrTex
        return
      }

      const writeIdx = 1 - readIdx
      const writeRT = historyRTs[writeIdx]
      resolve.uDepthRange.value.set(camera.near, camera.far)
      resolve.uReset.value = needsReset || frameIndex === 0
      const sample = getJitter(frameIndex)
      resolve.sampleAt.value.set(sample.x, sample.y)
      resolve.tCurrent.value = hdrTex
      resolve.tDepth.value = depthTex
      // The other target has no GPU storage until the first successful draw.
      resolve.tHistory.value = resolve.uReset.value ? hdrTex : historyRTs[readIdx].texture
      quad.material = resolveMat
      renderer.setRenderTarget(writeRT)
      renderer.render(screen, quadCamera)
      readIdx = writeIdx
      needsReset = false
      lastOutputTex = writeRT.texture
    } finally {
      renderer.autoClear = autoClear
      renderer.setRenderTarget(savedTarget, face, level)
    }
  }

  function resetHistory() {
    needsReset = true
  }

  function resize(w, h, inW = w, inH = h) {
    dw = dimension(w)
    dh = dimension(h)
    iw = dimension(inW)
    ih = dimension(inH)
    velocityRT.setSize(iw, ih)
    for (const rt of historyRTs) rt.setSize(dw, dh)
    resolve.uResolution.value.set(dw, dh)
    resolve.uInputRes.value.set(iw, ih)
    resetHistory()
  }

  function dispose() {
    velocityRT.dispose()
    for (const rt of historyRTs) rt.dispose()
    quad.geometry.dispose()
    velocityMat.dispose()
    resolveMat.dispose()
  }

  return {
    getJitter, jitterProjection, render, resetHistory, resize, dispose,
    get outputTexture() { return lastOutputTex },
    get velocityTexture() { return velocityRT.texture },
  }
}
