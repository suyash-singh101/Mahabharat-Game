import { cel, paintFrom, path, sin, cos, joint, ease } from './stage.js'

const tunic =
  'M -48 335 Q 16 295 83 261 Q 167 222 261 244 Q 374 291 421 421 L446 460 Q477 463 503 516 C566 557 592 730 596 941 L-48 941 Z'
const armour =
  'M804 941 L815 918 Q778 913 808 861 Q833 793 919 724 Q982 677 1046 683 Q1086 660 1152 684 L1337 690 L1365 686 Q1490 700 1672 877 L1672 941 Z'
const arrows =
  'M1436 687 L1464 605 L1458 559 L1467 533 L1470 546 L1474 524 L1482 504 L1491 530 L1504 500 L1508 517 L1520 495 Q1527 491 1527 501 L1517 526 L1531 516 L1523 548 L1544 523 Q1550 518 1550 527 L1539 551 L1565 540 L1559 561 L1551 570 L1557 570 L1544 607 L1510 628 L1489 681 Z'
const scarf =
  'M1361 689 C1405 662 1499 669 1558 627 C1596 554 1620 508 1672 481 L1672 829 Q1634 817 1611 816 Q1559 818 1526 803 Q1455 717 1361 691 Z'

export function bhimaBody(root, art) {
  // Back locks, neck and drapery overlap under the jaw as the head turns.
  cel(root, 6, [0, 63, 570, 480], (c) => {
    paintFrom(
      art.before,
      'M36 304 Q100 167 169 156 Q239 132 354 183 L509 210 L511 425 L430 488 L120 376 Z',
    )(c)
    path(c, 'M273 246 L391 184 L488 246 L509 437 L433 488 L379 378 Z', '#793931')
    paintFrom(art.before, 'M262 238 Q349 232 435 216 L465 268 L490 381 L494 439 L429 470 L342 360 Z')(c)
    path(c, 'M392 419 Q422 323 489 272 L480 300 Q424 364 392 419', '#7b372c')
  })
  cel(root, 7, [0, 195, 615, 835], (c) => {
    c.drawImage(art.before, 0, 898, 596, 43, 0, 939, 596, 91)
    paintFrom(art.before, tunic)(c)
  })
  const upper = joint(root, 183, 403)
  cel(
    upper.content,
    8,
    [0, 321, 395, 620],
    paintFrom(
      art.before,
      'M0 464 C94 338 268 307 323 458 Q377 581 308 682 Q340 728 296 838 L264 941 L0 941Z',
    ),
  )
  return upper.pivot
}

export function princeBody(root, art) {
  const quiver = joint(root, 1430, 703)
  cel(quiver.content, 10, [1430, 480, 150, 215], paintFrom(art.contact, arrows))
  // The scarf is a pinned cloth ribbon. Propagate a curved spine away from
  // the knot in arc-length coordinates, retaining the width of each section.
  const cloth = cel(root, 11, [1360, 478, 312, 360], paintFrom(art.contact, scarf), { segments: [52, 14] })
  const base = cloth.points.array.slice()
  cel(root, 12, [1050, 355, 460, 510], (c) => {
    path(c, 'M1107 526 Q1076 619 1147 630 L1353 621 Q1410 629 1393 476 L1373 405 L1122 408Z', '#291d24')
    path(
      c,
      'M1090 571 Q1087 606 1123 622 Q1098 628 1090 571 M1371 605 Q1393 600 1415 566 Q1408 612 1371 605',
      '#2c1f25',
    )
    const shade = c.createLinearGradient(1120, 0, 1380, 0)
    shade.addColorStop(0, '#ffad60')
    shade.addColorStop(0.14, '#cc693a')
    shade.addColorStop(0.46, '#a34732')
    shade.addColorStop(1, '#86402e')
    path(c, 'M1139 457 L1344 452 L1370 731 L1416 847 L1115 705 Q1153 632 1139 457', shade)
    path(c, 'M1138 488 L1357 492 L1334 557 Q1275 627 1221 651 L1138 599 Z', '#66302b')
    paintFrom(
      art.before,
      'M1139 596 L1222 645 Q1298 607 1353 518 L1370 747 L1413 826 L1101 706 Q1132 683 1135 638 Z',
    )(c)
  })
  cel(root, 13, [785, 642, 887, 368], (c) => {
    c.drawImage(art.before, 806, 894, 866, 47, 806, 939, 866, 70)
    c.save()
    c.clip(new Path2D(armour))
    c.drawImage(art.before, 0, 0)
    c.restore()
  })
  // The underside of the knot hides the cloth pin and overlaps the cuirass.
  cel(
    root,
    14,
    [1357, 675, 291, 266],
    paintFrom(art.before, 'M1363 692 Q1466 708 1559 815 L1633 941 L1484 941 Q1476 760 1363 692 Z'),
  )

  return (t, weight) => {
    quiver.pivot.rotation.z = 0.026 * sin(3.5 * t) + 0.045 * weight
    const gust = 0.24 + 0.76 * ease(t, 2.6, 4.8)
    const v = cloth.points
    const cols = 53
    let x = 1360,
      y = 0,
      z = 0
    for (let i = 0; i < cols; i++) {
      const a = i / 52,
        r = a * (2 - a),
        phase = t * 4.6 - 4.87 * a
      const angle = r * (0.25 * sin(phase) + 0.16 * sin(phase * 1.39) - gust * 0.15)
      const bend = 0.38 * r * cos(phase)
      if (i) {
        x += 6 * cos(angle) * cos(bend)
        y += 6 * sin(angle)
        z += 6 * cos(angle) * sin(bend)
      }
      for (let j = 0; j <= 14; j++) {
        const k = j * cols + i
        const offset = (j / 14 - 0.56) * r,
          fold = 0.7 * sin(phase + offset * 1.4) + 0.3 * cos(phase * 2 - offset)
        // The scarf continues past the picture edge.
        v.setXYZ(
          k,
          x + 61 * a * a + 11 * offset * fold,
          base[3 * k + 1] + y + 21 * offset * fold,
          z + 58 * offset * fold,
        )
      }
    }
    v.needsUpdate = true
  }
}
