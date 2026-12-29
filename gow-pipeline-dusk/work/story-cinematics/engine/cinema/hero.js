import { faceRig } from './face.js'
import {
  shot,
  panel,
  node,
  layer,
  cel,
  joint,
  glow,
  piece,
  path,
  paintFrom,
  ridge,
  ease,
  curve,
  rad,
  sin,
  cos,
  silk,
} from './tools.js'

function sky(world, art, offset = 0) {
  const far = layer(world, -2150)
  cel(
    far,
    0,
    [-80, -160, 1850, 1250],
    (c) => {
      c.drawImage(art.horizon, -385, -87, 2302, 1063 + offset)
      const light = c.createRadialGradient(15, -20, 0, 26, -20, 710)
      light.addColorStop(0, '#ffd28381')
      light.addColorStop(1, '#ffb26200')
      c.fillStyle = light
      c.fillRect(-50, -30, 851, 723)
    },
    { density: 1 },
  )
  return far
}

export function grasp(art) {
  return shot((world) => {
    sky(world, art, 148)
    const far = panel(world, -120),
      arm = panel(world, 180)
    const cloth = silk(
      far,
      1,
      [0, 0, 836, 470],
      art.silk,
      'M0 272 C95 264 121 158 239 150 C312 146 370 132 417 88 Q482 19 598 29 Q632 27 663 0 L836 0 L836 42 C737 72 726 180 586 170 C465 164 470 273 324 265 C222 261 226 321 132 343 Q79 382 0 361Z',
      { reverse: true, strength: 0.44 },
    )
    const shoulder = joint(arm, 814, 251)
    const shaft = joint(shoulder.content, 368, 286)
    piece(
      shoulder.content,
      3,
      [372, 0, 464, 470],
      art.hero,
      'M379 195 L485 243 L655 209 L717 101 L762 0 H836 V470 H563 L662 402 L452 399 L383 346Z',
    )
    piece(
      shaft.content,
      5,
      [174, 0, 318, 470],
      art.hero,
      'M191 0 L281 0 L322 144 L376 152 L456 237 Q507 352 447 384 L395 389 L425 470 H310 L287 387 Q250 390 247 346 Q218 327 224 295 Q196 263 215 247 Q179 213 225 166 L232 144Z',
    )
    const flash = glow(shoulder.content, 6, 549, 244, 74, '#ffcc696f')
    return (t) => {
      const k = ease(t, 28.41, 29.74)
      cloth(t)
      shoulder.pivot.rotation.z = rad(-6 + 12 * k)
      shaft.pivot.rotation.z = rad(7 - 14 * k)
      flash.material.opacity = sin(k * 3.1)
      return [1.32 + 0.068 * k, -69 - 57 * k, -24]
    }
  })
}
export function back(art) {
  return shot((world) => {
    const far = sky(world, art, -84)
    const body = panel(world, 43, 836),
      head = joint(body, 1374, 226)
    const bow = joint(body, 978, 447)
    const relief = ridge(1370, 126, 138, 143)
    piece(
      body,
      3,
      [1103, 140, 547, 330],
      art.hero,
      'M1155 470 L1160 458 Q1111 459 1139 420 Q1079 397 1163 351 Q1203 295 1332 265 L1427 223 L1478 304 L1510 306 L1534 247 L1556 182 L1588 173 L1609 210 L1629 193 L1602 262 L1558 331 L1595 359 L1592 470Z',
    )
    piece(
      head.content,
      4,
      [1211, 0, 334, 307],
      art.hero,
      'M1322 276 L1311 223 L1282 202 L1264 160 Q1215 136 1234 93 Q1202 53 1262 6 L1430 4 Q1502 10 1498 64 Q1560 111 1512 142 Q1514 188 1457 223 L1429 264Z',
      { depth: (x, y) => 52 * relief(x, y) },
    )
    const wave = silk(
      body,
      6,
      [1260, 244, 412, 226],
      art.hero,
      'M1260 289 Q1322 252 1433 338 L1549 376 Q1629 337 1672 262 L1672 470 L1461 470 Q1346 322 1260 289Z',
    )
    piece(
      bow.content,
      4,
      [850, 188, 165, 282],
      art.hero,
      'M852 226 Q857 180 886 201 Q960 266 999 432 L1010 470 H949 Q932 307 866 222Z',
    )
    return (t) => {
      const k = ease(t, 29.6, 31.43)
      head.pivot.rotation.set(-0.08, rad(-2 - 14 * k), rad(6 - 13 * k))
      bow.pivot.rotation.z = rad(-22 + 28 * k)
      far.position.x = -879 + 52 * k
      wave(t, 0.68)
      return [1.118 + 0.11 * k, 48 + 72 * k, 9]
    }
  })
}
const contour = `M856 449 Q864 427 839 404 Q797 452 773 376 Q750 359 782 327 Q720 308 730 272 Q746 242 762 203 Q680 212 701 168 Q715 117 776 82 Q751 34 832 25 Q883 -9 990 2 L1129 0 Q1243 19 1274 55 Q1366 103 1335 200 Q1401 272 1362 313 Q1347 378 1380 394 Q1359 449 1327 451 Q1359 540 1243 591 L1212 451 Q1185 504 1139 510 Q1003 553 973 535 Q912 511 907 470 Q879 477 883 448 Z`
function closeUp(art, mode) {
  return shot((world) => {
    const img = art.prince
    const far = sky(world, art)
    const body = node(layer(world, 30))
    const head = joint(body, 1095, 483, 44),
      bow = joint(layer(world, 480), 249, 784)
    const wind = silk(
      body,
      2,
      [1222, 361, 450, 512],
      img,
      'M1227 656 Q1352 623 1497 562 Q1588 418 1672 381 L1672 842 Q1580 834 1442 790Z',
    )
    const quiver = joint(body, 1380, 660)
    piece(
      quiver.content,
      1,
      [1320, 405, 192, 263],
      img,
      'M1328 643 L1360 562 L1350 522 L1372 426 L1381 439 L1391 417 L1400 442 L1414 421 L1439 410 L1431 463 L1459 438 L1452 478 L1487 464 L1458 552 L1412 598 L1404 662Z',
    )
    // The collar conceals the lower neck pivot. The jaw, ears and nape can
    // turn over it while the shoulder, silk, bow and quiver move independently.
    cel(
      body,
      3,
      [500, 356, 1172, 638],
      (c) => {
        path(
          c,
          'M860 390 L920 484 Q886 564 937 572 Q904 556 924 528 Q925 590 968 589 L1254 584 Q1341 526 1312 372Z',
          '#261a24',
        )
        path(c, 'M953 431 L1226 385 L1255 786 L955 693Z', '#8a3e2c')
        path(c, 'M956 478 L1225 419 L1182 541 L1068 612 L950 531Z', '#572728')
        paintFrom(
          img,
          'M570 941 Q497 939 553 879 Q595 818 637 783 Q644 720 789 666 Q811 620 923 642 L950 625 L956 535 Q1013 591 1063 606 L1223 443 L1242 650 L1317 665 L1493 778 L1662 941Z',
        )(c)
      },
      { density: 1 },
    )
    piece(
      bow.content,
      20,
      [0, 0, 394, 941],
      img,
      'M0 0 L10 0 Q143 147 195 456 L222 554 Q261 757 375 941 H241 Q163 769 129 566 L104 470 Q72 198 0 77Z',
    )
    const cran = ridge(1038, 257, 284, 272),
      tip = ridge(966, 345, 40, 49),
      jaw = ridge(997, 474, 133, 88)
    const depth = (x, y) => cran(x, y) * 103 + tip(x, y) * 40 + jaw(x, y) * 22
    const act = faceRig(
      head.content,
      5,
      [651, -156, 778, 774],
      (c) => {
        c.save()
        c.translate(0, 4)
        c.scale(1, -1)
        paintFrom(img, 'M859 0 Q928 124 1141 0Z')(c)
        c.restore()
        paintFrom(img, contour)(c)
      },
      depth,
      'prince',
    )
    const wisps = [
      [808, 231, 'M809 199 C750 245 683 192 748 139 Q687 197 809 199Z', '#ffb55e'],
      [793, 180, 'M804 147 Q738 88 775 41 Q720 92 804 147Z', '#fdac54'],
      [840, 264, 'M813 230 Q693 298 680 232 Q679 305 813 230Z', '#ef9851'],
      [1290, 248, 'M1298 208 Q1426 267 1381 182 Q1444 285 1298 208Z', '#271b24'],
      [1270, 368, 'M1329 306 Q1416 388 1333 382 Q1438 394 1329 306Z', '#291e23'],
    ].map(([x, y, d, col]) => {
      const j = joint(head.content, x, y)
      cel(j.content, 7, [x - 190, y - 175, 372, 320], (c) => path(c, d, col), { density: 1 })
      return j.pivot
    })
    const flare = glow(body, 22, 40, 37, 530, '#ffbc5d50')
    return (t, voice) => {
      const k = ease(t, 31.25, 36.97),
        low = curve(
          t,
          31.3,
          0.39,
          32.38,
          0,
          33.31,
          0.135,
          34.21,
          0.025,
          35.9,
          0.32,
          37.07,
          0.51,
          39.92,
          0.62,
          40.55,
          0.14,
          41.12,
          0.12,
          42.28,
          0.34,
          43.5,
          0.94,
          49.49,
          0.52,
          50.18,
          0,
          51.14,
          -0.21,
        )
      const ask = ease(t, 40, 43.6)
      const turn = curve(
        t,
        31.29,
        1,
        32.45,
        0,
        35.2,
        -0.22,
        37,
        0.27,
        39.85,
        0.72,
        41.18,
        0.02,
        43.56,
        0.14,
        49.48,
        0,
        51.12,
        -0.86,
      )
      body.position.x = mode === 'reveal' ? k * 4 : 0
      const accent = curve(
        t,
        32.7,
        0,
        33.01,
        -0.6,
        33.31,
        0.38,
        34.19,
        0,
        34.74,
        -0.47,
        35.32,
        0.36,
        36.12,
        -0.39,
        36.9,
        0,
        40.05,
        0,
        40.39,
        -0.48,
        40.82,
        0.31,
        41.45,
        -0.43,
        41.84,
        0.58,
        42.61,
        -0.14,
        43.26,
        0.41,
        49.51,
        0,
        49.79,
        0.38,
        50.36,
        -0.41,
        50.91,
        0.28,
        51.16,
        0,
      )
      head.pivot.rotation.set(
        rad(-11 * low - 3.1 * accent),
        rad(14 * turn + accent),
        rad(-14 * low + 2.4 * turn - 1.3 * accent),
        'ZXY',
      )
      head.pivot.position.set(1095 - 12 * turn, 480 + 27 * low + 6 * accent, 44)
      act(t, voice)
      bow.pivot.rotation.z = rad(-2.2 + 2 * sin(t * 1.65) - 5 * low + 11 * ease(t, 49.56, 51.12))
      quiver.pivot.rotation.z = 0.043 * sin(t * 2.3) + 0.057 * low
      wind(t, 0.84 + 0.2 * sin(1.77 * t))
      wisps.forEach((s, i) => (s.rotation.z = 0.134 * sin(t * 5 - i)))
      flare.material.opacity = 0.58 + 0.29 * sin(t * 1.8)
      far.position.x = -876 + 35 * sin(t * 0.64)
      if (mode === 'fear') return [1.41 + 0.09 * ask, 132 + 68 * ask, -60 + 96 * low]
      if (mode === 'answer') return [1.235, 94, -9]
      return [1.091 + 0.102 * k, 44 * k, 31 - 28 * k]
    }
  })
}
export const prince = (art) => closeUp(art, 'reveal')
export const fear = (art) => closeUp(art, 'fear')
export const answer = (art) => closeUp(art, 'answer')

export function profile(art) {
  return shot((world) => {
    sky(world, art, 90)
    const side = panel(world, 0, 0, 470),
      img = art.hero
    const head = joint(side, 508, 691, 27)
    const cheek = ridge(355, 678, 196, 142),
      depth = (x, y) => 43 * cheek(x, y)
    cel(side, 2, [350, 575, 325, 288], (c) =>
      path(c, 'M401 672 L451 794 L524 854 L635 743 L596 603 L445 594 Z', '#652c24'),
    )
    piece(
      side,
      3,
      [347, 560, 489, 380],
      img,
      'M365 940 L492 883 L463 812 L515 735 L547 654 L602 646 L694 770 L792 699 L836 697 L836 940Z',
    )
    const act = faceRig(
      head.content,
      5,
      [51, 471, 661, 404],
      paintFrom(
        img,
        'M117 471 H651 Q722 540 675 618 L692 650 Q650 712 624 708 Q544 696 519 660 Q500 712 494 751 L411 839 Q377 876 355 819 Q352 809 340 811 Q332 810 332 798 Q316 797 315 782 L304 775 Q263 780 267 738 L256 692 Q212 754 233 693 Q166 722 145 657 Q45 698 87 621 Q63 531 117 471Z',
      ),
      depth,
      'profile',
    )
    const sun = glow(side, 8, 44, 486, 285, '#ffad6150')
    return (t, voice) => {
      const k = ease(t, 37.04, 39.94),
        swallow = curve(t, 37.03, 0, 38.1, 0.93, 38.7, 0.58, 39.61, 1)
      head.pivot.rotation.z = rad(5 - 9 * swallow)
      head.pivot.position.y = 676 + 22 * k
      act(t, voice)
      sun.material.opacity = 0.5 + 0.46 * k
      return [1.241 + 0.062 * k, -51 - 58 * k, 53]
    }
  })
}

export function resolve(art) {
  return shot((world) => {
    sky(world, art, 120)
    const body = panel(world, 0, 836, 470),
      img = art.hero
    const face = joint(body, 1315, 747, 20),
      arm = joint(body, 1101, 883)
    cel(body, 0, [1001, 514, 670, 427], (c) => {
      path(c, 'M1192 605 Q1191 806 1301 769 L1424 744 L1453 609Z', '#281b24')
      path(c, 'M1366 654 L1433 620 L1410 757 L1373 789Z', '#281b24')
      path(c, 'M1201 686 L1262 808 L1365 894 L1396 683Z', '#853b29')
      path(c, 'M1262 890 L1420 844 L1671 906 L1671 941 L1091 941Z', '#3a2736')
    })
    const wind = silk(body, 1, [1390, 739, 282, 202], img, 'M1391 845 L1541 811 Q1599 749 1672 745 V941 H1488Z')
    piece(
      body,
      2,
      [972, 580, 626, 361],
      img,
      'M983 939 Q968 705 1198 772 L1249 735 L1262 606 L1373 621 L1403 824 L1477 818 L1483 749 L1539 701 L1556 724 L1567 782 L1528 827 L1458 940Z',
    )
    const relief = ridge(1323, 674, 147, 134),
      depth = (x, y) => 50 * relief(x, y)
    const act = faceRig(
      face.content,
      5,
      [1060, 471, 495, 338],
      paintFrom(
        img,
        'M1127 471 H1473 Q1496 503 1492 535 Q1544 545 1523 591 L1506 602 Q1538 627 1484 645 Q1529 671 1475 691 Q1489 742 1401 772 L1408 701 Q1375 807 1317 795 Q1289 796 1243 732 L1223 760 Q1181 752 1181 700 Q1148 689 1172 680 Q1125 685 1139 642 Q1096 650 1105 611 Q1051 600 1114 555 Q1081 531 1127 471Z',
      ),
      depth,
      'resolve',
    )
    cel(arm.content, 9, [920, 174, 210, 433], (c) => {
      path(c, 'M1070 179 L1112 180 L1015 490 L957 490Z', '#432323')
      path(c, 'M1070 179 L1080 183 L972 489 L957 490Z', '#e29643')
    })
    piece(
      arm.content,
      10,
      [841, 471, 327, 470],
      img,
      'M851 941 L880 817 L859 727 L872 657 L911 629 L964 471 H1019 L984 631 Q1040 655 990 729 L991 792 L1153 896 L1151 941Z',
    )
    return (t, voice) => {
      const k = ease(t, 51.11, 52.72)
      wind(t, 1.5)
      arm.pivot.rotation.set(0, rad(23 - 23 * k), rad(-15 + 16 * k), 'ZXY')
      arm.pivot.position.y = 1019 - 136 * k
      // Gather breath before "मैं", accent "मार्ग", then hold his gaze.
      const nod = curve(
        t,
        51.16,
        0,
        51.48,
        0.43,
        51.85,
        -0.48,
        52.22,
        0.79,
        52.54,
        0.38,
        52.83,
        0.57,
        53.28,
        0.18,
      )
      face.pivot.rotation.set(rad(-5 + 6 * k - 4 * nod), rad(-14 + 15 * k), rad(-4 + 4 * k + 0.71 * nod))
      face.pivot.position.y = 745 + 5 * nod
      act(t, voice)
      return [1.26 - 0.127 * k, 95 - 52 * k, 36 - 27 * k]
    }
  })
}
