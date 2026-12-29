import * as T from 'three'
import { V, random, sin, cos, smooth, PI } from './mesh.js'

// Linear HDR offscreen pass with quarter-res separable bloom, smart-gated DoF,
// AgX-inspired painterly tone mapping, and explicit linear->sRGB display encoding.
export function lens(renderer) {
  const isWebGL2 = renderer.capabilities.isWebGL2
  const halfFloat = isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')
  const rtType = halfFloat ? T.HalfFloatType : T.UnsignedByteType
  const samples = isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0

  const target = new T.WebGLRenderTarget(1, 1, {
    type: rtType,
    depthTexture: new T.DepthTexture(1, 1),
    samples,
  })
  const bloomA = new T.WebGLRenderTarget(1, 1, {
    type: rtType,
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  const bloomB = new T.WebGLRenderTarget(1, 1, {
    type: rtType,
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })

  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quadGeo = new T.PlaneGeometry(2, 2)
  const vs = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`

  // Pass 1: 1/4-res HDR bloom extract with soft knee (only true HDR glints, sparks & sun rim bloom).
  const extractScene = new T.Scene()
  const extractU = { frame: { value: target.texture }, texel: { value: new T.Vector2(1, 1) } }
  extractScene.add(
    new T.Mesh(
      quadGeo,
      new T.ShaderMaterial({
        uniforms: extractU,
        vertexShader: vs,
        fragmentShader: `varying vec2 v;
        uniform sampler2D frame;
        uniform vec2 texel;
        void main(){
          vec3 c=(
            texture2D(frame,v+vec2(-texel.x,-texel.y)).rgb+
            texture2D(frame,v+vec2( texel.x,-texel.y)).rgb+
            texture2D(frame,v+vec2(-texel.x, texel.y)).rgb+
            texture2D(frame,v+vec2( texel.x, texel.y)).rgb
          )*.25;
          float lum=dot(c,vec3(.2126,.7152,.0722));
          float thresh=.95;
          float knee=.45;
          float soft=clamp(lum-thresh+knee,0.,2.*knee);
          soft=(soft*soft)/(4.*knee+.0001);
          float contrib=max(lum-thresh,soft)/max(lum,.0001);
          vec3 outCol=c*clamp(contrib,0.,2.5);
          // Cap extreme spark spikes gently so bloom stays crisp, not muddy.
          outCol=min(outCol,vec3(3.2));
          gl_FragColor=vec4(outCol,1.);
        }`,
      }),
    ),
  )

  // Pass 2 & 3: 5-tap separable quarter-res blur.
  const blurScene = new T.Scene()
  const blurU = { src: { value: bloomA.texture }, step: { value: new T.Vector2(1, 0) } }
  blurScene.add(
    new T.Mesh(
      quadGeo,
      new T.ShaderMaterial({
        uniforms: blurU,
        vertexShader: vs,
        fragmentShader: `varying vec2 v;
        uniform sampler2D src;
        uniform vec2 step;
        void main(){
          vec3 c=texture2D(src,v).rgb*.2941;
          c+=(texture2D(src,v+step*1.3846).rgb+texture2D(src,v-step*1.3846).rgb)*.2470;
          c+=(texture2D(src,v+step*3.2307).rgb+texture2D(src,v-step*3.2307).rgb)*.1059;
          gl_FragColor=vec4(c,1.);
        }`,
      }),
    ),
  )

  // Final Composite: Smart-gated depth-aware DoF + HDR bloom + AgX tone map + linear->sRGB.
  const view = new T.Scene()
  const uniforms = {
    frame: { value: target.texture },
    depth: { value: target.depthTexture },
    bloom: { value: bloomA.texture },
    focus: { value: 1 },
    size: { value: new T.Vector2(1, 1) },
  }
  view.add(
    new T.Mesh(
      quadGeo,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: vs,
        fragmentShader: `varying vec2 v;
        uniform sampler2D frame,depth,bloom;
        uniform float focus;
        uniform vec2 size;

        float range(vec2 a){return 4.8/(120.-texture2D(depth,a).r*119.96);}

        // Fitted AgX tone mapping: smooth golden highlight rolloff without lemon-yellow clipping.
        vec3 agxDefaultContrastApprox(vec3 x){
          vec3 x2=x*x;
          vec3 x4=x2*x2;
          return +15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232;
        }
        vec3 agxToneMap(vec3 val){
          const mat3 agx_mat=mat3(
            0.842479062253094, 0.0423282422610123, 0.0423756549057051,
            0.0784335999999992, 0.878468636469772, 0.0784336,
            0.0792237451477643, 0.0791661274605434, 0.879142973793104
          );
          const mat3 agx_mat_inv=mat3(
            1.19687900512017, -0.0528968517574562, -0.0529716355144438,
            -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
            -0.0990297440797205, -0.0989611768448433, 1.15107367264116
          );
          val=agx_mat*max(val,vec3(1e-6));
          val=clamp((log2(val)+12.47393)/16.5,0.,1.);
          val=agxDefaultContrastApprox(val);
          val=agx_mat_inv*val;
          // AgX sigmoid output is ~2.2 display-encoded; convert back to linear via EOTF so
          // downstream linear grading & exact linearToSrgb avoid double-gamma washout!
          val=clamp(val,0.,1.);
          return pow(val,vec3(2.2));
        }

        vec3 linearToSrgb(vec3 c){
          vec3 lo=c*12.92;
          vec3 hi=1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055;
          return mix(lo,hi,step(vec3(.0031308),c));
        }

        float dither(vec2 p){
          return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453)-.5;
        }

        void main(){
          float d=range(v);
          // Keep both fighters razor sharp; softly blur distant ranks & close-up background.
          float farBlur=smoothstep(2.2,13.5,d-focus)*.0029;
          float closeBlur=.0022*smoothstep(0.,1.,.92-focus*.18)*smoothstep(.32,2.2,d-focus);
          float radius=farBlur+closeBlur;

          vec3 col=texture2D(frame,v).rgb;
          if(radius>.00025){
            vec2 aspect=vec2(size.y/size.x,1.);
            vec3 acc=col;
            float wSum=1.;
            for(int i=0;i<8;i++){
              float a=float(i)*2.399963+.35;
              vec2 off=vec2(cos(a),sin(a))*aspect*sqrt((float(i)+.75)/8.);
              vec2 uv=clamp(v+off*radius,vec2(.001),vec2(.999));
              float sd=range(uv);
              // Reject sharp foreground samples so warriors never bleed halos into background DoF.
              float w=smoothstep(-.6,.35,sd-d+0.35);
              acc+=texture2D(frame,uv).rgb*w;
              wSum+=w;
            }
            col=acc/wSum;
          }

          // Creamy quarter-res HDR bloom (restrained so impacts & gold details stay razor legible).
          vec3 glow=texture2D(bloom,v).rgb;
          col+=glow*.20;

          // Painterly exposure + AgX filmic shoulder (rich darks, creamy champagne gold highlights).
          col*=1.16;
          vec3 mapped=agxToneMap(col);

          // Restrained painterly vibrance boost (keeps indigo, saffron, crimson & copper skin alive).
          float lum=dot(mapped,vec3(.2126,.7152,.0722));
          mapped=mix(vec3(lum),mapped,1.14);
          // Subtle cool-plum lift in deepest shadows (matching concept art's violet shadow harmony).
          mapped+=vec3(.004,.002,.010)*pow(max(0.,1.-lum),3.0);

          // Restrained cinematic vignette.
          float vig=smoothstep(.34,.80,length((v-.5)*vec2(1.06,1.)));
          mapped*=1.-.20*vig;

          vec3 srgb=linearToSrgb(clamp(mapped,0.,1.));
          srgb+=dither(gl_FragCoord.xy)/255.;
          gl_FragColor=vec4(clamp(srgb,0.,1.),1.);
        }`,
      }),
    ),
  )

  const render = (scene, camera, focus) => {
    const w = Math.max(1, renderer.domElement.width),
      h = Math.max(1, renderer.domElement.height)
    if (w !== target.width || h !== target.height) {
      target.setSize(w, h)
      const bw = Math.max(1, Math.ceil(w / 4)),
        bh = Math.max(1, Math.ceil(h / 4))
      bloomA.setSize(bw, bh)
      bloomB.setSize(bw, bh)
      uniforms.size.value.set(w, h)
      extractU.texel.value.set(1 / w, 1 / h)
    }
    uniforms.focus.value = focus

    // 1. Render 3D scene to HDR MSAA target
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)

    // 2. Quarter-res HDR bloom extract & separable blur
    renderer.setRenderTarget(bloomA)
    renderer.render(extractScene, ortho)

    blurU.src.value = bloomA.texture
    blurU.step.value.set(1 / bloomA.width, 0)
    renderer.setRenderTarget(bloomB)
    renderer.render(blurScene, ortho)

    blurU.src.value = bloomB.texture
    blurU.step.value.set(0, 1 / bloomA.height)
    renderer.setRenderTarget(bloomA)
    renderer.render(blurScene, ortho)

    // 3. Final composite to display canvas
    renderer.setRenderTarget(null)
    renderer.render(view, ortho)
  }
  render.meta = { halfFloat, samples }
  return render
}

// Weapon-derived physical impacts in world space with distinct Parry vs Counter signatures
// and a synchronized localized 3D impact point light (no full-body orange flash).
export function impacts(scene, U) {
  const group = new T.Group()
  scene.add(group)

  const count = 68,
    rand = random(75)
  // Pre-seed per-spark directional unit vectors & speeds for Parry (tight metallic fan) and Counter (heavier slash spray).
  const sparkSeeds = Array.from({ length: count }, (_, i) => {
    const phi = rand() * PI * 2
    const spread = 0.22 + rand() * 0.85
    return {
      // Local cone basis offsets
      sx: Math.cos(phi) * spread,
      sy: 0.25 + rand() * 0.95,
      sz: Math.sin(phi) * spread,
      speed: 2.8 + rand() * 6.4,
      counterSpeed: 1.4 + rand() * 3.8,
      weight: 0.85 + rand() * 0.55,
      warmth: rand(),
      heavy: i >= 48,
    }
  })

  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 9), 3)
  const col = new T.BufferAttribute(new Float32Array(count * 9), 3)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', col)
  const sparks = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  sparks.frustumCulled = false
  group.add(sparks)

  // Tight, razor-crisp metallic flash for Parry (never blocks the spear-meets-blade contact).
  const glintU = { age: { value: 0 }, tint: { value: new T.Vector3(2.8, 2.35, 1.55) }, kind: { value: 0 } }
  const glint = new T.Mesh(
    new T.PlaneGeometry(0.56, 0.56),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: glintU,
      vertexShader: `varying vec2 v;
      void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float age;uniform vec3 tint;uniform float kind;
      void main(){
        vec2 d=mat2(.93,.36,-.36,.93)*v;
        float r=length(d);
        // Parry (kind < 0.5): razor-tight incandescent metal-on-metal glint + crisp steel cross flare (NO white bubble!).
        float core=exp(-r*28.);
        float spikeA=exp(-abs(d.x)*150.-abs(d.y)*9.);
        float spikeB=exp(-abs(d.y)*180.-abs(d.x)*14.);
        float parryF=(core*1.35+spikeA*.95+spikeB*.58)*(1.-smoothstep(.01,.11,age));

        // Counter (kind >= 0.5): punchy horizontal forge-ember impact flash along blade cut (NO wide fog halo).
        float cCore=exp(-r*19.)*1.25+exp(-abs(d.y)*48.-abs(d.x)*6.5)*1.05;
        float counterF=cCore*(1.-smoothstep(.015,.15,age));

        float f=mix(parryF,counterF,step(.5,kind));
        gl_FragColor=vec4(tint*f,clamp(f,0.,1.));
      }`,
    }),
  )
  group.add(glint)

  // Tight horizontal blade-slash crescent for Counter ONLY (parry uses crisp steel sparks without ring fog).
  const arcU = { age: { value: 0 } }
  const arcGeo = new T.PlaneGeometry(1.08, 0.28)
  const slashArc = new T.Mesh(
    arcGeo,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: arcU,
      vertexShader: `varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float age;
      void main(){
        // Sleek curved horizontal kinetic cut ribbon tapering cleanly at both ends.
        float u=v.x;
        float curve=.5+.18*sin(u*3.14159);
        float dy=(v.y-curve)*4.2;
        float thick=exp(-dy*dy*(1.05+u*1.5));
        float taper=smoothstep(0.,.18,u)*(1.-smoothstep(.68,1.,u));
        float lead=smoothstep(.20,.76,u);
        float fade=1.-smoothstep(.015,.13,age);
        vec3 col=mix(vec3(2.8,.48,.06),vec3(4.5,1.85,.36),lead*thick);
        float a=thick*taper*fade*.95;
        gl_FragColor=vec4(col*a,a);
      }`,
    }),
  )
  group.add(slashArc)

  // Reusable scratch vectors (zero per-frame allocations).
  const vel = new V(),
    p0 = new V(),
    p1 = new V(),
    p2 = new V(),
    right = new V(),
    fwd = new V(),
    sideA = new V(),
    sideB = new V(),
    upVec = new V(0, 1, 0),
    altAxis = new V(1, 0, 0)

  const clearLight = () => {
    if (!U) return
    U.impactColor.value.set(0, 0, 0)
  }

  return (time, location, camera, opts = 1) => {
    const isObj = opts && typeof opts === 'object'
    const kind = isObj ? opts.kind || 'parry' : 'parry'
    const scale = isObj ? (opts.scale ?? 1) : opts
    const direction = isObj ? opts.direction : null
    const maxLife = kind === 'counter' ? 0.31 : kind === 'hit' ? 0.28 : 0.44

    if (!location || time < 0 || time > maxLife) {
      group.visible = false
      clearLight()
      return
    }

    group.visible = true
    group.position.copy(location)
    group.scale.setScalar(scale)

    // Build orthonormal basis around impact direction so sparks & slash travel physically.
    if (direction && direction.lengthSq() > 0.0001) {
      fwd.copy(direction).normalize()
    } else {
      fwd.set(0.35, 0.85, -0.25).normalize()
    }
    const refAxis = Math.abs(fwd.y) > 0.9 ? altAxis : upVec
    sideA.crossVectors(refAxis, fwd).normalize()
    sideB.crossVectors(fwd, sideA).normalize()

    // Synchronized localized 3D impact point light on characters & ground.
    if (U) {
      U.impactPos.value.copy(location)
      U.impactDir.value.copy(fwd)
      if (kind === 'parry') {
        const env = (1 - smooth(time, 0.01, 0.16)) * (0.45 + 0.55 * Math.exp(-time * 24))
        U.impactColor.value.set(3.2 * env, 2.65 * env, 1.7 * env)
        U.impactRadius.value = 1.35
      } else if (kind === 'counter') {
        const env = (1 - smooth(time, 0.02, 0.24)) * (0.68 + 0.32 * Math.exp(-time * 10))
        U.impactColor.value.set(6.2 * env, 1.85 * env, 0.30 * env)
        U.impactRadius.value = 1.28
      } else {
        const env = 1 - smooth(time, 0.01, 0.2)
        U.impactColor.value.set(2.8 * env, 0.82 * env, 0.24 * env)
        U.impactRadius.value = 0.95
      }
    }

    // Core glint billboard (tight & fast, never smears over the weapon contact).
    glint.quaternion.copy(camera.quaternion)
    glintU.age.value = time
    glintU.kind.value = kind === 'parry' ? 0 : 1
    if (kind === 'parry') {
      glint.scale.setScalar(0.84 + time * 0.9)
      glintU.tint.value.set(3.4, 2.55, 1.28)
    } else if (kind === 'counter') {
      glint.scale.setScalar(0.76 + time * 0.7)
      glintU.tint.value.set(4.2, 1.32, 0.20)
    } else {
      glint.scale.setScalar(0.6)
      glintU.tint.value.set(2.2, 0.65, 0.22)
    }

    // Crisp horizontal kinetic cut ribbon for Counter ONLY (keeps Parry razor-clean steel-on-steel!).
    const showArc = kind === 'counter' && time < 0.135
    slashArc.visible = showArc
    if (showArc) {
      arcU.age.value = time
      slashArc.quaternion.copy(camera.quaternion)
      slashArc.rotateZ(-0.12)
      slashArc.scale.setScalar(0.96 + time * 2.1)
    }

    // Independent world-space particle streaks with gravity, air drag & ground bounce.
    const isParry = kind === 'parry'
    const activeCount = isParry ? count : 58
    const dragK = isParry ? 4.2 : 5.4
    const grav = isParry ? 6.2 : 11.2
    const drag = (1 - Math.exp(-dragK * time)) / dragK
    const fade = 1 - smooth(time, isParry ? 0.08 : 0.05, maxLife)
    const floorY = -location.y / Math.max(0.01, scale) + 0.02
    right.set(1, 0.7, 0).normalize().applyQuaternion(camera.quaternion)

    for (let i = 0; i < count; i++) {
      if (i >= activeCount) {
        pos.setXYZ(3 * i, 0, -99, 0)
        pos.setXYZ(3 * i + 1, 0, -99, 0)
        pos.setXYZ(3 * i + 2, 0, -99, 0)
        continue
      }
      const s = sparkSeeds[i]
      // Fan outward along deflection/slash vector.
      if (isParry) {
        // High-speed bright metallic spray fanning tangentially upward off the blade.
        const bias = i < 42 ? 1.15 : 0.45
        vel
          .copy(fwd)
          .multiplyScalar(s.sy * bias)
          .addScaledVector(sideA, s.sx * 0.96)
          .addScaledVector(sideB, s.sz * 0.68)
          .normalize()
          .multiplyScalar(s.speed * (i < 24 ? 1.18 : 0.88))
      } else {
        // Shorter, heavier spray erupting outward & downward along the decisive blade cut.
        vel
          .copy(fwd)
          .multiplyScalar(0.92 + s.sy * 0.95)
          .addScaledVector(sideA, s.sx * 0.98)
          .addScaledVector(sideB, s.sz * 0.88)
          .normalize()
          .multiplyScalar(s.counterSpeed * 1.72)
      }

      p0.copy(vel).multiplyScalar(drag)
      p0.y -= 0.5 * grav * s.weight * time * time
      // Instantaneous velocity for streak tail orientation.
      const expDrag = Math.exp(-dragK * time)
      p2.copy(vel).multiplyScalar(expDrag)
      p2.y -= grav * s.weight * time

      // Simple physical ground bounce so sparks skip off Kurukshetra dirt!
      if (p0.y < floorY) {
        p0.y = floorY + (floorY - p0.y) * 0.32
        p2.y = Math.abs(p2.y) * 0.35
      }

      const speedNow = Math.max(0.4, p2.length())
      const width = (isParry ? 0.008 : 0.0165) * (1 - time / maxLife)
      const tailLen = Math.min(isParry ? 0.18 : 0.155, speedNow * (isParry ? 0.024 : 0.026)) * (1 - 0.38 * (time / maxLife))

      p1.copy(p0).addScaledVector(right, width)
      p2.normalize().multiplyScalar(-tailLen).add(p0)

      pos.setXYZ(3 * i, p0.x, p0.y, p0.z)
      pos.setXYZ(3 * i + 1, p1.x, p1.y, p1.z)
      pos.setXYZ(3 * i + 2, p2.x, p2.y, p2.z)

      // Temperature cooling curve in linear HDR:
      // Parry: incandescent white-gold core -> vivid sunlit gold -> amber tail.
      // Counter: fierce molten copper-orange -> deep ember-red tail (heavier, warmer, shorter).
      const cool = smooth(time, 0.015, maxLife * 0.85)
      const lifeFade = fade * (0.68 + 0.32 * s.warmth)
      let hr, hg, hb, tr, tg, tb
      if (isParry) {
        hr = (4.8 - cool * 1.8) * lifeFade
        hg = (3.2 - cool * 2.1) * lifeFade
        hb = (1.35 - cool * 1.25) * lifeFade
        tr = 2.4 * lifeFade
        tg = 0.88 * lifeFade
        tb = 0.09 * lifeFade
      } else {
        hr = (5.6 - cool * 2.4) * lifeFade
        hg = (1.75 - cool * 1.35) * lifeFade
        hb = (0.22 - cool * 0.20) * lifeFade
        tr = 2.6 * lifeFade
        tg = 0.36 * lifeFade
        tb = 0.03 * lifeFade
      }
      col.setXYZ(3 * i, hr, hg, hb)
      col.setXYZ(3 * i + 1, hr * 0.9, hg * 0.9, hb * 0.9)
      col.setXYZ(3 * i + 2, tr, tg, tb)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    sparks.material.opacity = 1
  }
}
