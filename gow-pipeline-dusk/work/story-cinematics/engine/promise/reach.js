import { layer, cel, joint, paintFrom, path, ease, curve, rad, mix } from './stage.js'

const sleeve = `M117 941 Q120 866 150 822 Q198 746 311 758 C402 762 430 806 631 781 Q640 763 654 763 L710 757 Q725 756 720 768 Q691 846 731 905 L646 941 Z`
const palm = `M680 811 L842 655 Q852 643 862 641 Q895 644 941 624 L969 617 L970 715 L944 727 L887 749 Q881 767 860 777 Q818 849 784 885 Q757 899 715 902 L683 883 Z`
const fingers = [
  [961, 638, 'M914 634 L960 618 Q967 615 978 620 L1040 640 L1086 676 L1064 693 L930 657 Z'],
  [
    958,
    661,
    'M909 646 L966 631 Q974 630 986 636 L1037 656 L1092 686 Q1104 698 1090 709 Q1082 716 1064 705 L1024 684 L931 665 Z',
  ],
  [
    951,
    679,
    'M903 670 L953 650 Q964 646 976 655 L1032 679 L1077 709 Q1090 720 1073 734 Q1063 741 1044 731 L1008 714 L930 688 Z',
  ],
  [
    922,
    709,
    'M878 710 L935 683 Q942 680 957 685 L1005 700 L1045 730 Q1054 742 1041 754 Q1026 764 976 738 L933 733 Q892 758 871 747 Z',
  ],
]
const armOutline =
  'M804 941 L815 918 Q778 913 808 861 Q833 793 919 724 Q982 677 1046 683 Q1086 660 1152 684 L1230 791 L1190 940 Z'

export function reach(world, prince, art) {
  const arm = layer(world, 315)
  const elbow = joint(arm, 210, 924)
  const wrist = joint(elbow.content, 700, 838)
  // Painted underside continues beyond the original crop for the lift.
  cel(elbow.content, 40, [80, 741, 666, 342], (c) => {
    const g = c.createLinearGradient(0, 927, 20, 1053)
    g.addColorStop(0, '#863e29')
    g.addColorStop(0.5, '#692f23')
    g.addColorStop(1, '#44201d')
    path(c, 'M121 940 Q151 1060 310 1064 Q474 1067 653 931 L679 879 L258 860 Z', g)
    c.save()
    c.translate(0, 1881)
    c.scale(1, -1)
    paintFrom(art.contact, 'M125 940 Q192 712 631 934 L631 941 L125 941 Z')(c)
    c.restore()
    paintFrom(art.contact, sleeve)(c)
  })
  cel(wrist.content, 41, [651, 604, 350, 310], (c) => {
    path(c, 'M700 798 L867 672 L948 630 L970 715 L875 742 L719 890Z', '#9a4d31')
    paintFrom(art.contact, palm)(c)
  })
  const tips = fingers.map(([x, y, d], i) => {
    const finger = joint(wrist.content, x, y)
    cel(finger.content, 42 + i, [861, 608, 244, 170], paintFrom(art.contact, d))
    return finger.pivot
  })
  // A separate rim in front of the wrist keeps the hand inside the cuff.
  cel(
    elbow.content,
    47,
    [604, 742, 151, 200],
    paintFrom(art.contact, 'M628 782 Q644 758 659 763 L714 757 Q681 809 730 905 L648 941 Q593 886 628 782 Z'),
  )
  const shadow = cel(prince, 17, [782, 636, 421, 304], null, { dynamic: true, density: 0.85 })
  const shade = new Path2D(palm)
  fingers.forEach(([, , d]) => shade.addPath(new Path2D(d)))
  const mask = new Path2D(armOutline)
  const sheen = cel(elbow.content, 48, [615, 756, 119, 185], null, { dynamic: true, density: 1 })
  const cuff = new Path2D('M632 782 Q639 763 656 765 L712 757 Q676 812 729 905 L649 939 Q594 884 632 782 Z')

  return function pose(t, bx, by, ax, ay, tighten) {
    // Arc from under the frame. Elbow leads, the wrist follows, then the
    // fingers settle in sequence. The planted wrist inherits the shoulder.
    const plant = ease(t, 1.62, 2.15)
    const a = rad(curve(t, 0, 40, 0.68, 46, 1.62, -10.4, 2.13, 0))
    const hand = rad(
      curve(t, 0, 15, 1, 26, 1.61, -1.5, 1.85, -3.4, 2.18, 0, 2.4, 0.55, 2.74, 0) + tighten * 0.62,
    )
    const x = mix(bx - 78 * (1 - ease(t, 1.48, 2.06)), ax, plant)
    const y = mix(by + curve(t, 0, 208, 0.9, 169, 1.71, -1, 2.15, 0), ay, plant)
    elbow.pivot.position.set(210 + x, 924 + y, 0)
    // The arm comes towards camera before reaching out into depth.
    elbow.pivot.rotation.set(0, rad(curve(t, 0, 51, 1.36, 48, 1.68, 26, 2.14, 0)), a, 'ZYX')
    wrist.pivot.rotation.z = hand - a
    tips.forEach((tip, i) => {
      const swing = curve(t, 0, 7, 1.12, 11, 1.7, -5.1 + i * 0.6, 2.09 + 0.053 * i, 1, 2.41 + 0.04 * i, 0)
      tip.rotation.z = rad(swing + tighten * (i * 0.3 + 0.7))
    })
    shadow.material.visible = t > 1.8
    if (t > 1.8)
      shadow.redraw((c) => {
        c.save()
        c.clip(mask)
        const height = 1 - ease(t, 1.65, 2.13)
        c.translate(210 + x - ax + 6 - 64 * height, 924 + y - ay + 6 + 152 * height)
        c.rotate(a)
        c.translate(490, -86)
        c.rotate(hand - a)
        c.translate(-700, -838)
        c.fillStyle = 'rgba(33,12,23,' + (0.55 + 0.08 * tighten) * ease(t, 1.8, 2.13) + ')'
        c.shadowColor = 'rgba(44,18,28,.65)'
        c.shadowBlur = 5 + 20 * height
        c.fill(shade)
        c.restore()
      })
    const light = ease(t, 1.3, 2.43)
    sheen.material.visible = light > 0 && light < 1
    if (sheen.material.visible)
      sheen.redraw((c) => {
        c.save()
        c.clip(cuff)
        const glow = c.createLinearGradient(0, 719 + light * 231, 34, 755 + light * 231)
        glow.addColorStop(0, '#ffe1a200')
        glow.addColorStop(0.55, '#ffd48891')
        glow.addColorStop(1, '#fff0c300')
        c.fillStyle = glow
        c.fillRect(611, 753, 120, 190)
        c.restore()
      })
  }
}
