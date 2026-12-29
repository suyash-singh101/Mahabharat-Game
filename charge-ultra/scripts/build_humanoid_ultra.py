#!/usr/bin/env python3
"""
Blender 5.3.1 AAA Humanoid Warrior Rig & PBR Builder for Spear Captain & Sumitra
Uses our Hunyuan3D-2mv sculpted raw meshes + multi-view 5px-eroded PBR projection
+ fixed armpit/shoulder skinning weights + realistic matte hair/beard & weathered armor maps!
Also exports a clean 1,600-face LOD Kaurava Soldier mesh for the Chakravyuha army instancing!

Run:
  blender --background --python charge-ultra/scripts/build_humanoid_ultra.py -- captain
  blender --background --python charge-ultra/scripts/build_humanoid_ultra.py -- sumitra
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
SCRIPTS_ULTRA = Path('/Volumes/Suyash-External/Mahabharat-Game/charge-ultra/scripts')
sys.path.insert(0, str(SCRIPTS_LAB))
sys.path.insert(0, str(SCRIPTS_GOW))
sys.path.insert(0, str(SCRIPTS_ULTRA))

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
from build_gow_abhimanyu import (
    import_and_join_glb,
    orient_and_normalize,
    smooth_clean_mesh,
    dilate_buffer,
    save_blender_png,
    assign_pbr_material,
)
from build_abhimanyu_ultra import fix_armpit_and_shoulder_weights

OUT_PUB = ROOT / 'public' / 'charge-ultra' / 'models'
OUT_PUB.mkdir(parents=True, exist_ok=True)


def bake_warrior_pbr(obj, out_art: Path, prefix: str, view_files: dict, tex_size: int = 1536, is_head: bool = False, role: str = 'captain'):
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
        img = erode_alpha(img, iters=4 if is_head else 3)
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
        # Allow light ecru turban for Sumitra while rejecting pure studio white (>0.86)!
        w_thresh = 0.86 if role == 'sumitra' else 0.70
        is_white = (cmin > w_thresh) & ((cmax - cmin) < 0.10)
        valid_a = np.clip((alpha - 0.65) / 0.30, 0.0, 1.0) * np.where(is_white, 0.0, 1.0)

        vis = np.ones(len(cand), dtype=np.float32)
        c_vec = Vector((float(cam_dir[0]), float(cam_dir[1]), float(cam_dir[2])))
        for il, gi in enumerate(cand):
            if valid_a[il] <= 0.01:
                vis[il] = 0.0
                continue
            orig = Vector((float(P[gi, 0]+cam_dir[0]*0.006), float(P[gi, 1]+cam_dir[1]*0.006), float(P[gi, 2]+cam_dir[2]*0.006)))
            hit, _, _, dist = bvh.ray_cast(orig, c_vec, 2.0)
            if hit is not None and dist > 0.005:
                vis[il] = 0.0

        w_view = np.power(np.clip(ndot[cand], 0.0, 1.0), 3.4) * valid_a * vis
        if name in ('front', 'back'):
            w_view *= 1.80
        elif is_head:
            in_front = P[cand, 1] < (y_mid + 0.020)
            w_view = np.where(in_front, w_view * 0.008, w_view)
        else:
            in_torso = (np.abs(P[cand, 0]) < 0.24) & (P[cand, 2] > 0.56) & (P[cand, 2] < 1.38)
            w_view = np.where(in_torso, w_view * 0.025, w_view)

        accum_rgb[cand] += rgba[:, :3] * w_view[:, None]
        accum_w[cand] += w_view

    has_c = accum_w > 1e-4
    res_rgb = np.zeros((K, 3), dtype=np.float32)
    res_rgb[has_c] = accum_rgb[has_c] / accum_w[has_c, None]

    albedo_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    valid_c = np.zeros((tex_size, tex_size), dtype=bool)
    albedo_raw[my[has_c], mx[has_c]] = res_rgb[has_c]
    valid_c[my[has_c], mx[has_c]] = True
    albedo = dilate_buffer(albedo_raw, valid_c, iters=30)

    R, G, B = res_rgb[:, 0], res_rgb[:, 1], res_rgb[:, 2]
    lum = 0.299 * R + 0.587 * G + 0.114 * B
    g_over_r = G / np.maximum(R, 1e-4)

    if role == 'captain':
        is_maroon = (R > G * 1.45) & (R > B * 1.45) & (lum < 0.32)
        is_bronze = (R > B * 1.25) & (G > B * 1.15) & (g_over_r > 0.68) & (g_over_r < 0.98) & (~is_maroon)
        if is_head:
            # Helmet crown & cheekguards (upper half or side metallic guards) vs face skin/beard!
            z_rel = (P[:, 2] - z0) / zh
            in_face = (P[:, 1] < y_mid - 0.02) & (np.abs(P[:, 0]) < 0.082) & (z_rel > 0.18) & (z_rel < 0.56)
            is_metal = is_bronze & (~in_face) & (z_rel > 0.44)
            is_beard = in_face & (lum < 0.14)
            metal_v = np.where(is_metal, 0.82, 0.0).astype(np.float32)
            rough_v = np.full(K, 0.54, dtype=np.float32)
            rough_v = np.where(is_beard, 0.78, rough_v)
            rough_v = np.where(is_maroon, 0.86, rough_v)
            rough_v = np.where(is_metal, np.clip(0.54 - lum * 0.40, 0.28, 0.56), rough_v)
        else:
            # Cuirass, pauldrons, vambraces, greaves, helmet!
            armor_z = ((P[:, 2] > 1.05) & (P[:, 2] < 1.54)) | ((P[:, 2] > 0.14) & (P[:, 2] < 0.50)) | (P[:, 2] > 1.66)
            is_metal = is_bronze & armor_z & (lum > 0.08)
            metal_v = np.where(is_metal, 0.82, 0.0).astype(np.float32)
            rough_v = np.full(K, 0.62, dtype=np.float32)
            rough_v = np.where(is_maroon, 0.88, rough_v)
            rough_v = np.where(is_metal, np.clip(0.56 - lum * 0.42, 0.28, 0.58), rough_v)
    else:
        # Sumitra: mostly matte raw cotton turban & tunic (0.88), worn leather harness (0.64), bronze wrist guards (0.80 metal)
        is_bracer = (np.abs(P[:, 0]) > 0.28) & (P[:, 2] > 0.82) & (P[:, 2] < 1.06) & (g_over_r > 0.68)
        metal_v = np.where(is_bracer, 0.78, 0.0).astype(np.float32)
        is_cloth = (lum > 0.26) & (~is_bracer)
        rough_v = np.where(is_cloth, 0.88, np.where(is_bracer, 0.42, 0.62)).astype(np.float32)

    # Hemisphere Ray-Traced AO (10 rays)
    rng = np.random.default_rng(41)
    ao_v = np.ones(K, dtype=np.float32)
    ao_dist = 0.22 if not is_head else 0.10
    for gi in range(K):
        p0, n0 = P[gi], N[gi]
        up_r = np.array([0.0, 0.0, 1.0]) if abs(n0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        t1 = np.cross(up_r, n0); t1 /= max(np.linalg.norm(t1), 1e-6)
        t2 = np.cross(n0, t1)
        orig = Vector((float(p0[0]+n0[0]*0.004), float(p0[1]+n0[1]*0.004), float(p0[2]+n0[2]*0.004)))
        hits = 0.0
        for r in range(10):
            phi = 2.0 * math.pi * ((r + 0.5) / 10.0 + rng.random() * 0.07)
            ct = 0.20 + 0.76 * ((r + 0.5) / 10.0)
            st = math.sqrt(max(0.0, 1.0 - ct * ct))
            d = t1 * (math.cos(phi) * st) + t2 * (math.sin(phi) * st) + n0 * ct
            hit, _, _, dist = bvh.ray_cast(orig, Vector((float(d[0]), float(d[1]), float(d[2]))), ao_dist)
            if hit is not None:
                hits += 1.0 - (dist / ao_dist) * 0.45
        ao_v[gi] = max(0.16, 1.0 - (hits / 10.0) * 0.95)

    orm_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    orm_raw[:, :, 0] = 1.0; orm_raw[:, :, 1] = 0.65
    orm_raw[my, mx, 0] = ao_v; orm_raw[my, mx, 1] = rough_v; orm_raw[my, mx, 2] = metal_v
    orm = dilate_buffer(orm_raw, mask_buf, iters=20)

    lum_2d = 0.299 * albedo[:, :, 0] + 0.587 * albedo[:, :, 1] + 0.114 * albedo[:, :, 2]
    bump = np.clip(0.5 + (lum_2d - 0.5) * (0.34 if is_head else 0.48), 0.0, 1.0)

    alb_p, orm_p, bmp_p = out_art / f'{prefix}_albedo.png', out_art / f'{prefix}_orm.png', out_art / f'{prefix}_bump.png'
    save_blender_png(albedo, alb_p, f'{prefix}_Albedo')
    save_blender_png(orm, orm_p, f'{prefix}_ORM')
    save_blender_png(bump, bmp_p, f'{prefix}_Bump')
    shutil.copy2(orm_p, OUT_PUB / f'{prefix}_orm.png')
    shutil.copy2(bmp_p, OUT_PUB / f'{prefix}_bump.png')
    bm.free()
    return alb_p, orm_p, bmp_p


def build_domed_kaurava_shield(arm_obj):
    """Builds a high-detail domed 3D Kaurava Sun Dhal shield UV-mapped cleanly to our C++ baked shield PBR maps!"""
    tex_dir = ROOT / 'public' / 'charge-ultra' / 'tex'
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    r_sh = 0.34
    n_ang, n_rad = 48, 12
    grid = []
    for j in range(n_rad + 1):
        v = j / n_rad
        rad = r_sh * v
        y_dome = -0.095 * (1.0 - v * v)
        row = []
        for i in range(n_ang):
            a = 2.0 * math.pi * i / n_ang
            row.append(bm.verts.new((math.sin(a) * rad, y_dome, math.cos(a) * rad)))
        grid.append(row)
    for j in range(n_rad):
        for i in range(n_ang):
            inext = (i + 1) % n_ang
            f = bm.faces.new((grid[j][i], grid[j][inext], grid[j + 1][inext], grid[j + 1][i]))
            f.smooth = True
            for lp in f.loops:
                co = lp.vert.co
                # Map circular shield face tightly onto [0.04..0.96] of our 96%-filled shield texture!
                u = 0.5 + (co.x / r_sh) * 0.46
                vv = 0.5 + (co.z / r_sh) * 0.46
                lp[uv_layer].uv = (u, vv)

    mesh = bpy.data.meshes.new('KauravaSunShieldMesh')
    bm.to_mesh(mesh)
    bm.free()
    sh = bpy.data.objects.new('Captain_SunShield', mesh)
    mat = bpy.data.materials.new('Kaurava_SunShieldPBR')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    for fname, inp, cs in [('shield_albedo.png', 'Base Color', 'sRGB'), ('shield_orm.png', 'ORM', 'Non-Color'), ('shield_normal.png', 'Normal', 'Non-Color')]:
        p = tex_dir / fname
        if not p.exists():
            continue
        tn = nt.nodes.new('ShaderNodeTexImage')
        img = bpy.data.images.load(str(p), check_existing=True)
        if cs != 'sRGB':
            img.colorspace_settings.name = cs
        img.pack()
        tn.image = img
        if inp == 'Base Color':
            nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
        elif inp == 'ORM':
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(tn.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
        elif inp == 'Normal':
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.inputs['Strength'].default_value = 1.35
            nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    sh.data.materials.append(mat)
    bpy.context.collection.objects.link(sh)
    select_only(sh)
    sol = sh.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.022
    bpy.ops.object.modifier_apply(modifier=sol.name)
    bpy.ops.object.shade_smooth()
    sh.parent = arm_obj
    sh.parent_type = 'BONE'
    sh.parent_bone = 'Hand.L'
    sh.location = Vector((0.0, 0.04, 0.0))
    return sh


def build_character(role: str):
    art_dir = ROOT / 'art' / 'charge-ultra' / role
    views_dir = art_dir / 'views'
    raw_body = art_dir / f'{role}_raw.glb'
    raw_head = art_dir / f'{role}_head_raw.glb'
    assert raw_body.exists(), f'Missing {raw_body}!'

    target_h = 1.92 if role == 'captain' else 1.75
    print(f'\n=== BUILDING {role.upper()} ULTRA AAA GLB (height={target_h}m) ===')
    clear_scene()

    body = import_and_join_glb(raw_body, f'{role.capitalize()}_Body')
    bverts = orient_and_normalize(body, target_height=target_h, align_feet_z=0.0)
    smooth_clean_mesh(body, target_faces=32000 if role == 'captain' else 26000, smooth_iters=3, smooth_factor=0.40)

    hand_slice = bverts[(np.abs(bverts[:, 0]) > target_h * 0.16) & (bverts[:, 2] > target_h * 0.44) & (bverts[:, 2] < target_h * 0.56)]
    hand_cx = float(np.abs(hand_slice[:, 0]).mean()) if len(hand_slice) > 20 else target_h * 0.21
    arm_spread_x = max(0.18, min(0.36, (hand_cx - 0.17 * (target_h / 1.78)) / 0.92))

    if role == 'captain':
        # Seamless unified body+head with 2048x2048 PBR & dedicated front face portrait boost!
        body_views = {n: views_dir / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
        smart_uv_unwrap(body, angle_limit=68.0, island_margin=0.004)
        b_alb, b_orm, b_bmp = bake_warrior_pbr(body, art_dir, 'captain_body', body_views, tex_size=2048, is_head=False, role='captain')
        assign_pbr_material(body, 'Captain_BodyPBR', b_alb, b_orm, b_bmp)
        arm = create_humanoid_armature('CaptainUltraRig', height=target_h, arm_spread_x=arm_spread_x)
        assign_clean_distance_weights(body, arm)
        fix_armpit_and_shoulder_weights(body, arm)

        # Build combat-posed Kaurava Soldier LOD (shield braced left, tall war spear right — ZERO A-pose!)
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        body.select_set(True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='POSE')
        pb = arm.pose.bones
        # Brace left arm forward across chest for shield, raise right arm gripping upright war spear!
        pb['UpperArm.L'].rotation_mode = 'XYZ'; pb['UpperArm.L'].rotation_euler = Euler((math.radians(-48), math.radians(12), math.radians(42)), 'XYZ')
        pb['ForeArm.L'].rotation_mode = 'XYZ';  pb['ForeArm.L'].rotation_euler  = Euler((math.radians(-65), math.radians(0), math.radians(38)), 'XYZ')
        pb['UpperArm.R'].rotation_mode = 'XYZ'; pb['UpperArm.R'].rotation_euler = Euler((math.radians(-52), math.radians(-14), math.radians(-28)), 'XYZ')
        pb['ForeArm.R'].rotation_mode = 'XYZ';  pb['ForeArm.R'].rotation_euler  = Euler((math.radians(-78), math.radians(0), math.radians(-15)), 'XYZ')
        pb['Spine'].rotation_mode = 'XYZ';      pb['Spine'].rotation_euler      = Euler((math.radians(6), 0, math.radians(-8)), 'XYZ')
        bpy.context.view_layer.update()
        bpy.ops.object.mode_set(mode='OBJECT')

        # Duplicate posed mesh -> bake pose -> attach weathered shield + 2.85m iron spear -> decimate -> export LOD!
        select_only(body)
        bpy.ops.object.duplicate()
        lod = bpy.context.active_object
        lod.name = 'Kaurava_Soldier_LOD'
        for mod in list(lod.modifiers):
            if mod.type == 'ARMATURE':
                bpy.ops.object.modifier_apply(modifier=mod.name)
        lod.parent = None
        dec = lod.modifiers.new('DecLOD', 'DECIMATE')
        dec.ratio = 1500.0 / max(1, len(lod.data.polygons))
        bpy.ops.object.modifier_apply(modifier=dec.name)

        # Add textured low-poly weathered bronze shield + iron spear (cleanly mapped UVs so zero grey discs!)
        bm_w = bmesh.new()
        bm_w.from_mesh(lod.data)
        uv_l = bm_w.loops.layers.uv.active or bm_w.loops.layers.uv.new('UVMap')
        # Add second & third material slots for weathered shield and dark iron/wood spear!
        tex_dir = ROOT / 'public' / 'charge-ultra' / 'tex'
        m_sh = bpy.data.materials.new('Soldier_WeatheredShield')
        m_sh.use_nodes = True
        nt = m_sh.node_tree
        bs = nt.nodes['Principled BSDF']
        bs.inputs['Metallic'].default_value = 0.45
        bs.inputs['Roughness'].default_value = 0.62
        if (tex_dir / 'shield_albedo.png').exists():
            tn = nt.nodes.new('ShaderNodeTexImage')
            img = bpy.data.images.load(str(tex_dir / 'shield_albedo.png'), check_existing=True)
            img.pack()
            tn.image = img
            nt.links.new(tn.outputs['Color'], bs.inputs['Base Color'])
        m_sp = bpy.data.materials.new('Soldier_WarSpear')
        m_sp.use_nodes = True
        bs2 = m_sp.node_tree.nodes['Principled BSDF']
        bs2.inputs['Base Color'].default_value = (0.14, 0.10, 0.07, 1.0)
        bs2.inputs['Metallic'].default_value = 0.55
        bs2.inputs['Roughness'].default_value = 0.52
        lod.data.materials.append(m_sh)
        lod.data.materials.append(m_sp)

        sh_mat_mx = Matrix.Translation((0.26, -0.34, 1.18)) @ Matrix.Rotation(math.radians(82), 4, 'X') @ Matrix.Rotation(math.radians(-18), 4, 'Z')
        ret_sh = bmesh.ops.create_cone(bm_w, cap_ends=True, segments=16, radius1=0.32, radius2=0.29, depth=0.045, matrix=sh_mat_mx)
        inv_sh = sh_mat_mx.inverted()
        for v in ret_sh['verts']:
            for f in v.link_faces:
                f.material_index = 1
                for lp in f.loops:
                    lc = inv_sh @ lp.vert.co
                    lp[uv_l].uv = (0.5 + (lc.x / 0.32) * 0.45, 0.5 + (lc.y / 0.32) * 0.45)

        ret_sp1 = bmesh.ops.create_cone(
            bm_w, cap_ends=True, segments=6, radius1=0.017, radius2=0.015, depth=2.75,
            matrix=Matrix.Translation((-0.28, -0.26, 1.48)) @ Matrix.Rotation(math.radians(-10), 4, 'X'),
        )
        ret_sp2 = bmesh.ops.create_cone(
            bm_w, cap_ends=True, segments=6, radius1=0.038, radius2=0.002, depth=0.34,
            matrix=Matrix.Translation((-0.28, -0.52, 2.96)) @ Matrix.Rotation(math.radians(-10), 4, 'X'),
        )
        for v in ret_sp1['verts'] + ret_sp2['verts']:
            for f in v.link_faces:
                f.material_index = 2
        bm_w.to_mesh(lod.data)
        bm_w.free()
        bpy.ops.object.shade_smooth()
        select_only(lod)
        bpy.ops.export_scene.gltf(
            filepath=str(OUT_PUB / 'kaurava_soldier_lod.glb'),
            use_selection=True,
            export_format='GLB',
            export_normals=True,
            export_texcoords=True,
            export_materials='EXPORT',
            export_yup=True,
        )
        print(f'[Soldier LOD] Exported combat-posed kaurava_soldier_lod.glb ({len(lod.data.polygons)} faces)')
        bpy.data.objects.remove(lod, do_unlink=True)

        # Reset Captain armature cleanly back to rest pose before attaching shield & exporting captain_ultra.glb!
        select_only(arm)
        bpy.ops.object.mode_set(mode='POSE')
        for b in arm.pose.bones:
            b.rotation_euler = (0, 0, 0)
            b.rotation_quaternion = (1, 0, 0, 0)
        bpy.ops.object.mode_set(mode='OBJECT')

        sh = build_domed_kaurava_shield(arm)
        sh.location = Vector((0.02, -0.095, 0.02))
        export_glb(OUT_PUB / 'captain_ultra.glb')
        print(f'[DONE] Exported seamless captain_ultra.glb')
        return

    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    body_views = {n: views_dir / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
    b_alb, b_orm, b_bmp = bake_warrior_pbr(body, art_dir, f'{role}_body', body_views, tex_size=1536, is_head=False, role=role)
    assign_pbr_material(body, f'{role.capitalize()}_BodyPBR', b_alb, b_orm, b_bmp)
    arm = create_humanoid_armature(f'{role.capitalize()}UltraRig', height=target_h, arm_spread_x=arm_spread_x)
    assign_clean_distance_weights(body, arm)
    fix_armpit_and_shoulder_weights(body, arm)
    export_glb(OUT_PUB / f'{role}_ultra.glb')
    print(f'[DONE] Exported {role}_ultra.glb')
    return

    # (legacy head stitch disabled for unified seamless sculpt)
    if False:
        bpy.ops.object.select_all(action='DESELECT')
        body.select_set(True)
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.duplicate()
        lod = bpy.context.active_object
        lod.name = 'Kaurava_Soldier_LOD'
        dec = lod.modifiers.new('DecLOD', 'DECIMATE')
        dec.ratio = 1800.0 / max(1, len(lod.data.polygons))
        bpy.ops.object.modifier_apply(modifier=dec.name)
        bpy.ops.object.shade_smooth()
        select_only(lod)
        bpy.ops.export_scene.gltf(
            filepath=str(OUT_PUB / 'kaurava_soldier_lod.glb'),
            use_selection=True,
            export_format='GLB',
            export_normals=True,
            export_texcoords=True,
            export_materials='EXPORT',
            export_yup=True,
        )
        print(f'[Soldier LOD] Exported kaurava_soldier_lod.glb ({len(lod.data.polygons)} faces)')
        bpy.data.objects.remove(lod, do_unlink=True)

    # Optional dedicated Hero Head fusion for Spear Captain (ultra crisp 2K face & helmet at 35s/51s!)
    head = None
    if raw_head.exists() and role == 'captain':
        neck_z = target_h * 0.785
        neck_slice = bverts[(bverts[:, 2] > neck_z - 0.03) & (bverts[:, 2] < neck_z + 0.03)]
        neck_cx = float(neck_slice[:, 0].mean()) if len(neck_slice) > 10 else 0.0
        neck_cy = float(neck_slice[:, 1].mean()) if len(neck_slice) > 10 else 0.0

        select_only(body)
        bm_b = bmesh.new()
        bm_b.from_mesh(body.data)
        bmesh.ops.delete(bm_b, geom=[v for v in bm_b.verts if v.co.z > neck_z + 0.02], context='VERTS')
        bm_b.to_mesh(body.data)
        bm_b.free()

        head = import_and_join_glb(raw_head, 'Captain_Head')
        select_only(head)
        hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
        span = hverts.max(axis=0) - hverts.min(axis=0)
        tallest = int(np.argmax(span))
        if tallest == 1:
            head.rotation_euler = Euler((math.radians(90), 0, 0), 'XYZ'); bpy.ops.object.transform_apply(rotation=True)
        elif tallest == 0:
            head.rotation_euler = Euler((0, math.radians(90), 0), 'XYZ'); bpy.ops.object.transform_apply(rotation=True)

        hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
        hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
        head.scale = (0.44 / max(float(hmax[2] - hmin[2]), 1e-4),) * 3
        bpy.ops.object.transform_apply(scale=True)
        hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
        hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
        head.location = Vector((-0.5*(hmin[0]+hmax[0]), -0.5*(hmin[1]+hmax[1]), -float(hmin[2])))
        bpy.ops.object.transform_apply(location=True)

        smooth_clean_mesh(head, target_faces=24000, smooth_iters=5, smooth_factor=0.45)
        smart_uv_unwrap(head, angle_limit=76.0, island_margin=0.0015)
        face_p = views_dir / 'face_closeup.png'
        head_views = {
            'front': face_p if face_p.exists() else views_dir / 'head_front.png',
            'left': views_dir / 'head_left.png',
            'back': views_dir / 'head_back.png',
            'right': views_dir / 'head_right.png',
        }
        h_alb, h_orm, h_bmp = bake_warrior_pbr(head, art_dir, 'captain_head', head_views, tex_size=2048, is_head=True, role='captain')
        assign_pbr_material(head, 'Captain_HeadPBR', h_alb, h_orm, h_bmp)

        # Trim collar tips cleanly below chin & seat onto body collar
        select_only(head)
        bm_h = bmesh.new()
        bm_h.from_mesh(head.data)
        bmesh.ops.delete(bm_h, geom=[v for v in bm_h.verts if (v.co.z < 0.085 and abs(v.co.x) > 0.085) or v.co.z < 0.004], context='VERTS')
        bm_h.to_mesh(head.data)
        bm_h.free()

        head.scale = (0.94, 0.94, 0.94)
        bpy.ops.object.transform_apply(scale=True)
        hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
        hcx = 0.5 * (hverts[:, 0].min() + hverts[:, 0].max())
        hcy = 0.5 * (hverts[:, 1].min() + hverts[:, 1].max())
        head.location = Vector((neck_cx - hcx, neck_cy - hcy, neck_z - 0.035 - float(hverts[:, 2].min())))
        bpy.ops.object.transform_apply(location=True)

    arm = create_humanoid_armature(f'{role.capitalize()}UltraRig', height=target_h, arm_spread_x=arm_spread_x)
    assign_clean_distance_weights(body, arm)
    fix_armpit_and_shoulder_weights(body, arm)

    if head is not None:
        select_only(head)
        head.vertex_groups.clear()
        mod_h = head.modifiers.new('Armature', 'ARMATURE')
        mod_h.object = arm
        head.parent = arm
        vg_ch = head.vertex_groups.new(name='Chest')
        vg_nk = head.vertex_groups.new(name='Neck')
        vg_hd = head.vertex_groups.new(name='Head')
        nz = target_h * 0.80
        for v in head.data.vertices:
            z = v.co.z
            if z >= nz + 0.06:
                vg_hd.add([v.index], 1.0, 'REPLACE')
            elif z >= nz:
                u = (z - nz) / 0.06
                vg_hd.add([v.index], u, 'REPLACE')
                vg_nk.add([v.index], 1.0 - u, 'REPLACE')
            else:
                u = max(0.0, min(1.0, (z - (nz - 0.05)) / 0.05))
                vg_nk.add([v.index], u * 0.7, 'REPLACE')
                vg_ch.add([v.index], 1.0 - u * 0.7, 'REPLACE')

    if role == 'captain':
        build_domed_kaurava_shield(arm)

    out_glb = OUT_PUB / f'{role}_ultra.glb'
    export_glb(out_glb)
    print(f'[DONE] Exported {out_glb}')


if __name__ == '__main__':
    idx = sys.argv.index('--') + 1 if '--' in sys.argv else len(sys.argv)
    role = sys.argv[idx] if idx < len(sys.argv) else 'captain'
    build_character(role)
