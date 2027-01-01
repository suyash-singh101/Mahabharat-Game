import {asset} from '../../src/assets.mjs'
import * as T from 'three'

// The layout is in the approved painting's coordinates, with y pointing down.
// At the registration camera, every depth plane projects to the same layout.
export const W = 1672,
  H = 941,
  distance = 5420
const scale = 1.24
export const ease = (v, a, b) => T.MathUtils.smoothstep(v, a, b)
export const mix = T.MathUtils.lerp
export const rad = T.MathUtils.degToRad
export const { sin, cos, PI, exp } = Math
export function curve(t, ...knots) {
  let i = 0
  while (i + 2 < knots.length && t >= knots[i + 2]) i += 2
  if (i + 2 >= knots.length) return knots[i + 1]
  return mix(knots[i + 1], knots[i + 3], ease(t, knots[i], knots[i + 2]))
}

export async function paintings() {
  const sources = [
    'promise/contact',
    'promise/before',
    'promise/expression',
    'prologue/horizon',
    'promise/resolve',
  ]
  const sheets = await Promise.all(
    sources.map(async (path) => {
      const img = new Image()
      img.src = asset(path.split('/').at(-1)+'.webp')
      await img.decode()
      return img
    }),
  )
  return { contact: sheets[0], before: sheets[1], blink: sheets[2], sky: sheets[3], resolve: sheets[4] }
}
export function node(parent) {
  const g = new T.Group()
  parent.add(g)
  return g
}
export function joint(parent, x, y, z = 0) {
  const pivot = node(parent),
    content = node(pivot)
  pivot.position.set(x, y, z)
  content.position.set(-x, -y, -z)
  return { pivot, content }
}
export function layer(parent, z) {
  const root = node(parent),
    reg = node(root)
  root.position.z = z
  root.scale.setScalar(1 - z / distance)
  reg.position.set(-W / 2, -H / 2, 0)
  return reg
}
export function path(c, d, color) {
  c.fillStyle = color
  c.fill(new Path2D(d))
}
export function paintFrom(img, d) {
  return (c) => {
    c.save()
    if (d) c.clip(new Path2D(d))
    c.drawImage(img, 0, 0)
    c.restore()
  }
}
export function ink(bounds, draw, density = scale) {
  const [x, y, w, h] = bounds,
    sheet = document.createElement('canvas')
  sheet.width = Math.ceil(w * density)
  sheet.height = Math.ceil(h * density)
  const ctx = sheet.getContext('2d')
  ctx.setTransform(sheet.width / w, 0, 0, sheet.height / h, (-x * sheet.width) / w, (-y * sheet.height) / h)
  ctx.imageSmoothingQuality = 'high'
  draw?.(ctx)
  return ctx
}

// Build a painted cel on a sculpted surface. The face and the eye artwork
// share the very same cheek, nose and brow profile as the head turns.
export function cel(parent, order, bounds, draw, options = {}) {
  const { depth, segments, dynamic = false, density } = options
  const [x, y, w, h] = bounds
  const ctx = ink(bounds, draw, density)
  const map = new T.CanvasTexture(ctx.canvas)
  // Preserve artist colour at translucent edges. Filter the cels in their
  // painted, premultiplied colour space to prevent dark seams between layers.
  map.premultiplyAlpha = true
  if (dynamic) {
    map.minFilter = T.LinearFilter
    map.generateMipmaps = false
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    uniforms: { sheet: { value: map }, alpha: { value: 1 } },
    vertexShader:
      'varying vec2 q; void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'uniform sampler2D sheet;uniform float alpha;varying vec2 q;void main(){gl_FragColor=texture2D(sheet,q)*alpha;}',
  })
  material.onBeforeRender = () => {
    material.uniforms.alpha.value = material.opacity
  }
  material.forceSinglePass = true
  const sx = segments?.[0] ?? (depth ? Math.ceil(w / 8) : 1)
  const sy = segments?.[1] ?? (depth ? Math.ceil(h / 8) : 1)
  const geo = new T.PlaneGeometry(w, h, sx, sy)
  const points = geo.attributes.position
  for (let i = 0; i < points.count; i++) {
    const u = (i % (sx + 1)) / sx,
      v = Math.floor(i / (sx + 1)) / sy
    const a = x + u * w,
      b = y + v * h,
      z = depth?.(a, b) ?? 0
    // Inverse project the vertices to account for sculpted relief.
    points.setXYZ(i, a - ((a - W / 2) * z) / distance, b - ((b - H / 2) * z) / distance, z)
  }
  const mesh = new T.Mesh(geo, material)
  mesh.renderOrder = order
  mesh.frustumCulled = false
  parent.add(mesh)
  function redraw(fn) {
    ctx.clearRect(x, y, w, h)
    fn(ctx)
    map.needsUpdate = true
  }
  return { mesh, points, material, redraw, ctx }
}
export function createStage() {
  const scene = new T.Scene(),
    world = node(scene)
  world.scale.y = -1
  const camera = new T.PerspectiveCamera((2 * Math.atan((0.5 * H) / distance) * 180) / PI, W / H, 1, 13000)
  camera.position.z = distance
  scene.background = new T.Color(0xa0807e)
  function dispose() {
    scene.traverse((child) => {
      child.geometry?.dispose()
      const sheet = child.material?.uniforms?.sheet?.value
      if (sheet) {
        sheet.dispose()
        // Each cel owns its paint canvas. Release the full-size 2D backing
        // store at the cut, even if a render list still refers to the mesh.
        if (sheet.isCanvasTexture) sheet.image.width = sheet.image.height = 0
      }
      child.material?.dispose()
    })
  }
  return { scene, world, camera, dispose }
}
