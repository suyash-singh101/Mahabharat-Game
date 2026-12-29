import { effects } from './effects.js'
import * as T from 'three'
import { fighter } from './fighter.js'
import { battlefield, shadows } from './field.js'

export async function createDuel(renderer) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(39, 1, 0.04, 100)
  camera.rotation.order = 'YXZ'
  const art = {}
  await Promise.all(
    ['abhimanyu', 'captain', 'arms', 'kurukshetra', 'plain'].map(async (id) => {
      const img = new Image()
      img.src = './' + (id === 'plain' ? 'cinema' : 'ring') + '/' + id + '.webp'
      await img.decode()
      art[id] = img
    }),
  )
  const world = battlefield(scene, art)
  const hero = fighter(scene, art, false),
    captain = fighter(scene, art, true)
  const light = effects(camera, hero, captain)
  const sun = shadows(scene, hero),
    shadow = shadows(scene, captain)
  const f = new T.Vector3(),
    right = new T.Vector3()
  let time = 0
  function draw(dt, p, q, state) {
    time += dt
    const dist = f.subVectors(q, p).length()
    f.normalize()
    right.set(-f.z, 0, f.x)
    const menu = state.menu
    const fall = state.transition > 0 ? T.MathUtils.smoothstep(1.25 - state.transition, 0, 0.85) : 0
    const aspect = renderer.domElement.width / renderer.domElement.height
    const aspectFactor = Math.min(1, aspect / 1.35)
    const az = menu
      ? 0.83 * Math.pow(aspectFactor, 0.85)
      : T.MathUtils.clamp(0.26 + 1.87 / dist, 0.45, 1.34) * Math.pow(aspectFactor, 0.15)
    const radius = (menu ? 5.2 : 5.38) / Math.pow(aspectFactor, 0.54)
    const aside = radius * Math.sin(az)
    const rear = radius * Math.cos(az)
    const angle = Math.atan2(aside, dist + rear)
    camera.position.copy(p).addScaledVector(f, -rear).addScaledVector(right, aside)
    camera.position.y = menu ? 1.72 : 2.35
    camera.aspect = aspect
    camera.fov = menu ? 40 : 39
    camera.updateProjectionMatrix()
    camera.rotation.y = Math.atan2(-f.x, -f.z) + T.MathUtils.lerp(az, angle, menu ? 0.535 : 0.53)
    camera.rotation.x = -(menu ? 0.033 : 0.177) * Math.pow(aspectFactor, 0.38)
    const shake = 0.024 * state.hit + 0.029 * state.impact + 0.022 * Math.max(0, state.flash)
    camera.rotation.x += shake * Math.sin(time * 74)
    camera.rotation.y += shake * Math.cos(time * 57)
    world(time, p, q)
    state.fall = fall
    state.distance = dist
    hero.animate(time, dt, camera, p, state)
    captain.animate(time, dt, camera, q, state)
    sun()
    shadow()
    renderer.render(scene, camera)
    light(time, dt, state)
  }
  return { draw }
}
