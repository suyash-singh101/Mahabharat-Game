import sys
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

SCRIPTS_DIR = Path('/Volumes/Suyash-External/Mahabharat-Game/abhimanyu-lab/scripts')
sys.path.insert(0, str(SCRIPTS_DIR))

from blender_utils import (
    ROOT,
    VIEWS_DIR,
    OUT_GLB_DIR,
    clear_scene,
    ensure_object_mode,
    select_only,
    smart_uv_unwrap,
    bake_multiview_texture,
    assign_textured_material,
    create_humanoid_armature,
    bind_mesh_to_armature,
    transfer_anime_face_normals,
    build_crisp_props,
    add_martial_arts_clips,
    export_glb,
)


def bell(x, w):
    return math.exp(-((x / w) ** 2))


def add_lathe_section(bm, profile, n_seg=28, warp_fn=None, close_ends=True):
    """Creates a clean quad-topology closed/open lathe tube along Blender Z (facing -Y)."""
    rings = []
    for ri, row in enumerate(profile):
        z, rx, ry = row[0], row[1], row[2]
        cx = row[3] if len(row) > 3 else 0.0
        cy = row[4] if len(row) > 4 else 0.0
        v_frac = ri / max(1, len(profile) - 1)
        ring = []
        for i in range(n_seg):
            a = 2.0 * math.pi * i / n_seg
            # a=0 faces -Y (front of character in Blender!), a=pi/2 faces +X (char left)
            x = cx + rx * math.sin(a)
            y = cy - ry * math.cos(a)
            p = [x, y, z]
            if warp_fn:
                p = warp_fn(p, a, v_frac)
            ring.append(bm.verts.new(tuple(p)))
        rings.append(ring)

    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        for i in range(n_seg):
            inext = (i + 1) % n_seg
            bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))

    if close_ends and len(rings) >= 2:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return rings


def add_ribbon_lock(bm, pts, width=0.032, arch=0.011, roll=0.0, steps=12):
    """Creates a clean beveled calligraphic stylized hair lock ribbon along a Catmull-Rom-like spline."""
    pts_v = [Vector(p) for p in pts]
    # Sample smooth cubic Hermite curve
    def sample_curve(t):
        n = len(pts_v) - 1
        s = max(0.0, min(n - 1e-5, t * n))
        i = int(s)
        u = s - i
        p0 = pts_v[max(0, i - 1)]
        p1 = pts_v[i]
        p2 = pts_v[min(n, i + 1)]
        p3 = pts_v[min(n, i + 2)]
        # Catmull-Rom
        u2, u3 = u * u, u * u * u
        return 0.5 * (
            (2 * p1)
            + (-p0 + p2) * u
            + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2
            + (-p0 + 3 * p1 - 3 * p2 + p3) * u3
        )

    rings = []
    for k in range(steps + 1):
        v = k / steps
        c = sample_curve(v)
        c_next = sample_curve(min(1.0, v + 0.02))
        c_prev = sample_curve(max(0.0, v - 0.02))
        tang = (c_next - c_prev).normalized()
        up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.85 else Vector((0, -1, 0))
        side = tang.cross(up_ref).normalized()
        nrm = side.cross(tang).normalized()

        # Apply slight helical curl roll
        ang = roll + v * 0.45
        s_vec = side * math.cos(ang) + nrm * math.sin(ang)
        n_vec = -side * math.sin(ang) + nrm * math.cos(ang)

        # Taper gracefully to a crisp calligraphic tip
        taper = (math.sin(0.26 + v * 2.88) ** 0.7) * (1.0 - 0.90 * (v ** 3.2))
        w = max(0.002, width * taper)
        h = max(0.0015, arch * taper)

        # 4-vertex diamond-ribbon cross-section (gives crisp silhouette & real thickness!)
        v0 = bm.verts.new(c - s_vec * w)
        v1 = bm.verts.new(c + n_vec * h)
        v2 = bm.verts.new(c + s_vec * w)
        v3 = bm.verts.new(c - n_vec * (h * 0.45))
        rings.append([v0, v1, v2, v3])

    for k in range(steps):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            inext = (i + 1) % 4
            bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def build_sculpted_head_and_hair(bm):
    """
    Clean stylized anatomical head matching art/abhimanyu-turnaround.png & face-ortho.png:
    - Real recessed eye orbits, brow ridge, noble nose bridge/tip/nostrils, upper & lower lip contour
    - Clean animated-feature jawline & neck integration
    - Sculpted ears + round antique gold disc earrings
    - Swept calligraphic hair lock cards matching Abhimanyu's iconic wind-tousled dark curls!
    """
    # Head center roughly Z=1.565, crown Z=1.72, chin Z=1.445, facing -Y!
    # Keep bottom tucked smoothly into neck without a protruding cap edge!
    head_profile = [
        (1.442, 0.022, 0.024, 0.0, -0.026),  # chin underside blending into upper neck
        (1.454, 0.042, 0.046, 0.0, -0.036),  # lower chin
        (1.478, 0.064, 0.066, 0.0, -0.018),  # jaw angle
        (1.506, 0.077, 0.080, 0.0, -0.008),  # lower cheek / mouth level
        (1.536, 0.086, 0.092, 0.0, 0.002),   # mid cheek / nose base
        (1.562, 0.091, 0.099, 0.0, 0.008),   # eye level
        (1.588, 0.094, 0.105, 0.0, 0.008),   # brow ridge
        (1.618, 0.096, 0.108, 0.0, 0.010),   # forehead
        (1.652, 0.092, 0.104, 0.0, 0.012),   # upper cranium
        (1.684, 0.074, 0.084, 0.0, 0.012),   # crown curve
        (1.706, 0.038, 0.044, 0.0, 0.010),   # crown top
        (1.714, 0.006, 0.006, 0.0, 0.006),
    ]

    def head_warp(p, a, vf):
        x, y, z = p
        ca = max(0.0, math.cos(a))  # 1 at front (-Y), 0 at sides
        front_f = ca ** 0.72
        # Sculpted stylized facial landmarks (aligned to face-ortho.png proportions!)
        brow = 0.009 * bell(abs(x) - 0.030, 0.026) * bell(z - 1.586, 0.012)
        orbit = -0.011 * bell(abs(x) - 0.033, 0.019) * bell(z - 1.560, 0.014)
        cheek = 0.009 * bell(abs(x) - 0.048, 0.024) * bell(z - 1.534, 0.022)
        nose_bridge = 0.022 * bell(x, 0.010) * bell(z - 1.548, 0.028)
        nose_tip = 0.020 * bell(x, 0.011) * bell(z - 1.524, 0.010)
        nostril = 0.008 * bell(abs(x) - 0.012, 0.006) * bell(z - 1.520, 0.006)
        upper_lip = 0.009 * bell(x, 0.020) * bell(z - 1.496, 0.007)
        lower_lip = 0.008 * bell(x, 0.017) * bell(z - 1.484, 0.007)
        chin_fwd = 0.008 * bell(x, 0.018) * bell(z - 1.454, 0.012)

        # Pull forward (-Y is front!)
        y -= front_f * (brow + orbit + cheek + nose_bridge + nose_tip + nostril + upper_lip + lower_lip + chin_fwd)
        # Clean angular jaw sweep up toward ear
        if z < 1.515:
            z += min(0.038, 0.020 * (1.0 - math.cos(a))) * max(0.0, (1.515 - z) / 0.075)
        return [x, y, z]

    add_lathe_section(bm, head_profile, n_seg=44, warp_fn=head_warp)

    # Sculpted ears + antique gold circular stud earrings
    for s in (-1.0, 1.0):
        bmesh.ops.create_uvsphere(
            bm, u_segments=12, v_segments=8, radius=1.0,
            matrix=Matrix.Translation((s * 0.092, 0.006, 1.544)) @ Matrix.Rotation(s * 0.2, 4, 'Z') @ Matrix.Diagonal((0.016, 0.016, 0.032, 1.0)),
        )
        # Gold disc earrings hanging cleanly below earlobes!
        bmesh.ops.create_uvsphere(
            bm, u_segments=14, v_segments=10, radius=1.0,
            matrix=Matrix.Translation((s * 0.097, -0.002, 1.508)) @ Matrix.Diagonal((0.014, 0.012, 0.015, 1.0)),
        )

    # Cohesive sculpted hair volume cap (covers crown & back cleanly so zero scalp gaps)
    bmesh.ops.create_uvsphere(
        bm, u_segments=28, v_segments=16, radius=1.0,
        matrix=Matrix.Translation((0.0, 0.020, 1.608)) @ Matrix.Diagonal((0.120, 0.122, 0.114, 1.0)),
    )
    bmesh.ops.create_uvsphere(
        bm, u_segments=22, v_segments=12, radius=1.0,
        matrix=Matrix.Translation((0.0, 0.052, 1.540)) @ Matrix.Diagonal((0.098, 0.078, 0.080, 1.0)),
    )

    # Calligraphic layered swept curls firmly anchored inside the dark crown volume!
    rng = np.random.default_rng(77)
    for row in range(4):
        n_locks = 11 + row * 2
        for i in range(n_locks):
            a = 1.15 + (2 * math.pi - 2.30) * (i + 0.22 * (rng.random() - 0.5)) / (n_locks - 1)
            z0 = 1.682 - row * 0.042 + (rng.random() - 0.5) * 0.014
            rad = 0.116 - row * 0.007
            sign = -1.0 if a > math.pi else 1.0
            sweep = 0.26 + 0.18 * rng.random()

            def pt(turn, k, dz):
                aa = a + sign * turn
                return (
                    rad * k * math.sin(aa),
                    0.020 - (rad + 0.008) * k * math.cos(aa),
                    z0 + dz,
                )

            add_ribbon_lock(
                bm,
                [
                    pt(-0.10, 0.72, 0.012),
                    pt(0.04, 1.00, -0.008),
                    pt(sweep * 0.70, 1.10, -0.040),
                    pt(sweep, 1.18, -0.044),
                    pt(sweep + 0.06, 1.24, -0.024 + 0.016 * rng.random()),
                ],
                width=0.036 + 0.012 * rng.random(),
                arch=0.013,
                roll=sign * 0.42,
                steps=10,
            )

    # Signature front framing bangs + upper tousled flicks rooted tightly into crown (zero floating curls!)
    hero_locks = [
        # Left sweeping forehead lock
        [(0.015, -0.024, 1.695), (-0.024, -0.074, 1.674), (-0.066, -0.086, 1.634), (-0.108, -0.052, 1.608), (-0.134, -0.020, 1.590)],
        # Right sweeping forehead lock
        [(-0.008, -0.032, 1.692), (0.042, -0.080, 1.668), (0.076, -0.086, 1.630), (0.066, -0.092, 1.608), (0.048, -0.090, 1.612)],
        # Top crown tousled curls (rooted deep inside crown at z=1.685, flaring cleanly out!)
        [(-0.010, -0.012, 1.692), (-0.058, -0.034, 1.712), (-0.114, -0.030, 1.700), (-0.150, -0.006, 1.714)],
        [(0.010, 0.006, 1.692), (0.062, -0.010, 1.710), (0.114, -0.006, 1.688), (0.148, 0.020, 1.698)],
        [(0.0, 0.014, 1.695), (-0.014, 0.008, 1.720), (-0.032, 0.018, 1.732)],
        # Left & right temple curls framing ears
        [(-0.078, -0.052, 1.644), (-0.102, -0.044, 1.598), (-0.096, -0.038, 1.554), (-0.094, -0.032, 1.524)],
        [(0.078, -0.052, 1.644), (0.102, -0.044, 1.598), (0.096, -0.038, 1.554), (0.094, -0.032, 1.524)],
        # Lower side flared curls right behind earrings
        [(-0.080, 0.014, 1.618), (-0.124, 0.008, 1.584), (-0.150, 0.020, 1.576)],
        [(0.080, 0.014, 1.618), (0.124, 0.008, 1.584), (0.150, 0.020, 1.576)],
    ]
    for idx, pts in enumerate(hero_locks):
        add_ribbon_lock(bm, pts, width=0.022 if idx in (5, 6) else 0.032, arch=0.011, roll=(1 if idx % 2 else -1) * 0.3, steps=10)


def build_body_and_armor_mesh():
    """
    Builds a single clean, smooth, high-craft stylized humanoid body mesh in A-pose
    matching art/abhimanyu-turnaround.png proportions (feet Z=0, crown Z=1.72, facing -Y)!
    """
    bm = bmesh.new()

    # 1. HEAD + CALLIGRAPHIC HAIR
    build_sculpted_head_and_hair(bm)

    # 2. NECK + LEAN 7-HEAD ATHLETIC TORSO + WAIST + PELVIS
    torso_profile = [
        (0.84, 0.145, 0.112),  # pelvis base
        (0.90, 0.146, 0.114),  # hip belt bottom
        (0.98, 0.140, 0.108),  # narrow athletic waist
        (1.08, 0.156, 0.114),  # lower ribs
        (1.18, 0.184, 0.124),  # mid chest
        (1.27, 0.214, 0.132),  # broad heroic chest
        (1.34, 0.204, 0.118),  # upper pectorals / collar
        (1.38, 0.158, 0.090),  # trapezius / collar base
        (1.40, 0.072, 0.068),  # neck base
        (1.44, 0.060, 0.058),  # mid neck
        (1.48, 0.060, 0.059),  # upper neck into jaw
    ]
    add_lathe_section(bm, torso_profile, n_seg=36)

    # Raised sculpted antique chest yoke (matches art/abhimanyu-turnaround.png front chestplate!)
    yoke_rows = []
    for j in range(7):
        v = j / 6.0
        row = []
        for i in range(19):
            u = i / 18.0
            a = (u - 0.5) * 1.44  # front chest arc
            z = (1.19 - 0.035 * math.cos(a * 1.8)) * (1 - v) + (1.36 - 0.02 * math.cos(a * 2.0)) * v
            rx = 0.200 + 0.020 * v
            ry = 0.140 + 0.008 * math.sin(v * math.pi)
            row.append(bm.verts.new((rx * math.sin(a), -ry * math.cos(a), z)))
        yoke_rows.append(row)
    for j in range(6):
        for i in range(18):
            bm.faces.new((yoke_rows[j][i], yoke_rows[j][i + 1], yoke_rows[j + 1][i + 1], yoke_rows[j + 1][i]))

    # Raised snug diagonal saffron sash wrap (left shoulder +X -> right hip -X!)
    for side_sign in (-1.0, 1.0):  # front (-Y) and back (+Y)
        sash_rows = []
        for j in range(16):
            v = j / 15.0
            row = []
            for i in range(10):
                u = i / 9.0
                x = (-0.135 * (1 - v) + 0.148 * v) + (u - 0.5) * 0.105
                z = 0.99 + v * 0.37 - (u - 0.5) * 0.062
                # Wrap cleanly outside chest profile
                rx = 0.165 + 0.052 * v
                curve = max(0.06, 1.0 - min(0.95, (x / rx) ** 2))
                fold = 0.005 * math.sin(u * math.pi * 5 + v * 3)
                y = side_sign * (0.134 * (curve ** 0.46) + 0.016 + 0.012 * math.sin(v * math.pi) + fold)
                row.append(bm.verts.new((x, y, z)))
            sash_rows.append(row)
        for j in range(15):
            for i in range(9):
                a, b, c, d = sash_rows[j][i], sash_rows[j][i + 1], sash_rows[j + 1][i + 1], sash_rows[j + 1][i]
                if side_sign < 0:
                    bm.faces.new((a, b, c, d))
                else:
                    bm.faces.new((d, c, b, a))

    # Ornate leather-and-gold waist belt + front & back lotus medallions!
    belt_profile = [
        (0.895, 0.150, 0.118),
        (0.905, 0.158, 0.126),
        (0.985, 0.158, 0.126),
        (0.995, 0.150, 0.118),
    ]
    add_lathe_section(bm, belt_profile, n_seg=36)
    for y_sign in (-1.0, 1.0):
        bmesh.ops.create_uvsphere(
            bm, u_segments=18, v_segments=10, radius=1.0,
            matrix=Matrix.Translation((0.0, y_sign * 0.132, 0.945)) @ Matrix.Diagonal((0.052, 0.016, 0.052, 1.0)),
        )

    # Overlapping split indigo tunic skirt (crisp pointed front & back aprons + side panels!)
    skirt_profile = [
        (0.555, 0.262, 0.190),
        (0.660, 0.232, 0.170),
        (0.775, 0.195, 0.148),
        (0.895, 0.154, 0.124),
    ]
    def skirt_warp(p, a, vf):
        x, y, z = p
        # Pointed front apron & gentle split wave at hem (vf=0 is bottom hem!)
        hem_f = (1.0 - vf)
        front_peak = max(0.0, math.cos(a)) ** 4 * 0.052 * hem_f
        side_slit = (math.sin(a) ** 2) * 0.025 * hem_f
        pleat = 0.008 * math.cos(a * 6.0) * hem_f
        return [x * (1 + pleat * 2.5), y * (1 + pleat * 2.5), z - front_peak + side_slit]

    add_lathe_section(bm, skirt_profile, n_seg=40, warp_fn=skirt_warp, close_ends=False)

    # 3. THREE-TIERED BEVELED LAYERED BRONZE PAULDRONS (both shoulders!)
    for s in (-1.0, 1.0):
        for tier in range(3):
            z_top = 1.385 - tier * 0.044
            w_rad = 0.126 + tier * 0.012
            d_rad = 0.118 + tier * 0.010
            p_rows = []
            for j in range(6):
                v = j / 5.0
                row = []
                for i in range(17):
                    u = i / 16.0
                    a = (u - 0.5) * math.pi * 1.32
                    rad = math.sin(0.18 + 1.25 * v)
                    px = s * (0.162 + (w_rad * rad * math.cos(a)) + tier * 0.008)
                    py = -d_rad * math.sin(a) * rad
                    pz = z_top - 0.068 * (1.0 - math.cos(1.38 * v)) - 0.036 * math.cos(a) * v
                    row.append(bm.verts.new((px, py, pz)))
                p_rows.append(row)
            for j in range(5):
                for i in range(16):
                    a, b, c, d = p_rows[j][i], p_rows[j][i + 1], p_rows[j + 1][i + 1], p_rows[j + 1][i]
                    if s > 0:
                        bm.faces.new((a, b, c, d))
                    else:
                        bm.faces.new((d, c, b, a))

    # 4. ARMS (A-pose diagonal matching armature: shoulder (s*0.17, 0, 1.34) -> hand (s*0.56, 0, 0.78))
    for s in (-1.0, 1.0):
        p_sh = Vector((s * 0.175, 0.0, 1.335))
        p_el = Vector((s * 0.342, 0.0, 1.09))
        p_wr = Vector((s * 0.500, 0.0, 0.85))
        p_hd = Vector((s * 0.565, -0.015, 0.75))

        arm_stations = [
            (p_sh, 0.080, 0.078),                         # deltoid / sleeve top
            (p_sh.lerp(p_el, 0.35), 0.082, 0.080),        # sleeve hem
            (p_sh.lerp(p_el, 0.42), 0.064, 0.066),        # bicep below sleeve
            (p_sh.lerp(p_el, 0.78), 0.056, 0.058),        # lower bicep
            (p_el, 0.049, 0.050),                         # elbow
            (p_el.lerp(p_wr, 0.25), 0.056, 0.058),        # upper forearm muscle
            (p_el.lerp(p_wr, 0.58), 0.054, 0.056),        # bracer top edge
            (p_el.lerp(p_wr, 0.62), 0.058, 0.060),        # raised gold bracer rim
            (p_el.lerp(p_wr, 0.94), 0.045, 0.047),        # bracer wrist rim
            (p_wr, 0.036, 0.034),                         # wrist
            (p_wr.lerp(p_hd, 0.42), 0.042, 0.026),        # palm
            (p_hd, 0.032, 0.019),                         # fingers tip
        ]
        rings = []
        for idx, (pt, r1, r2) in enumerate(arm_stations):
            p_prev = arm_stations[max(0, idx - 1)][0]
            p_next = arm_stations[min(len(arm_stations) - 1, idx + 1)][0]
            tang = (p_next - p_prev).normalized()
            f_dir = Vector((0, -1, 0))
            side = tang.cross(f_dir).normalized()
            f_ortho = side.cross(tang).normalized()
            ring = []
            for k in range(20):
                a = 2.0 * math.pi * k / 20
                v_co = pt + side * (r1 * math.cos(a)) + f_ortho * (r2 * math.sin(a))
                ring.append(bm.verts.new(v_co))
            rings.append(ring)
        for j in range(len(rings) - 1):
            r0, r1 = rings[j], rings[j + 1]
            for k in range(20):
                kn = (k + 1) % 20
                bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

        # Distinct thumb protrusion so hands read anatomically in A-pose and grip!
        thumb_base = p_wr.lerp(p_hd, 0.32) + Vector((-s * 0.032, -0.018, 0.005))
        bmesh.ops.create_uvsphere(
            bm, u_segments=10, v_segments=6, radius=1.0,
            matrix=Matrix.Translation(thumb_base) @ Matrix.Rotation(s * 0.5, 4, 'Y') @ Matrix.Diagonal((0.015, 0.014, 0.032, 1.0)),
        )

    # 5. LEGS (Pleated baggy dhoti trousers -> wrapped leather shins -> scalloped bronze greaves -> boots!)
    for s in (-1.0, 1.0):
        leg_profile = [
            (0.005, 0.048, 0.110, s * 0.165, -0.045),  # boot sole
            (0.035, 0.052, 0.118, s * 0.165, -0.045),  # boot forefoot
            (0.072, 0.048, 0.088, s * 0.160, -0.025),  # boot instep
            (0.115, 0.048, 0.052, s * 0.155, 0.005),   # ankle wrap
            (0.160, 0.054, 0.058, s * 0.152, 0.006),   # greave lower rim
            (0.275, 0.068, 0.074, s * 0.145, 0.004),   # greave mid calf
            (0.395, 0.074, 0.080, s * 0.138, 0.002),   # greave upper flare
            (0.455, 0.068, 0.072, s * 0.134, 0.002),   # knee leather wrap
            (0.515, 0.098, 0.104, s * 0.130, 0.002),   # baggy dhoti lower puff!
            (0.620, 0.116, 0.120, s * 0.122, 0.002),   # baggy dhoti mid thigh
            (0.750, 0.112, 0.115, s * 0.112, 0.002),   # upper thigh
            (0.875, 0.102, 0.105, s * 0.102, 0.002),   # hip joint
        ]
        def leg_warp(p, a, vf):
            x, y, z = p
            # Add gentle dhoti cloth pleats between knee and upper thigh
            if 0.49 < z < 0.80:
                pleat = 0.006 * math.sin(a * 5.0 + z * 14.0)
                return [x + pleat, y + pleat, z]
            # Pointed knee crest on front of greave (Z ~ 0.36..0.44, cos(a) > 0)
            if 0.34 < z < 0.45 and math.cos(a) > 0.3:
                crest = (math.cos(a) ** 3) * 0.016 * math.sin((z - 0.34) / 0.11 * math.pi)
                return [x, y - crest, z + crest * 1.4]
            return p

        add_lathe_section(bm, leg_profile, n_seg=26, warp_fn=leg_warp)

    mesh = bpy.data.meshes.new('AbhimanyuSculptMesh')
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new('Abhimanyu_Body', mesh)
    bpy.context.collection.objects.link(obj)
    select_only(obj)

    # Apply one clean Catmull-Clark subdivision for smooth organic stylized curves!
    sub = obj.modifiers.new('Subsurf', 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()

    # Recalculate outward normals cleanly
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    return obj


def add_facial_shape_keys(obj):
    """Adds real morph-target facial shape keys: Blink, BrowFurrow, BattleGrit!"""
    select_only(obj)
    obj.shape_key_add(name='Basis', from_mix=False)

    # 1. Blink: lower upper eyelid skin subtly into eye sockets
    sk_blink = obj.shape_key_add(name='Blink', from_mix=False)
    for v in obj.data.vertices:
        p = v.co
        if p.y < -0.06 and 1.555 < p.z < 1.582 and 0.012 < abs(p.x) < 0.056:
            w = bell(abs(p.x) - 0.034, 0.016) * bell(p.z - 1.570, 0.008)
            sk_blink.data[v.index].co.z -= 0.011 * w
            sk_blink.data[v.index].co.y -= 0.003 * w

    # 2. BrowFurrow: pull inner brows down & inward for fierce warrior focus
    sk_brow = obj.shape_key_add(name='BrowFurrow', from_mix=False)
    for v in obj.data.vertices:
        p = v.co
        if p.y < -0.06 and 1.572 < p.z < 1.608 and abs(p.x) < 0.062:
            w = bell(abs(p.x) - 0.018, 0.022) * bell(p.z - 1.588, 0.012)
            sk_brow.data[v.index].co.z -= 0.008 * w
            sk_brow.data[v.index].co.x -= math.copysign(0.003 * w, p.x)
            sk_brow.data[v.index].co.y -= 0.004 * w

    # 3. BattleGrit: tense jaw & open lips slightly during parry / counter strike
    sk_grit = obj.shape_key_add(name='BattleGrit', from_mix=False)
    for v in obj.data.vertices:
        p = v.co
        if p.y < -0.05 and 1.445 < p.z < 1.505 and abs(p.x) < 0.045:
            # Lower jaw & lower lip drop slightly
            if p.z < 1.490:
                w = bell(p.x, 0.028) * bell(p.z - 1.472, 0.022)
                sk_grit.data[v.index].co.z -= 0.009 * w
            else:
                w = bell(p.x, 0.024) * bell(p.z - 1.498, 0.007)
                sk_grit.data[v.index].co.z += 0.004 * w
    print('[ShapeKeys] Added Blink, BrowFurrow, BattleGrit morph targets!')


def main():
    clear_scene()
    body = build_body_and_armor_mesh()
    print(f'[Sculpt] Built clean stylized body: {len(body.data.vertices)} verts, {len(body.data.polygons)} polys')

    # Smart UV unwrap + visibility-aware Multi-View Orthographic Artwork Projection + AO!
    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    albedo_path = ROOT / 'art' / 'abhimanyu-lab' / 'blender_sculpt_albedo.png'
    ao_path = ROOT / 'art' / 'abhimanyu-lab' / 'blender_sculpt_ao.png'
    bake_multiview_texture(body, albedo_path, ao_path, tex_size=1536, use_face_closeup=True, head_z_min=1.43)
    assign_textured_material(body, 'AbhimanyuSculptMat', albedo_path, ao_path)

    # Save AO texture into public for Three.js Cel-Gouache shader consumption
    import shutil
    shutil.copy2(ao_path, OUT_GLB_DIR / 'blender_sculpt_ao.png')

    # Transfer smooth stylized anime face normals & add facial shape keys!
    transfer_anime_face_normals(body, head_center=(0.0, -0.008, 1.565), head_radius=0.14)
    add_facial_shape_keys(body)

    # Rig to full 28-bone humanoid armature + mount crisp Talwar, Lotus Shield, Quiver!
    arm = create_humanoid_armature('AbhimanyuRig', height=1.72, arm_spread_x=0.35)
    bind_mesh_to_armature(body, arm)
    build_crisp_props(arm)
    add_martial_arts_clips(arm)

    # Export clean GLB!
    out_glb = OUT_GLB_DIR / 'abhimanyu_blender_sculpt.glb'
    export_glb(out_glb)


if __name__ == '__main__':
    main()
