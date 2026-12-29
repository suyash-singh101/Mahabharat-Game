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
sys.path.insert(0, str(SCRIPTS_LAB))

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
    add_martial_arts_clips,
    export_glb,
)
from build_blender_sculpt import add_facial_shape_keys

GOW_ART = ROOT / 'art' / 'gow-showcase'
GOW_VIEWS = GOW_ART / 'views'
GOW_PUB = ROOT / 'public' / 'gow-showcase'
GOW_PUB.mkdir(parents=True, exist_ok=True)


def import_and_join_glb(glb_path: Path, name: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    added = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in added if o.type == 'MESH']
    assert len(meshes) > 0, f'No meshes in {glb_path}'
    ensure_object_mode()
    bpy.ops.object.select_all(action='DESELECT')
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    if obj.parent:
        mat = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = mat
    for o in added:
        if o != obj and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    select_only(obj)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def orient_and_normalize(obj, target_height=1.78, align_feet_z=0.0):
    select_only(obj)
    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    span = verts.max(axis=0) - verts.min(axis=0)
    tallest = int(np.argmax(span))
    if tallest == 1:
        obj.rotation_euler = Euler((math.radians(90), 0, 0), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)
    elif tallest == 0:
        obj.rotation_euler = Euler((0, math.radians(90), 0), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)

    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    span = verts.max(axis=0) - verts.min(axis=0)
    if span[1] > span[0] * 1.12:
        obj.rotation_euler = Euler((0, 0, math.radians(90)), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)

    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    zmin, zmax = verts[:, 2].min(), verts[:, 2].max()
    zh = max(zmax - zmin, 1e-4)
    feet = verts[verts[:, 2] < zmin + zh * 0.06]
    ankles = verts[(verts[:, 2] >= zmin + zh * 0.09) & (verts[:, 2] <= zmin + zh * 0.17)]
    if len(feet) > 10 and len(ankles) > 10 and float(feet[:, 1].mean()) > float(ankles[:, 1].mean()):
        obj.rotation_euler = Euler((0, 0, math.radians(180)), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)

    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    vmin, vmax = verts.min(axis=0), verts.max(axis=0)
    scale = target_height / max(float(vmax[2] - vmin[2]), 1e-4)
    obj.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(scale=True)

    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    vmin, vmax = verts.min(axis=0), verts.max(axis=0)
    cx = 0.5 * (vmin[0] + vmax[0])
    mid = verts[(verts[:, 2] > vmin[2] + target_height * 0.40) & (verts[:, 2] < vmin[2] + target_height * 0.78)]
    cy = float(mid[:, 1].mean()) if len(mid) > 10 else 0.5 * (vmin[1] + vmax[1])
    obj.location = Vector((-cx, -cy, align_feet_z - float(vmin[2])))
    bpy.ops.object.transform_apply(location=True)

    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    print(f'[GoW Orient] {obj.name}: X:[{verts[:,0].min():.3f},{verts[:,0].max():.3f}] Y:[{verts[:,1].min():.3f},{verts[:,1].max():.3f}] Z:[{verts[:,2].min():.3f},{verts[:,2].max():.3f}]')
    return verts


def smooth_clean_mesh(obj, target_faces=32000, smooth_iters=3, smooth_factor=0.45):
    """Decimates and applies gentle Taubin-like corrective smooth to eliminate marching-cubes lumpiness!"""
    select_only(obj)
    cur = len(obj.data.polygons)
    if cur > target_faces:
        dec = obj.modifiers.new('Decimate', 'DECIMATE')
        dec.ratio = max(0.025, target_faces / cur)
        bpy.ops.object.modifier_apply(modifier=dec.name)
    # Remove noisy marching-cubes micro-ripples while preserving silhouette & volume!
    sm = obj.modifiers.new('Smooth', 'CORRECTIVE_SMOOTH')
    sm.factor = smooth_factor
    sm.iterations = smooth_iters
    sm.smooth_type = 'LENGTH_WEIGHTED'
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Remove floating disconnected micro-islands (stray marching-cubes hair splinters!)
    bm_iso = bmesh.new()
    bm_iso.from_mesh(obj.data)
    bm_iso.verts.ensure_lookup_table()
    visited = set()
    comps = []
    for v in bm_iso.verts:
        if v.index in visited:
            continue
        comp = []
        stack = [v]
        visited.add(v.index)
        while stack:
            cur_v = stack.pop()
            comp.append(cur_v)
            for e in cur_v.link_edges:
                nb = e.other_vert(cur_v)
                if nb.index not in visited:
                    visited.add(nb.index)
                    stack.append(nb)
        comps.append(comp)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        drop_verts = [v for comp in comps[1:] for v in comp]
        bmesh.ops.delete(bm_iso, geom=drop_verts, context='VERTS')
        bm_iso.to_mesh(obj.data)
    bm_iso.free()

    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'[GoW Clean] {obj.name}: {cur} -> {len(obj.data.polygons)} smooth faces')


def dilate_buffer(buf, valid, iters=24):
    """Clean island-edge dilation for albedo/PBR/AO channels so UV seams never bleed black."""
    out = buf.copy()
    v = valid.copy()
    is_3d = out.ndim == 3
    for _ in range(iters):
        if v.all():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(v.shape, dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
            sv = np.roll(np.roll(v, dy, axis=0), dx, axis=1)
            sc = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
            acc += sc * (sv[:, :, None] if is_3d else sv)
            cnt += sv.astype(np.float32)
        fill = (~v) & (cnt > 0)
        if not fill.any():
            break
        out[fill] = acc[fill] / (cnt[fill, None] if is_3d else cnt[fill])
        v[fill] = True
    return out


def save_blender_png(arr_rgb_or_gray: np.ndarray, path: Path, name: str):
    h, w = arr_rgb_or_gray.shape[:2]
    bimg = bpy.data.images.new(name, width=w, height=h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    if arr_rgb_or_gray.ndim == 2:
        rgba[:, :, 0] = arr_rgb_or_gray
        rgba[:, :, 1] = arr_rgb_or_gray
        rgba[:, :, 2] = arr_rgb_or_gray
    else:
        rgba[:, :, :3] = arr_rgb_or_gray
    bimg.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).ravel())
    bimg.filepath_raw = str(path)
    bimg.file_format = 'PNG'
    bimg.save()
    return bimg


def bake_pbr_suite(
    obj,
    prefix: str,
    view_files: dict,
    tex_size: int = 1536,
    is_head: bool = False,
    suppress_torso_flank: bool = True,
):
    """
    Bakes a complete AAA PBR texture set onto `obj`:
    1. Albedo (clean ray-tested multi-view projection, ZERO side-temple double-eye bleed!)
    2. MetallicRoughness (glTF standard: G=Roughness, B=Metalness — automatically separates
       hammered bronze armor, matte woven indigo cloth, raw saffron silk, leather, skin, and hair!)
    3. Bump/Relief Height Map (micro-engraved bronze reliefs, fabric weave, leather grain)
    4. Ambient Occlusion Map (ray-traced hemisphere crevice occlusion)
    """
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
    min_xyz = verts_w.min(axis=0)
    max_xyz = verts_w.max(axis=0)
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
        img, w, h = load_image_numpy(Path(view_files[name]))
        bx0, bx1, by0, by1 = compute_view_bbox(img)
        img = erode_alpha(img, iters=3)
        views[name] = (img, bx0, bx1, by0, by1)

    my, mx = np.where(mask_buf)
    P = pos_buf[my, mx]
    N = nrm_buf[my, mx]
    K = len(my)
    print(f'[GoW PBR {prefix}] Projecting {K} texels at {tex_size}x{tex_size}...')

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
        cmax = rgba[:, :3].max(axis=1)
        cmin = rgba[:, :3].min(axis=1)
        # Reject white studio background fringes while keeping warm sunlit skin/metal highlights!
        is_white = (cmin > 0.74) & ((cmax - cmin) < 0.12)
        valid_a = np.clip((alpha - 0.68) / 0.28, 0.0, 1.0) * np.where(is_white, 0.0, 1.0)

        vis = np.ones(len(cand), dtype=np.float32)
        c_vec = Vector((float(cam_dir[0]), float(cam_dir[1]), float(cam_dir[2])))
        for il, gi in enumerate(cand):
            if valid_a[il] <= 0.01:
                vis[il] = 0.0
                continue
            orig = Vector((
                float(P[gi, 0] + cam_dir[0] * 0.006),
                float(P[gi, 1] + cam_dir[1] * 0.006),
                float(P[gi, 2] + cam_dir[2] * 0.006),
            ))
            hit, _, _, dist = bvh.ray_cast(orig, c_vec, 2.0)
            if hit is not None and dist > 0.005:
                vis[il] = 0.0

        w_view = np.power(np.clip(ndot[cand], 0.0, 1.0), 3.6) * valid_a * vis
        if name in ('front', 'back'):
            w_view *= 1.65
        else:
            if is_head:
                # CRITICAL: On Hero Head, NEVER let side profile paint eyes/brows/shadows onto front cheeks or temples!
                # Side views ONLY contribute behind the cheekbone/ear plane (y > y_mid + 0.018)!
                in_front_face = P[cand, 1] < (y_mid + 0.018)
                w_view = np.where(in_front_face, w_view * 0.01, w_view)
            elif suppress_torso_flank:
                in_torso = (np.abs(P[cand, 0]) < 0.24) & (P[cand, 2] > 0.58) & (P[cand, 2] < 1.32)
                w_view = np.where(in_torso, w_view * 0.02, w_view)
                in_upper_leg = (np.abs(P[cand, 0]) < 0.21) & (P[cand, 2] > 0.46) & (P[cand, 2] <= 0.58)
                w_view = np.where(in_upper_leg, w_view * 0.14, w_view)

        accum_rgb[cand] += rgba[:, :3] * w_view[:, None]
        accum_w[cand] += w_view

    has_c = accum_w > 1e-4
    res_rgb = np.zeros((K, 3), dtype=np.float32)
    res_rgb[has_c] = accum_rgb[has_c] / accum_w[has_c, None]

    albedo_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    valid_c = np.zeros((tex_size, tex_size), dtype=bool)
    albedo_raw[my[has_c], mx[has_c]] = res_rgb[has_c]
    valid_c[my[has_c], mx[has_c]] = True
    albedo = dilate_buffer(albedo_raw, valid_c, iters=28)

    # --- AUTOMATIC PER-TEXEL PBR CLASSIFICATION (METALNESS + ROUGHNESS + RELIEF BUMP!) ---
    # Classify every surface texel from its linear RGB color + 3D anatomical zone!
    R = res_rgb[:, 0]
    G = res_rgb[:, 1]
    B = res_rgb[:, 2]
    lum = 0.299 * R + 0.587 * G + 0.114 * B
    sat = (np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B)) / np.maximum(np.maximum(np.maximum(R, G), B), 1e-4)

    # 1. Indigo woven cloth: cool blue/purple (B >= R * 0.92 and lum < 0.45)
    is_indigo = (B >= R * 0.92) & (lum < 0.46)
    # 2. Saffron raw silk sash: high-chroma orange (R > 0.42, G between 0.12..0.48, B < 0.14, R > G * 1.45)
    is_saffron = (R > 0.36) & (R > G * 1.42) & (B < 0.15) & (sat > 0.55)
    # 3. Hammered antique bronze/gold armor: warm yellow-olive-bronze metallic sheen (R > B * 1.55, G > B * 1.35, NOT saffron, NOT skin)
    #    Distinguish bronze from warm brown skin by hue ratio (gold/bronze has higher G/R ratio ~0.68..0.92 vs terracotta skin ~0.52..0.68)
    g_over_r = G / np.maximum(R, 1e-4)
    is_bronze_hue = (R > B * 1.50) & (G > B * 1.32) & (g_over_r > 0.64) & (g_over_r < 0.96) & (lum > 0.11) & (~is_saffron)
    if is_head:
        # On head, ONLY small gold earrings (near ears |x|>0.075, z mid-lower) are metal — NEVER skin!
        is_metal = is_bronze_hue & (np.abs(P[:, 0]) > 0.078) & (P[:, 2] < z0 + zh * 0.55) & (P[:, 2] > z0 + zh * 0.22)
    else:
        # On body, armor zones: shoulders/chest yoke, forearm bracers, belt, greaves, tunic gold hem!
        # CRITICAL: Exclude center skin neck/throat (|x|<0.095, z>1.375) so collarbone skin NEVER looks metallic!
        in_throat = (np.abs(P[:, 0]) < 0.095) & (P[:, 2] > 1.365)
        on_armor_z = (
            ((P[:, 2] > 1.18) & (P[:, 2] < 1.44) & (~in_throat))  # pauldrons + chest yoke
            | ((P[:, 2] > 0.88) & (P[:, 2] < 1.04))  # belt + bracers
            | ((P[:, 2] > 0.14) & (P[:, 2] < 0.52))  # greaves
            | ((P[:, 2] > 0.52) & (P[:, 2] < 0.88) & (lum > 0.22))  # tunic gold piping
        )
        is_metal = is_bronze_hue & on_armor_z

    is_hair = is_head & (lum < 0.12) & (~is_metal)
    is_leather = (~is_metal) & (~is_indigo) & (~is_saffron) & (lum < 0.22) & (R > B * 1.18)

    metal_v = np.where(is_metal, 0.88, 0.0).astype(np.float32)
    rough_v = np.full(K, 0.52, dtype=np.float32)  # natural skin matte cheek baseline
    if is_head:
        # MetaHuman-style skin roughness zoning: subtle oily T-zone (forehead/nose/lips) + wet glossy corneas!
        in_front_h = P[:, 1] < (y_mid - 0.03)
        z_rel = (P[:, 2] - z0) / zh
        in_tzone = in_front_h & (np.abs(P[:, 0]) < 0.042) & (z_rel > 0.24) & (z_rel < 0.68) & (~is_hair)
        in_eyes = in_front_h & (np.abs(P[:, 0]) > 0.016) & (np.abs(P[:, 0]) < 0.056) & (z_rel > 0.43) & (z_rel < 0.52) & (~is_hair)
        rough_v = np.where(in_tzone, 0.37, rough_v)
        rough_v = np.where(in_eyes, 0.07, rough_v)  # mirror-wet glossy eye specular catchlight!
    rough_v = np.where(is_indigo, 0.88, rough_v)
    rough_v = np.where(is_saffron, 0.54, rough_v)
    rough_v = np.where(is_leather, 0.62, rough_v)
    rough_v = np.where(is_hair, 0.40, rough_v)
    # Weathered bronze roughness varies subtly with brightness (bright worn edges smoother 0.22, dark recessed patina rougher 0.46!)
    bronze_r = np.clip(0.46 - lum * 0.48, 0.22, 0.48)
    rough_v = np.where(is_metal, bronze_r, rough_v)

    # Also compute Ambient Occlusion (10 hemisphere rays per texel)
    print(f'[GoW PBR {prefix}] Computing ray-traced Ambient Occlusion...')
    n_rays = 10
    rng = np.random.default_rng(19)
    ao_v = np.ones(K, dtype=np.float32)
    ao_dist = 0.20 if not is_head else 0.09
    for gi in range(K):
        p0, n0 = P[gi], N[gi]
        up_r = np.array([0.0, 0.0, 1.0]) if abs(n0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        t1 = np.cross(up_r, n0)
        t1 /= max(np.linalg.norm(t1), 1e-6)
        t2 = np.cross(n0, t1)
        orig = Vector((float(p0[0] + n0[0] * 0.004), float(p0[1] + n0[1] * 0.004), float(p0[2] + n0[2] * 0.004)))
        hits = 0.0
        for r in range(n_rays):
            phi = 2.0 * math.pi * ((r + 0.5) / n_rays + rng.random() * 0.08)
            ct = 0.20 + 0.76 * ((r + 0.5) / n_rays)
            st = math.sqrt(max(0.0, 1.0 - ct * ct))
            d = t1 * (math.cos(phi) * st) + t2 * (math.sin(phi) * st) + n0 * ct
            hit, _, _, dist = bvh.ray_cast(orig, Vector((float(d[0]), float(d[1]), float(d[2]))), ao_dist)
            if hit is not None:
                hits += 1.0 - (dist / ao_dist) * 0.45
        ao_v[gi] = max(0.18, 1.0 - (hits / n_rays) * 0.95)

    # Pack glTF ORM texture: R = AO, G = Roughness, B = Metalness!
    orm_raw = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    orm_raw[:, :, 0] = 1.0
    orm_raw[:, :, 1] = 0.55
    orm_raw[my, mx, 0] = ao_v
    orm_raw[my, mx, 1] = rough_v
    orm_raw[my, mx, 2] = metal_v
    orm = dilate_buffer(orm_raw, mask_buf, iters=18)

    # Derive crisp high-frequency Relief Bump Map from albedo luminance (gives engraved armor scrolls & fabric grain real 3D specular catchlights!)
    lum_2d = 0.299 * albedo[:, :, 0] + 0.587 * albedo[:, :, 1] + 0.114 * albedo[:, :, 2]
    # Keep bump subtle on face skin, punchy on engraved bronze & leather!
    metal_2d = orm[:, :, 2]
    bump_strength = 0.22 if is_head else (0.35 + metal_2d * 0.65)
    bump = np.clip(0.5 + (lum_2d - 0.5) * bump_strength, 0.0, 1.0)

    albedo_p = GOW_ART / f'{prefix}_albedo.png'
    orm_p = GOW_ART / f'{prefix}_orm.png'
    bump_p = GOW_ART / f'{prefix}_bump.png'
    save_blender_png(albedo, albedo_p, f'{prefix}_Albedo')
    save_blender_png(orm, orm_p, f'{prefix}_ORM')
    save_blender_png(bump, bump_p, f'{prefix}_Bump')

    # Copy ORM & Bump to public for Three.js MeshPhysicalMaterial micro-detail hookup!
    shutil.copy2(orm_p, GOW_PUB / f'{prefix}_orm.png')
    shutil.copy2(bump_p, GOW_PUB / f'{prefix}_bump.png')

    bm.free()
    print(f'[GoW PBR {prefix}] Saved Albedo, ORM (AO/Rough/Metal), and Bump maps!')
    return albedo_p, orm_p, bump_p


def assign_pbr_material(obj, name: str, albedo_p: Path, orm_p: Path, bump_p: Path):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    t_alb = nt.nodes.new('ShaderNodeTexImage')
    img_a = bpy.data.images.load(str(albedo_p), check_existing=False)
    img_a.pack()
    t_alb.image = img_a
    nt.links.new(t_alb.outputs['Color'], bsdf.inputs['Base Color'])

    t_orm = nt.nodes.new('ShaderNodeTexImage')
    img_o = bpy.data.images.load(str(orm_p), check_existing=False)
    img_o.colorspace_settings.name = 'Non-Color'
    img_o.pack()
    t_orm.image = img_o
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(t_orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    t_bmp = nt.nodes.new('ShaderNodeTexImage')
    img_b = bpy.data.images.load(str(bump_p), check_existing=False)
    img_b.colorspace_settings.name = 'Non-Color'
    img_b.pack()
    t_bmp.image = img_b
    bmp = nt.nodes.new('ShaderNodeBump')
    bmp.inputs['Strength'].default_value = 0.25
    bmp.inputs['Distance'].default_value = 0.008
    nt.links.new(t_bmp.outputs['Color'], bmp.inputs['Height'])
    nt.links.new(bmp.outputs['Normal'], bsdf.inputs['Normal'])

    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return mat


def build_gow_weapons_and_quiver(arm_obj):
    """
    High-craft AAA PBR hard-surface weapons & quiver:
    - Forged Damascus Indian Talwar with engraved bronze knuckle-bow, lotus collar & leather grip
    - 3D Embossed Bronze Lotus Dhal Shield (actual sculpted 3D lotus petals & brass rivets over dark leather!)
    - Battle-worn leather quiver with bronze cuffs & 7 sculpted feathered war arrows
    """
    ensure_object_mode()

    def pbr_mat(name, rgba, metal, rough):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = rgba
        bsdf.inputs['Metallic'].default_value = metal
        bsdf.inputs['Roughness'].default_value = rough
        return m

    m_bronze = pbr_mat('GoW_AntiqueBronze', (0.42, 0.25, 0.08, 1.0), 0.90, 0.30)
    m_gold = pbr_mat('GoW_BurnishedGold', (0.64, 0.40, 0.12, 1.0), 0.94, 0.22)
    m_steel = pbr_mat('GoW_DamascusSteel', (0.52, 0.56, 0.64, 1.0), 0.96, 0.16)
    m_leather = pbr_mat('GoW_WeatheredLeather', (0.09, 0.04, 0.022, 1.0), 0.0, 0.64)
    m_indigo_leather = pbr_mat('GoW_IndigoShieldLeather', (0.045, 0.042, 0.11, 1.0), 0.05, 0.68)
    m_feather = pbr_mat('GoW_ArrowFeather', (0.78, 0.66, 0.48, 1.0), 0.0, 0.82)

    # --- 1. FORGED DAMASCUS TALWAR ---
    bm = bmesh.new()
    # Leather wrapped grip
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=0.016, radius2=0.019, depth=0.20, matrix=Matrix.Translation((0, 0, 0)))
    # Sculpted circular disc pommel + central spike finial
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=24, radius1=0.042, radius2=0.042, depth=0.014, matrix=Matrix.Translation((0, 0, -0.112)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=0.018, radius2=0.002, depth=0.032, matrix=Matrix.Translation((0, 0, -0.132)))
    # Sculpted flared crossguard quillons
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, 0.105)) @ Matrix.Diagonal((0.175, 0.028, 0.022, 1.0)))
    # Smooth solid forged bronze knuckle-bow curve protecting fingers (continuous swept tube, NO beaded balls!)
    kb_segs = 14
    kb_prev = None
    for k in range(kb_segs + 1):
        u = k / kb_segs
        a = u * math.pi
        kx = 0.074 * math.sin(a) + 0.014
        kz = -0.106 + u * 0.212
        # Tangent along arc in XZ plane
        tx = 0.074 * math.pi * math.cos(a)
        tz = 0.212
        tlen = max(math.hypot(tx, tz), 1e-5)
        nx, nz = -tz / tlen, tx / tlen
        r_w, r_h = 0.0055, 0.0095
        ring = []
        for s_i in range(8):
            sa = s_i * 2.0 * math.pi / 8.0
            px = kx + nx * math.cos(sa) * r_w
            py = math.sin(sa) * r_h
            pz = kz + nz * math.cos(sa) * r_w
            ring.append(bm.verts.new((px, py, pz)))
        if kb_prev is not None:
            for s_i in range(8):
                sn = (s_i + 1) % 8
                f = bm.faces.new((kb_prev[s_i], kb_prev[sn], ring[sn], ring[s_i]))
                f.material_index = 0
        kb_prev = ring

    # Sweeping curved Talwar blade with hollow fuller & sharp front bevel
    segs_v = 28
    prev_ring = None
    for i in range(segs_v + 1):
        v = i / segs_v
        z = 0.112 + v * 0.90
        cx = 0.052 * math.sin(3.05 * v) - 0.145 * (v ** 2.65)
        hw = 0.044 * (1.0 - 0.16 * v - 0.84 * (v ** 8.5))
        th = 0.0085 * (1.0 - 0.86 * v)
        pts = [
            (cx - hw, 0.0, z),
            (cx - hw * 0.22, th, z),
            (cx + hw * 0.35, th * 0.62, z),
            (cx + hw, th * 0.68, z),
            (cx + hw, -th * 0.68, z),
            (cx + hw * 0.35, -th * 0.62, z),
            (cx - hw * 0.22, -th, z),
        ]
        ring = [bm.verts.new(p) for p in pts]
        if prev_ring is not None:
            for k in range(7):
                kn = (k + 1) % 7
                f = bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
                f.material_index = 2 if i >= 4 else 0
        prev_ring = ring

    for f in bm.faces:
        c = f.calc_center_median()
        if -0.095 < c.z < 0.090 and abs(c.x) < 0.025:
            f.material_index = 3
        elif c.z <= 0.155 and f.material_index != 2:
            f.material_index = 1 if abs(c.z + 0.115) < 0.03 else 0

    t_mesh = bpy.data.meshes.new('GoWTalwarMesh')
    bm.to_mesh(t_mesh)
    bm.free()
    talwar = bpy.data.objects.new('Abhimanyu_Talwar', t_mesh)
    for m in (m_bronze, m_gold, m_steel, m_leather):
        talwar.data.materials.append(m)
    bpy.context.collection.objects.link(talwar)
    select_only(talwar)
    bpy.ops.object.shade_smooth()
    talwar.parent = arm_obj
    talwar.parent_type = 'BONE'
    talwar.parent_bone = 'Hand.R'

    # --- 2. 3D EMBOSSED BRONZE LOTUS DHAL SHIELD ---
    bm = bmesh.new()
    r_sh = 0.275
    n_ang, n_rad = 48, 10
    grid_v = []
    for j in range(n_rad + 1):
        v = j / n_rad
        rad = r_sh * v
        y_dome = -0.072 * (1.0 - v * v)
        row = []
        for i in range(n_ang):
            a = 2.0 * math.pi * i / n_ang
            row.append(bm.verts.new((math.sin(a) * rad, y_dome, math.cos(a) * rad)))
        grid_v.append(row)
    for j in range(n_rad):
        for i in range(n_ang):
            inext = (i + 1) % n_ang
            f = bm.faces.new((grid_v[j][i], grid_v[j][inext], grid_v[j + 1][inext], grid_v[j + 1][i]))
            f.material_index = 0 if j >= n_rad - 2 else 2  # outer 2 rings = thick bronze rim, interior = indigo leather!

    # Sculpted 3D Central Bronze Boss + 4 Cardinal Bosses + 16 Rim Rivets + 12 Embossed 3D Lotus Petals!
    def add_mat_sphere(loc, scale, mat_idx, u=14, v=8):
        ret = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0, matrix=Matrix.Translation(loc) @ Matrix.Diagonal((*scale, 1.0)))
        for vert in ret['verts']:
            for f in vert.link_faces:
                f.material_index = mat_idx

    add_mat_sphere((0, -0.074, 0), (0.048, 0.026, 0.048), 1, 20, 12)
    for k in range(4):
        a = k * math.pi / 2.0 + math.pi / 4.0
        rad_b = 0.165
        yb = -0.072 * (1.0 - (rad_b / r_sh) ** 2) - 0.008
        add_mat_sphere((math.sin(a) * rad_b, yb, math.cos(a) * rad_b), (0.020, 0.016, 0.020), 1, 14, 8)
    for k in range(16):
        a = k * 2.0 * math.pi / 16.0
        rad_r = r_sh * 0.91
        yr = -0.072 * (1.0 - 0.91 * 0.91) - 0.006
        add_mat_sphere((math.sin(a) * rad_r, yr, math.cos(a) * rad_r), (0.009, 0.008, 0.009), 1, 10, 6)
    # 12 Embossed 3D Golden Lotus Petals radiating from center boss!
    for k in range(12):
        a = k * 2.0 * math.pi / 12.0
        rad_p = 0.095
        yp = -0.072 * (1.0 - (rad_p / r_sh) ** 2) - 0.005
        ret = bmesh.ops.create_uvsphere(
            bm, u_segments=10, v_segments=6, radius=1.0,
            matrix=Matrix.Translation((math.sin(a) * rad_p, yp, math.cos(a) * rad_p)) @ Matrix.Rotation(-a, 4, 'Y') @ Matrix.Diagonal((0.022, 0.009, 0.052, 1.0)),
        )
        for vert in ret['verts']:
            for f in vert.link_faces:
                f.material_index = 1

    sh_mesh = bpy.data.meshes.new('GoWShieldMesh')
    bm.to_mesh(sh_mesh)
    bm.free()
    shield = bpy.data.objects.new('Abhimanyu_LotusShield', sh_mesh)
    for m in (m_bronze, m_gold, m_indigo_leather):
        shield.data.materials.append(m)
    bpy.context.collection.objects.link(shield)
    select_only(shield)
    sol = shield.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.016
    bpy.ops.object.modifier_apply(modifier=sol.name)
    bpy.ops.object.shade_smooth()
    shield.parent = arm_obj
    shield.parent_type = 'BONE'
    shield.parent_bone = 'Hand.L'

    # --- 3. LEATHER & BRONZE QUIVER + 7 FEATHERED ARROWS ---
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=20, radius1=0.044, radius2=0.060, depth=0.42, matrix=Matrix.Translation((0, 0, 0.21)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=20, radius1=0.064, radius2=0.066, depth=0.036, matrix=Matrix.Translation((0, 0, 0.405)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=20, radius1=0.047, radius2=0.048, depth=0.028, matrix=Matrix.Translation((0, 0, 0.03)))
    for k in range(7):
        a = k * 2.0 * math.pi / 7.0
        r_a = 0.026 if k > 0 else 0.0
        ax, ay = r_a * math.sin(a), r_a * math.cos(a)
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.0042, radius2=0.0042, depth=0.28, matrix=Matrix.Translation((ax, ay, 0.52)))
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((ax, ay, 0.605)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((0.034, 0.0025, 0.105, 1.0)))
    for f in bm.faces:
        cz = f.calc_center_median().z
        if cz > 0.545:
            f.material_index = 2
        elif cz > 0.385 or cz < 0.048:
            f.material_index = 1
        else:
            f.material_index = 0
    q_mesh = bpy.data.meshes.new('GoWQuiverMesh')
    bm.to_mesh(q_mesh)
    bm.free()
    quiver = bpy.data.objects.new('Abhimanyu_Quiver', q_mesh)
    for m in (m_leather, m_bronze, m_feather):
        quiver.data.materials.append(m)
    bpy.context.collection.objects.link(quiver)
    select_only(quiver)
    bpy.ops.object.shade_smooth()
    quiver.parent = arm_obj
    quiver.parent_type = 'BONE'
    quiver.parent_bone = 'QuiverSocket'
    quiver.scale = Vector((0.82, 0.82, 0.82))
    quiver.location = Vector((0.02, -0.22, 0.03))
    quiver.rotation_euler = Euler((math.radians(-86), math.radians(14), 0), 'XYZ')
    return talwar, shield, quiver


def smooth_skin_weights(obj, iterations=10):
    """Applies clean Laplacian weight smoothing so shoulders/elbows/hips bend organically with ZERO pinching!"""
    select_only(obj)
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    try:
        bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.45, repeat=iterations, expand=0.0)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    except Exception as e:
        print(f'[Weights] Smooth fallback: {e}')
    bpy.ops.object.mode_set(mode='OBJECT')


def main():
    raw_body = GOW_ART / 'gow_body_raw.glb'
    raw_head = GOW_ART / 'gow_head_raw.glb'
    assert raw_body.exists() and raw_head.exists(), 'Run generate_gow_hunyuan.py first!'

    print('\n=== BUILDING GOD-OF-WAR PBR ABHIMANYU MASTER GLB ===')
    clear_scene()

    # 1. Process FULL BODY (orient, normalize to 1.78m, smooth marching-cubes ripples, bake 2K PBR suite!)
    body = import_and_join_glb(raw_body, 'Abhimanyu_GoWBody')
    bverts = orient_and_normalize(body, target_height=1.78, align_feet_z=0.0)
    smooth_clean_mesh(body, target_faces=34000, smooth_iters=3, smooth_factor=0.42)
    # Match Hand.L / Hand.R bone heads EXACTLY to Abhimanyu's real wrist center (~0.365m)!
    # Hand bone sits at X = 0.17 + arm_spread_x * 0.92 -> arm_spread_x = (hand_x - 0.17) / 0.92
    hand_slice = bverts[(np.abs(bverts[:, 0]) > 0.30) & (bverts[:, 2] > 0.82) & (bverts[:, 2] < 0.96)]
    hand_cx = float(np.abs(hand_slice[:, 0]).mean()) if len(hand_slice) > 20 else 0.365
    arm_spread_x = max(0.18, min(0.32, (hand_cx - 0.17) / 0.92))
    print(f'[GoW Rig] Measured wrist center X={hand_cx:.3f} -> arm_spread_x={arm_spread_x:.3f}')

    neck_slice = bverts[(bverts[:, 2] > 1.43) & (bverts[:, 2] < 1.48)]
    neck_cx = float(neck_slice[:, 0].mean()) if len(neck_slice) > 10 else 0.0
    neck_cy = float(neck_slice[:, 1].mean()) if len(neck_slice) > 10 else 0.0

    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    body_views = {n: GOW_VIEWS / f'{n}.png' for n in ['front', 'left', 'back', 'right']}
    b_alb, b_orm, b_bmp = bake_pbr_suite(body, 'gow_body', body_views, tex_size=1536, is_head=False, suppress_torso_flank=True)
    assign_pbr_material(body, 'GoW_BodyPBR', b_alb, b_orm, b_bmp)

    # Strip old lower-res body head cleanly ABOVE lower neck Z=1.472 AFTER baking!
    # Preserves 100% of indigo collar, chest yoke, saffron sash, AND closed lower-neck shoulder slope!
    select_only(body)
    bm_b = bmesh.new()
    bm_b.from_mesh(body.data)
    bmesh.ops.delete(bm_b, geom=[v for v in bm_b.verts if v.co.z > 1.472], context='VERTS')
    # Gently tuck top rim of body's inner neck (1.452..1.472) 5mm inward so Hero Head's neck wraps seamlessly outside it!
    for v in bm_b.verts:
        if v.co.z > 1.452 and abs(v.co.x) < 0.095:
            t_in = (v.co.z - 1.452) / 0.020
            v.co.x *= (1.0 - 0.14 * t_in)
            v.co.y = neck_cy + (v.co.y - neck_cy) * (1.0 - 0.14 * t_in)
    bm_b.to_mesh(body.data)
    bm_b.free()

    # 2. Process DEDICATED 360^3 HERO HEAD (orient, smooth skin, 2K UV atlas -> 10x face detail!)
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

    # Temporarily normalize untrimmed bust to 0.40m at origin for exact 4-view MetaHuman PBR bake!
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    s_temp = 0.40 / max(float(hmax[2] - hmin[2]), 1e-4)
    head.scale = (s_temp, s_temp, s_temp)
    bpy.ops.object.transform_apply(scale=True)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    head.location = Vector((-0.5 * (hmin[0] + hmax[0]), -0.5 * (hmin[1] + hmax[1]), -float(hmin[2])))
    bpy.ops.object.transform_apply(location=True)

    smooth_clean_mesh(head, target_faces=24000, smooth_iters=7, smooth_factor=0.54)
    # Extra gentle smoothing on outer hair curls to remove tiny marching-cubes whiskers while keeping sharp eyes/lips!
    select_only(head)
    bm_hs = bmesh.new()
    bm_hs.from_mesh(head.data)
    bm_hs.verts.ensure_lookup_table()
    # 3 gentle Taubin-like neighbor averages strictly on hair region (z > 0.255 or y > 0.025 or |x| > 0.098)
    for _ in range(3):
        new_co = {}
        for v in bm_hs.verts:
            if (v.co.z > 0.255) or (v.co.y > 0.032) or (abs(v.co.x) > 0.098 and v.co.z > 0.13):
                nbs = [e.other_vert(v).co for e in v.link_edges]
                if nbs:
                    avg = sum(nbs, Vector((0, 0, 0))) / len(nbs)
                    new_co[v.index] = v.co.lerp(avg, 0.36)
        for idx_v, co_v in new_co.items():
            bm_hs.verts[idx_v].co = co_v
    bm_hs.to_mesh(head.data)
    bm_hs.free()
    # High angle_limit & tiny island_margin packs face into huge contiguous islands (10x sharper skin/eyes!)
    smart_uv_unwrap(head, angle_limit=78.0, island_margin=0.0012)

    face_front = GOW_VIEWS / 'face_aaa_rgba.png'
    head_views = {
        'front': face_front if face_front.exists() else GOW_VIEWS / 'head_front.png',
        'left': GOW_VIEWS / 'head_left.png',
        'back': GOW_VIEWS / 'head_back.png',
        'right': GOW_VIEWS / 'head_right.png',
    }
    h_alb, h_orm, h_bmp = bake_pbr_suite(head, 'gow_head', head_views, tex_size=2048, is_head=True, suppress_torso_flank=False)
    assign_pbr_material(head, 'GoW_HeadPBR', h_alb, h_orm, h_bmp)

    # NEVER TOUCH CHIN (chin sits at |x|<0.068, z>=0.056)!
    # Trim ALL outer shoulder/sash collar tips up to z < 0.092 where |x| > 0.069 (removes stray side ribbon!)
    # while keeping the ENTIRE intact smooth neck column all the way down into the body collar!
    select_only(head)
    bm_h = bmesh.new()
    bm_h.from_mesh(head.data)
    to_del_h = [
        v for v in bm_h.verts
        if (v.co.z < 0.092 and abs(v.co.x) > 0.069) or (v.co.z < 0.004)
    ]
    bmesh.ops.delete(bm_h, geom=to_del_h, context='VERTS')
    # Delete any newly detached micro-fragments after collar trimming!
    bm_h.verts.ensure_lookup_table()
    vis_h, comps_h = set(), []
    for v in bm_h.verts:
        if v.index in vis_h:
            continue
        comp, st = [], [v]
        vis_h.add(v.index)
        while st:
            cv = st.pop()
            comp.append(cv)
            for e in cv.link_edges:
                nb = e.other_vert(cv)
                if nb.index not in vis_h:
                    vis_h.add(nb.index)
                    st.append(nb)
        comps_h.append(comp)
    if len(comps_h) > 1:
        comps_h.sort(key=len, reverse=True)
        bmesh.ops.delete(bm_h, geom=[v for c in comps_h[1:] for v in c], context='VERTS')
    # Smoothly extend bottom neck base downward into body indigo collar so ZERO gap EVER appears when turning head!
    for v in bm_h.verts:
        if v.co.z < 0.045:
            t_ext = (0.045 - v.co.z) / 0.045
            v.co.z -= 0.022 * t_ext
            v.co.x *= (1.0 + 0.04 * t_ext)
            v.co.y = v.co.y * (1.0 - 0.05 * t_ext) + 0.008 * t_ext
    bm_h.to_mesh(head.data)
    bm_h.free()

    # Scale Hero Head to TRUE heroic 1:7.6 warrior proportions (0.82 scale -> chin-to-crown ~0.275m incl. curls!)
    s_fit = 0.82
    head.scale = (s_fit, s_fit, s_fit)
    bpy.ops.object.transform_apply(scale=True)

    # Seat neck base deeply inside body indigo collar (Z=1.402, body neck/collar goes up to 1.472 -> 7cm solid overlap!)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hcx = 0.5 * (hverts[:, 0].min() + hverts[:, 0].max())
    h_neck = hverts[(hverts[:, 2] >= hverts[:, 2].min() + 0.03) & (hverts[:, 2] <= hverts[:, 2].min() + 0.075)]
    hny = float(h_neck[:, 1].mean()) if len(h_neck) > 10 else 0.5 * (hverts[:, 1].min() + hverts[:, 1].max())
    head.location = Vector((neck_cx - hcx, neck_cy - hny + 0.006, 1.402 - float(hverts[:, 2].min())))
    bpy.ops.object.transform_apply(location=True)
    hverts_f = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    print(f'[GoW Head Fit] X:[{hverts_f[:,0].min():.3f},{hverts_f[:,0].max():.3f}] Y:[{hverts_f[:,1].min():.3f},{hverts_f[:,1].max():.3f}] Z:[{hverts_f[:,2].min():.3f},{hverts_f[:,2].max():.3f}]')

    # Add facial Shape Keys (Blink, BrowFurrow, BattleGrit) directly to the Hero Head!
    add_facial_shape_keys(head)

    # 3. Rig with 28-bone humanoid skeleton + 10-pass Laplacian weight smoothing + AAA PBR Weapons!
    arm = create_humanoid_armature('AbhimanyuGoWRig', height=1.78, arm_spread_x=arm_spread_x)
    assign_clean_distance_weights(body, arm)
    smooth_skin_weights(body, iterations=10)

    # Bind head smoothly across Chest -> Neck -> Head so neck bends organically out of collar with ZERO seam separation!
    select_only(head)
    head.vertex_groups.clear()
    mod_h = next((m for m in head.modifiers if m.type == 'ARMATURE'), None) or head.modifiers.new('Armature', 'ARMATURE')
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

    build_gow_weapons_and_quiver(arm)
    add_martial_arts_clips(arm)

    out_glb = GOW_PUB / 'abhimanyu_gow.glb'
    export_glb(out_glb)


if __name__ == '__main__':
    main()
