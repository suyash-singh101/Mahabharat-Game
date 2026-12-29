import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { random, tau, sin, cos } from '../duel3d/mesh.js'
import { soldierGeometry } from '../duel3d/field.js'
import { elephant } from '../breach/elephant.js'
import { colorGeometry, gild } from './models.js'
import { ease } from './run.mjs'

export function radial(shadow = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.47, shadow ? '#ffffff9a' : '#ffffff36')
  grad.addColorStop(1, '#ffffff00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}

export function landscape(scene, r) {
  const gen = new T.PMREMGenerator(r),
    env = new RoomEnvironment()
  scene.environment = gen.fromScene(env).texture
  scene.environmentIntensity = 0.266
  env.dispose()
  gen.dispose()
  scene.fog = new T.FogExp2(0xf8ad72, 0.034)
  const sun = new T.DirectionalLight(0xffc16d, 5.24)
  sun.position.set(4, 6, -9)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -6, right: 6, bottom: -6, top: 6, near: 0.5, far: 28 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.018
  const fill = new T.DirectionalLight(0xffccae, 1.04)
  fill.position.set(-5, 4, 4)
  scene.add(sun, fill, new T.HemisphereLight(0xffcfb4, 0xc07771, 0.72))
  const tex = new T.TextureLoader()
  const cloud = tex.load('./prologue/horizon.webp')
  cloud.wrapS = T.MirroredRepeatWrapping
  const sky = new T.Mesh(
    new T.SphereGeometry(120, 48, 24),
    new T.ShaderMaterial({
      uniforms: { cloud: { value: cloud } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
    void main(){ dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 dir;
    uniform sampler2D cloud;
    void main(){
      vec3 d=normalize(dir);
      float height=max(0.,d.y);
      float uvHeight=.162+min(.29,height)*1.92+.27*(1.-exp(-7.*max(0.,height-.29)));
      vec3 base=texture2D(cloud,vec2(.175+atan(d.x,-d.z)*.31831,uvHeight)).rgb;
      base=mix(base,vec3(.34,.31,.48),smoothstep(.39,.76,height));
      float dist=distance(d,normalize(vec3(.093,.086,-1.)));
      vec3 dusk=mix(vec3(.75,.38,.38),vec3(.99,.64,.434),base.r);
      vec3 c=mix(base*vec3(1.05,.83,.91),dusk,exp(-max(d.y,0.)*4.5));
      c=mix(vec3(.99,.687,.44),c,smoothstep(.0,.09,d.y));
      c+=vec3(.35,.21,.054)*exp(-dist*4.)+vec3(.36,.39,.22)*exp(-dist*18.);
      c=mix(c,vec3(1.,1.,.91),1.-smoothstep(.022,.024,dist));
      gl_FragColor=vec4(c,1.);
    }`,
    }),
  )
  sky.renderOrder = -5
  scene.add(sky)
  const sand = tex.load('./cinema/plain.webp')
  sand.colorSpace = T.SRGBColorSpace
  sand.wrapS = sand.wrapT = T.MirroredRepeatWrapping
  sand.repeat.set(10, 16)
  sand.anisotropy = 8
  const ground = new T.Mesh(
    new T.PlaneGeometry(160, 160),
    new T.MeshStandardMaterial({ map: sand, color: 0xa76f4c, roughness: 0.93 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  const rng = random(835),
    o = new T.Object3D()
  const army = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.54, side: T.DoubleSide })
  gild(army)
  function batch(geometry, material, count, place) {
    const m = new T.InstancedMesh(geometry, material, count)
    m.frustumCulled = false
    scene.add(m)
    return (game, gate) => {
      for (let i = 0; i < count; i++) {
        o.scale.setScalar(1)
        o.rotation.set(0, 0, 0)
        place(i, game, gate)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  }
  const updates = []
  const edge = (z) => 5.74 + 1.25 * sin(z * 0.108) + 0.48 * cos(z * 0.52)
  function stream(geometry, material, count, spacing, offset, fn) {
    const offsets = Array.from({ length: count }, () => [rng(), rng(), rng()])
    updates.push(
      batch(geometry, material, count, (i, g) => {
        const [u, v, w] = offsets[i],
          s = i % 2 ? -1 : 1
        const range = (count / 2) * spacing
        const z = ((Math.floor(i / 2) * spacing + g.distance + v * 0.46) % range) - range * 0.71
        const x = (edge(z) + offset + u * 0.56) * s
        o.position.set(x - g.x, 0, z)
        o.rotation.y = -s * 0.875 + v * 0.5
        fn(s, u, v, w, g, i, z)
      }),
    )
  }
  const soldier = colorGeometry(soldierGeometry('spear')),
    vet = colorGeometry(soldierGeometry('veteran'))
  const low = colorGeometry(soldierGeometry('far', false))
  stream(soldier, army, 82, 1.23, 0, (s, u, v, w, g, i) => {
    o.scale.setScalar(0.93 + w * 0.23)
    o.position.y = -0.085 + 0.025 * sin(g.time * 7 + i)
    o.rotation.x = 0.085 * sin(g.time * 4.3 + i) + 0.08 * ease(g.attack?.left ?? 4, 2, 0.7)
    o.rotation.z = 0.08 * sin(g.time * 2.4 + i)
  })
  stream(vet, army, 44, 2.3, 1.47, (s, u, v, w) => o.scale.setScalar(1 + w * 0.17))
  for (let j = 0; j < 3; j++)
    stream(low, army, 68, 1.54, 3 + j * 1.72, (s, u, v, w) => {
      o.scale.setScalar(1 + w * 0.24)
      o.position.y = 0.2 + j * 0.51
    })
  stream(colorGeometry(elephant()), army, 10, 12.38, 5.88, (s, u, v, w, g, i) => {
    o.scale.setScalar(1.06 + 0.24 * u)
    o.position.y = 0.052 * sin(g.time * 3 + i)
    o.rotation.z = 0.044 * sin(g.time * 2 + i)
  })
  const flagMat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.7,
    color: 0xaf1021,
    emissive: 0x500807,
  })
  const flag = new T.PlaneGeometry(1.7, 0.78, 14, 4).translate(-0.85, 0, 0)
  const flagTime = { value: 0 }
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.clock = flagTime
    shader.vertexShader =
      'uniform float clock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      float u=1.-uv.x;
      float a=u*8.+clock*7.+instanceMatrix[3].x;
      transformed.z+=u*(.22*sin(a)+.081*sin(a*1.7+uv.y*4.));
      transformed.y+=u*.16*cos(a)-.22*u;
      transformed.x+=.35*abs(sin(uv.y*3.14159))*u;
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n')
  }
  const pole = new T.CylinderGeometry(0.019, 0.043, 1, 6).translate(0, 0.5, 0)
  const poleMat = new T.MeshStandardMaterial({ color: 0x793c20 })
  for (const [geo, mat] of [
    [flag, flagMat],
    [pole, poleMat],
  ])
    stream(geo, mat, 74, 2.28, 2.05, (s, u, v, w, g, i, z) => {
      const h = 3.25 + 1.91 * Math.abs(sin(i * 72)) + 0.56 * sin(i)
      const dip = g.attack && !g.attack.spear ? 0.63 * ease(g.attack.left, 1.95, 0.6) : 0
      o.position.z = ((Math.floor(i / 2) * 2.28 + g.distance) % 84.36) - 59.9
      o.position.x = s * (edge(o.position.z) + 1.9 + 2.5 * (i % 3)) - g.x
      o.rotation.set(0, 0.42 * sin(i) + 0.59, 0)
      if (mat === flagMat) o.position.y = h - 0.46 - dip
      else o.scale.y = h - dip
    })
  // Shields form a moving wall. When the road opens, the two files split in world space.
  updates.push(
    batch(vet, army, 32, (i, g, gate) => {
      const s = i % 2 ? 1 : -1
      const spread = g.gap === 'wide' ? 4.65 : g.gap ? 2.04 : g.reserve ? 1.55 : 0
      const open = spread * ease(g.time - g.opened, 0, 1.45)
      o.position.set(
        (0.44 + (Math.floor(i / 2) % 8) * 0.89 + open) * s - g.x * 0.45,
        0.012 * sin(i + g.time * 8),
        -gate - 0.99 * Math.floor(i / 16),
      )
      o.rotation.y = -s * 0.22
      o.scale.setScalar(1.1)
    }),
  )
  const berm = new T.Mesh(new T.PlaneGeometry(9, 120, 1, 1), ground.material)
  for (const side of [-1, 1]) {
    const slope = berm.clone()
    slope.rotation.set(-Math.PI / 2, 0, 0)
    slope.rotateY(-side * 0.294)
    slope.position.set(12 * side, 0.91, 0)
    scene.add(slope)
    updates.push((g) => (slope.position.x = 12 * side - g.x))
  }
  const shadowMat = new T.MeshBasicMaterial({
    transparent: true,
    map: radial(true),
    opacity: 0.79,
    color: 0x2e1115,
    depthWrite: false,
  })
  const floor = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const shade = batch(floor, shadowMat, 5, (i, g, gate) => {
    const [x, z, w, h] = [
      [0, -2, 3, 7],
      [0, 0, 2.6, 3.5],
      [gate.x, gate.z - 2, 3, 7],
      [5.74 - g.x, 0, 3, 90],
      [-5.74 - g.x, 0, 3, 90],
    ][i]
    o.position.set(x, 0.013, z)
    o.scale.set(w, 1, h)
  })
  const dustMat = new T.MeshBasicMaterial({
    map: radial(),
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    color: 0xffd19d,
  })
  const dust = batch(new T.PlaneGeometry(), dustMat, 174, (i, g) => {
    const z = ((i * 7.11 + g.distance * 0.88) % 50) - 38
    const x = i % 2 ? 1 : -1,
      sz = 2.24 + sin(i * 31)
    o.position.set(x * (2.1 + 4.6 * Math.abs(sin(i * 3))) - g.x, 0.43 + 0.32 * cos(i * 4 + g.time), z)
    o.scale.set(sz * 2.3, sz, 1)
  })
  dustMat.side = T.DoubleSide
  return (g, gate, rival) => {
    sand.offset.y = g.distance / 10
    sand.offset.x = g.x / 16
    flagTime.value = g.time
    for (const update of updates) update(g, gate)
    shade(g, rival)
    dust(g)
  }
}
