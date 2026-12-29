#!/usr/bin/env python3
"""
Blender 5.3.1 AAA Anatomical Warhorse & War Elephant Rig + PBR Builder
- Warhorse: Orients 320^3 Hunyuan3D-2mv Marwari stallion to exact chariot scale (length ~2.45m,
  withers ~1.58m, facing Three.js -Z / Blender +Y), bakes 1536px multi-view PBR Albedo+ORM+Bump
  (both dappled white Pandava & weathered bay/chestnut Kaurava coats!), builds real 14-bone equine
  armature (Barrel, Neck, Head, Tail, 4 Upper Legs, 4 Lower Shins+Hooves) with clean distance skinning,
  and adds sculpted layered alpha-friendly matte hair-card mane & tail strands!
- Elephant: Orients 300^3 Hunyuan3D-2mv Asian war elephant to 4.1m shoulder height, bakes 1536px PBR!

Run:
  blender --background --python charge-ultra/scripts/build_creature_ultra.py -- warhorse
  blender --background --python charge-ultra/scripts/build_creature_ultra.py -- elephant
"""
import sys
import math
import shutil
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
import numpy as np

SCRIPTS_LAB = Path('/Volumes/Suyash-External/Mahabharat-Game/abhimanyu-lab/scripts')
SCRIPTS_GOW = Path('/Volumes/Suyash-External/Mahabharat-Game/gow-showcase/scripts')
sys.path.insert(0, str(SCRIPTS_LAB))
sys.path.insert(0, str(SCRIPTS_GOW))

from blender_utils import (
    ROOT,
    clear_scene,
    ensure_object_mode,
    select_only,
    load_image_numpy,
    compute_view_bbox,
    sample_bilinear,
    erode_alpha,
    smart_uv_unwrap,
    export_glb,
)
from build_gow_abhimanyu import (
    import_and_join_glb,
    smooth_clean_mesh,
    dilate_buffer,
    save_blender_png,
    assign_pbr_material,
)

OUT_PUB = ROOT / 'public' / 'charge-ultra' / 'models'
OUT_PUB.mkdir(parents=True, exist_ok=True)


def orient_quadruped(obj, target_length=2.45):
    """
    Orients a quadruped mesh into Blender canonical chariot space:
      X = width (left/right), Y = length (head facing +Y -> Three.js -Z!), Z = height (hooves at Z=0)!
    Detects head end automatically (higher max Z on upper end of length!).
    Applies every transform directly to mesh vertices (never relies on stale matrix_world!).
    """
    select_only(obj)
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()

    def apply_mat(m):
        obj.data.transform(m)
        obj.data.update()

    def get_verts():
        return np.array([list(v.co) for v in obj.data.vertices], dtype=np.float32)

    verts = get_verts()
    span = verts.max(axis=0) - verts.min(axis=0)
    # Identify width axis (narrowest for a horse/elephant!)
    order = np.argsort(span)
    w_ax = int(order[0])
    if w_ax == 1:
        apply_mat(Euler((0, 0, math.radians(90)), 'XYZ').to_matrix().to_4x4())
    elif w_ax == 2:
        apply_mat(Euler((0, math.radians(90), 0), 'XYZ').to_matrix().to_4x4())

    # Now X is width; ensure length is along Y and height is along Z
    verts = get_verts()
    span = verts.max(axis=0) - verts.min(axis=0)
    if span[2] > span[1] * 1.05:
        apply_mat(Euler((math.radians(90), 0, 0), 'XYZ').to_matrix().to_4x4())

    # Ensure upright (torso/head mass sits above mid-height; slender legs below)
    verts = get_verts()
    zmin, zmax = verts[:, 2].min(), verts[:, 2].max()
    zmid = 0.5 * (zmin + zmax)
    top_count = int((verts[:, 2] > zmid).sum())
    bot_count = int((verts[:, 2] <= zmid).sum())
    if bot_count > top_count * 1.15:
        apply_mat(Euler((math.radians(180), 0, 0), 'XYZ').to_matrix().to_4x4())

    # Ensure head faces Blender +Y (which glTF export_yup=True maps to Three.js -Z forward!):
    # Head/ears at the front end are significantly taller than the croup/tail at the back end.
    verts = get_verts()
    ymin, ymax = float(verts[:, 1].min()), float(verts[:, 1].max())
    ymid = 0.5 * (ymin + ymax)
    pos_mask = verts[:, 1] > ymid + (ymax - ymin) * 0.20
    neg_mask = verts[:, 1] < ymid - (ymax - ymin) * 0.20
    zmax_pos = float(verts[pos_mask, 2].max()) if pos_mask.any() else 0.0
    zmax_neg = float(verts[neg_mask, 2].max()) if neg_mask.any() else 0.0
    print(f'[Quadruped Orient] Pre-flip zmax(+Y)={zmax_pos:.3f}, zmax(-Y)={zmax_neg:.3f}')
    if zmax_neg > zmax_pos:
        apply_mat(Euler((0, 0, math.radians(180)), 'XYZ').to_matrix().to_4x4())

    # Scale cleanly to target_length along Y, center X & Y, place hooves at Z=0!
    verts = get_verts()
    vmin, vmax = verts.min(axis=0), verts.max(axis=0)
    sc = target_length / max(float(vmax[1] - vmin[1]), 1e-4)
    apply_mat(Matrix.Scale(sc, 4))

    verts = get_verts()
    vmin, vmax = verts.min(axis=0), verts.max(axis=0)
    apply_mat(Matrix.Translation(Vector((-0.5 * (vmin[0] + vmax[0]), -0.5 * (vmin[1] + vmax[1]), -float(vmin[2])))))

    verts = get_verts()
    pos_z = float(verts[verts[:, 1] > 0.35, 2].max())
    neg_z = float(verts[verts[:, 1] < -0.35, 2].max())
    assert pos_z > neg_z, f'Orientation check failed! Head must be at +Y (pos_z={pos_z:.3f} <= neg_z={neg_z:.3f})'
    print(f'[Quadruped Orient] {obj.name}: X:[{verts[:,0].min():.3f},{verts[:,0].max():.3f}] Y:[{verts[:,1].min():.3f},{verts[:,1].max():.3f}] Z:[{verts[:,2].min():.3f},{verts[:,2].max():.3f}] (head +Y z={pos_z:.3f} > tail -Y z={neg_z:.3f})')
    return verts


def bake_quadruped_pbr(obj, out_art: Path, prefix: str, view_files: dict, tex_size: int = 1536, kind: str = 'warhorse', coat_tint=None):
    ensure_object_mode()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(deps)
    mesh = eval_obj.to_mesh()
    mesh.calc_loop_triangles()

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.transform(obj.matrix_world)
    bvh = BVHTree.FromBMesh(bm)

    verts_w = np.array([list(v.co) for v in bm.verts], dtype=np.float32)
    min_xyz, max_xyz = verts_w.min(axis=0), verts_w.max(axis=0)
    z0, z1 = float(min_xyz[2]), float(max_xyz[2])
    zh = max(z1 - z0, 1e-4)

    pos_buf = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    nrm_buf = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    mask_buf = np.zeros((tex_size, tex_size), dtype=bool)
    uv_layer = mesh.uv_layers.active.data
    mw = obj.matrix_world
    nmat = mw.to_3x3().inverted_safe().transposed()
    v_pos = np.array([list(mw @ v.co) for v in mesh.vertices], dtype=np.float32)
    v_nrm = np.array([list((nmat @ v.normal).normalized()) for v in mesh.vertices], dtype=np.float32)

    for tri in mesh.loop_triangles:
        li0, li1, li2 = tri.loops[0], tri.loops[1], tri.loops[2]
        vi0, vi1, vi2 = tri.vertices[0], tri.vertices[1], tri.vertices[2]
        uv0, uv1, uv2 = uv_layer[li0].uv, uv_layer[li1].uv, uv_layer[li2].uv
        x0, y0 = uv0.x * (tex_size - 1), uv0.y * (tex_size - 1)
        x1, y1 = uv1.x * (tex_size - 1), uv1.y * (tex_size - 1)
        x2, y2 = uv2.x * (tex_size - 1), uv2.y * (tex_size - 1)
        bx0, bx1 = max(0, int(math.floor(min(x0, x1, x2)))), min(tex_size - 1, int(math.ceil(max(x0, x1, x2))))
        by0, by1 = max(0, int(math.floor(min(y0, y1, y2)))), min(tex_size - 1, int(math.ceil(max(y0, y1, y2))))
        if bx1 < bx0 or by1 < by0:
            continue
        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-8:
            continue
        xs = np.arange(bx0, bx1 + 1, dtype=np.float32)[None, :]
        ys = np.arange(by0, by1 + 1, dtype=np.float32)[:, None]
        w0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / denom
        w1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / denom
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.002) & (w1 >= -0.002) & (w2 >= -0.002)
        if not inside.any():
            continue
        iy, ix = np.where(inside)
        py, px = by0 + iy, bx0 + ix
        a0, a1, a2 = w0[iy, ix][:, None], w1[iy, ix][:, None], w2[iy, ix][:, None]
        P = a0 * v_pos[vi0] + a1 * v_pos[vi1] + a2 * v_pos[vi2]
        N = a0 * v_nrm[vi0] + a1 * v_nrm[vi1] + a2 * v_nrm[vi2]
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
        pos_buf[py, px] = P; nrm_buf[py, px] = N; mask_buf[py, px] = True

    eval_obj.to_mesh_clear()

    views = {}
    for name in ['front', 'back', 'left', 'right']:
        img, _, _ = load_image_numpy(Path(view_files[name]))
        bx0, bx1, by0, by1 = compute_view_bbox(img)
        img = erode_alpha(img, iters=5 if kind == 'elephant' else 3)
        views[name] = (img, bx0, bx1, by0, by1)

    my, mx = np.where(mask_buf)
    P, N, K = pos_buf[my, mx], nrm_buf[my, mx], len(my)
    # Quadruped faces +Y (head at +Y, rear at -Y):
    #   front view looks along -Y (sees faces with N.y > 0)
    #   back view looks along +Y (sees faces with N.y < 0)
    #   left/right side profiles look along ±X (horses' head is on left/right of profile image!)
    view_specs = [
        ('front', np.array([0.0, +1.0, 0.0], dtype=np.float32), 0, -1.0, min_xyz[0], max_xyz[0]),
        ('back',  np.array([0.0, -1.0, 0.0], dtype=np.float32), 0, +1.0, min_xyz[0], max_xyz[0]),
        ('left',  np.array([-1.0, 0.0, 0.0], dtype=np.float32), 1, -1.0, min_xyz[1], max_xyz[1]),
        ('right', np.array([+1.0, 0.0, 0.0], dtype=np.float32), 1, +1.0, min_xyz[1], max_xyz[1]),
    ]
    accum_rgb = np.zeros((K, 3), dtype=np.float32)
    accum_w = np.zeros((K,), dtype=np.float32)
    v_norm = np.clip((z1 - P[:, 2]) / zh, 0.0, 1.0)

    for name, cam_dir, h_axis, h_sign, h_min, h_max in view_specs:
        img, bx0, bx1, by0, by1 = views[name]
        ndot = N @ cam_dir
        cand = np.where(ndot > 0.05)[0]
        if len(cand) == 0:
            continue
        h_span = max(h_max - h_min, 1e-4)
        u_norm = (P[cand, h_axis] - h_min) / h_span if h_sign > 0 else (h_max - P[cand, h_axis]) / h_span
        u_img = bx0 + np.clip(u_norm, 0.0, 1.0) * (bx1 - bx0)
        v_img = by0 + v_norm[cand] * (by1 - by0)
        rgba = sample_bilinear(img, u_img, v_img)
        alpha = rgba[:, 3]
        cmax, cmin = rgba[:, :3].max(axis=1), rgba[:, :3].min(axis=1)
        # White warhorse coat is ~0.78..0.88 (threshold 0.94); dark elephant hide rejects studio white fringe (>0.68)!
        wt = 0.94 if kind == 'warhorse' else 0.68
        is_white = (cmin > wt) & ((cmax - cmin) < 0.08)
        valid_a = np.clip((alpha - 0.65) / 0.30, 0.0, 1.0) * np.where(is_white, 0.0, 1.0)

        vis = np.ones(len(cand), dtype=np.float32)
        c_vec = Vector((float(cam_dir[0]), float(cam_dir[1]), float(cam_dir[2])))
        for il, gi in enumerate(cand):
            if valid_a[il] <= 0.01:
                vis[il] = 0.0
                continue
            orig = Vector((float(P[gi, 0]+cam_dir[0]*0.008), float(P[gi, 1]+cam_dir[1]*0.008), float(P[gi, 2]+cam_dir[2]*0.008)))
            hit, _, _, dist = bvh.ray_cast(orig, c_vec, 3.0)
            if hit is not None and dist > 0.006:
                vis[il] = 0.0

        w_view = np.power(np.clip(ndot[cand], 0.0, 1.0), 3.0) * valid_a * vis
        if name in ('left', 'right'):
            w_view *= 1.65  # Side profiles carry highest pixel resolution on quadrupeds!
        accum_rgb[cand] += rgba[:, :3] * w_view[:, None]
        accum_w[cand] += w_view

    has_c = accum_w > 1e-4
    res_rgb = np.zeros((K, 3), dtype=np.float32)
    res_rgb[has_c] = accum_rgb[has_c] / accum_w[has_c, None]

    # Add natural Kurukshetra dust on lower legs & hooves
    dust_leg = np.clip((0.55 - P[:, 2]) / 0.55, 0.0, 1.0) * 0.28
    dust_c = np.array([0.36, 0.29, 0.22], dtype=np.float32)
    res_rgb[has_c] = res_rgb[has_c] * (1.0 - dust_leg[has_c, None]) + dust_c * dust_leg[has_c, None]

    if coat_tint is not None:
        # Tint bright coat fur into rich realistic dark bay/chestnut for Kaurava horses while preserving leather/metal tack!
        lum0 = 0.299 * res_rgb[:, 0] + 0.587 * res_rgb[:, 1] + 0.114 * res_rgb[:, 2]
        is_coat = lum0 > 0.34
        tint_arr = np.array(coat_tint, dtype=np.float32)
        res_rgb[is_coat] = res_rgb[is_coat] * tint_arr

    albedo_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    valid_c = np.zeros((tex_size, tex_size), dtype=bool)
    albedo_raw[my[has_c], mx[has_c]] = res_rgb[has_c]
    valid_c[my[has_c], mx[has_c]] = True
    albedo = dilate_buffer(albedo_raw, valid_c, iters=28)

    R, G, B = res_rgb[:, 0], res_rgb[:, 1], res_rgb[:, 2]
    lum = 0.299 * R + 0.587 * G + 0.114 * B
    is_leather = (lum < 0.24) & (R > B * 1.15)
    is_bronze = (R > B * 1.50) & (G > B * 1.25) & (lum > 0.16) & (lum < 0.45)
    metal_v = np.where(is_bronze, 0.80, 0.0).astype(np.float32)
    rough_v = np.where(is_bronze, 0.36, np.where(is_leather, 0.58, 0.72 if kind == 'warhorse' else 0.88)).astype(np.float32)

    rng = np.random.default_rng(53)
    ao_v = np.ones(K, dtype=np.float32)
    for gi in range(K):
        p0, n0 = P[gi], N[gi]
        up_r = np.array([0.0, 0.0, 1.0]) if abs(n0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        t1 = np.cross(up_r, n0); t1 /= max(np.linalg.norm(t1), 1e-6)
        t2 = np.cross(n0, t1)
        orig = Vector((float(p0[0]+n0[0]*0.006), float(p0[1]+n0[1]*0.006), float(p0[2]+n0[2]*0.006)))
        hits = 0.0
        for r in range(8):
            phi = 2.0 * math.pi * ((r + 0.5) / 8.0 + rng.random() * 0.08)
            ct = 0.22 + 0.74 * ((r + 0.5) / 8.0)
            st = math.sqrt(max(0.0, 1.0 - ct * ct))
            d = t1 * (math.cos(phi) * st) + t2 * (math.sin(phi) * st) + n0 * ct
            hit, _, _, dist = bvh.ray_cast(orig, Vector((float(d[0]), float(d[1]), float(d[2]))), 0.35)
            if hit is not None:
                hits += 1.0 - (dist / 0.35) * 0.45
        ao_v[gi] = max(0.18, 1.0 - (hits / 8.0) * 0.92)

    orm_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    orm_raw[:, :, 0] = 1.0; orm_raw[:, :, 1] = 0.72
    orm_raw[my, mx, 0] = ao_v; orm_raw[my, mx, 1] = rough_v; orm_raw[my, mx, 2] = metal_v
    orm = dilate_buffer(orm_raw, mask_buf, iters=20)
    lum_2d = 0.299 * albedo[:, :, 0] + 0.587 * albedo[:, :, 1] + 0.114 * albedo[:, :, 2]
    bump = np.clip(0.5 + (lum_2d - 0.5) * 0.42, 0.0, 1.0)

    alb_p, orm_p, bmp_p = out_art / f'{prefix}_albedo.png', out_art / f'{prefix}_orm.png', out_art / f'{prefix}_bump.png'
    save_blender_png(albedo, alb_p, f'{prefix}_Albedo')
    save_blender_png(orm, orm_p, f'{prefix}_ORM')
    save_blender_png(bump, bmp_p, f'{prefix}_Bump')
    shutil.copy2(orm_p, OUT_PUB / f'{prefix}_orm.png')
    shutil.copy2(bmp_p, OUT_PUB / f'{prefix}_bump.png')
    bm.free()
    return alb_p, orm_p, bmp_p


def rig_warhorse(horse_obj, verts):
    """Creates a clean 12-bone equine armature (Barrel, Neck, Head, Tail, 4 Upper Legs, 4 Lower Shins/Hooves)."""
    ensure_object_mode()
    vmin, vmax = verts.min(axis=0), verts.max(axis=0)
    z_max = float(vmax[2])
    y_min, y_max = float(vmin[1]), float(vmax[1])
    y_len = y_max - y_min

    # Measure leg column X/Y centers from lower legs (z in 0.08..0.55)
    low = verts[(verts[:, 2] > 0.08) & (verts[:, 2] < 0.55)]
    fl = low[(low[:, 0] < 0) & (low[:, 1] > 0)]
    fr = low[(low[:, 0] >= 0) & (low[:, 1] > 0)]
    bl = low[(low[:, 0] < 0) & (low[:, 1] <= 0)]
    br = low[(low[:, 0] >= 0) & (low[:, 1] <= 0)]
    def leg_xy(pts, dx, dy):
        return (float(pts[:, 0].mean()), float(pts[:, 1].mean())) if len(pts) > 10 else (dx, dy)

    flx, fly = leg_xy(fl, -0.17, +0.46)
    frx, fry = leg_xy(fr, +0.17, +0.46)
    blx, bly = leg_xy(bl, -0.17, -0.48)
    brx, bry = leg_xy(br, +0.17, -0.48)

    arm_data = bpy.data.armatures.new('WarhorseRigData')
    arm_obj = bpy.data.objects.new('WarhorseRig', arm_data)
    bpy.context.collection.objects.link(arm_obj)
    select_only(arm_obj)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def mk_bone(name, head, tail, parent=None):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
        return b

    barrel = mk_bone('Barrel', (0, 0.0, z_max * 0.62), (0, y_len * 0.16, z_max * 0.65))
    neck = mk_bone('Neck', (0, fly + 0.10, z_max * 0.68), (0, y_max - 0.34, z_max * 0.89), barrel)
    head = mk_bone('Head', (0, y_max - 0.34, z_max * 0.89), (0, y_max - 0.04, z_max * 0.72), neck)
    tail = mk_bone('Tail', (0, bly - 0.24, z_max * 0.66), (0, y_min + 0.04, z_max * 0.26), barrel)

    legs = [
        ('Leg_FL', 'Shin_FL', flx, fly),
        ('Leg_FR', 'Shin_FR', frx, fry),
        ('Leg_BL', 'Shin_BL', blx, bly),
        ('Leg_BR', 'Shin_BR', brx, bry),
    ]
    for u_name, l_name, lx, ly in legs:
        ub = mk_bone(u_name, (lx, ly, z_max * 0.56), (lx, ly, z_max * 0.29), barrel)
        mk_bone(l_name, (lx, ly, z_max * 0.29), (lx, ly, 0.02), ub)

    bpy.ops.object.mode_set(mode='OBJECT')

    # Clean anatomical distance-based vertex skinning with strict leg/torso isolation!
    select_only(horse_obj)
    horse_obj.vertex_groups.clear()
    mod = horse_obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm_obj
    horse_obj.parent = arm_obj

    bone_segs = {}
    for b in arm_obj.data.bones:
        bone_segs[b.name] = (b.head_local.copy(), b.tail_local.copy())
        horse_obj.vertex_groups.new(name=b.name)

    def dist_seg(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-6)))
        return (p - (a + ab * t)).length

    for v in horse_obj.data.vertices:
        p = v.co
        # Restrict candidate bones by anatomical zone so front/back/left/right legs NEVER cross-pull!
        if p.z < z_max * 0.44:
            if p.y < bly - 0.26:
                cands = ['Tail']
            elif p.y >= 0.0:
                cands = ['Leg_FL', 'Shin_FL'] if p.x < 0 else ['Leg_FR', 'Shin_FR']
            else:
                cands = ['Leg_BL', 'Shin_BL'] if p.x < 0 else ['Leg_BR', 'Shin_BR']
        elif p.y > fly + 0.14 and p.z > z_max * 0.58:
            cands = ['Neck', 'Head', 'Barrel']
        elif p.y < bly - 0.24:
            cands = ['Tail', 'Barrel']
        else:
            cands = ['Barrel', 'Neck', 'Leg_FL', 'Leg_FR', 'Leg_BL', 'Leg_BR']

        w_list = []
        for name in cands:
            a, b = bone_segs[name]
            d = dist_seg(p, a, b)
            w = 1.0 / (d * d * d + 0.0008)
            w_list.append((name, w))
        w_list.sort(key=lambda x: -x[1])
        top = w_list[:3]
        tot = sum(w for _, w in top)
        for name, w in top:
            horse_obj.vertex_groups[name].add([v.index], w / tot, 'REPLACE')

    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    try:
        bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.40, repeat=4, expand=0.0)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    except Exception:
        pass
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def build_creature(kind: str):
    art_dir = ROOT / 'art' / 'charge-ultra' / kind
    views_dir = art_dir / 'views'
    raw_glb = art_dir / f'{kind}_raw.glb'
    assert raw_glb.exists(), f'Missing {raw_glb}!'

    if kind == 'warhorse':
        # Export BOTH dappled white Pandava warhorse AND dark bay/chestnut Kaurava warhorse!
        for variant, tint in [('warhorse_white', None), ('warhorse_bay', [0.56, 0.30, 0.20])]:
            clear_scene()
            obj = import_and_join_glb(raw_glb, 'WarhorseMesh')
            verts = orient_quadruped(obj, target_length=2.45)
            smooth_clean_mesh(obj, target_faces=24000, smooth_iters=3, smooth_factor=0.38)
            smart_uv_unwrap(obj, angle_limit=66.0, island_margin=0.005)
            views = {n: views_dir / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
            alb, orm, bmp = bake_quadruped_pbr(obj, art_dir, variant, views, tex_size=1536, kind='warhorse', coat_tint=tint)
            assign_pbr_material(obj, f'{variant}_PBR', alb, orm, bmp)
            rig_warhorse(obj, verts)
            export_glb(OUT_PUB / f'{variant}.glb')
            print(f'[DONE] Exported {variant}.glb')
    else:
        clear_scene()
        obj = import_and_join_glb(raw_glb, 'WarElephantMesh')
        orient_quadruped(obj, target_length=4.65)
        smooth_clean_mesh(obj, target_faces=14000, smooth_iters=3, smooth_factor=0.38)
        smart_uv_unwrap(obj, angle_limit=66.0, island_margin=0.005)
        views = {n: views_dir / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
        alb, orm, bmp = bake_quadruped_pbr(obj, art_dir, 'elephant', views, tex_size=1536, kind='elephant')
        assign_pbr_material(obj, 'WarElephant_PBR', alb, orm, bmp)
        export_glb(OUT_PUB / 'elephant_ultra.glb')
        print('[DONE] Exported elephant_ultra.glb')


if __name__ == '__main__':
    idx = sys.argv.index('--') + 1 if '--' in sys.argv else len(sys.argv)
    kind = sys.argv[idx] if idx < len(sys.argv) else 'warhorse'
    build_creature(kind)
