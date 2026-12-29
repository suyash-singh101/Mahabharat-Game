import * as T from 'three'
import { V, random, tau, smooth, sin, cos } from '../duel3d/mesh.js'

// An expanding, broken front of saffron light and sand for the heroic sweep.
// Use world space so the attack stays where the strike started if the player dashes.
export function gusts(scene) {
  const rng = random(1024)
  const veil = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { age: { value: 0 } },
      vertexShader:
        'varying vec2 v; void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
      varying vec2 v;
      uniform float age;
      void main(){
        float a=atan(v.y,v.x);
        float r=length(v);
        float fade=1.-smoothstep(.06,.58,age);
        float ripple=sin(a*14.+r*7.)*.014+cos(a*47.-age*9.)*.008;
        float line=abs(r-.8-ripple);
        float sweep=pow(.5+.5*sin(5.*a+4.*age),2.);
        float core=exp(-line*125.)*(.3+sweep);
        float halo=exp(-line*18.)*.45;
        gl_FragColor=vec4(3.2,.99,.085,fade*(core+halo));
      }`,
    }),
  )
  veil.rotation.x = -Math.PI / 2
  scene.add(veil)
  const particles = new T.BufferGeometry()
  const count = 560,
    coords = new Float32Array(count * 3),
    params = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const a = rng() * tau
    coords.set([cos(a), rng(), sin(a)], i * 3)
    params.set([rng(), rng(), rng()], i * 3)
  }
  particles.setAttribute('position', new T.BufferAttribute(coords, 3))
  particles.setAttribute('seed', new T.BufferAttribute(params, 3))
  const age = { value: 0 }
  const embers = new T.Points(
    particles,
    new T.ShaderMaterial({
      uniforms: { age },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float age;attribute vec3 seed;varying float strength;
      void main(){
        float t=max(0.,age-.08*seed.z);
        vec3 p=position*(1.-exp(-t*5.))*(2.4+2.1*seed.x);
        p.y=max(.04,.26+seed.y*.71+position.y*t*2.1-t*t*3.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((4.+seed.y*11.)/max(.1,-eye.z),1.,9.);
        strength=(1.-smoothstep(.19,.51+.54*seed.z,t))*seed.y;
      }`,
      fragmentShader: `
      varying float strength;
      void main(){gl_FragColor=vec4(4.1,1.28,.16,(1.-smoothstep(.0,.5,length(gl_PointCoord-.5)))*strength);}
    `,
    }),
  )
  embers.frustumCulled = false
  scene.add(embers)
  const light = new T.PointLight(0xff8a23, 0, 5)
  scene.add(light)
  const origin = new V()
  let last = -1
  return (s) => {
    if (s.burstAt !== last) {
      last = s.burstAt
      origin.copy(s.p)
    }
    const a = s.real - last
    const active = last >= 0 && a < 1.1
    embers.visible = active
    veil.visible = active && a < 0.58
    light.intensity = 0
    if (!active) return
    age.value = a
    embers.position.copy(origin)
    light.position.copy(origin).setY(0.63)
    light.intensity = 8 * (1 - smooth(a, 0.065, 0.42))
    veil.material.uniforms.age.value = a
    veil.position.copy(origin).setY(0.035 + 0.2 * Math.exp(-a * 9))
    veil.scale.setScalar(1 + 4.6 * (1 - Math.exp(-a * 6)))
  }
}
