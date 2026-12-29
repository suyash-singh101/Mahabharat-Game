import * as T from 'three'
import { cel, layer, ease, sin, cos, path, W } from './stage.js'

export function background(world, art) {
  const sky = layer(world, -3380)
  cel(
    sky,
    0,
    [-400, -320, 2480, 1560],
    (c) => {
      // Align the horizon line with the figures' shoulders.
      c.drawImage(art.sky, -96, -237, 2610, 1004)
      c.drawImage(art.sky, 0, 679, 2022, 99, -96, 638, 2610, 608)
      // Carry the dry brush marks of the original set across the gap.
      const soil = document.createElement('canvas')
      soil.width = 900
      soil.height = 300
      const bed = soil.getContext('2d')
      for (let j = 0; j < 3; j++) {
        bed.save()
        bed.translate(j % 2 ? 600 : 300 * j, 0)
        bed.scale(j % 2 ? -1 : 1, 1)
        bed.drawImage(art.before, 603, 640, 181, 300, 0, 0, 300, 300)
        bed.restore()
      }
      const edge = bed.createLinearGradient(0, 0, 0, 300)
      edge.addColorStop(0, '#0000')
      edge.addColorStop(0.17, '#000')
      edge.addColorStop(0.92, '#000')
      edge.addColorStop(1, '#0000')
      bed.globalCompositeOperation = 'destination-in'
      bed.fillStyle = edge
      bed.fillRect(0, 0, 900, 300)
      c.drawImage(soil, 278, 634, 900, 365)
      const haze = c.createLinearGradient(0, 585, 0, 1050)
      haze.addColorStop(0, 'rgba(94,80,108,0)')
      haze.addColorStop(0.5, 'rgba(111,91,111,.45)')
      haze.addColorStop(1, '#716079')
      c.fillStyle = haze
      c.fillRect(-400, 580, 2480, 700)
    },
    { density: 1 },
  )
  // Light in the upper left and two slowly moving banks of dust.
  const rays = layer(world, -2180)
  const sun = cel(
    rays,
    1,
    [-200, -120, 1100, 980],
    (c) => {
      const g = c.createRadialGradient(0, -30, 0, 0, -30, 875)
      g.addColorStop(0, 'rgba(255,207,130,.72)')
      g.addColorStop(0.48, 'rgba(255,180,107,.128)')
      g.addColorStop(1, 'rgba(255,157,99,0)')
      c.fillStyle = g
      c.fillRect(-200, -120, 1100, 980)
    },
    { density: 0.5 },
  )
  const plumes = []
  for (let j = 0; j < 2; j++) {
    const bank = cel(
      layer(world, -1900 + j * 600),
      3 + j,
      [0, 490, 1800, 340],
      (c) => {
        for (let i = 0; i < 14; i++) {
          c.save()
          c.translate(130 + i * 115, 665 + cos(i * 3 + j) * 24)
          c.scale(1.95, 0.36)
          const g = c.createRadialGradient(0, 0, 0, 0, 0, 140)
          g.addColorStop(0, 'rgba(255,194,140,.22)')
          g.addColorStop(1, 'rgba(255,175,130,0)')
          c.fillStyle = g
          c.fillRect(-140, -140, 280, 280)
          c.restore()
        }
      },
      { density: 0.6 },
    )
    plumes.push(bank.mesh)
  }
  // A few tiny standards break the horizon. Flags respond to the same gust as the silk.
  const banners = cel(layer(world, -2500), 2, [395, 545, 890, 120], null, { dynamic: true, density: 1 })
  return (t) => {
    sky.position.x = -W / 2 - 51 + 14 * t
    sun.material.opacity = 0.82 + 0.17 * ease(t, 1, 3.5)
    banners.redraw((c) => {
      for (let j = 0; j < 11; j++) {
        const x = 422 + 72 * j + 22 * sin(j * 31) + 14 * t,
          y = 585 + 11 * sin(j * 31),
          a = 2.6 * sin(t * 4 + j)
        c.save()
        c.translate(x, y)
        path(c, 'M0 31L-1 -3L.6 -3L1 31Z', '#99736c')
        path(c, `M0 -1 Q-8 ${-1 + a} -16 ${5 + a} L-9 5 L-15 10 Q-7 ${5 + a} 0 6 Z`, '#ae7463')
        c.restore()
      }
    })
    plumes[0].position.x = t * 25 - 80
    plumes[1].position.x = t * 42 - 170
    plumes[1].position.y = -8 * sin(0.9 * t)
  }
}
export function dust(world) {
  const geom = new T.BufferGeometry()
  let seed = 619
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const grains = Array.from({ length: 82 }, () => [rand() * 2350, rand() * 1220, rand(), rand() * 6.28])
  const pos = new T.BufferAttribute(new Float32Array(grains.length * 3), 3)
  geom.setAttribute('position', pos)
  geom.setAttribute(
    'seed',
    new T.Float32BufferAttribute(
      grains.map((a) => a[2]),
      1,
    ),
  )
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `attribute float seed;uniform float clock;varying float alpha;
      void main(){
      alpha=(.13+.49*pow(.5+.5*sin(clock*1.8+seed*97.),3.))*(.77-.39*seed);
      gl_PointSize=1.5+5.5*seed;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float alpha;void main(){
      float mask=1.-smoothstep(.09,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.815,.46,alpha*mask);}`,
  })
  const motes = new T.Points(geom, mat)
  motes.frustumCulled = false
  motes.renderOrder = 90
  world.add(motes)
  return (t) => {
    mat.uniforms.clock.value = t
    grains.forEach(([x, y, d, a], i) => {
      pos.setXYZ(
        i,
        ((x + (19 + d * 44) * t) % 2350) - 1175,
        y - 610 - 11 * t + 14 * sin(t * 1.2 + a),
        560 + 640 * d,
      )
    })
    pos.needsUpdate = true
  }
}
