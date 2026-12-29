import * as T from 'three'
import { loadGlbAbhimanyu } from '../abhimanyu-lab/glb-warrior.js'
import { createCelGouacheMaterial, attachInkOutline } from '../abhimanyu-lab/stylized-shader.js'
import { createUpgradedScarf, createBladeSmear } from '../abhimanyu-lab/combat-anim.js'

// Project the hand-painted horizon behind the moving shield wall. The real
// soldiers and elephants occupy the foreground, so use only the sky and
// distant silhouettes at the top of the original painted ranks.
const horizon = `
varying vec3 ray;
uniform sampler2D panorama;
uniform vec3 lightDir;
void main(){
  vec3 d = normalize(ray);
  float angle = atan(d.x, d.z);
  float sunAngle = atan(lightDir.x,lightDir.z);
  float k = (angle - sunAngle) * .47746483;
  float u = fract(.358-k);
  float y = clamp(.293+d.y*1.31,.22,.998);
  vec2 uv=vec2(u,y);
  vec3 c=texture2D(panorama,uv).rgb;
  if(u<.045)c=mix(texture2D(panorama, vec2(.955+u,y)).rgb,c,smoothstep(.0,.045,u));
  float disk=length((uv-vec2(.358,.426))*vec2(3.,1.));
  if(abs(k)>.5) c=mix(texture2D(panorama,uv+vec2(.13,.0)).rgb,c,smoothstep(.077,.148,disk));
  else c+=vec3(2.9,1.42,.36)*(1.-smoothstep(.062,.081,disk)) + vec3(.65,.17,.035)*exp(-6.*disk);
  c=mix(vec3(.7,.235,.064),c,smoothstep(-.085,.01,d.y));
  gl_FragColor=vec4(c*vec3(1.58,1.16,1.12),1.);
}`

export async function createLook({ scene, renderer, U, C, motion, elephantGeometry, field }) {
  const [H, panorama] = await Promise.all([
    loadGlbAbhimanyu(U, {
      id: 'hybrid',
      label: 'Abhimanyu',
      glbUrl: './abhimanyu-lab/abhimanyu_hybrid.glb',
      aoUrl: './abhimanyu-lab/hybrid_ao.png',
      headAoUrl: './abhimanyu-lab/hybrid_head_ao.png',
      outlineThickness: 0.00165,
      faceSmooth: 0.42,
    }),
    new T.TextureLoader().loadAsync('./ring/kurukshetra.webp'),
  ])
  panorama.colorSpace = T.SRGBColorSpace
  panorama.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  scene.add(H.root)
  // The two skinned meshes meet at an open cut, visible from below during
  // the camera orbit. Tuck the old jawline inside the new head on this rig.
  const neck = H.root.getObjectByName('Abhimanyu_HybridBody')?.geometry.attributes.position
  if (neck) {
    for (let i = 0; i < neck.count; i++) {
      const join = T.MathUtils.smoothstep(neck.getY(i), 1.409, 1.447)
      if (!join) continue
      neck.setXYZ(
        i,
        neck.getX(i) * (1 - 0.19 * join),
        neck.getY(i) + 0.036 * join,
        neck.getZ(i) * (1 - 0.38 * join),
      )
    }
    neck.needsUpdate = true
  }
  const head = H.root.getObjectByName('Abhimanyu_HybridHead')
  if (head) {
    head.material.uniforms.uKind.value = 2
    head.material.uniforms.uCelSharpness.value = 0.32
    const outline = H.root.getObjectByName(head.name + '_ink')
    if (outline) outline.visible = false
  }
  H.setRimStrength(1.25)
  U.lightDir.value.set(0.76, 0.51, 0.64).normalize()
  C.mesh.material = createCelGouacheMaterial(U)
  attachInkOutline(C.mesh, { thickness: 0.0029 })
  const cloth = createUpgradedScarf(scene, U)
  const smear = createBladeSmear(scene)
  const count = scene.children.length
  const stage = field(scene, U, { motion, elephantGeometry })
  const [sky, ground, ranks] = scene.children.slice(count)
  sky.material.uniforms.panorama = { value: panorama }
  sky.material.fragmentShader = horizon
  ground.material.fragmentShader = ground.material.fragmentShader.replace(
    'gl_FragColor=vec4(mix(shaded,fogCol,farFog),1.);',
    `
      // Dark dry-brush bands on the packed sand; violet shadows in the ruts.
      float hatching=fb(p*vec2(8.,34.)+fb(p*7.)*1.95+vec2(1.,rake*.47));
      float scrape=smoothstep(.54,.67,hatching);
      shaded*=vec3(1.24,.97,.92)*(.79+.29*scrape+.17*brush);
      shaded=mix(shaded,shaded*vec3(.57,.69,1.18),1.-s);
      float streak=pow(max(0.,dot(viewDir,lightDir)),7.);
      shaded+=vec3(.44,.15,.037)*streak*scrape*s;
      float farHaze=smoothstep(6.,18.,dist+patches*2.);
      gl_FragColor=vec4(mix(shaded,vec3(.74,.236,.076)+fogCol*.4,farHaze*.87),1.);`,
  )
  ranks.material.fragmentShader = ranks.material.fragmentShader
    .replace('*.54+depthFactor*.38', '*.31+depthFactor*.36')
    .replace('*.28;', '*.105;')
    .replace('vec4(color,1.)', 'vec4(color*vec3(.92,.71,.96)+vec3(.008,.002,.028),1.)')
  const key = new T.DirectionalLight(0xffce87, 2.8)
  key.position.copy(U.lightDir.value)
  scene.add(key, new T.HemisphereLight(0xb3c2ff, 0xe47039, 1.58))
  return {
    H,
    stage,
    update(s) {
      cloth.update(s.time, H)
      smear.update(s.time, H.weapon, H.slashIntensity)
      C.mesh.material.uniforms.heat.value = Math.max(0, 1 - (s.time - s.struck) * 5) * 0.45
    },
  }
}
