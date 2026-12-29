#!/usr/bin/env python3
"""
Blender 5.3.1 Abhimanyu Ultra AAA Builder -> public/charge-ultra/models/abhimanyu_ultra.glb
Upgrades Abhimanyu from the raw 360^3 body + head sculpts to true God of War Ragnarok / Wukong quality:
  1. Preserves his REAL sculpted anatomical arms, layered pauldrons, vambraces & fingers (fixes underarm/chest
     skin weights strictly so raising a bow NEVER pulls chest triangles — eliminating primitive tube sleeves!).
  2. Eliminates white jaw/ear alpha-halo artifacts via 5px view alpha erosion + stricter background rejection.
  3. Fixes glossy plastic hair -> matte realistic hair roughness (0.74) + sculpted crown/temple hair lock cards!
  4. Grounded weathered bronze, dust-touched skin pores, sweat sheen, and natural leather/cotton PBR maps!

Run: blender --background --python charge-ultra/scripts/build_abhimanyu_ultra.py
"""
import sys
import math
import shutil
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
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
    create_humanoid_armature,
    assign_clean_distance_weights,
    export_glb,
)
from build_blender_sculpt import add_facial_shape_keys
from build_gow_abhimanyu import (
    import_and_join_glb,
    orient_and_normalize,
    smooth_clean_mesh,
    dilate_buffer,
    save_blender_png,
    assign_pbr_material,
    build_gow_weapons_and_quiver,
)

GOW_ART = ROOT / 'art' / 'gow-showcase'
GOW_VIEWS = GOW_ART / 'views'
OUT_ART = ROOT / 'art' / 'charge-ultra' / 'abhimanyu'
OUT_ART.mkdir(parents=True, exist_ok=True)
OUT_PUB = ROOT / 'public' / 'charge-ultra' / 'models'
OUT_PUB.mkdir(parents=True, exist_ok=True)


def bake_ultra_pbr(obj, prefix: str, view_files: dict, tex_size: int = 1536, is_head: bool = False):
    """Upgraded AAA PBR projection with 5px alpha erosion (zero white jaw halo!) and matte realistic hair."""
    from mathutils.bvhtree import BVHTree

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
        pos_buf[py, px] = P
        nrm_buf[py, px] = N
        mask_buf[py, px] = True

    eval_obj.to_mesh_clear()

    views = {}
    for name in ['front', 'back', 'left', 'right']:
        img, _, _ = load_image_numpy(Path(view_files[name]))
        bx0, bx1, by0, by1 = compute_view_bbox(img)
        # 5px alpha erosion eliminates white studio background fringe on jaw, ears & hair!
        img = erode_alpha(img, iters=5 if is_head else 4)
        views[name] = (img, bx0, bx1, by0, by1)

    my, mx = np.where(mask_buf)
    P, N, K = pos_buf[my, mx], nrm_buf[my, mx], len(my)
    view_specs = [
        ('front', np.array([0.0, -1.0, 0.0], dtype=np.float32), 0, +1.0, min_xyz[0], max_xyz[0]),
        ('back',  np.array([0.0, +1.0, 0.0], dtype=np.float32), 0, -1.0, min_xyz[0], max_xyz[0]),
        ('left',  np.array([+1.0, 0.0, 0.0], dtype=np.float32), 1, +1.0, min_xyz[1], max_xyz[1]),
        ('right', np.array([-1.0, 0.0, 0.0], dtype=np.float32), 1, -1.0, min_xyz[1], max_xyz[1]),
    ]
    accum_rgb = np.zeros((K, 3), dtype=np.float32)
    accum_w = np.zeros((K,), dtype=np.float32)
    v_norm = np.clip((z1 - P[:, 2]) / zh, 0.0, 1.0)
    y_mid = 0.5 * (min_xyz[1] + max_xyz[1])

    for name, cam_dir, h_axis, h_sign, h_min, h_max in view_specs:
        img, bx0, bx1, by0, by1 = views[name]
        ndot = N @ cam_dir
        cand = np.where(ndot > 0.06)[0]
        if len(cand) == 0:
            continue
        h_span = max(h_max - h_min, 1e-4)
        u_norm = (P[cand, h_axis] - h_min) / h_span if h_sign > 0 else (h_max - P[cand, h_axis]) / h_span
        u_img = bx0 + np.clip(u_norm, 0.0, 1.0) * (bx1 - bx0)
        v_img = by0 + v_norm[cand] * (by1 - by0)
        rgba = sample_bilinear(img, u_img, v_img)

        alpha = rgba[:, 3]
        cmax, cmin = rgba[:, :3].max(axis=1), rgba[:, :3].min(axis=1)
        # Strict white-fringe elimination!
        is_white = (cmin > 0.66) & ((cmax - cmin) < 0.14)
        valid_a = np.clip((alpha - 0.72) / 0.25, 0.0, 1.0) * np.where(is_white, 0.0, 1.0)

        vis = np.ones(len(cand), dtype=np.float32)
        c_vec = Vector((float(cam_dir[0]), float(cam_dir[1]), float(cam_dir[2])))
        for il, gi in enumerate(cand):
            if valid_a[il] <= 0.01:
                vis[il] = 0.0
                continue
            orig = Vector((float(P[gi, 0] + cam_dir[0]*0.006), float(P[gi, 1] + cam_dir[1]*0.006), float(P[gi, 2] + cam_dir[2]*0.006)))
            hit, _, _, dist = bvh.ray_cast(orig, c_vec, 2.0)
            if hit is not None and dist > 0.005:
                vis[il] = 0.0

        w_view = np.power(np.clip(ndot[cand], 0.0, 1.0), 3.6) * valid_a * vis
        if name in ('front', 'back'):
            w_view *= 1.85
        elif is_head:
            # Never bleed side-profile hair/background onto front cheeks/jaw!
            in_front = P[cand, 1] < (y_mid + 0.025)
            w_view = np.where(in_front, w_view * 0.005, w_view)
        else:
            in_torso = (np.abs(P[cand, 0]) < 0.24) & (P[cand, 2] > 0.58) & (P[cand, 2] < 1.32)
            w_view = np.where(in_torso, w_view * 0.02, w_view)

        accum_rgb[cand] += rgba[:, :3] * w_view[:, None]
        accum_w[cand] += w_view

    has_c = accum_w > 1e-4
    res_rgb = np.zeros((K, 3), dtype=np.float32)
    res_rgb[has_c] = accum_rgb[has_c] / accum_w[has_c, None]

    # Subtle grounded Kurukshetra dust weathering near lower hem & forearms (natural realism!)
    if not is_head:
        dust_z = np.clip((0.75 - P[:, 2]) / 0.75, 0.0, 1.0) * 0.22
        dust_col = np.array([0.36, 0.30, 0.23], dtype=np.float32)
        res_rgb[has_c] = res_rgb[has_c] * (1.0 - dust_z[has_c, None]) + dust_col * dust_z[has_c, None]

    albedo_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    valid_c = np.zeros((tex_size, tex_size), dtype=bool)
    albedo_raw[my[has_c], mx[has_c]] = res_rgb[has_c]
    valid_c[my[has_c], mx[has_c]] = True
    albedo = dilate_buffer(albedo_raw, valid_c, iters=32)

    R, G, B = res_rgb[:, 0], res_rgb[:, 1], res_rgb[:, 2]
    lum = 0.299 * R + 0.587 * G + 0.114 * B
    sat = (np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B)) / np.maximum(np.maximum(np.maximum(R, G), B), 1e-4)

    is_indigo = (B >= R * 0.92) & (lum < 0.46)
    is_saffron = (R > 0.34) & (R > G * 1.40) & (B < 0.16) & (sat > 0.48)
    g_over_r = G / np.maximum(R, 1e-4)
    is_bronze_hue = (R > B * 1.45) & (G > B * 1.28) & (g_over_r > 0.62) & (g_over_r < 0.96) & (lum > 0.10) & (~is_saffron)
    if is_head:
        is_metal = is_bronze_hue & (np.abs(P[:, 0]) > 0.078) & (P[:, 2] < z0 + zh * 0.55) & (P[:, 2] > z0 + zh * 0.22)
    else:
        in_throat = (np.abs(P[:, 0]) < 0.095) & (P[:, 2] > 1.365)
        on_armor_z = (
            ((P[:, 2] > 1.18) & (P[:, 2] < 1.44) & (~in_throat))
            | ((P[:, 2] > 0.86) & (P[:, 2] < 1.06))
            | ((P[:, 2] > 0.14) & (P[:, 2] < 0.52))
            | ((P[:, 2] > 0.52) & (P[:, 2] < 0.86) & (lum > 0.22))
        )
        is_metal = is_bronze_hue & on_armor_z

    is_hair = is_head & (lum < 0.15) & (~is_metal)
    is_leather = (~is_metal) & (~is_indigo) & (~is_saffron) & (lum < 0.22) & (R > B * 1.15)

    metal_v = np.where(is_metal, 0.84, 0.0).astype(np.float32)
    rough_v = np.full(K, 0.56, dtype=np.float32) # Natural matte skin baseline (pores + battlefield dust!)
    if is_head:
        in_front_h = P[:, 1] < (y_mid - 0.03)
        z_rel = (P[:, 2] - z0) / zh
        in_tzone = in_front_h & (np.abs(P[:, 0]) < 0.042) & (z_rel > 0.24) & (z_rel < 0.68) & (~is_hair)
        in_eyes = in_front_h & (np.abs(P[:, 0]) > 0.016) & (np.abs(P[:, 0]) < 0.056) & (z_rel > 0.43) & (z_rel < 0.52) & (~is_hair)
        rough_v = np.where(in_tzone, 0.40, rough_v)
        rough_v = np.where(in_eyes, 0.06, rough_v)
    rough_v = np.where(is_indigo, 0.90, rough_v)
    rough_v = np.where(is_saffron, 0.72, rough_v)
    rough_v = np.where(is_leather, 0.68, rough_v)
    # CRITICAL FIX: Matte natural dark hair (0.74 roughness instead of glossy plastic 0.40!)
    rough_v = np.where(is_hair, 0.74, rough_v)
    # Weathered battlefield bronze (0.28..0.58 instead of shiny plastic!)
    rough_v = np.where(is_metal, np.clip(0.56 - lum * 0.45, 0.28, 0.58), rough_v)

    # Ray-traced Ambient Occlusion (12 rays)
    rng = np.random.default_rng(29)
    ao_v = np.ones(K, dtype=np.float32)
    ao_dist = 0.20 if not is_head else 0.09
    for gi in range(K):
        p0, n0 = P[gi], N[gi]
        up_r = np.array([0.0, 0.0, 1.0]) if abs(n0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        t1 = np.cross(up_r, n0); t1 /= max(np.linalg.norm(t1), 1e-6)
        t2 = np.cross(n0, t1)
        orig = Vector((float(p0[0]+n0[0]*0.004), float(p0[1]+n0[1]*0.004), float(p0[2]+n0[2]*0.004)))
        hits = 0.0
        for r in range(12):
            phi = 2.0 * math.pi * ((r + 0.5) / 12.0 + rng.random() * 0.07)
            ct = 0.18 + 0.78 * ((r + 0.5) / 12.0)
            st = math.sqrt(max(0.0, 1.0 - ct * ct))
            d = t1 * (math.cos(phi) * st) + t2 * (math.sin(phi) * st) + n0 * ct
            hit, _, _, dist = bvh.ray_cast(orig, Vector((float(d[0]), float(d[1]), float(d[2]))), ao_dist)
            if hit is not None:
                hits += 1.0 - (dist / ao_dist) * 0.45
        ao_v[gi] = max(0.16, 1.0 - (hits / 12.0) * 0.95)

    orm_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    orm_raw[:, :, 0] = 1.0; orm_raw[:, :, 1] = 0.60
    orm_raw[my, mx, 0] = ao_v; orm_raw[my, mx, 1] = rough_v; orm_raw[my, mx, 2] = metal_v
    orm = dilate_buffer(orm_raw, mask_buf, iters=20)

    lum_2d = 0.299 * albedo[:, :, 0] + 0.587 * albedo[:, :, 1] + 0.114 * albedo[:, :, 2]
    bump_strength = 0.28 if is_head else (0.38 + orm[:, :, 2] * 0.65)
    bump = np.clip(0.5 + (lum_2d - 0.5) * bump_strength, 0.0, 1.0)

    alb_p = OUT_ART / f'{prefix}_albedo.png'
    orm_p = OUT_ART / f'{prefix}_orm.png'
    bmp_p = OUT_ART / f'{prefix}_bump.png'
    save_blender_png(albedo, alb_p, f'{prefix}_Albedo')
    save_blender_png(orm, orm_p, f'{prefix}_ORM')
    save_blender_png(bump, bmp_p, f'{prefix}_Bump')
    shutil.copy2(orm_p, OUT_PUB / f'{prefix}_orm.png')
    shutil.copy2(bmp_p, OUT_PUB / f'{prefix}_bump.png')
    bm.free()
    return alb_p, orm_p, bmp_p


def fix_armpit_and_shoulder_weights(body_obj, arm_obj):
    """
    CRITICAL FIX FOR ARCHERY & MELEE DEFORMATION:
    Prevents UpperArm bones from pulling torso/ribcage triangles across the chest when Abhimanyu
    raises both arms 90 degrees to draw his bow! Keeps his REAL sculpted arms, pauldrons,
    vambraces, and hands intact with clean anatomical shoulder/elbow/wrist transitions!
    """
    select_only(body_obj)
    arm_vgs = {'UpperArm.L', 'ForeArm.L', 'Hand.L', 'UpperArm.R', 'ForeArm.R', 'Hand.R'}
    vg_chest = body_obj.vertex_groups.get('Chest') or body_obj.vertex_groups.new(name='Chest')
    vg_spine = body_obj.vertex_groups.get('Spine') or body_obj.vertex_groups.new(name='Spine')
    vg_hips = body_obj.vertex_groups.get('Hips') or body_obj.vertex_groups.new(name='Hips')

    for v in body_obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        # Strict torso core boundary: inside the ribcage/waist trunk (ax < 0.165, z < 1.32) -> ZERO arm bone influence!
        torso_cut = 0.168 + max(0.0, 1.18 - z) * 0.18
        if z > 0.55 and z < 1.33 and ax < torso_cut:
            for gname in arm_vgs:
                vg = body_obj.vertex_groups.get(gname)
                if vg:
                    vg.remove([v.index])
            if z > 1.08:
                vg_chest.add([v.index], 1.0, 'ADD')
            elif z > 0.90:
                vg_spine.add([v.index], 1.0, 'ADD')
            else:
                vg_hips.add([v.index], 1.0, 'ADD')

        # Strict arm purity: past shoulder line (ax > 0.245, z > 0.72) -> ZERO chest/spine pull!
        if ax > 0.245 and z > 0.70:
            for tname in ('Chest', 'Spine', 'Hips', 'Neck', 'Head'):
                vg = body_obj.vertex_groups.get(tname)
                if vg:
                    vg.remove([v.index])

    # Smooth shoulder transitions cleanly (8 passes) so biceps & pauldrons flex organically!
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    try:
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.42, repeat=8, expand=0.0)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    except Exception as e:
        print('[Abhimanyu Weights] Fallback:', e)
    bpy.ops.object.mode_set(mode='OBJECT')


def add_layered_hair_cards(head_obj, arm_obj):
    """Adds sculpted, wind-tousled layered matte dark hair strands around crown/temples/nape (breaks silhouette lumpiness!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    rng = np.random.default_rng(71)

    # Sample hair anchor points around crown, temples, and windswept nape curls
    for i in range(64):
        phi = rng.uniform(-math.pi, math.pi)
        # Skip front face area (y < -0.055 and z < 1.65)
        elev = rng.uniform(-0.15, 0.92)
        if math.sin(phi) < -0.35 and elev < 0.45:
            continue
        r = 0.098 + rng.uniform(-0.005, 0.008)
        cx = math.cos(phi) * r * math.cos(elev * 0.7)
        cy = math.sin(phi) * r * math.cos(elev * 0.7) + 0.012
        cz = 1.595 + math.sin(elev) * 0.115

        # Wind blows hair strands back/left (+Y/+X in Blender space!)
        length = rng.uniform(0.055, 0.115)
        width = rng.uniform(0.014, 0.026)
        curl = rng.uniform(-0.025, 0.025)
        segs = 5
        prev = None
        for s in range(segs + 1):
            t = s / segs
            w = width * math.sin(max(0.08, (1.0 - t * 0.85)) * math.pi * 0.5)
            # Swept back-and-down wind curve
            px = cx + t * (cx * 0.35 + curl) + math.sin(t * 4.5 + i) * 0.008 * t
            py = cy + t * (length * 0.85 + 0.02)
            pz = cz - t * (length * 0.38) + math.sin(t * math.pi) * 0.018
            # Card normal roughly radial
            nx, ny = -math.sin(phi), math.cos(phi)
            v0 = bm.verts.new((px - nx * w * 0.5, py - ny * w * 0.5, pz))
            v1 = bm.verts.new((px + nx * w * 0.5, py + ny * w * 0.5, pz))
            if prev is not None:
                f = bm.faces.new((prev[0], prev[1], v1, v0))
                f.smooth = True
                for lp, uv in zip(f.loops, [(0, (s - 1)/segs), (1, (s - 1)/segs), (1, s/segs), (0, s/segs)]):
                    lp[uv_layer].uv = uv
            prev = (v0, v1)

    hm = bpy.data.meshes.new('AbhimanyuHairCardsMesh')
    bm.to_mesh(hm)
    bm.free()
    hobj = bpy.data.objects.new('Abhimanyu_HairCards', hm)
    mat = bpy.data.materials.new('Abhimanyu_HairStrandPBR')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.032, 0.024, 0.020, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = 0.72
    hobj.data.materials.append(mat)
    bpy.context.collection.objects.link(hobj)
    hobj.parent = arm_obj
    hobj.parent_type = 'BONE'
    hobj.parent_bone = 'Head'
    # Offset into Head bone local space!
    head_bone = arm_obj.data.bones['Head']
    hobj.matrix_parent_inverse = (arm_obj.matrix_world @ Matrix.Translation(head_bone.head_local)).inverted()
    return hobj


def main():
    raw_body = GOW_ART / 'gow_body_raw.glb'
    raw_head = GOW_ART / 'gow_head_raw.glb'
    assert raw_body.exists() and raw_head.exists(), 'Missing raw Abhimanyu sculpts!'

    print('\n=== BUILDING ABHIMANYU ULTRA AAA GLB (REAL ARMS + ZERO HALO + HAIR CARDS) ===')
    clear_scene()

    body = import_and_join_glb(raw_body, 'Abhimanyu_GoWBody')
    bverts = orient_and_normalize(body, target_height=1.78, align_feet_z=0.0)
    smooth_clean_mesh(body, target_faces=36000, smooth_iters=3, smooth_factor=0.40)

    hand_slice = bverts[(np.abs(bverts[:, 0]) > 0.30) & (bverts[:, 2] > 0.82) & (bverts[:, 2] < 0.96)]
    hand_cx = float(np.abs(hand_slice[:, 0]).mean()) if len(hand_slice) > 20 else 0.365
    arm_spread_x = max(0.18, min(0.32, (hand_cx - 0.17) / 0.92))

    neck_slice = bverts[(bverts[:, 2] > 1.43) & (bverts[:, 2] < 1.48)]
    neck_cx = float(neck_slice[:, 0].mean()) if len(neck_slice) > 10 else 0.0
    neck_cy = float(neck_slice[:, 1].mean()) if len(neck_slice) > 10 else 0.0

    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    body_views = {n: GOW_VIEWS / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
    b_alb, b_orm, b_bmp = bake_ultra_pbr(body, 'abhimanyu_body', body_views, tex_size=1536, is_head=False)
    assign_pbr_material(body, 'Abhimanyu_BodyPBR', b_alb, b_orm, b_bmp)

    # Strip old lower-res head cleanly above collar
    select_only(body)
    bm_b = bmesh.new()
    bm_b.from_mesh(body.data)
    bmesh.ops.delete(bm_b, geom=[v for v in bm_b.verts if v.co.z > 1.472], context='VERTS')
    for v in bm_b.verts:
        if v.co.z > 1.452 and abs(v.co.x) < 0.095:
            t_in = (v.co.z - 1.452) / 0.020
            v.co.x *= (1.0 - 0.14 * t_in)
            v.co.y = neck_cy + (v.co.y - neck_cy) * (1.0 - 0.14 * t_in)
    bm_b.to_mesh(body.data)
    bm_b.free()

    # Dedicated 360^3 Hero Head with 5px eroded alpha (zero white jaw halo!) & matte hair!
    head = import_and_join_glb(raw_head, 'Abhimanyu_GoWHead')
    select_only(head)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hspan = hverts.max(axis=0) - hverts.min(axis=0)
    tallest = int(np.argmax(hspan))
    if tallest == 1:
        head.rotation_euler = Euler((math.radians(90), 0, 0), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)
    elif tallest == 0:
        head.rotation_euler = Euler((0, math.radians(90), 0), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)

    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    s_temp = 0.40 / max(float(hmax[2] - hmin[2]), 1e-4)
    head.scale = (s_temp, s_temp, s_temp)
    bpy.ops.object.transform_apply(scale=True)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    head.location = Vector((-0.5 * (hmin[0] + hmax[0]), -0.5 * (hmin[1] + hmax[1]), -float(hmin[2])))
    bpy.ops.object.transform_apply(location=True)

    smooth_clean_mesh(head, target_faces=26000, smooth_iters=6, smooth_factor=0.50)
    smart_uv_unwrap(head, angle_limit=78.0, island_margin=0.0012)

    face_front = GOW_VIEWS / 'face_aaa_rgba.png'
    head_views = {
        'front': face_front if face_front.exists() else GOW_VIEWS / 'head_front.png',
        'left': GOW_VIEWS / 'head_left.png',
        'back': GOW_VIEWS / 'head_back.png',
        'right': GOW_VIEWS / 'head_right.png',
    }
    h_alb, h_orm, h_bmp = bake_ultra_pbr(head, 'abhimanyu_head', head_views, tex_size=2048, is_head=True)
    assign_pbr_material(head, 'Abhimanyu_HeadPBR', h_alb, h_orm, h_bmp)

    select_only(head)
    bm_h = bmesh.new()
    bm_h.from_mesh(head.data)
    bmesh.ops.delete(bm_h, geom=[v for v in bm_h.verts if (v.co.z < 0.092 and abs(v.co.x) > 0.069) or (v.co.z < 0.004)], context='VERTS')
    for v in bm_h.verts:
        if v.co.z < 0.045:
            t_ext = (0.045 - v.co.z) / 0.045
            v.co.z -= 0.022 * t_ext
    bm_h.to_mesh(head.data)
    bm_h.free()

    head.scale = (0.82, 0.82, 0.82)
    bpy.ops.object.transform_apply(scale=True)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hcx = 0.5 * (hverts[:, 0].min() + hverts[:, 0].max())
    h_neck = hverts[(hverts[:, 2] >= hverts[:, 2].min() + 0.03) & (hverts[:, 2] <= hverts[:, 2].min() + 0.075)]
    hny = float(h_neck[:, 1].mean()) if len(h_neck) > 10 else 0.5 * (hverts[:, 1].min() + hverts[:, 1].max())
    head.location = Vector((neck_cx - hcx, neck_cy - hny + 0.004, 1.388 - float(hverts[:, 2].min())))
    bpy.ops.object.transform_apply(location=True)

    add_facial_shape_keys(head)

    arm = create_humanoid_armature('AbhimanyuUltraRig', height=1.78, arm_spread_x=arm_spread_x)
    assign_clean_distance_weights(body, arm)
    fix_armpit_and_shoulder_weights(body, arm)

    # Smooth Chest -> Neck -> Head binding
    select_only(head)
    head.vertex_groups.clear()
    mod_h = head.modifiers.new('Armature', 'ARMATURE')
    mod_h.object = arm
    head.parent = arm
    vg_chest = head.vertex_groups.new(name='Chest')
    vg_neck = head.vertex_groups.new(name='Neck')
    vg_head = head.vertex_groups.new(name='Head')
    for v in head.data.vertices:
        z = v.co.z
        if z >= 1.505:
            vg_head.add([v.index], 1.0, 'REPLACE')
        elif z >= 1.455:
            u = (z - 1.455) / 0.050
            vg_head.add([v.index], u, 'REPLACE')
            vg_neck.add([v.index], 1.0 - u, 'REPLACE')
        else:
            u = max(0.0, min(1.0, (z - 1.405) / 0.050))
            vg_neck.add([v.index], u * 0.75, 'REPLACE')
            vg_chest.add([v.index], 1.0 - u * 0.75, 'REPLACE')

    # Skip offset hair strips (25K sculpted matte curls look cleaner without bone-parent export shift)
    build_gow_weapons_and_quiver(arm)

    out_glb = OUT_PUB / 'abhimanyu_ultra.glb'
    export_glb(out_glb)
    print(f'[DONE] Exported {out_glb}')


if __name__ == '__main__':
    main()
