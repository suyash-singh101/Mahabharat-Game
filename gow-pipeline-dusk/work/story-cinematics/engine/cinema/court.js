import { articulation } from './dialogue.mjs'
import { faceRig } from './face.js'
import {
  W,
  H,
  shot,
  panel,
  layer,
  piece,
  plate,
  node,
  joint,
  cel,
  glow,
  paintFrom,
  path,
  curve,
  ease,
  rad,
  sin,
  cos,
  ridge,
} from './tools.js'

export function flame({ court, room }) {
  return shot((world) => {
    plate(panel(world, -1320), room, [1, 1, 833, 467])
    const lamp = panel(world, 370)
    piece(
      lamp,
      4,
      [527, 310, 252, 157],
      court,
      'M530 332 Q537 327 637 324 L644 311 L650 312 L646 324 Q786 321 765 344 C731 379 732 391 694 404 L719 426 L718 470 L585 470 L583 426 L602 403 Q563 395 542 349 L530 344Z',
    )
    const light = glow(lamp, 6, 648, 304, 108, '#ff8e3566')
    const fire = cel(lamp, 7, [614, 233, 79, 89], null, { dynamic: true, density: 2 })
    return (t, take) => {
      const bend = 4 * sin(8 * t) + 2 * cos(14 * t) - 8 * ease(t, 0.95, 1.5)
      const tip = 279 + 3 * sin(13.2 * t) + 5 * cos(7 * t)
      light.material.opacity = 0.91 + 0.083 * sin(11 * t)
      fire.redraw((c) => {
        c.shadowColor = '#f0520a'
        c.shadowBlur = 14
        path(c, `M643 317 Q635 306 ${652 + bend} ${tip} Q${656 + bend} 308 650 318Z`, '#ffb24a')
        path(c, `M644 316 Q642 302 ${651 + bend} ${tip + 6} Q655 308 649 317Z`, '#ffffc2')
        path(c, 'M641 318 L647 310 L649 318Z', '#582322')
      })
      const k = ease(t, -0.4, 1.65)
      return [1.08 + 0.118 * k, 38 + 55 * k, 20 + 25 * k]
    }
  })
}

export function courtWide({ courtWide, throne }) {
  return shot((world) => {
    plate(layer(world, -1040), throne)
    const front = layer(world, 410),
      sage = joint(front, 177, 817)
    const head = joint(sage.content, 258, 478)
    piece(
      head.content,
      6,
      [128, 242, 288, 292],
      courtWide,
      'M141 499 L175 448 Q145 443 159 405 Q140 350 197 335 Q233 277 299 272 Q358 283 373 331 Q401 359 390 381 Q402 425 358 438 L302 517 L204 520Z',
    )
    const hands = joint(sage.content, 365, 611)
    piece(
      hands.content,
      7,
      [307, 486, 111, 158],
      courtWide,
      'M319 561 L354 507 L364 509 Q384 486 393 515 L396 577 L383 626Z',
    )
    piece(
      sage.content,
      9,
      [0, 452, 483, 489],
      courtWide,
      'M0 604 L43 531 L96 494 Q251 453 301 514 L388 599 Q406 637 402 678 L431 867 L457 941 H0Z',
    )
    const opening = cel(layer(world, -1040), 3, [1357, 277, 53, 41], null, { dynamic: true, density: 2 })
    const shaft = glow(front, 10, 105, 34, 690, '#ffab471f')
    return (t, take) => {
      const k = ease(t, 1.22, 4.25),
        bow = curve(t, 1.3, -0.24, 2.6, 1, 3.38, 0.81, 4.1, 0.22)
      head.pivot.rotation.z = rad(-6 + bow * 12)
      sage.pivot.rotation.z = rad(bow * 2.7)
      sage.pivot.position.set(164 + 12 * k, 824 + 11 * bow, 0)
      hands.pivot.position.y = 630 - 37 * ease(t, 1.4, 2.6)
      hands.pivot.rotation.z = rad(9 - 12 * bow)
      shaft.material.opacity = 0.54 + 0.4 * k
      const { width, open } = take?.speech?.('Dhritarashtra') ?? articulation('Dhritarashtra', t)
      opening.redraw((c) => {
        const lo = 1388 - 8 * width,
          hi = 1388 + 8 * width
        path(c, `M${lo} 291 Q1387 287 ${hi} 292 Q1387 ${288 + 10 * open} ${lo} 291Z`, '#4d211b')
      })
      return [1.02 + 0.079 * k, 4 + 24 * k, -5 - 18 * k]
    }
  })
}

export function grip({ court, room }) {
  return shot((world) => {
    plate(panel(world, -500, 836), room, [838, 1, 831, 467])
    const arm = panel(world, 190, 836),
      wrist = joint(arm, 1491, 126)
    piece(
      wrist.content,
      3,
      [1096, 24, 475, 237],
      court,
      'M1106 193 L1120 110 L1205 60 L1243 61 Q1261 35 1310 52 L1371 71 Q1519 4 1564 110 Q1576 178 1527 219 Q1439 137 1378 172 L1303 199 L1239 224 L1107 217Z',
    )
    const joints = [
      [1126, 157, 'M1117 136 L1145 162 L1137 231 Q1115 256 1105 228 L1103 177Z'],
      [1160, 144, 'M1150 115 L1183 133 L1176 233 Q1169 263 1135 242 L1134 193Z'],
      [1212, 140, 'M1201 113 Q1234 106 1256 136 L1219 233 Q1207 264 1175 242 L1178 183Z'],
      [1320, 139, 'M1304 122 L1361 148 L1317 173 L1264 238 Q1227 249 1230 224 L1253 163Z'],
    ].map(([x, y, d], i) => {
      const j = joint(wrist.content, x, y)
      piece(j.content, 5 + i, [1091, 94, 289, 180], court, d)
      return j.pivot
    })
    const sparkle = glow(wrist.content, 11, 1248, 84, 25, '#ffbb739f')
    return (t, take) => {
      const k = ease(t, 4.06, 5.84)
      wrist.pivot.rotation.z = rad(curve(t, 4, 4.9, 4.65, -0.24, 5.45, 0))
      joints.forEach(
        (finger, i) =>
          (finger.rotation.z = rad(curve(t, 4, -7 + i * 5, 4.6 + i * 0.046, 1.52, 4.94 + i * 0.052, 0))),
      )
      sparkle.material.opacity = curve(t, 4, 0, 4.68, 0.88, 4.95, 0)
      return [1.06 + 0.11 * k, -12 - 21 * k, -14 - 31 * k]
    }
  })
}

export function demand({ court, room }) {
  return shot((world) => {
    plate(panel(world, -720, 0, 470), room, [1, 471, 834, 468])
    const king = panel(world, 30, 0, 470),
      sage = panel(world, 600, 0, 470)
    const foreground = joint(sage, 61, 829)
    piece(
      foreground.content,
      13,
      [0, 471, 329, 469],
      court,
      'M0 471 L216 471 Q310 500 295 579 Q322 658 268 684 L210 758 L278 848 L302 940 H0Z',
    )
    const torso = joint(king, 665, 881)
    piece(
      torso.content,
      3,
      [307, 635, 529, 305],
      court,
      'M318 940 L329 862 L393 813 L430 760 Q437 685 531 678 L604 646 L762 650 Q813 665 836 698 V940Z',
    )
    const neck = joint(torso.content, 642, 660, 20)
    const relief = ridge(627, 600, 94, 97),
      depth = (x, y) => 42 * relief(x, y)
    const act = faceRig(
      neck.content,
      4,
      [513, 471, 251, 352],
      paintFrom(
        court,
        'M529 684 L557 627 L587 562 L603 524 L631 502 L686 477 Q760 517 708 606 Q734 602 756 652 L704 649 L677 706 L560 811 Q511 713 529 684Z',
      ),
      depth,
      'demand',
    )
    const palm = joint(torso.content, 405, 834)
    piece(
      palm.content,
      8,
      [279, 681, 173, 229],
      court,
      'M350 854 L289 775 Q274 713 305 731 L324 750 L350 746 L331 707 Q330 681 349 692 L396 780 Q445 834 419 877 L383 892Z',
    )
    return (t, take) => {
      const reach = curve(t, 5.51, 0, 6.54, 0.95, 7.13, 0.8, 7.82, 1, 9.94, 0.23)
      const emphasis = curve(t, 5.6, 0, 6.5, 0.58, 7.17, 0.3, 8.2, 1, 9.51, 0.48)
      neck.pivot.rotation.set(rad(-7 * emphasis), rad(-8 + 8 * reach), rad(4 - 10 * emphasis), 'ZXY')
      neck.pivot.position.x = 647 - 13 * emphasis
      torso.pivot.rotation.z = rad(-4 * emphasis)
      palm.pivot.rotation.z = rad(-34 + 41 * reach)
      palm.pivot.position.set(406 - 4 * reach, 840 - 6 * reach, 0)
      foreground.pivot.rotation.z = rad(-2 + 4 * ease(t, 7.3, 9.9))
      act(t, take)
      return [1.18 + 0.1 * ease(t, 5.5, 10), 115 + 30 * emphasis, 19]
    }
  })
}

export function question({ room, court }) {
  return shot((world) => {
    const far = panel(world, -900, 836, 470)
    plate(far, court, [838, 471, 830, 468])
    const body = panel(world, 100, 836, 470)
    const face = joint(body, 1294, 815, 55)
    const cheek = ridge(1281, 688, 241, 225),
      nose = ridge(1254, 683, 56, 70)
    const depth = (x, y) => 108 * cheek(x, y) + 42 * nose(x, y)
    const act = faceRig(
      face.content,
      3,
      [999, 471, 673, 470],
      paintFrom(
        room,
        'M1083 471 L1490 471 L1491 549 L1667 547 L1669 588 Q1482 643 1486 712 Q1604 755 1477 941 H1053 Q1054 824 1123 765 Q1040 760 1092 653 L1072 546Z',
      ),
      depth,
      'king',
    )
    return (t, take) => {
      const k = ease(t, 24.67, 28.44),
        ask = curve(t, 24.7, 0, 25.76, 0.5, 26.52, 0.21, 27.38, 1, 28.4, 0.92)
      const lift = curve(t, 25, 0, 25.88, 0.41, 26.35, 0, 26.94, -0.33, 27.39, 1, 27.84, 0.27, 28.4, 0.42)
      face.pivot.rotation.set(rad(-4 * ask + 3 * lift), rad(-3 + 7 * ask), rad(-3.6 + 5 * ask - 0.7 * lift))
      face.pivot.position.y = 802 + 24 * ask - 7 * lift
      act(t, take)
      return [1.24 + 0.188 * k, 62, -16 - 42 * ask]
    }
  })
}

export function witness({ sage, palace }) {
  return shot((world) => {
    const room = layer(world, -1300)
    cel(
      room,
      0,
      [0, 0, W, H],
      (c) => {
        c.translate(W, 0)
        c.scale(-1, 1)
        c.filter = 'blur(5px)'
        c.drawImage(palace, -96, -64, 2050, 1059)
        c.filter = 'none'
        c.fillStyle = '#3025414c'
        c.fillRect(0, 0, W, H)
      },
      { density: 1 },
    )
    const body = layer(world, 65),
      mask = joint(body, 518, 523, 48)
    cel(body, 1, [189, 330, 310, 420], (c) => {
      path(c, 'M343 341 L207 605 L373 687 L414 375Z', '#312d46')
      path(c, 'M370 378 L225 619 L289 649Z', '#49415c')
      path(c, 'M401 377 L391 577 L473 485Z', '#271c26')
    })
    cel(body, 2, [0, 368, 1100, 592], (c) => {
      path(c, 'M346 742 L469 408 L799 480 L676 874 H954 V942 H20V650Z', '#7c3727')
      paintFrom(sage, 'M0 632 Q166 503 363 648 L489 425 L763 621 L744 662 L1032 878 L1044 942 H0Z')(c)
      path(c, 'M680 874 L739 662 L1007 895 L1028 948 L590 946Z', '#29233e')
      path(c, 'M669 908 L744 702 L759 828 L997 893 L953 941 L679 941Z', '#3e3651')
    })
    const palms = joint(body, 849, 922)
    piece(
      palms.content,
      8,
      [708, 720, 276, 221],
      sage,
      'M715 941 L747 862 L809 769 L828 771 Q883 697 907 783 Q930 782 929 847 Q944 846 953 941Z',
    )
    const face = ridge(689, 299, 306, 296),
      tip = ridge(822, 399, 66, 56)
    const depth = (x, y) => 119 * face(x, y) + 45 * tip(x, y)
    cel(
      mask.content,
      3,
      [362, -197, 584, 248],
      (c) => {
        c.translate(0, 6)
        c.scale(1, -1)
        paintFrom(sage, 'M483 0 Q683 235 882 0Z')(c)
      },
      { depth },
    )
    const act = faceRig(
      mask.content,
      4,
      [170, 0, 862, 655],
      paintFrom(
        sage,
        'M202 585 L269 445 Q186 439 193 327 Q221 238 339 260 Q285 211 353 157 Q382 39 481 0 H895 L921 75 Q1017 91 965 192 L973 234 Q952 257 918 353 L929 393 L897 485 L883 594 Q868 694 675 610 L552 538 L498 434 L390 529 L368 633Z',
      ),
      depth,
      'witness',
    )
    const drop = cel(mask.content, 8, [669, 250, 93, 210], null, { dynamic: true, depth })
    const loose = joint(mask.content, 951, 198, 32)
    piece(
      loose.content,
      5,
      [923, 175, 99, 318],
      sage,
      'M953 189 Q982 234 1008 285 Q1008 330 948 342 C936 413 1006 414 926 491 Q923 463 958 433 Q968 411 934 385 Q926 339 982 313 Q1017 294 948 231Z',
    )
    return (t, take) => {
      const rise = ease(t, 10, 11.42),
        grief = curve(t, 10, 0, 11.5, 0.18, 12.22, 0.66, 13.39, 0, 14.94, 0.75)
      mask.pivot.rotation.set(
        rad(-10 + 10 * rise - 3 * grief),
        rad(8 - 8 * rise),
        rad(8 * (1 - rise) + 5 * grief),
        'ZXY',
      )
      mask.pivot.position.set(503 + 15 * rise, 534 - 12 * rise + 14 * grief, 48)
      palms.pivot.position.y = 922 + 211 * ease(t, 11.29, 13.56)
      palms.pivot.rotation.z = rad(-4 + 12 * grief)
      act(t, take)
      loose.pivot.rotation.z = 0.036 * sin(t * 4) + 0.08 * grief
      const roll = ease(t, 12.16, 15.25)
      drop.redraw((c) => {
        c.save()
        c.translate(700 - 9 * roll, 293 + 124 * roll)
        path(c, 'M-4 0 Q-1 -3 1 -9 Q10 6 1 6 Q-4 6 -4 0Z', '#ffd19675')
        path(c, 'M-2 1 L1 0 L1 4 L-2 3Z', '#fff3c9')
        c.restore()
      })
      const k = ease(t, 10, 15.3)
      return [1.16 + 0.117 * k, -51 - 47 * k, 16 - 71 * k]
    }
  })
}
