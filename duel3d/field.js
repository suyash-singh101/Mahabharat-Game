import * as T from 'three'
import { noise } from './shading.js'
import {
  sculpt,
  paint,
  linen,
  ink,
  brass,
  steel,
  red,
  tint,
  leather,
  bronze,
  indigo,
  PI,
  tau,
  polar,
  sin,
  cos,
  random,
  V,
} from './mesh.js'

export function field(scene, U, formation = null) {
  const rand = random(1729)
  const shader = (vertexShader, fragmentShader, options = {}) =>
    new T.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, ...options })

  // 1. Painted Kurukshetra horizon sky dome (linear HDR, preserves cool periwinkle sky & warm sunset clouds).
  const dome = new T.Mesh(
    new T.SphereGeometry(78, 64, 36),
    shader(
      `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      noise +
        `varying vec3 ray;uniform sampler2D sky;
      void main(){
        vec3 d=normalize(ray);
        float y=clamp(.168+d.y*1.48,.04,.998);
        vec3 color=texture2D(sky,vec2(atan(d.x,d.z)*.63662+.5,y)).rgb;
        // Preserve painterly blue-lavender sky & coral cloud contrast; add subtle directional sun bloom.
        vec3 sunPos=normalize(vec3(lightDir.x,.165,lightDir.z));
        float h=distance(d,sunPos);
        float mie=exp(-h*2.9);
        float halo=exp(-h*9.5);
        float disc=1.-smoothstep(.046,.056,h);
        color*=1.04;
        // Slightly deepen painted blue sky & coral clouds to match art/abhimanyu.png.
        float skyLum=dot(color,vec3(.2126,.7152,.0722));
        color=mix(vec3(skyLum),color,1.16);
        color+=mie*vec3(.56,.25,.085)+halo*vec3(.92,.46,.15)+disc*vec3(1.25,.88,.42);
        // Smooth horizon seam into directional Kurukshetra aerial haze (cool dusty mauve away from sun, warm ochre toward sun).
        vec3 horiz=kurukshetraHaze(d)*1.08;
        float horizMix=smoothstep(-.05,.15,d.y);
        gl_FragColor=vec4(mix(horiz,color,horizMix),1.);
      }`,
      { side: T.BackSide, depthWrite: false },
    ),
  )
  dome.renderOrder = -4
  scene.add(dome)

  // 2. Ground plane: linear packed Kurukshetra earth, height-aware foot contact shadows,
  // fighter stance AO, localized 3D impact light bounce, and directional atmospheric perspective.
  U.feet = { value: Array.from({ length: 4 }, () => new V()) }
  const ground = new T.Mesh(
    new T.PlaneGeometry(110, 110),
    shader(
      `varying vec3 wp;
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      noise +
        `varying vec3 wp;
      uniform sampler2D soil;
      uniform float time;
      uniform vec3 feet[4];
      uniform vec3 actors[2];
      void main(){
        vec2 p=wp.xz;
        float patches=fb(p*2.6);
        float rake=fb(p*vec2(7.5,36.)+patches);
        float macro=fb(p*.38+.12*patches);
        vec2 uv=p*.067+vec2(.395,.49);
        vec3 sand=texture2D(soil,vec2(uv.x,.25+.52*abs(fract(uv.y*.5)*2.-1.))).rgb;
        vec3 grit=texture2D(soil,vec2(uv.y*3.,.19+.61*abs(fract(uv.x*2.)*2.-1.))).rgb;
        sand=mix(sand,grit,.30);

        float brush=fb(p*vec2(82.,115.));
        vec3 earth=sand*vec3(.84,.72,.64)*(.64+.34*patches+.18*rake+.10*brush)*(.74+.36*macro);

        // Chariot-wheel ring & subtle battleground scuffing.
        float track=abs(length(p+.018*rake)-4.73);
        float line=1.-smoothstep(.006,.03,min(track,abs(track-.095)));
        earth*=1.-line*.32;
        earth+=vec3(.072,.042,.018)*(1.-smoothstep(.01,.05,abs(track-.048)));

        // Direct sun + 5-tap Vogel PCF cast shadows + cool violet shadow floor.
        float s=shade(wp,.00046);
        float cloud=fb(p*vec2(.28,.12)+time*.035);
        vec3 litTint=vec3(1.14,.90,.64)*(.84+.16*cloud);
        vec3 shTint=vec3(.20,.14,.28);
        vec3 shaded=earth*mix(shTint,litTint,s);

        // Height-aware physical contact shadow under each boot sole + soft stance grounding.
        float contact=0.;
        for(int i=0;i<4;i++){
          float restY=i<2?.102:.112;
          float lift=max(0.,feet[i].y-restY);
          float spread=1.+lift*10.5;
          float strength=exp(-lift*7.2);
          vec2 v=(p-feet[i].xz)/spread;
          float d2=dot(v,v);
          contact+=(exp(-d2*54.)*.58+exp(-d2*11.)*.22)*strength;
        }
        // Soft body ambient occlusion pool under both warriors.
        for(int a=0;a<2;a++){
          vec2 da=p-actors[a].xz;
          contact+=exp(-dot(da,da)*1.55)*.14;
        }
        shaded*=max(.22,1.-contact);

        // Restrained forward-scatter dirt grazing glint (never flat plastic orange).
        vec3 viewDir=normalize(wp-cameraPosition);
        float fwdGlint=pow(max(dot(viewDir,lightDir),0.),5.);
        shaded+=vec3(.19,.095,.034)*fwdGlint*s*(.6+.4*patches);

        // Localized 3D impact point light on the Kurukshetra dirt directly under weapon clash!
        shaded+=evalImpactLight(wp,vec3(0.,1.,0.),-viewDir,earth,vec3(.04),0.,.88);

        // Atmospheric depth into directional Kurukshetra haze (cool dusty mauve vs warm sun side).
        float dist=distance(cameraPosition,wp);
        float farFog=smoothstep(6.5,27.,dist+patches*.6);
        vec3 fogCol=kurukshetraHaze(viewDir)*(1.06+.14*fb(p*.16-vec2(time*.08,0.)));
        gl_FragColor=vec4(mix(shaded,fogCol,farFog),1.);
      }`,
    ),
  )
  ground.rotation.x = -PI * 0.5
  scene.add(ground)

  // 3. Background army & staggered pennants shader:
  // linear color, per-instance tinting, crisp dark front-rank silhouettes, cooler dusty distant ranks.
  if (formation) U.formation = { value: formation.motion }
  const bgMat = shader(
    `attribute vec4 surface;
    varying vec3 wp,n,shadeCol;
    varying float vKind;
    uniform float time;
    uniform vec3 formation;
    void main(){
      vec3 v=position;
      vKind=surface.a;
      ${formation ? `
      // Rear files turn and present their shields to the newly breached lane.
      if(instanceMatrix[3].z>19. && instanceMatrix[3].z<30. && cameraPosition.z>14. && abs(instanceMatrix[3].x)<12.){
        float a=smoothstep(14.,23.,cameraPosition.z)*3.14159;
        v.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xz;
      }` : ''}
      if(surface.a>8.){
        float phase=instanceMatrix[3].x*.67+instanceMatrix[3].z*.43;
        float speed=3.4+.9*fract(sin(phase)*43.17);
        v.z+=.26*v.x*sin(5.8*v.x-time*speed+phase);
        v.y+=.10*v.x*sin(3.9*v.x-time*(speed*1.12)+phase);
      }
      wp=(instanceMatrix*vec4(v,1.)).xyz;
      ${formation ? `
      vec3 base=instanceMatrix[3].xyz;
      if(length(base.xz)>13.2){
        float opening=base.z>32.?0.:(base.z>0.?formation.x:formation.y);
        float move=opening*(1.-smoothstep(0.,10.,abs(base.x)));
        wp.x+=sign(base.x)*move*3.75;
        wp.y+=abs(sin(4.*move*3.14))*.088;
        float salute=formation.z*(.7+.3*sin(base.x*6.));
        wp.y+=salute*.2*smoothstep(.5,2.1,v.y);
        wp.xz-=normalize(base.xz)*(.065+.13*salute)*sin(time*3.+base.x)*smoothstep(.65,1.7,v.y);
      }` : ''}
      n=mat3(instanceMatrix)*normal;
      ${formation ? `
      if(base.z>19. && base.z<30. && abs(base.x)<12.){
        float a=smoothstep(14.,23.,cameraPosition.z)*3.14159;
        n.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*n.xz;
      }` : ''}
      shadeCol=surface.rgb;
      #ifdef USE_INSTANCING_COLOR
        shadeCol*=instanceColor;
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    noise +
      `varying vec3 wp,n,shadeCol;
    varying float vKind;
    uniform float time;
    void main(){
      vec3 N=normalize(n);
      vec3 V=normalize(cameraPosition-wp);
      vec3 viewDir=-V;
      vec3 albedo=toLinear(shadeCol);

      float ndl=dot(N,lightDir);
      float lit=smoothstep(-.05,.42,ndl);
      vec3 shCol=vec3(.18,.14,.28);
      vec3 sunCol=vec3(1.06,.72,.42);
      vec3 color=albedo*mix(shCol,sunCol,lit);

      // Subtle bronze helmet / steel spearhead glint on closer ranks.
      if(abs(vKind-1.)<.15||abs(vKind-5.)<.15){
        vec3 H=normalize(lightDir+V);
        float sp=pow(max(dot(N,H),0.),24.)*.52;
        color+=sp*(abs(vKind-5.)<.15?vec3(.78,.86,1.05):vec3(1.10,.68,.26));
      }

      // Sunset rim along front-rank silhouettes so warriors separate cleanly from distant haze.
      float rim=pow(1.-max(dot(N,V),0.),2.5)*smoothstep(-.1,.55,ndl);
      color+=vec3(.98,.46,.15)*rim*.38;

      // Two-tone atmospheric depth: front ranks stay bold dark silhouettes; distant ranks dissolve into cool lavender.
      float dist=distance(wp,cameraPosition);
      float radial=length(wp.xz);
      float depthFactor=smoothstep(14.0,27.0,radial);
      float hazeAmt=clamp(smoothstep(7.5,29.,dist)*.54+depthFactor*.38,0.,.88);

      vec3 hazeCol=kurukshetraHaze(viewDir);
      vec3 farCool=mix(vec3(.20,.16,.27),hazeCol,.56);
      color=mix(color,farCool,hazeAmt);

      // Sunlit rising battlefield dust dissolving the army's lower legs organically (matches art/ring/kurukshetra.png).
      float wisp=0.74+0.26*fb(wp.xz*.24-vec2(time*.16,time*.04));
      float lowDust=exp(-max(wp.y-.32,0.)*1.32)*smoothstep(9.,15.5,radial)*wisp;
      vec3 lowDustCol=mix(vec3(.36,.20,.16),vec3(.70,.33,.13),pow(max(dot(viewDir,lightDir),0.),1.55));
      color=mix(color,lowDustCol,clamp(lowDust*.92,0.,.94));

      // Subtle directional sun scatter.
      float sunScatter=pow(max(dot(viewDir,lightDir),0.),3.5)*.28;
      color+=vec3(.95,.52,.22)*sunScatter*smoothstep(6.,18.,dist);

      gl_FragColor=vec4(color,1.);
    }`,
    { side: T.DoubleSide },
  )

  const matrix = new T.Object3D()
  const instColor = new T.Color()
  function batch(geom, items, colors = null) {
    const mesh = new T.InstancedMesh(geom, bgMat, items.length)
    items.forEach(([x, y, z, angle, w, h = w, d = w, rx = 0, rz = 0], i) => {
      matrix.position.set(x, y, z)
      matrix.scale.set(w, h, d)
      matrix.rotation.set(rx, angle, rz, 'YXZ')
      matrix.updateMatrix()
      mesh.setMatrixAt(i, matrix.matrix)
      if (colors) {
        instColor.setRGB(colors[i][0], colors[i][1], colors[i][2])
        mesh.setColorAt(i, instColor)
      }
    })
    if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    scene.add(mesh)
    return mesh
  }

  const makeSoldier = variant => soldierGeometry(variant, formation, bgMat)

  // Two distinct pennant shapes: tall notched swallowtail standard & slender streaming war-pennant.
  function makePennant(slender) {
    const b = sculpt(),
      o = b.bone('flag')
    const poleH = slender ? 3.15 : 3.85
    b.band(o, ink, poleH * 0.5, 0.025, 0.025, poleH)
    b.lathe(
      o,
      brass,
      [
        [poleH - 0.03, 0.008],
        [poleH + 0.08, 0.062],
        [poleH + 0.31, 0.001],
      ],
      6,
    )
    if (slender) {
      // Narrow triangular/tapered crimson streamer
      b.grid(o, paint(0xb52d22, 9), 22, 8, (u, v) => {
        const taper = 1 - u * 0.72
        const y0 = poleH - 0.58 + 0.52 * ((v - 0.5) * taper + 0.5)
        return [u * 2.15, y0 + 0.14 * u, 0, 0.78 + 0.18 * sin(u * 10) + 0.22 * (v < 0.12 || v > 0.88 ? 1 : 0)]
      })
    } else {
      // Classic Mahabharata forked swallowtail standard
      b.grid(o, paint(0xa42323, 9), 26, 10, (u, v) => [
        u * 1.88 - 0.34 * sin(PI * v) * u ** 2.6,
        poleH - 0.88 + 0.78 * v + 0.16 * u - 0.24 * Math.abs(0.5 - v) * u ** 3.5,
        0,
        0.72 + 0.22 * sin(u * 13) + 0.32 * (v < 0.1 || v > 0.9 ? 1 : 0),
      ])
    }
    return b.finish(bgMat).geometry
  }

  const frontSpear = [],
    frontSpearCol = []
  const frontBraced = [],
    frontBracedCol = []
  const frontVet = [],
    frontVetCol = []
  const farSoldiers = [],
    farSoldiersCol = []
  const tallFlags = [],
    tallFlagsCol = []
  const streamFlags = [],
    streamFlagsCol = []

  // Front rank (layer 0): cohesive overlapping shield-wall squads with distinct archetypes & horizon gaps.
  const frontN = 132
  for (let i = 0; i < frontN; i++) {
    // Organic squad openings (~every 16 soldiers) so distant elephants & sunlit sky peek through!
    if ((i % 16 === 6 || i % 16 === 7) && rand() < 0.78) continue
    const jitter = (rand() - 0.5) * 0.38
    const a = (tau * (i + jitter)) / frontN
    const r = 15.0 + rand() * 1.4 + Math.sin(a * 5) * 0.42
    const yaw = a + PI + (rand() - 0.5) * 0.52
    const w = 0.88 + 0.24 * rand()
    const h = 0.88 + 0.24 * rand()
    const roll = (rand() - 0.5) * 0.08
    const shadeVar = 0.82 + rand() * 0.34
    const col = [shadeVar * (0.94 + rand() * 0.12), shadeVar * (0.92 + rand() * 0.1), shadeVar * (0.95 + rand() * 0.12)]
    const pick = rand()
    if (pick < 0.22) {
      frontVet.push([...polar(a, r - 0.35, r - 0.35, 0), yaw, w * 1.05, h * 1.08, w, 0, roll])
      frontVetCol.push(col)
    } else if (pick < 0.58) {
      frontBraced.push([...polar(a, r + 0.15, r + 0.15, 0), yaw, w, h, w, (rand() - 0.5) * 0.08, roll])
      frontBracedCol.push(col)
    } else {
      frontSpear.push([...polar(a, r, r, 0), yaw, w, h, w, 0, roll])
      frontSpearCol.push(col)
    }
  }

  // Distant ranks (layers 1 & 2): pushed farther back into cooler dusty depth!
  for (let layer = 1; layer <= 2; layer++) {
    const n = 98 + layer * 18
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + (rand() - 0.5) * 0.48)) / n
      const r = 18.8 + layer * 2.95 + rand() * 1.65
      const s = 0.86 + 0.28 * rand()
      farSoldiers.push([...polar(a, r, r, 0), a + PI + (rand() - 0.5) * 0.4, s, s * (0.92 + rand() * 0.16), s])
      const v = 0.78 + rand() * 0.3
      farSoldiersCol.push([v, v * 0.96, v * 1.04])
    }
  }

  // Irregularly clustered, staggered pennants across varied heights & depths.
  const clusterCount = 19
  for (let c = 0; c < clusterCount; c++) {
    const baseA = (tau * (c + (rand() - 0.5) * 0.6)) / clusterCount
    const inCluster = rand() < 0.45 ? 2 : 1
    for (let k = 0; k < inCluster; k++) {
      const a = baseA + (k === 0 ? 0 : (rand() - 0.5) * 0.11)
      const isDeep = k > 0 || rand() < 0.42
      const r = isDeep ? 19.6 + rand() * 5.2 : 14.9 + rand() * 2.1
      const scaleW = 0.68 + rand() * 0.55
      const scaleH = 0.74 + rand() * 0.58
      const tilt = (rand() - 0.5) * 0.18
      const windDir = 0.85 + (rand() - 0.5) * 0.75
      // Subtle crimson to burnt-vermilion variation
      const fCol = [0.85 + rand() * 0.28, 0.72 + rand() * 0.36, 0.68 + rand() * 0.25]
      if (rand() < 0.52) {
        tallFlags.push([...polar(a, r, r, 0), windDir, scaleW, scaleH, 1, 0, tilt])
        tallFlagsCol.push(fCol)
      } else {
        streamFlags.push([...polar(a, r, r, 0), windDir, scaleW * 1.05, scaleH * 0.95, 1, 0, tilt])
        streamFlagsCol.push(fCol)
      }
    }
  }

  batch(makeSoldier('spear'), frontSpear, frontSpearCol)
  batch(makeSoldier('braced'), frontBraced, frontBracedCol)
  batch(makeSoldier('veteran'), frontVet, frontVetCol)
  if (formation) {
    // A second distant line hints at the next ring beyond the open field.
    for (let i=0;i<56;i++){
      const x=(i-27.5)*.8
      farSoldiers.push([x,0,39-.013*x*x,PI+.023*x,1.04,1.1,1.04])
      farSoldiersCol.push([1,1,1])
    }
  }
  batch(makeSoldier('far'), farSoldiers, farSoldiersCol)
  batch(makePennant(false), tallFlags, tallFlagsCol)
  batch(makePennant(true), streamFlags, streamFlagsCol)
  if (formation) {
    const { elephantGeometry } = formation
    batch(elephantGeometry, [
      [-6.8, 0, 16.5, PI - .38, 1], [6.8, 0, 16.5, PI + .38, 1],
      [-5.5, 0, -16, .32, 1], [5.5, 0, -16, -.32, 1],
      [17, 0, 1, -1.7, .96], [-17, 0, 2, 1.7, 1.03],
      [-6.2,0,40,PI-.32,1.1],[6.2,0,40,PI+.32,1.1],
    ])
  }

  // 4. Ground pebbles & abandoned arrows.
  const stone = new T.DodecahedronGeometry(1, 0)
  const stoneCols = []
  for (let i = 0; i < stone.attributes.position.count; i++) stoneCols.push(0.58, 0.34, 0.24, 0)
  stone.setAttribute('surface', new T.Float32BufferAttribute(stoneCols, 4))
  const rocks = [],
    rockCols = []
  for (let i = 0; i < 1200; i++) {
    const a = rand() * tau,
      r = 0.6 + rand() * 11.2,
      w = 0.008 + rand() ** 3 * (r < 3 ? 0.032 : 0.135)
    rocks.push([...polar(a, r, r, -0.06 * w), a * 4, w, 0.36 * w, 0.66 * w])
    const rv = 0.76 + rand() * 0.42
    rockCols.push([rv, rv * 0.94, rv * 0.9])
  }
  batch(stone, rocks, rockCols)

  const g = sculpt(),
    b = g.bone('shafts')
  g.lathe(
    b,
    leather,
    [
      [0, 0.008],
      [0.84, 0.008],
    ],
    6,
  )
  g.grid(b, linen, 1, 1, (u, v) => [(u - 0.5) * 0.045, 0.693 + v * 0.14 + 0.03 * u, 0])
  const arrows = []
  for (let i = 0; i < 54; i++) {
    const a = rand() * tau,
      r = 5.9 + rand() * 6.8
    arrows.push([...polar(a, r, r, -0.083), a * 3, 0.93, 0.66 + 0.52 * rand(), 1, rand() * 0.88])
  }
  batch(g.finish(bgMat).geometry, arrows)

  // 5. Subtle wind-driven low ground dust wisps (painterly soft fBM billboards hugging the floor).
  const wispCount = 34
  const wispGeo = new T.PlaneGeometry(1, 1)
  const wispData = new Float32Array(wispCount * 4) // x0, z0, scale, seed
  for (let i = 0; i < wispCount; i++) {
    const a = rand() * tau
    const r = 2.6 + rand() * 11.5
    wispData[i * 4] = Math.cos(a) * r
    wispData[i * 4 + 1] = Math.sin(a) * r
    wispData[i * 4 + 2] = 1.6 + rand() * 2.6
    wispData[i * 4 + 3] = rand() * 10
  }
  wispGeo.setAttribute('aWisp', new T.InstancedBufferAttribute(wispData, 4))
  const wispMesh = new T.InstancedMesh(
    wispGeo,
    shader(
      `attribute vec4 aWisp;
      uniform float time;
      varying vec2 vUv;
      varying float vSeed,vFade;
      varying vec3 vWp;
      void main(){
        vUv=uv;
        vSeed=aWisp.w;
        // Continuous slow wind drift across battlefield (+X, slightly -Z).
        vec3 center=vec3(aWisp.x,0.16+0.14*fract(aWisp.w),aWisp.y);
        center.x=mod(center.x+time*.85+14.,28.)-14.;
        center.z=mod(center.z-time*.22+14.,28.)-14.;
        vec3 camRight=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 camUp=vec3(0.,1.,0.);
        float sx=aWisp.z*1.75;
        float sy=aWisp.z*.34;
        vec3 wp=center+camRight*position.x*sx+camUp*(position.y+.32)*sy;
        vWp=wp;
        float camDist=distance(cameraPosition,center);
        // Keep close-up frames & direct camera lens unobstructed.
        vFade=smoothstep(2.2,5.0,camDist)*(1.-smoothstep(14.,21.,length(center.xz)));
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      noise +
        `varying vec2 vUv;
      varying float vSeed,vFade;
      varying vec3 vWp;
      uniform float time;
      void main(){
        vec2 p=vUv*2.-1.;
        float r2=dot(p*vec2(1.,1.35),p*vec2(1.,1.35));
        if(r2>1.)discard;
        float n1=fb(vUv*vec2(3.6,2.2)+vec2(vSeed-time*.18,vSeed*.7));
        float n2=fb(vUv*vec2(7.5,4.5)+vec2(vSeed*2.-time*.34,n1*1.4));
        float shape=(1.-r2)*(1.-r2)*smoothstep(.22,.78,n1*.65+n2*.45);
        float alpha=shape*vFade*.145;
        if(alpha<.004)discard;
        vec3 viewDir=normalize(vWp-cameraPosition);
        float sunF=pow(max(dot(viewDir,lightDir),0.),2.2);
        vec3 baseCol=mix(vec3(.34,.22,.19),vec3(.82,.44,.19),sunF*.75+vUv.y*.35);
        gl_FragColor=vec4(baseCol,alpha);
      }`,
      { transparent: true, depthWrite: false, side: T.DoubleSide },
    ),
    wispCount,
  )
  wispMesh.frustumCulled = false
  wispMesh.renderOrder = 2
  scene.add(wispMesh)

  // 6. World-space Footfall & Dodge/Recovery Dust Puffs (pooled InstancedMesh, zero allocations).
  const puffMax = 64
  const puffGeo = new T.PlaneGeometry(1, 1)
  const puffPos = new Float32Array(puffMax * 4) // x, y, z, ageNorm (0..1, <0 = dead)
  const puffMeta = new Float32Array(puffMax * 4) // size, seed, opacity, rot
  for (let i = 0; i < puffMax; i++) puffPos[i * 4 + 3] = -1
  const puffPosAttr = new T.InstancedBufferAttribute(puffPos, 4)
  const puffMetaAttr = new T.InstancedBufferAttribute(puffMeta, 4)
  puffGeo.setAttribute('aPuffPos', puffPosAttr)
  puffGeo.setAttribute('aPuffMeta', puffMetaAttr)

  const puffMesh = new T.InstancedMesh(
    puffGeo,
    shader(
      `attribute vec4 aPuffPos;
      attribute vec4 aPuffMeta;
      varying vec2 vUv;
      varying float vAge,vSeed,vAlpha;
      varying vec3 vWp;
      void main(){
        vAge=aPuffPos.w;
        vSeed=aPuffMeta.y;
        vAlpha=aPuffMeta.z;
        vUv=uv;
        if(vAge<0.||vAge>=1.){
          gl_Position=vec4(0.,0.,2.,1.);
          return;
        }
        float c=cos(aPuffMeta.w),s=sin(aPuffMeta.w);
        vec2 rotPos=vec2(position.x*c-position.y*s,position.x*s+position.y*c);
        vec3 camRight=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 camUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        float sz=aPuffMeta.x;
        vec3 wp=aPuffPos.xyz+camRight*rotPos.x*sz+camUp*rotPos.y*sz*.78;
        vWp=wp;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      noise +
        `varying vec2 vUv;
      varying float vAge,vSeed,vAlpha;
      varying vec3 vWp;
      void main(){
        if(vAge<0.||vAge>=1.)discard;
        vec2 p=vUv*2.-1.;
        float r=length(p);
        if(r>1.)discard;
        float n1=fb(vUv*3.4+vec2(vSeed,vAge*.9));
        float n2=fb(vUv*7.2+vec2(n1*1.6,vSeed*1.3-vAge*.7));
        float radial=smoothstep(1.,.18,r+(n1-.5)*.38);
        float cloud=radial*smoothstep(.16,.76,n1*.6+n2*.45);
        float env=smoothstep(0.,.14,vAge)*pow(1.-vAge,1.55);
        float alpha=cloud*env*vAlpha;
        if(alpha<.005)discard;
        vec3 viewDir=normalize(vWp-cameraPosition);
        float sunSide=smoothstep(-.2,.85,vUv.y*.72+dot(viewDir,lightDir)*.45);
        vec3 col=mix(vec3(.24,.14,.14),vec3(.96,.52,.22),sunSide);
        col+=evalImpactLight(vWp,vec3(0.,1.,0.),-viewDir,col,vec3(.04),0.,.9)*.55;
        gl_FragColor=vec4(col,alpha);
      }`,
      { transparent: true, depthWrite: false, side: T.DoubleSide },
    ),
    puffMax,
  )
  puffMesh.frustumCulled = false
  puffMesh.renderOrder = 3
  scene.add(puffMesh)

  // Pool state in flat typed arrays (zero per-frame allocations).
  const pX = new Float32Array(puffMax),
    pY = new Float32Array(puffMax),
    pZ = new Float32Array(puffMax)
  const pVx = new Float32Array(puffMax),
    pVy = new Float32Array(puffMax),
    pVz = new Float32Array(puffMax)
  const pAge = new Float32Array(puffMax),
    pLife = new Float32Array(puffMax)
  const pSize0 = new Float32Array(puffMax),
    pSize1 = new Float32Array(puffMax)
  const pOp = new Float32Array(puffMax),
    pRot = new Float32Array(puffMax),
    pSeed = new Float32Array(puffMax)
  pAge.fill(-1)
  let puffCursor = 0
  let pRand = random(404)

  function spawnPuff(x, z, vx, vz, strength = 1) {
    const i = puffCursor
    puffCursor = (puffCursor + 1) % puffMax
    pX[i] = x + (pRand() - 0.5) * 0.14
    pY[i] = 0.045 + pRand() * 0.045
    pZ[i] = z + (pRand() - 0.5) * 0.14
    pVx[i] = vx + (pRand() - 0.5) * 0.55
    pVy[i] = 0.22 + pRand() * 0.34 * strength
    pVz[i] = vz + (pRand() - 0.5) * 0.55
    pAge[i] = 0
    pLife[i] = 0.44 + pRand() * 0.28
    pSize0[i] = (0.16 + pRand() * 0.08) * strength
    pSize1[i] = (0.50 + pRand() * 0.24) * strength
    pOp[i] = Math.min(0.54, (0.30 + pRand() * 0.16) * strength)
    pRot[i] = pRand() * tau
    pSeed[i] = pRand() * 20
  }

  function resetPuffs() {
    pAge.fill(-1)
    for (let i = 0; i < puffMax; i++) puffPos[i * 4 + 3] = -1
    puffPosAttr.needsUpdate = true
    pRand = random(404)
  }

  // 7. Floating sunlit battlefield air motes (subtle linear HDR).
  const mote = new T.BufferGeometry(),
    points = []
  for (let i = 0; i < 650; i++) points.push(rand() * 16 - 8, rand() ** 2 * 3.1, rand() * 16 - 8)
  mote.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const motes = new T.Points(
    mote,
    shader(
      `uniform float time;varying float brightness;
      void main(){
        vec3 p=position;
        p.x=mod(p.x+time*.58,16.)-8.;
        p.y+=sin(p.x+p.z+time)*.15;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp(11./gl_Position.w,1.,4.2);
        brightness=.20+.18*sin(time*3.8+position.x*98.);
      }`,
      `varying float brightness;
      void main(){
        float a=brightness*(1.-smoothstep(.08,.5,length(gl_PointCoord-.5)));
        gl_FragColor=vec4(vec3(1.15,.62,.24)*a,a);
      }`,
      { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
    ),
  )
  scene.add(motes)

  // Foot tracking state for grounded dust puffs.
  const prevFeet = Array.from({ length: 4 }, () => new V())
  const prevActors = [new V(), new V()]
  const footCooldown = new Float32Array(4)
  let prevTime = -1

  return (t, hero, captain, impactBurst = 0) => {
    U.time.value = t
    U.actors.value[0].copy(hero.root.position)
    U.actors.value[1].copy(captain.root.position)
    hero.legs[0].end.getWorldPosition(U.feet.value[0])
    hero.legs[1].end.getWorldPosition(U.feet.value[1])
    captain.legs[0].end.getWorldPosition(U.feet.value[2])
    captain.legs[1].end.getWorldPosition(U.feet.value[3])

    const jumped = prevTime < 0 || t < prevTime || t - prevTime > 0.25
    if (jumped) {
      resetPuffs()
      for (let i = 0; i < 4; i++) prevFeet[i].copy(U.feet.value[i])
      prevActors[0].copy(hero.root.position)
      prevActors[1].copy(captain.root.position)
      footCooldown.fill(0)
      prevTime = t
      return
    }

    const dt = Math.max(0.0001, t - prevTime)
    prevTime = t

    // Emit short world-anchored dust puffs at planted feet during dodge, recovery, lunge & recoil!
    for (let i = 0; i < 4; i++) {
      footCooldown[i] = Math.max(0, footCooldown[i] - dt)
      const f = U.feet.value[i]
      const pf = prevFeet[i]
      const restY = i < 2 ? 0.105 : 0.115
      const vx = (f.x - pf.x) / dt
      const vz = (f.z - pf.z) / dt
      const speed = Math.hypot(vx, vz)
      const aIdx = i < 2 ? 0 : 1
      const avx = (U.actors.value[aIdx].x - prevActors[aIdx].x) / dt
      const avz = (U.actors.value[aIdx].z - prevActors[aIdx].z) / dt
      const bodySpeed = Math.hypot(avx, avz)

      const wasAir = pf.y > restY + 0.042
      const nowGrounded = f.y <= restY + 0.042
      const plantedSlide = f.y <= restY + 0.055 && (speed > 0.72 || bodySpeed > 1.05)

      if (footCooldown[i] <= 0 && (wasAir && nowGrounded && bodySpeed > 0.35 || plantedSlide)) {
        const strength = Math.min(1.35, 0.75 + Math.max(speed, bodySpeed) * 0.22)
        const nPuffs = wasAir && nowGrounded ? 3 : 2
        for (let k = 0; k < nPuffs; k++) {
          spawnPuff(f.x, f.z, -vx * 0.24 - avx * 0.18 + 0.48, -vz * 0.24 - avz * 0.18 - 0.12, strength)
        }
        footCooldown[i] = wasAir && nowGrounded ? 0.12 : 0.095
      }
      pf.copy(f)
    }

    // Impact recoil dust kick under Captain's planted boots on parry/counter!
    if (impactBurst > 0) {
      for (let i = 2; i < 4; i++) {
        const f = U.feet.value[i]
        if (f.y < 0.18) {
          for (let k = 0; k < 3; k++) spawnPuff(f.x, f.z, 0.45, 0.35 * impactBurst, 1.05)
        }
      }
    }

    prevActors[0].copy(hero.root.position)
    prevActors[1].copy(captain.root.position)

    // Integrate active world-space puffs with soft drag, subtle wind drift & fast clean dissipation.
    const damp = Math.exp(-3.4 * dt)
    for (let i = 0; i < puffMax; i++) {
      if (pAge[i] < 0) continue
      pAge[i] += dt
      const u = pAge[i] / pLife[i]
      if (u >= 1) {
        pAge[i] = -1
        puffPos[i * 4 + 3] = -1
        continue
      }
      pVx[i] = pVx[i] * damp + 0.36 * dt
      pVy[i] = pVy[i] * damp - 0.14 * dt
      pVz[i] = pVz[i] * damp - 0.08 * dt
      pX[i] += pVx[i] * dt
      pY[i] = Math.max(0.035, pY[i] + pVy[i] * dt)
      pZ[i] += pVz[i] * dt
      const sz = pSize0[i] + (pSize1[i] - pSize0[i]) * Math.sqrt(u)
      puffPos[i * 4] = pX[i]
      puffPos[i * 4 + 1] = pY[i]
      puffPos[i * 4 + 2] = pZ[i]
      puffPos[i * 4 + 3] = u
      puffMeta[i * 4] = sz
      puffMeta[i * 4 + 1] = pSeed[i]
      puffMeta[i * 4 + 2] = pOp[i]
      puffMeta[i * 4 + 3] = pRot[i] + u * 0.7
    }
    puffPosAttr.needsUpdate = true
    puffMetaAttr.needsUpdate = true
  }
}

// Distinct soldier archetypes for closest ranks + lean distant rank silhouette.
export function soldierGeometry(variant, formation = true, bgMat = null) {
  const b = sculpt(),
    o = b.bone('formation')
  const segs = variant === 'far' ? 5 : 8
  // Body / tunic silhouette
  const bodyCol = variant === 'veteran' ? paint(0x3a1c2a) : variant === 'braced' ? paint(0x2a213d) : ink
  b.lathe(
    o,
    bodyCol,
    [
      [formation ? .64 : .04, formation ? .265 : .17],
      [0.72, 0.21],
      [1.04, 0.155],
      [1.34, variant === 'veteran' ? 0.275 : 0.235],
      [1.46, 0.15],
      [1.49, 0.002],
    ],
    segs,
  )
  if (formation) {
    // The open lane brings every rank close enough to see individual greaves.
    for (const sign of [-1,1]) {
      const x=sign*.13
      b.lathe(o,leather,[[0,.075,.1,x],[.4,.09,.09,x],[.74,.105,.12,x*.7]],6)
      b.band(o,bronze,.38,.095,.1,.09,.01,x,0,6)
      b.ell(o,bronze,sign*.248,1.31,0,.118,.108,.165,sign*.3,7)
      b.lathe(o,bodyCol,[[.97,.058,.072,sign*.28,.19],[1.3,.083,.084,sign*.244,0]],6)
    }
    b.band(o,bronze,.93,.2,.205,.068,.012,0,0,8)
    b.band(o,brass,.66,.264,.264,.026,.003,0,0,8)
    b.ell(o,ink,0,1.54,.096,.111,.046,.048,0,6)
  }
  // Head + Helmet
  b.ell(o, leather, 0, 1.56, 0, 0.125, 0.14, 0.12, 0, segs)
  b.lathe(
    o,
    variant === 'veteran' ? brass : bronze,
    variant === 'veteran'
      ? [
          [1.56, 0.158],
          [1.69, 0.142],
          [1.82, 0.058],
          [1.92, 0.002],
        ]
      : [
          [1.56, 0.148],
          [1.68, 0.136],
          [1.77, 0.05],
          [1.83, 0.002],
        ],
    segs,
  )
  if (variant === 'veteran') {
    // Layered shoulders + flowing crimson crest for officer silhouette variety
    b.ell(o, bronze, -0.26, 1.37, 0, 0.14, 0.1, 0.14, 0.25, 7)
    b.ell(o, bronze, 0.26, 1.37, 0, 0.14, 0.1, 0.14, -0.25, 7)
    b.tube(
      o,
      paint(0x8e1f26),
      [
        [0, 1.88, 0],
        [0.04, 1.94, -0.14],
        [0.12, 1.84, -0.32],
        [0.18, 1.72, -0.45],
      ],
      0.048,
      5,
      7,
      (u) => 1 - u * 0.65,
    )
  }
  // Shield (varied placement & size so front line isn't identical repeated circles)
  const shY = variant === 'braced' ? 1.24 : variant === 'veteran' ? 1.08 : 1.12
  const shR = variant === 'veteran' ? 0.43 : variant === 'braced' ? 0.36 : 0.39
  const shX = variant === 'braced' ? 0.06 : 0.11
  b.ell(o, brass, shX, shY, 0.19, shR, shR, 0.06, 0, variant === 'far' ? 8 : 12)
  b.ell(o, variant === 'braced' ? indigo : ink, shX, shY, 0.21, shR * 0.94, shR * 0.94, 0.07, 0, variant === 'far' ? 8 : 12)
  b.ell(o, bronze, shX, shY, 0.265, shR * 0.21, shR * 0.21, 0.05, 0, 6)

  if(formation) {
    for(let i=0;i<8;i++){
      const a=tau*i/8
      b.ell(o,brass,shX+sin(a)*shR*.65,shY+cos(a)*shR*.65,.25,.019,.019,.024,0,5)
    }
  }
  // Spear (distinct tilt angles across variants!)
  if (variant === 'braced') {
    // Forward-angled ready spear
    b.lathe(
      o,
      leather,
      [
        [0.32, 0.016, 0.016, -0.24, -0.18],
        [2.05, 0.015, 0.015, -0.16, 0.56],
      ],
      5,
    )
    b.lathe(
      o,
      steel,
      [
        [2.04, 0.044, 0.028, -0.16, 0.56],
        [2.32, 0.001, 0.001, -0.15, 0.68],
      ],
      5,
    )
  } else if (variant === 'veteran') {
    // Tall ceremonial halberd/spear with crossbar
    b.lathe(
      o,
      leather,
      [
        [0, 0.017, 0.017, -0.26],
        [2.42, 0.016, 0.016, -0.34],
      ],
      5,
    )
    b.lathe(
      o,
      steel,
      [
        [2.41, 0.048, 0.028, -0.34],
        [2.72, 0.001, 0.001, -0.35],
      ],
      5,
    )
  } else {
    // Standard pike
    b.lathe(
      o,
      leather,
      [
        [0, 0.015, 0.015, -0.21],
        [2.16, 0.015, 0.015, -0.36],
      ],
      5,
    )
    b.lathe(
      o,
      steel,
      [
        [2.15, 0.042, 0.026, -0.36],
        [2.40, 0.001, 0.001, -0.38],
      ],
      5,
    )
  }
  return b.finish(bgMat).geometry
}

