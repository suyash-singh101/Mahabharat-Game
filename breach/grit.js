import * as T from 'three'
import { createMicroDetailMaps } from '../gow-showcase/environment.js'
import { loadGoWAbhimanyu } from '../gow-showcase/hero-pbr.js'
import { noise } from '../duel3d/shading.js'
import { random, tau } from '../duel3d/mesh.js'

// One low amber key under a ceiling of rain clouds. All values stay in
// linear space through the shared HDR lens and impact pass.
const weather =
  noise +
  `
uniform float time;
float clouds(vec2 p) {
  return .51*fb(p)+.26*fb(p*2.11)+.13*fb(p*4.31)+.069*fb(p*8.21)+.035*fb(p*17.);
}
vec3 air(vec3 view) {
  float east=pow(max(dot(view,normalize(vec3(lightDir.x,.055,lightDir.z))),0.),5.);
  return mix(vec3(.091,.173,.222),vec3(.48,.194,.076),east*east*east);
}
`

const vault =
  weather +
  `
varying vec3 ray;
void main(){
  vec3 d=normalize(ray);
  vec3 sun=normalize(vec3(lightDir.x,.145,lightDir.z));
  vec2 p=d.xz*2.15/(.235+max(0.,d.y));
  p.x+=time*.029;
  float cloud=clouds(p*1.53+fb(p*1.4));
  float gap=smoothstep(.33,.6,cloud+.23*smoothstep(.06,.23,d.y));
  vec3 horizon=air(d);
  float h=length(d-sun);
  vec3 sky=mix(horizon*1.35,vec3(.016,.04,.075),smoothstep(.01,.43,d.y));
  sky=mix(sky*1.22,mix(vec3(.012,.031,.055),sky*.15,.52),gap);
  sky+=vec3(.55,.22,.061)*exp(-h*4.)*(1.-gap);
  sky+=vec3(3.3,1.05,.21)*exp(-h*13.)*(1.-gap*.8);
  sky+=vec3(7.,4.5,1.8)*(1.-smoothstep(.033,.036,h))*(1.-gap*.92);
  float ridge=clouds(vec2(d.x*7.,d.z*7.))*.116;
  float veil=smoothstep(ridge-.016,ridge+.003,d.y);
  sky=mix(horizon*(.39+cloud*.41),sky,veil);
  gl_FragColor=vec4(sky,1.);
}`

const mud =
  weather +
  `
varying vec3 wp;
uniform vec3 feet[4],actors[2];
uniform sampler2D clay,relief,mirror;
uniform mat4 reflected;
void main(){
  vec2 p=wp.xz;
  vec3 V=normalize(cameraPosition-wp);
  float r=length(p);
  vec2 broad=texture2D(relief,p*.187).rg*2.-1.;
  vec2 grain=texture2D(relief,p*1.13).rg*2.-1.;
  vec2 micro=texture2D(relief,p*3.46).rg*2.-1.;
  float pits=fb(p*1.45+grain*.054)*.34+fb(p*.6)*.5+fb(p*7.75)*.16;
  // Twin ruts in the clay catch the last light and collect standing water.
  float furrow=abs(abs(r+.042*fb(p*4.)-5.6)-.18);
  float track=1.-smoothstep(.017,.093,furrow);
  float wet=smoothstep(.525,.588,pits+track*.23+grain.x*.045);
  vec2 slope=broad*.39+grain*.43+micro*.25;
  vec2 n=mix(slope,slope*.034,wet);
  // Short, staggered concentric waves only in pools of standing water.
  vec2 cell=floor(p*2.65);
  float tick=time*1.37+hash(cell);
  vec2 center=vec2(hash(cell+floor(tick)),hash(cell.yx-floor(tick)-2.));
  vec2 offset=fract(p*2.65)-.5-(center-.5)*.39;
  float age=fract(tick);
  float radius=length(offset);
  float wave=radius-age*.29;
  float ripple=cos(wave*99.)*exp(-wave*wave*380.)*(1.-age)*wet;
  n+=.043*ripple*offset/max(.025,radius);
  vec3 N=normalize(vec3(n.x,1.,n.y));
  vec3 base=texture2D(clay,p*.14).rgb;
  base*=vec3(.83,1.17,1.32)*(.63+.76*fb(p*.35))*(1.+grain.x*.28+micro.y*.22);
  base*=1.-.37*track-.42*wet;
  float shadow=shade(wp,.00052);
  float diffuse=max(0.,dot(N,lightDir));
  vec3 rgb=base*(vec3(.12,.29,.48)+vec3(.92,.57,.27)*diffuse*shadow);
  vec3 R=reflect(-V,N);
  float fr=pow(1.-clamp(dot(V,N),0.,1.),4.);
  float glint=pow(max(0.,dot(lightDir,R)),42.+wet*126.);
  rgb+=vec3(1.45,.75,.32)*glint*shadow*(.55+wet*1.6);
  rgb+=vec3(.15,.236,.3)*fr*.24;
  vec4 uv=reflected*vec4(wp,1.);
  vec2 st=uv.xy/uv.w*.5+.5;
  st+=n*.41+.002*sin(p.yx*47.+time*1.5);
  vec4 obj=texture2D(mirror,clamp(st,0.,1.));
  vec3 env=mix(vec3(.083,.156,.229),air(R),.32);
  env=mix(env,obj.rgb*.49,obj.a);
  rgb=mix(rgb,env,wet*(.29+.58*fr));
  rgb+=vec3(.046,.077,.1)*max(ripple,0.);
  float contact=0.;
  for(int i=0;i<4;i++){
    vec2 d=feet[i].xz-p;
    contact+=exp(-dot(d,d)*33.)*exp(-max(0.,feet[i].y-.1)*7.)*.88;
  }
  for(int j=0;j<2;j++){
    vec2 d=actors[j].xz-p;
    contact+=exp(-dot(d,d)*2.75)*.5;
  }
  rgb*=max(.08,1.-contact);
  rgb+=evalImpactLight(wp,N,V,base,vec3(.19),0.,.43);
  float d=distance(cameraPosition,wp);
  float haze=smoothstep(7.,28.,d+2.*fb(p*.47-time*.08));
  rgb=mix(rgb,air(-V)*.68,haze);
  // Nearest brazier in the 24-position array, excluding the entry lanes.
  float stepAngle=6.283185/24.;
  float a=(floor(atan(p.x,p.y)/stepAngle)+.5)*stepAngle;
  if(abs(sin(a))>.25){
    vec2 offset=p-14.*vec2(sin(a),cos(a));
    float hot=exp(-dot(offset,offset)*.68);
    rgb+=vec3(.92,.215,.025)*hot*(.62+.22*grain.y+.11*sin(time*8.+a*17.));
    rgb*=.3+.7*smoothstep(.12,.45,length(offset));
  }
  gl_FragColor=vec4(rgb,1.);
}`

const ranks =
  weather +
  `
varying vec3 wp,n,shadeCol;
varying float vKind;
void main(){
  vec3 V=normalize(cameraPosition-wp);
  vec3 N=normalize(n);
  if(dot(N,V)<0.) N=-N;
  float d=distance(cameraPosition,wp);
  float r=length(wp.xz);
  float lit=max(dot(N,lightDir),0.);
  float stone=1.-smoothstep(0.,.33,wp.y);
  vec3 tint=mix(toLinear(shadeCol),vec3(.048,.039,.033),stone);
  vec3 col=tint*(vec3(.13,.21,.29)+vec3(1.16,.64,.32)*lit);
  float rim=pow(clamp(1.-dot(V,N),0.,1.),3.);
  col+=vec3(1.3,.62,.29)*rim*lit*.76;
  float metal=1.-smoothstep(.01,.18,abs(vKind-1.));
  col+=metal*pow(max(0.,dot(N,normalize(lightDir+V))),18.)*vec3(1.35,.74,.42);
  if(vKind>8.) col+=vec3(.14,.017,.009);
  float haze=smoothstep(5.,32.,d)*.69+smoothstep(14.,26.,r)*.18;
  float mist=clouds(wp.xz*.24+vec2(time*.09,wp.y*.46));
  float low=smoothstep(7.,14.,r)*exp(-max(0.,wp.y)*1.38)*mist;
  col=mix(col,air(-V),clamp(haze+low*.93,0.,.97));
  gl_FragColor=vec4(col,1.);
}`

// Use the same hammered metal and rain-slick steel maps as Abhimanyu
// on the Captain, with the dirt and scoring fixed in bone-local space.
const armour =
  noise +
  `
uniform sampler2D guard,arms,hammer;
uniform float heat;
varying vec3 world,n,local;
varying vec2 st;
varying vec4 col;
varying float vAo;
void main(){
  vec3 V=normalize(cameraPosition-world);
  vec3 N=normalize(n);
  if(dot(N,V)<0.)N=-N;
  float kind=col.a;
  vec3 base=toLinear(col.rgb);
  bool face=kind>5.75&&kind<7.5;
  bool gold=abs(kind-1.)<.1;
  bool iron=kind>=4.9&&kind<5.7;
  bool shield=kind>7.5;
  if(face)base*=texture2D(guard,st).rgb;
  if(shield)base*=texture2D(arms,st).rgb;
  float metal=gold||iron?1.:(shield?smoothstep(.045,.23,base.g):0.);
  vec2 p=vec2(local.x+.59*local.z,local.y-.71*local.z);
  float wear=fb(p*17.)*.46+fb(p*105.)*.54;
  float scrape=smoothstep(.64,.83,fb(p*vec2(35.,310.)+wear*1.2));
  vec3 normal=texture2D(hammer,p*3.2).xyz-.5;
  N=normalize(N+normal*(.052+.16*metal));
  base=mix(vec3(dot(base,vec3(.3,.57,.13))),base,.78);
  if(gold)base=mix(base,vec3(.24,.137,.066),.36);
  if(iron)base=mix(base,vec3(.16,.19,.21),.3);
  base*=.64+.6*wear;
  float occ=clamp(vAo,.3,1.);
  float ndl=dot(N,lightDir);
  float shadow=shade(world,.0008+.0009*(1.-abs(ndl)));
  float diffuse=max(0.,ndl)*shadow;
  vec3 sun=vec3(1.76,.99,.46);
  vec3 bounce=mix(vec3(.122,.067,.041),vec3(.31,.46,.59),N.y*.5+.5);
  vec3 rgb=base*(bounce+diffuse*sun+vec3(.11,.073,.051))*(1.-metal*.47);
  float f=pow(1.-clamp(dot(N,V),0.,1.),3.);
  vec3 R=reflect(-V,N);
  float band=exp(-abs(R.y-.05)*7.);
  vec3 env=mix(vec3(.042,.03,.028),vec3(.34,.51,.65),smoothstep(-.23,.38,R.y));
  env+=band*mix(vec3(.44,.55,.64),vec3(1.65,.72,.25),max(dot(R,lightDir),0.));
  float spec=pow(max(0.,dot(N,normalize(V+lightDir))),mix(76.,29.,wear))*shadow;
  vec3 refl=mix(vec3(.038),base,metal);
  rgb+=mix(refl,vec3(.78),f)*(env+spec*sun*3.8)*(.53+.37*wear);
  rgb+=metal*scrape*(.024+.084*diffuse)*vec3(.82,.75,.59);
  rgb+=vec3(1.98,.72,.18)*f*smoothstep(-.13,.48,ndl)*(.27+.73*shadow);
  rgb*=occ*(.55+.45*smoothstep(.0,.27,world.y));
  rgb+=evalImpactLight(world,N,V,base,refl,metal,.45)*(1.+heat*.31);
  gl_FragColor=vec4(rgb,1.);
}`

// Mirror only the two characters. Rendering into a small target costs no
// second crowd or sky pass and leaves the reflection naturally soft.
function puddles(scene, renderer, uniforms) {
  const water = new T.WebGLRenderTarget(400, 240)
  const cam = new T.PerspectiveCamera()
  const projection = new T.Matrix4()
  const clear = new T.Color()
  const gaze = new T.Vector3()
  uniforms.mirror = { value: water.texture }
  uniforms.reflected = { value: projection }
  cam.layers.set(1)
  return (camera) => {
    camera.updateMatrixWorld()
    camera.getWorldDirection(gaze)
    cam.position.copy(camera.position)
    cam.position.y *= -1
    gaze.y *= -1
    cam.lookAt(gaze.add(cam.position))
    cam.projectionMatrix.copy(camera.projectionMatrix)
    cam.updateMatrixWorld()
    projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const prev = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setRenderTarget(water)
    renderer.setClearColor(0, 0)
    renderer.render(scene, cam)
    renderer.setRenderTarget(prev)
    renderer.setClearColor(clear, alpha)
  }
}

// Fire sits outside the lane. The two open passages on the Z axis are
// kept clear, including when the front ranks part for the player.
function fire(scene, U) {
  const points = []
  for (let i = 0; i < 24; i++) {
    const a = (tau * (i + 0.5)) / 24
    if (Math.abs(Math.sin(a)) < 0.25) continue
    points.push(14 * Math.sin(a), 0.72, 14 * Math.cos(a))
  }
  const count = points.length / 3
  const iron = new T.MeshStandardMaterial({ color: 0x362421, roughness: 0.52, metalness: 0.65 })
  const bowl = new T.InstancedMesh(
    new T.LatheGeometry(
      [
        new T.Vector2(0.02, 0.56),
        new T.Vector2(0.21, 0.59),
        new T.Vector2(0.334, 0.69),
        new T.Vector2(0.354, 0.72),
        new T.Vector2(0.354, 0.767),
        new T.Vector2(0.005, 0.75),
      ],
      16,
    ),
    iron,
    count,
  )
  const legs = new T.InstancedMesh(new T.CylinderGeometry(0.023, 0.04, 0.96, 6), iron, count * 3)
  const object = new T.Object3D()
  for (let i = 0; i < count; i++) {
    const x = points[i * 3],
      z = points[i * 3 + 2]
    bowl.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z))
    for (let j = 0; j < 3; j++) {
      const angle = (tau * j) / 3
      object.rotation.set(-0.17, angle, 0, 'YXZ')
      object.position.set(x + 0.313 * Math.sin(angle), 0.46, z + 0.313 * Math.cos(angle))
      object.updateMatrix()
      legs.setMatrixAt(i * 3 + j, object.matrix)
    }
  }
  scene.add(bowl, legs)
  const flames = new T.PlaneGeometry(1, 1)
  flames.setAttribute('anchor', new T.InstancedBufferAttribute(new Float32Array(points), 3))
  const torches = new T.InstancedMesh(
    flames,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: U,
      vertexShader: `
      attribute vec3 anchor;
      varying vec2 xy;
      varying float seed;
      void main(){
        vec3 side=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
        vec3 p=anchor+side*position.x*4.8+vec3(0.,position.y*4.8+.33,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        seed=anchor.x*17.+anchor.z*6.;
        xy=position.xy*4.8+vec2(0.,.33);
      }`,
      fragmentShader:
        weather +
        `
      varying vec2 xy;
      varying float seed;
      void main(){
        vec2 uv=xy;
        float flame=clouds(uv*vec2(3.7,2.6)+vec2(seed,-time*4.4));
        uv.x-=(.25+.16*sin(seed+time*4.))*max(0.,uv.y);
        float core=1.-smoothstep(.054,.267,abs(uv.x)+uv.y*.25+(flame-.53)*.77);
        core*=smoothstep(-.085,.012,uv.y)*(1.-smoothstep(.52,1.21,uv.y));
        float halo=exp(-length(uv-vec2(0.,.23))*2.66);
        vec3 color=vec3(1.,.117,.005)*(halo*1.39+core*3.6);
        color+=vec3(3.7,1.51,.19)*core*core;
        gl_FragColor=vec4(color*(.79+.2*sin(seed+time*7.)),1.);
      }`,
    }),
    count,
  )
  torches.frustumCulled = false
  scene.add(torches)
}

function rain(scene, U) {
  const rand = random(933)
  const pos = []
  for (let i = 0; i < 3900; i++) {
    const p = [rand() * 19 - 9.5, rand() * 8, rand() * 19 - 9.5]
    pos.push(...p, ...p)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const rain = new T.LineSegments(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: U,
      vertexShader: `
      uniform float time;
      varying float brightness;
      void main(){
        vec3 p=position;
        float weight=fract(position.x*7.6+position.z*9.);
        float tip=mod(float(gl_VertexID),2.);
        p.y=mod(p.y-time*(7.5+weight*2.6),8.);
        p.x=p.x-.19*p.y;
        p.x=mod(p.x+9.5-cameraPosition.x,19.)+cameraPosition.x-9.5;
        p.z=mod(p.z+9.5-cameraPosition.z,19.)+cameraPosition.z-9.5;
        p+=tip*vec3(-.031,.17,0.);
        float d=length(p-cameraPosition);
        brightness=(1.-tip)*(.08+.32*weight)*smoothstep(1.55,3.3,d)*(1.-smoothstep(6.5,9.,d));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying float brightness;
      void main(){gl_FragColor=vec4(.46,.64,.79,brightness);}
    `,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)
}

export async function createLook({ scene, renderer, U, C, motion, elephantGeometry, field }) {
  const maps = createMicroDetailMaps()
  const H = await loadGoWAbhimanyu(scene, maps)
  // The exported blade, shield and quiver have normals but no texture
  // coordinates. Anchor the steel grain and hammered detail in local space.
  H.root.traverse((part) => {
    if (!part.isMesh || !part.material.normalMap || part.geometry.attributes.uv) return
    const { position } = part.geometry.attributes
    const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i)
      uv.setXY(i, position.getX(i) + z * 0.71, position.getY(i) - z * 0.39)
    }
    part.geometry.setAttribute('uv', uv)
    if (part.material.normalMap === maps.metalNormal) {
      part.material.color.multiply(new T.Color(0.79, 0.68, 0.59))
      part.material.roughness += 0.08
    }
  })
  U.lightDir.value.set(0.26, 0.38, 0.94).normalize()
  const begin = scene.children.length
  const stage = field(scene, U, { motion, elephantGeometry })
  const [sky, ground, army] = scene.children.slice(begin)
  sky.material.fragmentShader = vault
  ground.material.fragmentShader = mud
  army.material.fragmentShader = ranks
  U.clay = { value: maps.groundAlbedo }
  U.relief = { value: maps.groundNormal }
  const reflect = puddles(scene, renderer, U)
  C.mesh.material.fragmentShader = armour
  C.mesh.material.uniforms.hammer = { value: maps.metalNormal }
  // The same cloudbank lights the metal and the landscape.
  const environment = new T.Scene()
  environment.add(sky.clone())
  const probe = new T.PMREMGenerator(renderer)
  scene.environment = probe.fromScene(environment, 0.035, 0.05, 140).texture
  scene.environmentIntensity = 1.03
  probe.dispose()
  const sun = new T.DirectionalLight(0xffc387, 4.65)
  sun.position.copy(U.lightDir.value)
  const fill = new T.DirectionalLight(0xa3d9ff, 1.29)
  fill.position.set(-3.6, 2.9, -3.3)
  const firelight = new T.DirectionalLight(0xff8043, 1.52)
  firelight.position.set(4, 1.8, -2)
  scene.add(sun, fill, firelight, new T.HemisphereLight(0x91bee4, 0x764638, 1.23))
  fire(scene, U)
  rain(scene, U)
  return {
    H,
    stage,
    update(s, menu, camera) {
      firelight.intensity = 1.42 + 0.12 * Math.sin(s.time * 11) + 0.07 * Math.sin(s.time * 7)
      reflect(camera)
    },
  }
}
