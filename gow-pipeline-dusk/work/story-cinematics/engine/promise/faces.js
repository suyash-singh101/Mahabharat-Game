import { cel, path, paintFrom, exp, ease, mix, curve, sin, cos, PI, rad, joint } from './stage.js'

const princeOutline = `M1139 592 Q1125 573 1107 567 Q1119 603 1137 628 Q1107 627 1101 603 Q1075 598 1074 565 Q1057 560 1057 549 Q1061 565 1077 551 Q1070 531 1084 530 Q1062 524 1057 501 Q1034 496 1035 473 Q1028 496 1045 503 Q1025 517 1001 487 Q989 474 999 449 Q971 483 959 445 Q970 468 990 441 Q1004 434 997 415 Q989 388 1009 360 Q970 397 987 424 Q961 411 956 365 Q930 384 957 414 Q924 391 940 358 Q897 390 911 402 Q884 354 960 321 Q927 316 928 282 Q933 309 976 299 Q954 290 959 257 Q963 281 987 268 Q948 260 977 216 Q989 184 1032 186 Q984 194 1018 229 Q1046 207 1068 193 Q1086 185 1111 188 Q1069 158 1107 132 Q1142 111 1167 134 Q1129 119 1124 149 Q1121 170 1193 176 Q1246 181 1256 203 Q1253 155 1199 161 Q1277 132 1304 179 Q1376 183 1354 247 Q1429 191 1454 265 Q1426 232 1389 245 Q1454 251 1447 326 Q1474 381 1495 325 Q1510 356 1467 388 Q1518 421 1477 471 Q1489 443 1463 427 Q1457 495 1481 491 Q1479 525 1440 528 Q1456 552 1430 577 Q1444 548 1427 545 Q1433 603 1388 620 Q1413 595 1400 591 Q1390 625 1367 636 L1353 519 Q1343 515 1333 523 Q1325 552 1299 555 Q1151 608 1139 592Z`
const bhimaOutline = `M48 254 Q77 153 157 141 Q232 102 273 154 Q330 148 344 97 Q282 111 261 66 L275 -2 L696 -2 Q784 58 791 93 Q832 130 827 179 Q855 162 815 116 Q877 182 799 216 Q791 237 798 265 Q803 296 767 289 Q762 301 751 364 Q747 376 728 368 Q726 412 690 400 Q681 417 663 425 Q652 481 638 487 Q625 506 521 445 Q487 447 462 408 Q444 357 456 244 Q430 287 396 272 Q337 282 280 241 Q185 212 48 254Z`
const hair = '#271c21'
const dark = '#1f151a'
const blur = (x, y, a, b, s, r) => exp(-(((x - a) / s) ** 2 + ((y - b) / r) ** 2))
// A shallow sculpt rather than a flat face card. The bridge, eye sockets,
// mouth and jaw rotate together about the base of the skull.
function princeDepth(x, y) {
  return (
    108 * blur(x, y, 1180, 381, 224, 265) +
    44 * blur(x, y, 1149, 434, 41, 46) +
    18 * blur(x, y, 1163, 500, 72, 58) -
    22 * blur(x, y, 1204, 361, 42, 28) -
    11 * blur(x, y, 1083, 392, 31, 23) +
    11 * blur(x, y, 1257, 416, 60, 43)
  )
}
function bhimaDepth(x, y) {
  return (
    89 * blur(x, y, 533, 238, 260, 247) +
    26 * blur(x, y, 681, 276, 150, 120) -
    25 * blur(x, y, 720, 257, 42, 28) +
    11 * blur(x, y, 541, 214, 60, 62)
  )
}

function close(t, ...times) {
  let value = 0
  for (const t0 of times)
    value = Math.max(value, curve(t, t0 - 0.083, 0, t0, 1, t0 + 0.049, 1, t0 + 0.177, 0))
  return value
}

function eye(ctx, shape, shut, dx, dy) {
  const { l, r, top, low, crease, iris, size, color, weight } = shape
  // Upper and lower lids have different arcs and travel, drawn at each exposure.
  const lerp = (a, b, k) => a.map((v, i) => mix(v, b[i], k))
  const a = lerp(top, crease, shut),
    b = lerp(low, crease, shut)
  const rim = new Path2D()
  rim.moveTo(...l)
  rim.bezierCurveTo(...a, ...r)
  rim.bezierCurveTo(b[2], b[3], b[0], b[1], ...l)
  ctx.save()
  ctx.clip(rim)
  const gl = ctx.createLinearGradient(0, iris[1] - 11, 0, iris[1] + 18)
  gl.addColorStop(0, '#b86b4b')
  gl.addColorStop(0.68, color)
  gl.addColorStop(1, '#e59666')
  ctx.fillStyle = gl
  ctx.fill(rim)
  ctx.save()
  ctx.translate(iris[0] + dx, iris[1] + dy)
  ctx.rotate(0.45)
  const [w, h] = size
  const ink = ctx.createLinearGradient(-1, -h, 4, h)
  ink.addColorStop(0, '#18101a')
  ink.addColorStop(0.67, '#341b19')
  ink.addColorStop(1, '#70301d')
  ctx.beginPath()
  ctx.ellipse(0, 0, w, h, 0, 0, PI * 2)
  ctx.fillStyle = ink
  ctx.fill()
  ctx.strokeStyle = '#291618'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(-1, -2, w * 0.67, h * 0.69, 0, 0, PI * 2)
  ctx.fillStyle = '#180f14'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(w * 0.35, -0.48 * h, w * 0.155, 0, PI * 2)
  ctx.fillStyle = '#efae7a'
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(81,28,19,.51)'
  ctx.lineWidth = 2.7
  ctx.stroke(rim)
  ctx.restore()
  const lash = new Path2D()
  lash.moveTo(l[0] - 1, l[1] + 1)
  lash.bezierCurveTo(...a, r[0] + 1, r[1] + 1)
  const f = weight * (1 - 0.31 * shut)
  lash.bezierCurveTo(a[2] + 0.9 * f, a[3] - 0.99 * f, a[0] - 0.83 * f, a[1] - 1.44 * f, l[0] - 1, l[1] + 1)
  ctx.fillStyle = dark
  ctx.fill(lash)
}
const eyes = [
  {
    l: [1069, 409],
    r: [1123, 392],
    top: [1068, 380, 1094, 362],
    low: [1078, 419, 1100, 405],
    crease: [1086, 411, 1107, 401],
    iris: [1084, 392],
    size: [10.4, 15.3],
    color: '#df9266',
    weight: 6.3,
  },
  {
    l: [1191, 375],
    r: [1266, 362],
    top: [1195, 339, 1240, 339],
    low: [1205, 386, 1251, 378],
    crease: [1219, 383, 1250, 374],
    iris: [1210, 362],
    size: [13.1, 16.5],
    color: '#df926b',
    weight: 6.6,
  },
  {
    l: [680, 241],
    r: [738, 283],
    top: [699, 246, 735, 253],
    low: [701, 271, 718, 291],
    crease: [700, 267, 717, 280],
    iris: [726, 272],
    size: [9.6, 15.2],
    color: '#d3895e',
    weight: 4.5,
  },
]
function expression(root, art, boy) {
  const depth = boy ? princeDepth : bhimaDepth
  const bounds = boy ? [1042, 282, 255, 269] : [651, 189, 143, 116]
  const mark = cel(root, 25, bounds, null, { depth, dynamic: true, density: 1.45 })
  function repaint(c, d) {
    c.save()
    c.clip(new Path2D(d))
    c.drawImage(art.blink, 640, 184)
    c.restore()
  }
  return (t, attention, resolve) => {
    const blink = boy ? close(t, 2.245, 4.785) : close(t, 0.47, 3.96)
    const down = boy ? 1 - attention : 1 - ease(t, 0.44, 0.79)
    mark.redraw((c) => {
      if (boy) {
        // The eyes move before the head. Concern gives way to focus.
        const lid = Math.max(blink, down * 0.385)
        if (lid > 0.002 || down > 0.001) {
          repaint(
            c,
            'M1063 378 Q1093 352 1128 377 L1123 399 Q1098 425 1063 412 Z M1183 348 Q1225 321 1276 351 L1271 376 Q1245 394 1184 383 Z',
          )
          if (lid < 0.975) {
            // Hide the bottom stroke of the closed cel under the open eye.
            path(c, 'M1063 405 Q1092 405 1124 389 L1125 395 Q1082 421 1063 412Z', '#ac5131')
            path(c, 'M1183 373 Q1233 378 1269 358 L1268 365 Q1236 390 1184 382Z', '#b25434')
            eye(c, eyes[0], lid, down * 6, down * 10)
            eye(c, eyes[1], lid, down * 12, down * 13)
          }
        }
        const jaw = curve(t, 0, 1, 1, 1, 1.29, 0, 2.66, 0, 2.93, 1, 4.38, 1, 4.83, 0)
        if (jaw < 0.999) {
          repaint(c, 'M1118 463 Q1187 456 1222 474 L1213 539 L1131 540 Z')
          if (jaw > 0.03) {
            path(c, `M1126 500 Q1146 ${489 - 8 * jaw} 1206 484 Q1160 ${491 + 5 * jaw} 1126 500`, '#47221c')
            path(c, `M1144 493 Q1166 ${485 - 2 * jaw} 1193 486 Q1165 ${487 + 3 * jaw} 1144 495`, '#e4a782')
          }
        }
        if (resolve > 0.43) {
          // Change brow and eye cels during the downward blink of the nod.
          c.save()
          const region =
            resolve < 0.94
              ? 'M1048 345 Q1099 304 1199 298 L1269 304 L1290 344 L1221 342 L1182 358 L1132 381 L1088 369 L1050 382 Z'
              : 'M1048 345 Q1099 304 1199 298 L1269 304 L1290 344 L1270 390 L1126 424 L1066 422 Z'
          c.clip(new Path2D(region))
          c.drawImage(art.resolve, 1034, 276)
          c.restore()
        }
      } else {
        if (blink > 0.001 || down > 0.001) {
          repaint(c, 'M666 234 Q677 221 724 243 L750 263 L737 290 L699 290 Z')
          if (blink < 0.975) {
            path(c, 'M678 240 Q708 269 741 278 L735 288 Q710 285 678 240', '#a34f2e')
            eye(c, eyes[2], blink, -down * 6, -down * 10)
          }
        }
      }
    })
  }
}

function wisps(root, boy) {
  const strands = []
  const add = (x, y, d, col) => {
    const anchor = joint(root, x, y)
    cel(anchor.content, 24, [x - 157, y - 111, 310, 222], (c) => path(c, d, col))
    strands.push(anchor.pivot)
  }
  if (boy) {
    add(
      995,
      299,
      'M984 295 Q916 307 937 258 Q907 306 984 295 Z M993 305 Q924 327 922 276 Q918 329 993 305 Z',
      '#ffb764',
    )
    add(
      1113,
      182,
      'M1117 181 C1042 154 1102 103 1150 125 C1115 121 1061 143 1117 181 Z M1104 151 Q1080 128 1124 118 Q1077 130 1104 151',
      '#ffb55b',
    )
    add(989, 345, 'M988 320 C912 340 925 396 955 412 C932 387 938 348 988 320 Z', '#ef9c4f')
    add(1404, 348, 'M1383 319 C1422 365 1493 380 1490 317 C1502 387 1424 388 1383 319 Z', hair)
    add(1425, 408, 'M1443 388 Q1528 418 1471 471 Q1510 421 1443 388Z', hair)
    add(1319, 223, 'M1299 217 Q1345 140 1392 239 Q1338 155 1299 217Z', hair)
  } else {
    add(
      224,
      184,
      'M260 171 C198 69 126 97 138 146 C142 96 210 95 260 171 Z M217 129 Q155 64 142 114 Q161 69 217 129Z',
      '#f8aa58',
    )
    add(789, 153, 'M767 109 Q881 186 791 229 Q892 198 767 109 Z', hair)
  }
  return (t) =>
    strands.forEach((s, i) => {
      s.rotation.z = (boy ? 0.104 : 0.056) * sin(t * 4.6 - i * 0.95) + 0.034 * sin(7 * t + i * 2)
    })
}

export function head(root, art, boy) {
  const [x, y] = boy ? [1251, 551] : [473, 319]
  const { pivot, content } = joint(root, x, y, 54)
  const depth = boy ? princeDepth : bhimaDepth
  const bounds = boy ? [892, 94, 630, 574] : [28, -171, 851, 682]
  cel(
    content,
    22,
    bounds,
    (c) => {
      if (!boy) {
        // Extension of the crown above the camera aperture during the nod.
        c.save()
        c.translate(0, 2)
        c.scale(1, -1)
        paintFrom(art.contact, 'M275 0 Q318 71 431 87 Q606 109 696 0Z')(c)
        c.restore()
      }
      paintFrom(art.contact, boy ? princeOutline : bhimaOutline)(c)
    },
    { depth },
  )
  const act = expression(content, art, boy)
  const hairMotion = wisps(content, boy)
  return (t, attention, resolve) => {
    act(t, attention, resolve)
    hairMotion(t)
    if (boy) {
      const bowed = curve(t, 0, 0.67, 1.03, 1, 2.19, 0.88, 2.42, 0.96, 3.42, -0.045, 3.68, 0)
      const nod = curve(t, 4.54, 0, 4.99, 1, 5.57, -0.07, 5.94, 0)
      const lift = ease(t, 5.04, 5.68)
      pivot.rotation.set(
        rad(-9 * bowed - 8 * nod + lift * 2),
        rad(12 * bowed + 1.7 * nod - 4 * lift),
        rad(-18 * bowed - 10 * nod + lift * 1.4),
        'ZXY',
      )
      pivot.position.set(x + 13 * bowed - 7 * nod + 6 * lift, y + 23 * bowed + 12 * nod - 4 * lift, 54)
    } else {
      const turn = 1 - ease(t, 0.28, 1.84)
      const nod = curve(t, 0, 0, 1.4, 0, 2.16, 1, 2.89, 0, 3.68, 0, 4.03, 1, 4.55, -0.13, 4.92, 0)
      pivot.rotation.set(
        rad(5.5 * turn - 4 * nod),
        rad(-14 * turn + 1.8 * nod),
        rad(-12 * turn + 5.8 * nod),
        'ZXY',
      )
      pivot.position.set(x - 33 * turn + 4 * nod, y - 9 * turn + 4 * nod, 54)
    }
  }
}
