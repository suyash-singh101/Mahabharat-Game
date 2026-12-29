import * as T from 'three'
import { buildAbhimanyuProceduralV2 } from '../abhimanyu-lab/procedural-v2.js'
import { attachInkOutline } from '../abhimanyu-lab/stylized-shader.js'
import { createBladeSmear, createUpgradedScarf } from '../abhimanyu-lab/combat-anim.js'
import { finish, noise } from '../duel3d/shading.js'

// The same four pigments and angled screen run through skin, earth and paper.
// Keep values in linear space until the shared HDR lens resolves the picture.
const pigments =
  noise +
  `
  const vec3 ink = vec3(.003,.008,.017);
  const vec3 blue = vec3(.011,.102,.121);
  const vec3 paper = vec3(1.38,1.00,.57);
  const vec3 red = vec3(1.26,.043,.013);
  uniform float time;
  uniform float plateFlash;
  float dots(float size) {
    vec2 p=gl_FragCoord.xy*mat2(.866,.5,-.5,.866)/5.;
    return 1.-smoothstep(size-.08,size+.08,length(fract(p)-.5));
  }
  float line(float x,float halfWidth) {
    return 1.-smoothstep(halfWidth,halfWidth+max(.0001,fwidth(x)),abs(x));
  }
`

// A single round vermilion disc. The cloud banks are cut through its silhouette,
// with the nearest ridge setting a black key line behind the spear tips.
const sky =
  pigments +
  `
  varying vec3 ray;
  uniform vec3 printSun;
  void main(){
    vec3 d=normalize(ray);
    vec2 h=normalize(d.xz);
    vec2 p=vec2(atan(h.x,h.y),d.y);
    float grain=hash(floor(gl_FragCoord.xy));
    float engraving=fb(p*vec2(13.,170.))*.21+fb(p*vec2(3.3,82.))*.65;
    float y=p.y+.015*engraving;
    vec3 color=mix(paper,vec3(.54,.55,.45),smoothstep(.06,.46,y));
    color=mix(color,blue,dots(.24)*.33*smoothstep(.08,.45,y));
    vec3 axis=normalize(printSun);
    vec3 tangent=normalize(vec3(axis.z,0.,-axis.x));
    float sun=distance(d,axis);
    float a=atan(dot(d,cross(axis,tangent)),dot(d,tangent));
    float point=abs(fract(a*3.81971863+.5)-.5);
    float brush=fb(vec2(p.x*5.-time*.05,p.y*67.));
    float circle=1.-smoothstep(.11,.112,sun+grain*.0004);
    color=mix(color,red*(1.+.25*brush),circle);
    float needle=(1.-smoothstep(.018,.020,abs(sun-.132)+.105*point))*step(.122,sun);
    color=mix(color,red,max(line(sun-.123,.00085),needle)*.85);
    color=mix(color,paper,smoothstep(.86,.9,engraving*.68+brush*.5)*.76);
    float ridge=fb(h*5.+.38)*.081+fb(h*14.)*.023+fb(h*46.)*.009;
    float peaks=1.-smoothstep(ridge,ridge+.003,y);
    color=mix(color,vec3(.23,.35,.33)*(.85+.13*engraving),peaks);
    float bluff=ridge*.37+.016*fb(h*21.);
    color=mix(color,vec3(.05,.16,.18),1.-smoothstep(bluff,bluff+.002,y));
    color*=.915+.12*grain+.04*engraving;
    gl_FragColor=vec4(mix(color,paper,plateFlash*.67),1.);
  }
`

const ground =
  pigments +
  `
  varying vec3 wp;
  uniform vec3 feet[4];
  uniform vec3 actors[2];
  void main(){
    vec2 p=wp.xz;
    vec2 r=mat2(.89,.455,-.455,.89)*p;
    float noiseA=fb(r*vec2(.58,1.2));
    float cuts=fb(r*vec2(2.,19.)+noiseA*2.);
    float fleck=fb(r*vec2(18.,56.)+cuts);
    float mass=noiseA*.49+cuts*.39+fleck*.12;
    float sep=dot(normalize(wp-cameraPosition),lightDir);
    vec3 col=mix(blue,vec3(.092,.227,.206),smoothstep(.41,.46,mass));
    col=mix(col,vec3(.205,.315,.255),smoothstep(.67,.71,mass));
    col=mix(col,ink,smoothstep(.66,.71,1.-mass)*.76);
    col=mix(col,ink,dots(.24)*.36*smoothstep(.28,.6,1.-mass));
    // Narrow ochre furrows worn into the fighting circle.
    float rad=length(p)+cuts*.046;
    float marks=line(rad-5.,.019)+line(rad-5.14,.012)+line(rad-8.8,.035);
    col=mix(col,paper,clamp(marks,0.,1.)*smoothstep(.24,.58,fleck)*.62);
    col+=vec3(.72,.32,.13)*smoothstep(.75,.88,mass)*smoothstep(.34,.89,sep);
    float light=shade(wp,.00045);
    float foot=0.;
    for(int i=0;i<4;i++){
      vec2 d=p-feet[i].xz;
      foot+=exp(-dot(d,d)*29.)*exp(-7.*max(0.,feet[i].y-.11));
    }
    for(int i=0;i<2;i++){
      vec2 d=p-actors[i].xz;
      foot+=.43*exp(-dot(d,d)*2.);
    }
    col=mix(ink,col,smoothstep(.25,.75,light)*(1.-min(foot,.95)));
    col+=evalImpactLight(wp,vec3(0.,1.,0.),normalize(cameraPosition-wp),col,vec3(.03),0.,.9);
    float mist=smoothstep(7.,23.,distance(wp,cameraPosition)+cuts*1.73);
    col=mix(col,vec3(.62,.57,.35),mist);
    gl_FragColor=vec4(mix(col,paper*.8,plateFlash*.56),1.);
  }
`

const ranks =
  pigments +
  `
  varying vec3 wp,n,shadeCol;
  varying float vKind;
  void main(){
    float radius=length(wp.xz);
    vec3 normal=normalize(n);
    float lit=dot(normal,lightDir);
    float flag=step(8.,vKind);
    vec3 color=mix(ink,blue*.45,smoothstep(.38,.46,lit));
    float orange=step(.26,shadeCol.r-shadeCol.g)*step(.09,wp.y);
    color=mix(color,red*(.42+.53*smoothstep(.0,.1,lit)),max(flag,orange*.74));
    float metal=1.-step(.1,abs(vKind-1.));
    color+=vec3(.65,.31,.07)*metal*smoothstep(.73,.81,lit);
    float dist=distance(wp,cameraPosition);
    float fog=smoothstep(12.,35.,dist);
    color=mix(color,vec3(.13,.23,.23),fog*.76);
    float dust=(fb(wp.xz*.56+time*.05)*.43+.35)*smoothstep(1.,11.,dist);
    color=mix(color,vec3(.50,.49,.32),
        (1.-smoothstep(.01,1.2,wp.y))*dust*smoothstep(10.,15.,radius));
    gl_FragColor=vec4(mix(color,paper,plateFlash*.43),1.);
  }
`

const figure =
  pigments +
  `
  uniform sampler2D face,guard,arms;
  uniform float heat;
  varying vec3 world,n,local;
  varying vec2 st;
  varying vec4 col;
  varying float vAo;
  void main(){
    vec3 N=normalize(n);
    vec3 V=normalize(cameraPosition-world);
    if(dot(N,V)<0.)N=-N;
    float k=col.a;
    float sh=shade(world,.001);
    float edge=dot(N,V);
    float d=dot(N,lightDir)*.75+.25*N.y;
    float light=smoothstep(-.035,.028,d)*(.45+.55*sh);
    float gleam=smoothstep(.58,.63,d)*sh;
    float mask=1.-smoothstep(.13,.22,edge);
    vec3 base=toLinear(col.rgb);
    vec3 rgb=mix(ink,base*.83,.42+.58*light);
    if(k>5.7&&k<7.4){
      vec3 portrait=k<6.5?texture2D(face,st).rgb:texture2D(guard,st).rgb;
      rgb=portrait*mix(vec3(.73,.52,.53),vec3(1.52,1.16,.92),light);
    }else if(k>7.5){
      vec3 metal=texture2D(arms,st).rgb;
      rgb=metal*(.74+.87*light);
      rgb+=paper*.35*smoothstep(.26,.4,metal.g);
    }else if(abs(k-1.)<.1){
      float reflectY=reflect(-V,N).y;
      float gold=clamp((col.r-.2)*1.45,0.,1.);
      float band=smoothstep(.13,.19,reflectY)-smoothstep(.38,.44,reflectY);
      rgb=mix(vec3(.16,.039,.012),vec3(1.53,.57,.068),.18+.82*light);
      rgb=mix(rgb,paper,clamp(.71*band+.54*gleam,0.,1.))*gold;
    }else if(abs(k-2.)<.1){
      rgb=mix(vec3(.255,.039,.022),vec3(.93,.29,.086),.10+.9*light)*col.r;
      rgb+=vec3(.39,.22,.064)*gleam;
    }else if(abs(k-3.)<.15){
      if(col.r>col.b*1.6){
        rgb=red*mix(.32,1.18,light)+vec3(.71,.21,.013)*gleam;
        if(col.r>.87)rgb+=vec3(.45,.09,.002);
      }else rgb=mix(ink,vec3(.018,.125,.193),light)+vec3(.025,.067,.095)*gleam;
    }else if(abs(k-4.)<.1){
      rgb=ink+vec3(.03,.034,.041)*gleam;
    }else if(abs(k-5.)<.1){
      float strip=st.y+.165*st.x;
      float glint=max(line(strip-.41,.026),line(strip-.86,.059));
      float bevel=1.-smoothstep(.21,.26,st.x);
      rgb=mix(vec3(.06,.24,.34),vec3(.82,1.04,1.13),smoothstep(-.25,-.17,reflect(-V,N).y));
      rgb=mix(rgb,paper*1.77,max(glint,bevel));
    }else if(abs(k-5.5)<.1){
      rgb=mix(ink,vec3(.05,.145,.16),light);
    }
    rgb=mix(rgb,ink,dots(.245)*.34*(1.-light));
    rgb=mix(rgb,ink,mask*.7);
    rgb=mix(rgb,paper,mask*smoothstep(.18,.4,d)*.89);
    rgb*=clamp(vAo,.57,1.);
    rgb+=evalImpactLight(world,N,V,rgb,vec3(.06),0.,.4);
    rgb=mix(rgb,red,heat*.4);
    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
  }
`

// Short, tapered streaks at the edges of the frame point to the actual impact.
// Center stays transparent so the next weapon cue is always visible.
function speedLines(scene, U) {
  const power = { value: 0 },
    focus = { value: new T.Vector2() },
    ratio = { value: 1 }
  const layer = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { power, focus, ratio },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      varying vec2 v;
      uniform vec2 focus;
      uniform float power,ratio;
      void main(){
        vec2 p=v-focus;
        p.x*=ratio;
        float a=atan(p.y,p.x);
        float blades=a*38.;
        float seed=fract(43.17*sin(floor(blades)*13.8));
        float r=length(v);
        float width=abs(fract(blades)-.5);
        float widthMask=1.-smoothstep(.008,.14,width/max(.01,r-.45));
        float stroke=widthMask*smoothstep(.45+.46*seed,1.1,r)*power;
        gl_FragColor=vec4(mix(vec3(.001,.002,.01),vec3(2.,1.21,.65),step(.63,seed)),stroke);
      }`,
    }),
  )
  layer.renderOrder = 50
  layer.frustumCulled = false
  scene.add(layer)
  const point = new T.Vector3()
  return (s, camera) => {
    const e = s.event
    const hitSoldier = s.contactAt > (e?.at ?? -10)
    const age = s.real - (hitSoldier ? s.contactAt : (e?.at ?? -10))
    const weight = hitSoldier ? 0.84 : e?.scale || 1
    power.value = age < 0.24 ? Math.min(1, weight * 0.8) * (1 - T.MathUtils.smoothstep(age, 0.016, 0.24)) : 0
    U.plateFlash.value = power.value * Math.max(0, 1 - age / 0.09)
    layer.visible = power.value > 0
    if (!layer.visible) return
    camera.updateMatrixWorld()
    point
      .lerpVectors(s.p, hitSoldier ? s.target.pos : s.q, 0.63)
      .setY(1.25)
      .project(camera)
    ratio.value = camera.aspect
    focus.value.set(point.x, point.y)
  }
}

function printFighter(f, U) {
  const m = finish(U)
  m.fragmentShader = figure
  m.uniforms.heat = f.mesh.material.uniforms.heat
  f.mesh.material.dispose()
  f.mesh.material = m
}

export async function createLook({ scene, U, C, motion, elephantGeometry, field }) {
  U.plateFlash = { value: 0 }
  const sun = new T.Vector3(),
    direction = new T.Vector3()
  U.printSun = { value: sun }
  U.lightDir.value.set(0.76, 0.45, 0.72).normalize()
  const H = buildAbhimanyuProceduralV2(U, { outlineThickness: 0.0045 })
  scene.add(H.root)
  attachInkOutline(C.mesh, { thickness: 0.0045 })
  printFighter(H, U)
  printFighter(C, U)
  const before = scene.children.length
  const stage = field(scene, U, { motion, elephantGeometry })
  const [dome, floor, army] = scene.children.slice(before)
  dome.material.fragmentShader = sky
  floor.material.fragmentShader = ground
  army.material.fragmentShader = ranks
  scene.add(new T.HemisphereLight(0xffdaa8, 0x48586b, 2.2))
  const silk = createUpgradedScarf(scene, U)
  const smear = createBladeSmear(scene)
  const accents = speedLines(scene, U)
  smear.mesh.material.fragmentShader = `
    varying vec2 vUv; uniform float uAlpha;
    void main(){
      float x=clamp(vUv.x,0.,1.);
      float y=clamp(vUv.y,0.,1.);
      float slice=step(.38+.48*x,y)*step(y,.99-x*.22);
      float pin=step(.95,y)*step(x,.50);
      float blade=max(slice,pin);
      vec3 color=mix(vec3(2.4,.06,.006),vec3(2.3,1.91,1.1),step(.78,y));
      gl_FragColor=vec4(color,blade*(1.-x)*uAlpha);
    }`
  const pose = H.pose
  H.pose = (t, p = {}) => {
    if (p.heroStand) {
      p = {
        ...p,
        hip: 0.85,
        hipYaw: 0.1,
        chestYaw: -0.23,
        grip: [-0.39, 0.88, 0.23],
        facing: [-0.45, -0.33, 0.81],
        cover: [0.38, 1.03, 0.27],
      }
    }
    pose(t, p)
  }
  function update(s, menu, camera) {
    // Frame the sun like a printed emblem in each shot. Swap the sky while
    // both positions are out of the frame during the opening and closing pans.
    const wide = T.MathUtils.smoothstep(camera.aspect, 0.48, 1.48)
    const portrait = menu || s.real < 1.38 || s.phase === 'clear'
    if (portrait && camera.getWorldDirection(direction).z < -0.39) sun.set(0.126, 0.116, -1)
    else sun.set(0.31 + 0.74 * wide, 0.11 + 0.028 * wide, 1)
    silk.update(s.time, H)
    smear.update(s.time, H.weapon, menu ? 0 : H.slashIntensity || 0)
    accents(s, camera)
  }
  return { H, stage, update }
}
