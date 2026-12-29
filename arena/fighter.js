import * as T from 'three'
import { joint, piece, prince, captain } from './parts.js'
const { sin, cos, PI } = Math,
  sat = (x) => Math.min(1, Math.max(0, x)),
  ease = (v, a, b) => T.MathUtils.smoothstep(v, a, b)

function silk(parent, order) {
  const steps = 54,
    rows = 8
  const geom = new T.PlaneGeometry(1, 1, steps, rows)
  const pos = geom.attributes.position
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec2 st;varying float light;
      void main(){
        st=uv;
        light=normal.y*.42+abs(normal.z)*.54+normal.x*.22;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 st;varying float light;
    void main(){
      vec2 p=st;
      float s=sin(13.*p.x + p.y*2.);
      float fold=sin(p.y*11.+1.8*s);
      float edge=smoothstep(.9,.99,p.y)+1.-smoothstep(.02,.11,p.y);
      float streak=sin(p.y*37.+3.*s)*.027;
      vec3 c=mix(vec3(.65,.178,.053),vec3(1.,.49,.072),clamp(.5+light*.57+.23*fold+streak,0.,1.));
      c+=vec3(.23,.21,.13)*(edge+.25*smoothstep(.6,.67,fold));
      gl_FragColor=vec4(c,1.);
    }`,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(geom, mat)
  mesh.renderOrder = order
  mesh.frustumCulled = false
  parent.add(mesh)
  return (time, move, twist) => {
    // Inextensible centreline. The travelling bend starts at the knot, the
    // trailing edge lags as the player changes direction.
    let x = 0,
      y = 0,
      z = 0
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        phi = 8 * u - 4.7 * time
      const heading =
        0.54 * Math.exp(-6 * u) + 0.31 * sin(phi) + 0.14 * cos(14 * u - 5.7 * time) - move * 0.27 + twist * 0.19
      const depth = 0.19 * sin(10 * u - time * 4) + 0.18 * cos(phi * 0.63)
      const dl = 1150 / steps
      if (i) {
        x -= dl * cos(heading) * cos(depth)
        y += dl * sin(heading) * cos(depth)
        z += dl * sin(depth)
      }
      const width = (0.53 + 0.47 * ease(u, 0, 0.16)) * (1 - 0.38 * ease(u, 0.8, 1)) * (147 + 21 * sin(phi))
      const roll = 0.7 * sin(phi + 1.5)
      for (let j = 0; j <= rows; j++) {
        const v = j / rows - 0.5,
          tail = ease(u, 0.85, 1) * (65 * sin(5 * v) + 20 * sin(16 * v))
        pos.setXYZ(
          j * (steps + 1) + i,
          x + sin(heading) * v * width + tail,
          y + cos(heading) * cos(roll) * v * width,
          z + v * width * sin(roll) + 13 * sin(v * 7 + phi),
        )
      }
    }
    pos.needsUpdate = true
    geom.computeVertexNormals()
  }
}
function leg(root, art, config, i, order) {
  const { hip, knee, ankle } = config
  const side = i ? 1 : -1
  const upper = joint(root, ...hip[i]),
    lower = joint(upper, knee[i][0] - hip[i][0], knee[i][1] - hip[i][1])
  const foot = joint(lower, ankle[i][0] - knee[i][0], ankle[i][1] - knee[i][1])
  for (const [j, part, origin, z] of [
    [upper, 'thigh', hip, 0],
    [lower, 'shin', knee, 1],
    [foot, 'feet', ankle, 2],
  ]) {
    const [box, path] = config[part][i]
    piece(j, art, order + z, box, origin[i], path, 25)
  }
  const a = lower.position.length(),
    b = foot.position.length()
  const initial = Math.atan2(lower.position.y, lower.position.x),
    end = Math.atan2(foot.position.y, foot.position.x)
  const bend = Math.sign(end - initial)
  return (step, speed, bob, stride, low, sidewalk) => {
    const fly = Math.max(0, sin(step)) * speed
    upper.position.y = hip[i][1] + bob
    const dx = ankle[i][0] - hip[i][0] + cos(step) * speed * 110 * sidewalk + stride
    const dy = ankle[i][1] - upper.position.y - 108 * fly
    const d = T.MathUtils.clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1, a + b - 0.1)
    const theta =
      Math.atan2(dy, dx) - bend * Math.acos(T.MathUtils.clamp((d * d + a * a - b * b) / (2 * d * a), -1, 1))
    const calf = Math.atan2(dy - a * sin(theta), dx - a * cos(theta))
    upper.rotation.z = theta - initial
    lower.rotation.z = calf - end - upper.rotation.z
    foot.rotation.z = -(upper.rotation.z + lower.rotation.z) + fly * side * 0.47 + low * side * 0.25
    upper.position.z = cos(step) * speed * 127
    upper.rotation.x = sin(step) * speed * 0.145
  }
}

export function fighter(scene, images, enemy) {
  const cfg = enemy ? captain : prince,
    art = enemy ? images.captain : images.abhimanyu
  const order = enemy ? 40 : 80
  const root = joint(scene, 0, 0),
    size = (enemy ? 2.52 : 2.04) / 1510
  root.scale.set(size, -size, size)
  const base = joint(root, -512, -1512)
  const [cx, cy] = cfg.pivot
  const torso = joint(base, cx, cy)
  const belt = joint(base, cx, cy)
  const head = joint(torso, cfg.neck[0] - cx, cfg.neck[1] - cy)
  const legs = [0, 1].map((i) => leg(base, art, cfg, i, order))
  piece(belt, art, order + 5, cfg.skirt[0], cfg.pivot, cfg.skirt[1], 24)
  piece(torso, art, order + 7, cfg.torso[0], cfg.pivot, cfg.torso[1], 41)
  piece(head, art, order + 9, cfg.head[0], cfg.neck, cfg.head[1], 40)
  const arms = [0, 1].map((i) => {
    const a = cfg.shoulder[i],
      b = cfg.elbow[i],
      d = cfg.palm[i]
    const upper = joint(torso, a[0] - cx, a[1] - cy, 4)
    const forearm = joint(upper, b[0] - a[0], b[1] - a[1], 8)
    const grip = joint(forearm, d[0] - b[0], d[1] - b[1], 4)
    piece(upper, art, order + 8, cfg.upper[i][0], a, cfg.upper[i][1], 30)
    const sleeve = piece(forearm, art, order + 13, cfg.lower[i][0], b, cfg.lower[i][1], 24)
    return { upper, forearm, grip, sleeve }
  })
  const swordArm = arms[enemy ? 0 : 1],
    offArm = arms[enemy ? 1 : 0]
  const weapon = joint(swordArm.grip, 0, 0, -4)
  const blade = enemy
    ? piece(weapon, images.arms, order + 12, [1, 67, 1244, 169], [661, 134])
    : piece(weapon, images.arms, order + 12, [15, 244, 1230, 239], [188, 355])
  const shield = joint(offArm.grip, 0, 0, 55)
  if (enemy) piece(shield, images.arms, order + 15, [6, 521, 631, 636], [318, 839], null, 39)
  else piece(shield, images.arms, order + 6, [638, 539, 593, 598], [938, 838], null, 39)
  const scarf = !enemy && silk(joint(torso, 96, -331, 74), order + 14)
  const all = []
  base.traverse((m) => {
    if (m.isMesh && m.material.color) all.push(m.material)
  })
  const prev = new T.Vector3()
  let stride = 0,
    velocity = 0,
    sidewalk = 0
  const tip = new T.Vector3(),
    hand = new T.Vector3(),
    feet = [new T.Vector3(), new T.Vector3()]
  function animate(t, dt, camera, pos, state) {
    const { atk, block, roll, wind, wait, stun, flash, impact, fall, menu, hit } = state
    const s = enemy ? 1 : -1
    root.position.copy(pos)
    root.rotation.y = camera.rotation.y
    const speed = prev.distanceTo(pos)
    if (speed < 0.7 && dt > 0) {
      stride += speed * (enemy ? 4.15 : 5.2)
      velocity += (sat(speed / dt / 2.6) - velocity) * (1 - Math.exp(-13 * dt))
      const horizontal = (pos.x - prev.x) * cos(camera.rotation.y) - (pos.z - prev.z) * sin(camera.rotation.y)
      if (speed > 0.00001) sidewalk += (horizontal / speed - sidewalk) * 0.24
    } else velocity = 0
    prev.copy(pos)
    const walk = menu ? 0 : velocity,
      breath = sin(t * (enemy ? 2.23 : 2.78) + s)
    const slash = enemy ? 0 : sat(1 - atk / 0.48),
      guard = enemy ? 0 : ease(block, 0, 0.13) * ease(0.53 - block, 0, 0.09)
    const cut = enemy ? 0 : sin(PI * slash) ** 2
    const swing = enemy ? 0 : ease(slash, 0.21, 0.58) * (1 - ease(slash, 0.61, 0.98))
    const lift = enemy ? 0 : sin(PI * sat(slash / 0.36))
    const dodge = enemy ? 0 : sin(PI * sat(roll / 0.37))
    const draw = enemy && wind > 0 ? ease(0.9 - wind, 0, 0.48) * (1 - ease(0.18 - wind, 0, 0.18)) : 0
    const jab = enemy ? (wind > 0 ? ease(0.18 - wind, 0, 0.18) : ease(wait, 0.77, 1.1)) : 0
    const dazed = enemy ? ease(stun, 0, 0.32) * (1 - ease(impact, 0.1, 0.27)) : 0
    const hurt = enemy ? ease(flash, 0, 0.13) : ease(hit, 0, 0.27)
    const down = enemy ? fall : 0
    const low = 192 * dodge + 53 * guard + 63 * cut + 38 * draw + 51 * jab + 111 * dazed + down * 241
    const bob = low + walk * (29 + 18 * cos(2 * stride))
    const lean = enemy
      ? -0.04 + draw * 0.23 - jab * 0.11 + hurt * 0.24 - dazed * 0.23 - down * 0.88
      : 0.037 + 0.12 * guard + 0.16 * swing - 0.18 * lift - 0.74 * dodge - 0.18 * hurt
    const drift = enemy ? draw * 36 + jab * 20 + hurt * 48 : cut * 18 + guard * 40
    torso.position.set(cx + drift, cy + bob + breath * 6, 0)
    torso.rotation.z = lean + 0.025 * walk * sin(stride)
    torso.rotation.y = enemy ? 0.1 + draw * 0.29 - jab * 0.4 : -0.11 + lift * 0.25 - swing * 0.37
    belt.position.set(cx + 0.49 * drift, cy + bob, 0)
    belt.rotation.z = 0.32 * lean + 0.038 * walk * cos(stride) + 0.025 * sin(t * 3.1)
    head.rotation.z = -0.62 * lean + 0.022 * sin(t * 1.61) - dazed * 0.32 - down * 0.43
    head.rotation.y = sin(t * 1.24) * 0.041 + cut * 0.135
    head.position.y = cfg.neck[1] - cy + 3.4 * breath + 14 * dazed
    for (let i = 0; i < 2; i++) {
      legs[i](stride + i * PI, walk, bob, (i ? 1 : -1) * (low * 0.26 + 4), dodge, sidewalk)
    }
    const armswing = walk * sin(stride) * 0.17
    const upper = swordArm.upper,
      fore = swordArm.forearm
    if (enemy) {
      upper.rotation.z = -0.25 + 0.035 * breath - 0.35 * draw + 0.52 * jab - 0.28 * dazed + armswing
      fore.rotation.z = 0.78 + draw * 0.44 - 0.39 * jab - 0.62 * dazed
      offArm.upper.rotation.z = 0.56 + 0.23 * draw - jab * 0.59 - 0.49 * dazed
      offArm.forearm.rotation.z = 1.17 - 0.85 * dazed - 0.66 * jab - armswing
    } else {
      upper.rotation.z = 0.34 + 0.07 * breath - 0.92 * lift - 1.23 * swing - 0.33 * guard + armswing
      fore.rotation.z = -0.85 - 0.48 * lift - 0.17 * swing - 0.28 * dodge
      offArm.upper.rotation.z = -0.27 - 0.82 * guard + 0.13 * cut
      offArm.forearm.rotation.z = 0.51 - 2.22 * guard + 0.24 * cut - armswing
    }
    const angle = enemy
      ? -2.33 - 0.034 * breath + 0.52 * draw - 0.95 * jab - 0.81 * dazed + 0.14 * hurt - 0.86 * down
      : -1.0 - 0.042 * breath - 1.14 * lift + 1.77 * swing + 0.33 * dodge - 0.33 * guard
    weapon.rotation.z = angle - lean - upper.rotation.z - fore.rotation.z
    weapon.scale.setScalar(enemy ? 1.58 : 0.84)
    // Foreshorten the thrust to reach the guard at the parry beat.
    const reach = T.MathUtils.clamp((state.distance - 1.17) * 0.83, 0.27, 1)
    weapon.scale.x *= enemy ? 1 - 0.23 * draw - (1 - reach) * jab : 1 - 0.23 * swing
    shield.scale.set((enemy ? 0.74 : 0.61) + 0.27 * guard, enemy ? 0.91 : 1.02, 1)
    shield.rotation.y = enemy ? -0.32 : 0.47 - 0.52 * guard
    shield.rotation.z =
      -(lean + offArm.upper.rotation.z + offArm.forearm.rotation.z) + 0.08 * breath + guard * 0.22
    if (!enemy) offArm.sleeve.renderOrder = order + (guard > 0.45 ? 6 : 13)
    if (scarf) scarf(t, walk, cut)
    for (const m of all) {
      m.color.setRGB(1 + hurt * 0.78, 1 - hurt * 0.35, 1 - hurt * 0.51)
    }
    blade.material.color.setRGB(1 + draw * 1.24, 1 + draw * 0.35, 1 - draw * 0.2)
    root.updateMatrixWorld()
    weapon.getWorldPosition(hand)
    weapon.localToWorld(tip.set(enemy ? 560 : 1044, enemy ? 0 : -63, 0))
    for (let i = 0; i < 2; i++) base.localToWorld(feet[i].set(cfg.ankle[i][0], 1508, 0))
  }
  return { root, base, animate, tip, hand, feet }
}
