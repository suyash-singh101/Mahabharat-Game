// Rig in the original paintings' coordinates. Every joint has its own
// pivot, so that the hilt, wrist and blade travel together in world space.
import * as T from 'three'

export function joint(parent, x, y, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}

// Bake an outline only once, then articulate the independent surfaces.
// The soft relief keeps the edge lighting on pauldrons and cloth as they turn.
export function piece(parent, image, order, bounds, origin, path, relief = 0) {
  const [x, y, w, h] = bounds
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.translate(-x, -y)
  if (path) ctx.clip(new Path2D(path))
  ctx.drawImage(image, 0, 0)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    alphaTest: 0.035,
  })
  mat.forceSinglePass = true
  const geo = new T.PlaneGeometry(w, h, 12, 12)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = geo.attributes.uv.getX(i),
      v = 1 - geo.attributes.uv.getY(i)
    p.setXYZ(
      i,
      x + w * u - origin[0],
      y + h * v - origin[1],
      relief * Math.sin(u * Math.PI) * Math.sin(v * Math.PI),
    )
  }
  const m = new T.Mesh(geo, mat)
  m.renderOrder = order
  parent.add(m)
  return m
}

// The plumes, tunic and quiver are cut around the adjoining joints. Overlap
// the joints inside the armour so a bent arm doesn't show a missing elbow.
export const prince = {
  pivot: [512, 622],
  neck: [531, 263],
  head: [[390, 2, 282, 275], 'M385 0H678V260L576 268Q514 240 477 256L384 228Z'],
  torso: [
    [316, 158, 355, 501],
    'M319 167H449L461 232L465 244L515 255L567 265L596 263L653 289L617 367L665 477L687 665H322V485L389 355L317 270Z',
  ],
  skirt: [
    [253, 638, 502, 334],
    'M395 642L609 642L776 919L721 950Q711 927 643 932L604 919L587 950L518 965L484 917L431 894L429 757L394 893L282 926L261 941H234V685Z',
  ],
  shoulder: [
    [340, 379],
    [681, 383],
  ],
  elbow: [
    [259, 580],
    [753, 589],
  ],
  palm: [
    [142, 796],
    [866, 807],
  ],
  upper: [
    [[200, 273, 235, 379], 'M260 273L381 289L411 344L382 417L369 489L268 646L201 602L224 468Z'],
    [[596, 276, 236, 384], 'M655 283L767 272L838 565L733 654L626 497L610 364L637 302Z'],
  ],
  lower: [
    [[76, 517, 271, 343], 'M219 550Q314 489 322 571L271 750L202 873H70V633Z'],
    [[685, 525, 248, 343], 'M708 550Q749 492 822 575L942 715V884H799L690 632Z'],
  ],
  hip: [
    [389, 792],
    [621, 791],
  ],
  knee: [
    [300, 1115],
    [688, 1112],
  ],
  ankle: [
    [241, 1380],
    [763, 1380],
  ],
  thigh: [
    [[224, 796, 280, 407], 'M397 798L507 912L390 1195L227 1155L227 984Z'],
    [[525, 798, 261, 413], 'M616 806L790 951V1134L701 1208L545 1089L513 928Z'],
  ],
  shin: [
    [[182, 1051, 224, 372], 'M274 1068Q316 1021 387 1090L343 1411L190 1393L191 1161Z'],
    [[577, 1055, 240, 351], 'M588 1074Q643 1043 747 1074L820 1394H692Z'],
  ],
  feet: [
    [[109, 1344, 182, 189], 'M211 1350L284 1341L286 1533H98V1417Z'],
    [[695, 1332, 209, 198], 'M701 1332L803 1359L904 1492V1541H711Z'],
  ],
}
export const captain = {
  pivot: [521, 665],
  neck: [514, 316],
  head: [[394, 0, 460, 337], 'M392 0H862V285L607 317L574 323L553 334L476 315L396 292Z'],
  torso: [
    [293, 274, 459, 427],
    'M320 284L423 273Q553 358 597 315L660 313L734 492L654 594L684 700H329L362 593L316 541Z',
  ],
  skirt: [
    [166, 672, 676, 463],
    'M360 683L662 673L853 964L785 1027L737 1040L703 980L688 1056L620 1118L561 986L496 1133L399 1073L396 975L356 1021L220 1036L158 1009Z',
  ],
  shoulder: [
    [317, 410],
    [725, 434],
  ],
  elbow: [
    [183, 623],
    [805, 655],
  ],
  palm: [
    [121, 847],
    [895, 856],
  ],
  upper: [
    [[93, 261, 386, 468], 'M128 296L412 256L468 379L391 409L337 516L286 604L217 716L107 682Z'],
    [[600, 284, 294, 454], 'M604 300L761 300L901 609L798 731L673 566L678 430Z'],
  ],
  lower: [
    [[58, 552, 224, 369], 'M98 623Q159 539 236 601L275 676L193 737L200 931H48Z'],
    [[716, 562, 245, 364], 'M732 638Q752 563 852 594L962 724V934L816 931L719 707Z'],
  ],
  hip: [
    [389, 805],
    [635, 809],
  ],
  knee: [
    [254, 1112],
    [731, 1124],
  ],
  ankle: [
    [204, 1405],
    [791, 1403],
  ],
  thigh: [
    [[149, 848, 305, 406], 'M346 859L449 920L398 1164L292 1252L154 1155L201 1047L282 972Z'],
    [[530, 850, 300, 415], 'M569 883L689 870L824 1090V1177L677 1264L541 1117Z'],
  ],
  shin: [
    [[142, 1072, 225, 381], 'M168 1164Q231 1021 356 1126L261 1450L140 1425Z'],
    [[602, 1083, 260, 380], 'M604 1141Q657 1067 771 1109L865 1427L719 1450Z'],
  ],
  feet: [
    [[92, 1360, 176, 167], 'M125 1371L261 1364L250 1528H92Z'],
    [[716, 1358, 224, 171], 'M716 1369L844 1364L943 1488V1532H717Z'],
  ],
}
