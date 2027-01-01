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
  uniform vec2 uJitter;
  uniform bool uDebugVelocity;
  uniform bool uHead;
  uniform mat4 uHeadFromClip, uPrevHeadClip;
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
    float depthDisc = 0.0;
    if (uDebugVelocity) {
      vec4 neighbors = vec4(
        depthAt(p + ivec2(-1, 0)), depthAt(p + ivec2(1, 0)),
        depthAt(p + ivec2(0, -1)), depthAt(p + ivec2(0, 1))
      );
      vec4 diff = abs(neighbors - linD);
      float maxDiff = max(max(diff.x, diff.y), max(diff.z, diff.w));
      depthDisc = clamp(maxDiff / (0.08 + 0.05 * linD), 0.0, 1.0);
    }
    vec2 uv = vUv + uJitter;
    vec4 clip = vec4(uv * 2.0 - 1.0, rawD * 2.0 - 1.0, 1.0);
    // Reconstruct the visible face and fine hair directly from depth.
    // The eye socket gives us rigid head motion without a second draw of
    // the strand geometry. Articulated surfaces replace this estimate later.
    if (uHead && rawD < .999987) {
      vec4 local = uHeadFromClip * clip;
      vec3 point = local.xyz / max(local.w, 1e-8);
      vec3 sphere = point / vec3(.139, .181, .157);
      if (dot(sphere, sphere) <= 1.0) {
        vec4 old = uPrevHeadClip * vec4(point, 1.0);
        if (old.w > .01) {
          outVelocity = vec4(uv - (old.xy * (.5 / old.w) + .5), 2., old.w);
          return;
        }
      }
    }

    // An exact camera match avoids noisy subpixel motion from matrix roundoff.
    vec2 vel = vec2(0.0);
    // Reproject eye depth along with UV. Velocity and history already have
    // spare half-float alpha channels, avoiding a second depth history.
    float prevEyeDepth = linD;
    if (!uStationary) {
      vec3 world;
      if (rawD >= 0.999987) {
        vec4 farH = uInvCurViewProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
        // Subtract the eye in homogeneous space. No division at the far plane.
        vec3 ray = normalize(farH.xyz - uCameraPos * farH.w);
        world = uCameraPos + ray * (uFar * 0.95);
      } else {
        vec4 worldH = uInvCurViewProj * clip;
        world = worldH.xyz / max(worldH.w, 1e-8);
      }

      vec4 prevClip = uPrevViewProj * vec4(world, 1.0);
      if (prevClip.w <= 1e-4) {
        depthDisc = 1.0;
      } else {
        if (rawD < 0.999987) prevEyeDepth = prevClip.w;
        vec2 prevUv = prevClip.xy / prevClip.w * 0.5 + 0.5;
        vel = clamp(uv - prevUv, vec2(-65504.0), vec2(65504.0));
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
  uniform bool uWaterMask;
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

  // Evaluate 5-tap Catmull-Rom in Karis-mapped HDR space so bright specular
  // glints never ring or overshoot onto dark surfaces during camera/actor motion.
  vec3 catmullRom5Karis(vec2 uv, out float prevDepth) {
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
    vec3 cMid = karisMap(max(core.rgb, vec3(0.0)));
    vec3 cL = karisMap(max(historyTap(vec2(base.x - 1.0, mid.y)).rgb, vec3(0.0)));
    vec3 cR = karisMap(max(historyTap(vec2(base.x + 2.0, mid.y)).rgb, vec3(0.0)));
    vec3 cB = karisMap(max(historyTap(vec2(mid.x, base.y - 1.0)).rgb, vec3(0.0)));
    vec3 cT = karisMap(max(historyTap(vec2(mid.x, base.y + 2.0)).rgb, vec3(0.0)));
    vec3 hist = cMid * center + cL * sides.x + cR * sides.y + cB * sides.z + cT * sides.w;
    hist /= center + dot(sides, vec4(1.0));
    vec3 tapMin = min(cMid, min(min(cL, cR), min(cB, cT)));
    vec3 tapMax = max(cMid, max(max(cL, cR), max(cB, cT)));
    return clamp(hist, tapMin, tapMax);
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
  // pixel centre. Undo it with a strictly non-negative reconstruction filter
  // so high-contrast rims and subpixel upscaling never ring or overshoot.
  uniform vec2 sampleAt;
  uniform bool fineEdges;
  vec3 kernel1D(float offset, bool upscaling) {
    vec3 x = abs(vec3(-1., 0., 1.) + offset);
    vec3 weights;
    if (upscaling) {
      weights = exp(-3.55 * x * x) * step(x, vec3(1.55));
    } else {
      // Multisampling already integrates part of the pixel footprint.
      // Use a narrower kernel and retain more of the new surface colour.
      float b = fineEdges ? .18 : .26, c = fineEdges ? .47 : .37;
      vec3 inner = (6. - 2. * b) + x * x * ((-18. + 12. * b + 6. * c) + (12. - 9. * b - 6. * c) * x);
      vec3 outer = (8. * b + 24. * c) + x * ((-12. * b - 48. * c) + x * ((6. * b + 30. * c) + (-b - 6. * c) * x));
      weights = max(vec3(0.0), mix(inner, outer, step(1., x)));
    }
    return weights / max(dot(weights, vec3(1.)), 1e-5);
  }
  float eye(float raw) {
    return uDepthRange.x*uDepthRange.y / mix(uDepthRange.y,uDepthRange.x,raw);
  }

  void main() {
    ivec2 inBounds=ivec2(uInputRes)-1;
    bool upscaling=uInputRes.x<uResolution.x-0.5||uInputRes.y<uResolution.y-0.5;
    vec2 inCoord=upscaling?(vUv*uInputRes-0.5):vec2(ivec2(gl_FragCoord.xy));
    ivec2 pixel=clamp(ivec2(floor(inCoord-sampleAt+0.5)),ivec2(0),inBounds);
    vec2 sub=upscaling?(inCoord-vec2(pixel)):vec2(0.);
    vec3 wX=kernel1D(sampleAt.x-sub.x,upscaling), wY=kernel1D(sampleAt.y-sub.y,upscaling);
    float nearest=1., farthest=0., raw=0., spray=0.;
    ivec2 closest=pixel;
    vec3 singleTap=vec3(0.), m1=vec3(0.), m2=vec3(0.), curr=vec3(0.);
    vec3 lower=vec3(1.), upper=vec3(0.);
    vec3 boxMin=vec3(1e9), boxMax=vec3(-1e9);
    for(int y=0;y<3;y++) for(int x=0;x<3;x++) {
      ivec2 q=clamp(pixel+ivec2(x-1,y-1),ivec2(0),inBounds);
      float d=texelFetch(tDepth,q,0).r;
      if(d<nearest){ nearest=d; closest=q; }
      farthest=max(farthest,d);
      vec4 tap=texelFetch(tCurrent,q,0);
      vec3 color=karisMap(max(tap.rgb,vec3(0.)));
      spray=max(spray,(1.-tap.a)*(x==1&&y==1?1.:.32));
      if(x==1&&y==1){ singleTap=color; raw=d; }
      curr+=color*(wX[x]*wY[y]);
      lower=min(lower,color);
      upper=max(upper,color);
      vec3 c=RGBToYCoCg(color);
      m1+=c;
      m2+=c*c;
      boxMin=min(boxMin,c);
      boxMax=max(boxMax,c);
    }
    curr=clamp(curr,lower,upper);
    float nowZ=eye(raw), nearZ=eye(nearest), farZ=eye(farthest);
    float disc=smoothstep(.024,.13,(farZ-nearZ)/(.84+nowZ));
    // Always read pixel's own velocity/reprojected depth for occlusion checks.
    // Dilate foreground velocity only on genuine depth silhouettes (disc > 0.2)
    // so moving limbs/weapons stay crisp without corrupting depth on slopes.
    vec4 centerFlow=texelFetch(tVelocity,pixel,0);
    vec4 flow=disc>.2&&centerFlow.z<1.5?texelFetch(tVelocity,closest,0):centerFlow;
    vec2 before=vUv-flow.xy;
    float pixels=length(flow.xy*uResolution);
    float speed=smoothstep(.08,fineEdges?2.2:2.6,pixels);
    float still=1.-smoothstep(.014,fineEdges?.6:.628,pixels);
    m1/=9.;
    vec3 sigma=sqrt(max(vec3(.0),m2/9.-m1*m1));
    // Keep micro-detail sharp on flat stationary interiors without injecting
    // un-compensated singleTap jumps onto high-contrast silhouette edges.
    float flatSurface=(1.-disc)*(1.-smoothstep(.035,.12,sigma.x));
    if(!upscaling)curr=mix(curr,singleTap,(fineEdges?.58:.62)*still*flatSurface);
    if(uReset||any(lessThan(before,vec2(0.)))||any(greaterThan(before,vec2(1.)))) {
      outHistory=vec4(min(karisUnmap(curr),vec3(65504.)),nowZ);
      return;
    }

    float prevDepth;
    vec3 histMapped=catmullRom5Karis(before,prevDepth);
    vec3 hist=RGBToYCoCg(histMapped);
    vec3 at=RGBToYCoCg(curr);

    // Judge history consistency against the 3x3 neighborhood envelope rather than
    // a single jittered sample (which naturally alternates foreground/background
    // on thin blades, hair strands, horsehair plumes, and shield rims).
    vec3 boxClamp=clamp(hist,boxMin,boxMax);
    float boxDist=length((hist-boxClamp)*vec3(1.0,0.5,0.5));
    float boxError=boxDist/(.014+sigma.x+.10*m1.x);
    float meanError=abs(hist.x-m1.x)/(.018+sigma.x*1.35+.12*m1.x);
    float error=max(boxError,meanError*(1.0-0.65*still));
    float stable=1.-smoothstep(.22,1.45,error);

    // Compare prevDepth against pixel's own reprojected depth on flat surfaces,
    // and against the 3x3 depth span [nearZ, farZ] on silhouettes so sub-pixel
    // jitter and stochastic hair alpha-hash do not trigger false history flushes.
    float outside=max(prevDepth-farZ,nearZ-prevDepth);
    float depthTol=.016+.012*nowZ;
    float outOfSpan=smoothstep(depthTol,.065+.045*nowZ,outside);
    float pixelDepthDiff=smoothstep(.018+.012*nowZ,.055+.048*nowZ,abs(prevDepth-centerFlow.w));
    float occluded=mix(pixelDepthDiff,outOfSpan,disc);
    float tracked=step(1.5,max(flow.z,centerFlow.z));
    // On genuinely stationary pixels (pixels ≈ 0, whether world or stationary
    // tracked character) whose color stays inside the 3x3 envelope, a depth
    // jump is sub-pixel Halton jitter or stochastic hair discard, not disocclusion.
    occluded*=mix(1.0,smoothstep(0.35,1.1,boxError),still);
    float broken=occluded*mix(.22,1.,speed)*(1.-stable*.45);

    float crossEdge=length((flow.xy-centerFlow.xy)*uResolution);
    float parallax=disc*smoothstep(.45,3.4,crossEdge);
    float miss=smoothstep(.85,2.35,boxError);
    float reset=max(miss,max(broken,parallax*(fineEdges?.64:.58)));

    // Tight variance clipping during motion prevents ghosting; on stationary
    // unoccluded edges allow the full 3x3 [boxMin, boxMax] envelope so 1-of-9
    // sub-pixel hits (blades, plumes, hair) accumulate smoothly without strobing.
    float gamma=mix(fineEdges?1.38:1.30,fineEdges?2.55:2.65,still);
    gamma+=.20*stable-.35*reset;
    vec3 varExtent=max(vec3(.000001),sigma*gamma);
    vec3 clipLo=max(boxMin,m1-varExtent);
    vec3 clipHi=min(boxMax,m1+varExtent);
    float useFullBox=still*(1.0-occluded);
    clipLo=mix(clipLo,boxMin,useFullBox);
    clipHi=mix(clipHi,boxMax,useFullBox);
    vec3 boxCenter=0.5*(clipLo+clipHi);
    vec3 boxHalf=max(vec3(.000001),0.5*(clipHi-clipLo));
    vec3 clipped=clipToBox(hist,boxCenter,boxHalf);
    float clipSize=abs(hist.x-clipped.x)/(.018+m1.x+.42*sigma.x);
    reset=max(reset,smoothstep(.20,.92,clipSize));

    float keepHist=mix((fineEdges?.45:.50)*stable*(1.-.5*speed),0.94*stable*(1.-occluded),still);
    vec3 beforeRgb=max(YCoCgToRGB(mix(clipped,hist,keepHist)),vec3(0.));
    float baseMin=upscaling?.060:.054;
    float baseMove=upscaling?(fineEdges?.18:.15):(fineEdges?.17:.14);
    float a=mix(baseMin,baseMove+tracked*.035,speed);
    if(upscaling){
      vec2 delta=sampleAt-sub;
      float proximity=mix(0.42,1.0,exp(-2.0*dot(delta,delta)));
      a*=mix(1.0,proximity,still*(1.0-reset));
    }
    float highContrastEdge=max(disc,smoothstep(.08,.25,sigma.x/(.04+m1.x)));
    float dampStill=still*(1.0-occluded)*(1.0-miss)*highContrastEdge;
    a=mix(a,min(a,0.030),dampStill*0.78);

    float invalid=step(.102+.036*nowZ,outside)*occluded;
    reset*=1.-(1.-invalid)*still*(fineEdges?.82:.91);
    a=mix(a,fineEdges?.86:.82,reset);

    float swing=abs(at.x-max(.0,hist.x))/(.065+max(at.x,hist.x));
    float reactive=smoothstep(.42,.98,swing)*(1.0-highContrastEdge*0.55);
    float uncertain=(fineEdges?.36:.58)*smoothstep(.20,.48,sigma.x/(.018+m1.x));
    a=mix(a,min(a,.18),uncertain*stable*(1.-occluded)*speed);
    a+=(fineEdges?.16:.14)*reactive*(1.-a)*(1.-still);

    // A still camera can expose a completely different surface behind
    // a running fighter. Even if the colours match, that history is from
    // the wrong object. Require both a depth error in the reprojected
    // frame and separation from the full neighbourhood. A single jittered
    // strand, spear or shield rim remains inside that neighbourhood.
    float changed=smoothstep(.048+.028*nowZ,.118+.066*nowZ,outside)
                  *smoothstep(.044+.026*nowZ,.103+.049*nowZ,abs(prevDepth-centerFlow.w));
    a=max(a,.916*changed);

    // Reconstructed water moves independently of the terrain and has
    // no valid motion vector. Use this frame at the actual wave front.
    if(uWaterMask)a=max(a,.67*spray);
    float finalA=clamp(a,0.025,0.94);
    vec3 resolved=mix(beforeRgb,curr,finalA);
    // Stabilize eye depth in inverse-depth (1/z = disparity/CoC) space so DOF
    // passes (lens.mjs and farLens) get a steady circle-of-confusion on jittered
    // silhouettes instead of strobing between foreground and blurred sky.
    float depthA=clamp(max(finalA,reset),0.025,1.0);
    float invZ=mix(1.0/max(prevDepth,0.01),1.0/max(nowZ,0.01),depthA);
    float resolvedZ=1.0/max(invZ,1e-5);
    outHistory=vec4(min(karisUnmap(resolved),vec3(65504.)),resolvedZ);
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

export function createTAAPass(width, height, hero) {
  const eyes = []
  hero?.traverse(o => { if (o.userData.portraitPiece === 'eye') eyes.push(o) })
  const socket = eyes.length === 2 && eyes[0].parent === eyes[1].parent ? eyes[0].parent : null
  const midpoint = socket && eyes[0].position.clone().lerp(eyes[1].position, .5)
  const head = new THREE.Matrix4(), center = new THREE.Vector3(), headDirection = new THREE.Vector3()
  let headValid = false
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
  let velocityRT = target('TAA.Velocity', THREE.NearestFilter, iw, ih)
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
    uJitter: { value: new THREE.Vector2() },
    uDebugVelocity: { value: false },
    uHead: { value: false },
    uHeadFromClip: { value: new THREE.Matrix4() },
    uPrevHeadClip: { value: new THREE.Matrix4() },
  }
  const resolve = {
    sampleAt: { value: new THREE.Vector2() },
    fineEdges: { value: false },
    tCurrent: { value: null },
    uWaterMask: { value: false },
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
    const sample = getJitter(frameIndex)
    const jitter = velocity.uJitter.value
    if (toggles.taa === false) jitter.set(0, 0)
    else jitter.set(sample.x / iw, sample.y / ih)
    velocity.uDebugVelocity.value = Boolean(toggles.debugVelocity)
    const visibleHead = Boolean(toggles.motionLite && socket && hero.visible)
    velocity.uHead.value = visibleHead && headValid && !needsReset && frameIndex > 0
    if (visibleHead) {
      velocity.uPrevHeadClip.value.multiplyMatrices(velocity.uPrevViewProj.value, head)
      // The model and the skeleton may use different authored units.
      // Work in metres, with the origin just behind the eyes.
      head.extractRotation(socket.matrixWorld)
      center.copy(midpoint).applyMatrix4(socket.matrixWorld)
      center.addScaledVector(headDirection.setFromMatrixColumn(head, 2), -.075)
      head.setPosition(center)
      velocity.uHeadFromClip.value.copy(head).invert().multiply(velocity.uInvCurViewProj.value)
    }
    headValid = visibleHead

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
      resolve.sampleAt.value.set(sample.x, sample.y)
      resolve.tCurrent.value = hdrTex
      resolve.uWaterMask.value = !!toggles.waterMask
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

  function resize(w, h, inW = w, inH = h, prepared = null) {
    const resized = dw !== dimension(w) || dh !== dimension(h)
    dw = dimension(w)
    dh = dimension(h)
    iw = dimension(inW)
    ih = dimension(inH)
    if (prepared) {
      velocityRT.dispose()
      velocityRT = prepared
      resolve.tVelocity.value = velocityRT.texture
    } else velocityRT.setSize(iw, ih)
    for (const rt of historyRTs) rt.setSize(dw, dh)
    resolve.uResolution.value.set(dw, dh)
    resolve.uInputRes.value.set(iw, ih)
    if (resized) resetHistory()
  }

  function dispose() {
    velocityRT.dispose()
    for (const rt of historyRTs) rt.dispose()
    quad.geometry.dispose()
    velocityMat.dispose()
    resolveMat.dispose()
  }

  return {
    getJitter, jitterProjection, render, resetHistory, resize, dispose, hdrMaterials:[velocityMat,resolveMat],
    get outputTexture() { return lastOutputTex },
    get velocityTexture() { return velocityRT.texture },
  }
}
