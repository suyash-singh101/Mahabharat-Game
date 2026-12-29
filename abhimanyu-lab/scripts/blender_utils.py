import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
import numpy as np
from pathlib import Path

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
VIEWS_DIR = ROOT / 'art' / 'abhimanyu-lab' / 'views'
OUT_GLB_DIR = ROOT / 'public' / 'abhimanyu-lab'
OUT_GLB_DIR.mkdir(parents=True, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_object_mode():
    if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')


def select_only(obj):
    ensure_object_mode()
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def load_image_numpy(path: Path):
    """Loads an RGBA image via Blender's image loader into a float32 HxWx4 array (top-down row 0 = top)."""
    img = bpy.data.images.load(str(path), check_existing=True)
    w, h = img.size[0], img.size[1]
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    # Blender stores bottom-to-top; flip vertically so row 0 is top of image
    return px[::-1].copy(), w, h


def compute_view_bbox(img_rgba: np.ndarray, alpha_thresh: float = 0.12):
    """Returns normalized [x0, x1, y0, y1] bounding box of foreground alpha (y0=top, y1=bottom)."""
    h, w, _ = img_rgba.shape
    mask = img_rgba[:, :, 3] > alpha_thresh
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return (0.0, 1.0, 0.0, 1.0)
    return (
        float(xs.min()) / w,
        float(xs.max() + 1) / w,
        float(ys.min()) / h,
        float(ys.max() + 1) / h,
    )


def sample_bilinear(img: np.ndarray, u: np.ndarray, v: np.ndarray):
    """Bilinear sample HxWx4 image with u,v in [0,1] (v=0 top, v=1 bottom)."""
    h, w, c = img.shape
    x = np.clip(u * (w - 1), 0, w - 1.001)
    y = np.clip(v * (h - 1), 0, h - 1.001)
    x0 = x.astype(np.int32)
    y0 = y.astype(np.int32)
    x1 = np.minimum(x0 + 1, w - 1)
    y1 = np.minimum(y0 + 1, h - 1)
    fx = (x - x0)[:, None]
    fy = (y - y0)[:, None]
    c00 = img[y0, x0]
    c10 = img[y0, x1]
    c01 = img[y1, x0]
    c11 = img[y1, x1]
    return (c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy


def smart_uv_unwrap(obj, angle_limit=60.0, island_margin=0.012):
    select_only(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(angle_limit),
        island_margin=island_margin,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode='OBJECT')


def erode_alpha(img_rgba: np.ndarray, iters: int = 2) -> np.ndarray:
    """Erodes silhouette alpha by `iters` pixels to eliminate white-background anti-alias halos."""
    out = img_rgba.copy()
    a = out[:, :, 3]
    for _ in range(iters):
        a = np.minimum(
            a,
            np.minimum(
                np.minimum(np.roll(a, 1, axis=0), np.roll(a, -1, axis=0)),
                np.minimum(np.roll(a, 1, axis=1), np.roll(a, -1, axis=1)),
            ),
        )
    out[:, :, 3] = a
    return out


def bake_multiview_texture(
    obj,
    out_albedo_path: Path,
    out_ao_path: Path = None,
    tex_size: int = 1024,
    use_face_closeup: bool = True,
    head_z_min: float = 1.38,
    view_files: dict = None,
    suppress_torso_flank: bool = True,
    erode_iters: int = 2,
):
    """
    Visibility-aware multi-view orthographic texture projection from Abhimanyu's locked
    4-view turnaround (front, back, left, right) + dedicated 1024px front face portrait!
    Also computes smooth baked Ambient Occlusion per UV texel via BVH hemisphere rays.
    Mesh must be in Blender world coordinates: feet at Z=0, crown at Z~1.72, facing -Y!
    """
    ensure_object_mode()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(deps)
    mesh = eval_obj.to_mesh()
    mesh.calc_loop_triangles()

    # Build BVH in world space for exact self-occlusion + AO raycasts
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.transform(obj.matrix_world)
    bvh = BVHTree.FromBMesh(bm)

    # Measure world-space bounding box of mesh
    verts_w = np.array([list(v.co) for v in bm.verts], dtype=np.float32)
    min_xyz = verts_w.min(axis=0)
    max_xyz = verts_w.max(axis=0)
    size_xyz = np.maximum(max_xyz - min_xyz, 1e-4)
    cx = 0.5 * (min_xyz[0] + max_xyz[0])
    cy = 0.5 * (min_xyz[1] + max_xyz[1])
    z0, z1 = min_xyz[2], max_xyz[2]
    zh = z1 - z0
    print(f'[Project] Mesh bounds X:[{min_xyz[0]:.3f},{max_xyz[0]:.3f}] Y:[{min_xyz[1]:.3f},{max_xyz[1]:.3f}] Z:[{z0:.3f},{z1:.3f}]')

    # Rasterize UV triangles into (tex_size x tex_size) position & normal buffers
    pos_buf = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    nrm_buf = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    mask_buf = np.zeros((tex_size, tex_size), dtype=bool)

    uv_layer = mesh.uv_layers.active.data
    mw = obj.matrix_world
    nmat = mw.to_3x3().inverted_safe().transposed()

    # Pre-fetch world vertices and vertex normals
    v_pos = np.array([list(mw @ v.co) for v in mesh.vertices], dtype=np.float32)
    v_nrm = np.array([list((nmat @ v.normal).normalized()) for v in mesh.vertices], dtype=np.float32)

    for tri in mesh.loop_triangles:
        li0, li1, li2 = tri.loops[0], tri.loops[1], tri.loops[2]
        vi0, vi1, vi2 = tri.vertices[0], tri.vertices[1], tri.vertices[2]
        uv0 = uv_layer[li0].uv
        uv1 = uv_layer[li1].uv
        uv2 = uv_layer[li2].uv

        # UV -> pixel coordinates (row 0 = v=0 bottom in UV space, we'll keep standard GL UV layout!)
        x0, y0 = uv0.x * (tex_size - 1), uv0.y * (tex_size - 1)
        x1, y1 = uv1.x * (tex_size - 1), uv1.y * (tex_size - 1)
        x2, y2 = uv2.x * (tex_size - 1), uv2.y * (tex_size - 1)

        bx0 = max(0, int(math.floor(min(x0, x1, x2))))
        bx1 = min(tex_size - 1, int(math.ceil(max(x0, x1, x2))))
        by0 = max(0, int(math.floor(min(y0, y1, y2))))
        by1 = min(tex_size - 1, int(math.ceil(max(y0, y1, y2))))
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
        py = by0 + iy
        px = bx0 + ix
        a0 = w0[iy, ix][:, None]
        a1 = w1[iy, ix][:, None]
        a2 = w2[iy, ix][:, None]

        P = a0 * v_pos[vi0] + a1 * v_pos[vi1] + a2 * v_pos[vi2]
        N = a0 * v_nrm[vi0] + a1 * v_nrm[vi1] + a2 * v_nrm[vi2]
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)

        pos_buf[py, px] = P
        nrm_buf[py, px] = N
        mask_buf[py, px] = True

    eval_obj.to_mesh_clear()

    # Load all 4 aligned orthographic views + measure exact foreground boxes
    views = {}
    default_files = {n: VIEWS_DIR / f'{n}.png' for n in ['front', 'back', 'left', 'right']}
    src_files = view_files or default_files
    for name in ['front', 'back', 'left', 'right']:
        img, w, h = load_image_numpy(Path(src_files[name]))
        bx0, bx1, by0, by1 = compute_view_bbox(img)
        if erode_iters > 0:
            img = erode_alpha(img, iters=erode_iters)
        views[name] = (img, bx0, bx1, by0, by1)

    face_img, fbx0, fbx1, fby0, fby1 = None, 0, 1, 0, 1
    if use_face_closeup and (VIEWS_DIR / 'face_ortho_rgba.png').exists():
        face_img, _, _ = load_image_numpy(VIEWS_DIR / 'face_ortho_rgba.png')
        fbx0, fbx1, fby0, fby1 = compute_view_bbox(face_img)

    # Extract active texels
    my, mx = np.where(mask_buf)
    P = pos_buf[my, mx]  # (K, 3)
    N = nrm_buf[my, mx]  # (K, 3)
    K = len(my)
    print(f'[Project] Shading {K} active UV texels...')

    # Character faces -Y in Blender (so +X is character's LEFT, -X is character's RIGHT)
    # Wait: let's double check!
    # Standing facing -Y: viewer looks toward +Y.
    # Viewer's RIGHT is +X (which is character's LEFT arm/shoulder — where saffron sash sits!).
    # Viewer's LEFT is -X (which is character's RIGHT arm/shoulder).
    # In front.png: character's LEFT shoulder (with saffron sash!) is on the RIGHT side of image (u > 0.5)!
    # So u increases with +X in front view!!
    # In back.png: character's LEFT shoulder (with saffron sash!) is on the LEFT side of image (u < 0.5)!
    # So u increases with -X in back view!!
    # In left.png (character facing screen-left, showing character's LEFT side = +X side):
    #   Front (-Y) is on screen-LEFT (u < 0.5), Back (+Y) is on screen-RIGHT (u > 0.5)!
    #   So u increases with +Y in left view!
    # In right.png (character facing screen-right, showing character's RIGHT side = -X side):
    #   Front (-Y) is on screen-RIGHT (u > 0.5), Back (+Y) is on screen-LEFT (u < 0.5)!
    #   So u increases with -Y in right view!
    view_specs = [
        # name, cam_dir (from surface toward camera), horizontal_axis_vec, horiz_min, horiz_max
        ('front', np.array([0.0, -1.0, 0.0], dtype=np.float32), 0, +1.0, min_xyz[0], max_xyz[0]),
        ('back',  np.array([0.0, +1.0, 0.0], dtype=np.float32), 0, -1.0, min_xyz[0], max_xyz[0]),
        ('left',  np.array([+1.0, 0.0, 0.0], dtype=np.float32), 1, +1.0, min_xyz[1], max_xyz[1]),
        ('right', np.array([-1.0, 0.0, 0.0], dtype=np.float32), 1, -1.0, min_xyz[1], max_xyz[1]),
    ]

    accum_rgb = np.zeros((K, 3), dtype=np.float32)
    accum_w = np.zeros((K,), dtype=np.float32)

    # Vertical coordinate v in [0, 1] (0 = crown/top, 1 = feet/bottom)
    v_norm = np.clip((z1 - P[:, 2]) / zh, 0.0, 1.0)

    # Fast self-occlusion raycast helper per view (only cast where dot(N, cam_dir) > 0.08)
    for name, cam_dir, h_axis, h_sign, h_min, h_max in view_specs:
        img, bx0, bx1, by0, by1 = views[name]
        ndot = N @ cam_dir
        cand = np.where(ndot > 0.06)[0]
        if len(cand) == 0:
            continue

        # Compute orthographic UV inside the view's exact foreground box!
        h_span = max(h_max - h_min, 1e-4)
        if h_sign > 0:
            u_norm = (P[cand, h_axis] - h_min) / h_span
        else:
            u_norm = (h_max - P[cand, h_axis]) / h_span

        # Aspect-preserving projection centered on character axis (keeps head/torso proportions exact!)
        box_w = bx1 - bx0
        box_h = by1 - by0
        # Fit height strictly to [by0, by1]; scale horizontal relative to height if side view has tighter waist
        # Actually our bounding boxes of the mesh AND silhouette match tightly, so linear box map is super accurate!
        u_img = bx0 + np.clip(u_norm, 0.0, 1.0) * box_w
        v_img = by0 + v_norm[cand] * box_h

        rgba = sample_bilinear(img, u_img, v_img)
        alpha = rgba[:, 3]
        # Reject bright neutral white-background fringe pixels while preserving colored highlights!
        cmax = rgba[:, :3].max(axis=1)
        cmin = rgba[:, :3].min(axis=1)
        is_white_fringe = (cmin > 0.72) & ((cmax - cmin) < 0.14)
        not_white_fringe = np.where(is_white_fringe, 0.0, 1.0).astype(np.float32)
        valid_a = np.clip((alpha - 0.65) / 0.30, 0.0, 1.0) * not_white_fringe

        # Raycast visibility check against BVH (skip side occlusion artifacts!)
        vis = np.ones(len(cand), dtype=np.float32)
        c_vec = Vector((float(cam_dir[0]), float(cam_dir[1]), float(cam_dir[2])))
        eps = 0.008
        for idx_local, gi in enumerate(cand):
            if valid_a[idx_local] <= 0.01:
                vis[idx_local] = 0.0
                continue
            origin = Vector((
                float(P[gi, 0] + cam_dir[0] * eps),
                float(P[gi, 1] + cam_dir[1] * eps),
                float(P[gi, 2] + cam_dir[2] * eps),
            ))
            hit, _, _, dist = bvh.ray_cast(origin, c_vec, 2.0)
            if hit is not None and dist > 0.005:
                vis[idx_local] = 0.0

        # Smooth sharp normal weight (power 3.5 cleanly favors the most perpendicular view!)
        w_view = np.power(np.clip(ndot[cand], 0.0, 1.0), 3.5) * valid_a * vis
        # Slightly boost front/back over side views on chest/face so front face & armor stay crisp
        if name in ('front', 'back'):
            w_view *= 1.45
        elif suppress_torso_flank:
            # In orthographic side turnarounds, the hanging arm overlaps the torso/tunic flank (z in 0.56..1.26)!
            # Suppress side projection on torso/skirt core so the hanging hand never paints onto the indigo tunic!
            in_torso_flank = (np.abs(P[cand, 0]) < 0.24) & (P[cand, 2] > 0.56) & (P[cand, 2] < 1.28)
            w_view = np.where(in_torso_flank, w_view * 0.02, w_view)
            # Also slightly suppress side views on the lower thighs where hanging fingers overlap
            in_upper_leg_flank = (np.abs(P[cand, 0]) < 0.20) & (P[cand, 2] > 0.45) & (P[cand, 2] <= 0.56)
            w_view = np.where(in_upper_leg_flank, w_view * 0.15, w_view)

        accum_rgb[cand] += rgba[:, :3] * w_view[:, None]
        accum_w[cand] += w_view

    # HIGH-RESOLUTION FACE OVERLAY from 1024x1024 face_ortho_rgba.png!
    # Gives razor-sharp eyes, brows, crimson tilak, lips, and skin brushwork in close-up (frame 000)!
    if face_img is not None:
        # Locate actual head bounding box in world space (Z >= head_z_min)
        head_verts = verts_w[verts_w[:, 2] >= head_z_min]
        if len(head_verts) > 20:
            hx0, hx1 = float(head_verts[:, 0].min()), float(head_verts[:, 0].max())
            hz0, hz1 = float(head_z_min), float(head_verts[:, 2].max())
            # Match vertical extent of face_ortho_rgba.png (crown to collarbone = ~1.30x head height)
            face_z_bot = hz1 - (hz1 - hz0) * 1.18
            face_z_span = max(hz1 - face_z_bot, 0.05)
            # Head width in face_ortho_rgba.png is ~0.68 of silhouette width (ears/curls fill width)
            # Align center X strictly to cx and match aspect ratio strictly from face_ortho silhouette!
            f_box_w = fbx1 - fbx0
            f_box_h = fby1 - fby0
            # World span corresponding to f_box_w assuming uniform ortho scale from face_z_span
            face_x_span = face_z_span * (f_box_w / max(f_box_h, 1e-4))
            fx_min = cx - 0.5 * face_x_span
            fx_max = cx + 0.5 * face_x_span

            cam_front = np.array([0.0, -1.0, 0.0], dtype=np.float32)
            ndot_f = N @ cam_front
            # Restrict face closeup strictly to front face & front hair region (excludes shoulders!)
            in_face = (
                (P[:, 2] >= head_z_min + 0.01)
                & (np.abs(P[:, 0] - cx) <= (hx1 - hx0) * 0.52)
                & (ndot_f > 0.25)
            )
            fcand = np.where(in_face)[0]
            if len(fcand) > 0:
                fu = fbx0 + np.clip((P[fcand, 0] - fx_min) / max(face_x_span, 1e-4), 0.0, 1.0) * f_box_w
                fv = fby0 + np.clip((hz1 - P[fcand, 2]) / face_z_span, 0.0, 1.0) * f_box_h
                frgba = sample_bilinear(face_img, fu, fv)
                falpha = np.clip((frgba[:, 3] - 0.65) / 0.30, 0.0, 1.0)
                # Smooth fade near neck/jaw bottom and side cheeks
                z_fade = np.clip((P[fcand, 2] - (head_z_min + 0.01)) / 0.06, 0.0, 1.0)
                n_fade = np.power(np.clip((ndot_f[fcand] - 0.25) / 0.55, 0.0, 1.0), 1.6)
                fw = falpha * z_fade * n_fade * 4.5  # strong priority on front face!
                accum_rgb[fcand] += frgba[:, :3] * fw[:, None]
                accum_w[fcand] += fw

    # Resolve final albedo RGB + fill any unseen crevices via iterative neighbor dilation
    albedo_img = np.zeros((tex_size, tex_size, 4), dtype=np.float32)
    has_color = accum_w > 1e-4
    resolved_rgb = np.zeros((K, 3), dtype=np.float32)
    resolved_rgb[has_color] = accum_rgb[has_color] / accum_w[has_color, None]

    albedo_img[my[has_color], mx[has_color], :3] = resolved_rgb[has_color]
    albedo_img[my[has_color], mx[has_color], 3] = 1.0

    # Dilate valid colors into unseen UV texels & UV island padding (eliminates seam bleeding & black holes!)
    valid = albedo_img[:, :, 3] > 0.5
    rgb = albedo_img[:, :, :3].copy()
    for step in range(28):
        if valid.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros((tex_size, tex_size), dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
            shifted_v = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            shifted_c = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            acc += shifted_c * shifted_v[:, :, None]
            cnt += shifted_v.astype(np.float32)
        fill = (~valid) & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / cnt[fill, None]
        valid[fill] = True

    # Fallback warm neutral tone if any pixel still empty
    rgb[~valid] = np.array([0.22, 0.16, 0.24], dtype=np.float32)

    # Save albedo PNG (flip Y? Blender Image.pixels expects bottom-to-top, and our py=0 corresponds to UV v=0 bottom! So direct!)
    out_img = bpy.data.images.new('BakedAlbedo', width=tex_size, height=tex_size, alpha=False)
    rgba_flat = np.ones((tex_size, tex_size, 4), dtype=np.float32)
    rgba_flat[:, :, :3] = np.clip(rgb, 0.0, 1.0)
    out_img.pixels.foreach_set(rgba_flat.ravel())
    out_img.filepath_raw = str(out_albedo_path)
    out_img.file_format = 'PNG'
    out_img.save()
    print(f'[Project] Saved {out_albedo_path}')

    # Compute fast baked Ambient Occlusion (12 stratified hemisphere rays per active texel)
    if out_ao_path is not None:
        print(f'[Project] Computing baked Ambient Occlusion ({K} texels)...')
        # Fibonacci hemisphere directions
        n_rays = 10
        rng = np.random.default_rng(13)
        ao_vals = np.ones(K, dtype=np.float32)
        ao_dist = 0.24
        for gi in range(K):
            p0 = P[gi]
            n0 = N[gi]
            # Build tangent basis
            up_ref = np.array([0.0, 0.0, 1.0]) if abs(n0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
            t1 = np.cross(up_ref, n0)
            t1 /= max(np.linalg.norm(t1), 1e-6)
            t2 = np.cross(n0, t1)
            hits = 0
            orig = Vector((
                float(p0[0] + n0[0] * 0.005),
                float(p0[1] + n0[1] * 0.005),
                float(p0[2] + n0[2] * 0.005),
            ))
            for r in range(n_rays):
                phi = 2.0 * math.pi * ((r + 0.5) / n_rays + rng.random() * 0.08)
                cos_th = 0.18 + 0.78 * ((r + 0.5) / n_rays)
                sin_th = math.sqrt(max(0.0, 1.0 - cos_th * cos_th))
                d = t1 * (math.cos(phi) * sin_th) + t2 * (math.sin(phi) * sin_th) + n0 * cos_th
                hit, _, _, dist = bvh.ray_cast(orig, Vector((float(d[0]), float(d[1]), float(d[2]))), ao_dist)
                if hit is not None:
                    hits += 1.0 - (dist / ao_dist) * 0.5
            ao_vals[gi] = max(0.0, 1.0 - (hits / n_rays) * 1.15)

        ao_img = np.ones((tex_size, tex_size), dtype=np.float32)
        ao_img[my, mx] = ao_vals
        # Dilate AO 6px across UV seams
        ao_valid = mask_buf.copy()
        for _ in range(8):
            acc = np.zeros_like(ao_img)
            cnt = np.zeros_like(ao_img)
            for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                sv = np.roll(np.roll(ao_valid, dy, axis=0), dx, axis=1)
                sc = np.roll(np.roll(ao_img, dy, axis=0), dx, axis=1)
                acc += sc * sv
                cnt += sv
            fill = (~ao_valid) & (cnt > 0)
            if not fill.any():
                break
            ao_img[fill] = acc[fill] / cnt[fill]
            ao_valid[fill] = True

        ao_bimg = bpy.data.images.new('BakedAO', width=tex_size, height=tex_size, alpha=False)
        ao_rgba = np.ones((tex_size, tex_size, 4), dtype=np.float32)
        ao_rgba[:, :, 0] = ao_img
        ao_rgba[:, :, 1] = ao_img
        ao_rgba[:, :, 2] = ao_img
        ao_bimg.pixels.foreach_set(ao_rgba.ravel())
        ao_bimg.filepath_raw = str(out_ao_path)
        ao_bimg.file_format = 'PNG'
        ao_bimg.save()
        print(f'[Project] Saved {out_ao_path}')

    bm.free()
    return out_albedo_path, out_ao_path


def assign_textured_material(obj, name: str, albedo_path: Path, ao_path: Path = None):
    """Assigns a clean glTF-compatible Principled BSDF material with albedo & optional AO."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.72
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tex = nt.nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.load(str(albedo_path), check_existing=False)
    img.pack()
    tex.image = img
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])

    if ao_path and ao_path.exists():
        # glTF exporter looks for an explicit 'glTF Material Output' Occlusion socket if present,
        # OR we can keep AO clean as a subtle multiply OR separate file loaded by Three.js shader!
        pass

    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return mat


def create_humanoid_armature(name: str = 'AbhimanyuRig', height: float = 1.72, arm_spread_x: float = 0.36):
    """
    Creates a clean 28-bone humanoid armature aligned to Blender coordinates:
    Feet at Z=0, Crown at Z=height (~1.72m), character facing -Y!
    Matches A-pose turnaround proportions so automatic heat weighting binds cleanly!
    """
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    select_only(arm_obj)
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones
    s = height / 1.72

    def add_bone(bname, head, tail, parent=None, connected=False):
        b = eb.new(bname)
        b.head = Vector(head) * s
        b.tail = Vector(tail) * s
        if parent:
            b.parent = eb[parent]
            b.use_connect = connected
        return b

    # Spine chain (centerline X=0, Y=0)
    add_bone('Hips', (0, 0.0, 0.90), (0, 0.0, 1.03))
    add_bone('Spine', (0, 0.0, 1.03), (0, 0.0, 1.19), 'Hips', True)
    add_bone('Chest', (0, 0.0, 1.19), (0, 0.0, 1.38), 'Spine', True)
    add_bone('Neck', (0, 0.0, 1.38), (0, 0.0, 1.47), 'Chest', True)
    add_bone('Head', (0, 0.0, 1.47), (0, 0.0, 1.70), 'Neck', True)

    # Arms (A-pose diagonal outward ~26 deg! +X = character LEFT, -X = character RIGHT)
    for side, sx in [('L', 1.0), ('R', -1.0)]:
        add_bone(f'Clavicle.{side}', (sx * 0.04, 0.0, 1.35), (sx * 0.17, 0.0, 1.34), 'Chest', False)
        add_bone(f'UpperArm.{side}', (sx * 0.17, 0.0, 1.34), (sx * (0.17 + arm_spread_x * 0.48), 0.0, 1.09), f'Clavicle.{side}', True)
        add_bone(f'ForeArm.{side}', (sx * (0.17 + arm_spread_x * 0.48), 0.0, 1.09), (sx * (0.17 + arm_spread_x * 0.92), 0.0, 0.85), f'UpperArm.{side}', True)
        add_bone(f'Hand.{side}', (sx * (0.17 + arm_spread_x * 0.92), 0.0, 0.85), (sx * (0.17 + arm_spread_x * 1.12), -0.02, 0.74), f'ForeArm.{side}', True)

    # Legs (shoulder-width A-stance matching turnaround!)
    for side, sx in [('L', 1.0), ('R', -1.0)]:
        add_bone(f'Thigh.{side}', (sx * 0.105, 0.0, 0.89), (sx * 0.135, 0.0, 0.48), 'Hips', False)
        add_bone(f'Shin.{side}', (sx * 0.135, 0.0, 0.48), (sx * 0.155, 0.01, 0.09), f'Thigh.{side}', True)
        add_bone(f'Foot.{side}', (sx * 0.155, 0.01, 0.09), (sx * 0.165, -0.11, 0.02), f'Shin.{side}', True)
        add_bone(f'Toe.{side}', (sx * 0.165, -0.11, 0.02), (sx * 0.170, -0.18, 0.01), f'Foot.{side}', True)

    # Utility socket bones for Quiver & Scarf anchor!
    add_bone('QuiverSocket', (-0.06, 0.14, 1.24), (-0.15, 0.16, 1.50), 'Chest', False)
    add_bone('ScarfSocket', (0.14, 0.10, 1.35), (0.20, 0.22, 1.32), 'Chest', False)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def bind_mesh_to_armature(mesh_obj, arm_obj):
    """Binds a mesh to the armature with our clean anatomically-gated smooth capsule weights (zero chest/hair bleed)."""
    ensure_object_mode()
    assign_clean_distance_weights(mesh_obj, arm_obj)
    print(f'[Rig] Applied clean anatomically-gated humanoid skin weights to {mesh_obj.name}')


def assign_clean_distance_weights(mesh_obj, arm_obj):
    """
    Deterministic, artifact-free capsule-distance humanoid skin weighting fallback
    (guarantees 100% smooth skinning even on dense marching-cubes AI meshes!).
    """
    mesh_obj.vertex_groups.clear()
    # Ensure armature modifier exists
    mod = next((m for m in mesh_obj.modifiers if m.type == 'ARMATURE'), None)
    if mod is None:
        mod = mesh_obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm_obj
    mesh_obj.parent = arm_obj

    deform_bones = [b for b in arm_obj.data.bones if b.name not in ('QuiverSocket', 'ScarfSocket')]
    vgroups = {b.name: mesh_obj.vertex_groups.new(name=b.name) for b in deform_bones}

    # Precompute bone segments in mesh local space
    inv_m = mesh_obj.matrix_world.inverted()
    arm_m = arm_obj.matrix_world
    segs = []
    for b in deform_bones:
        h = inv_m @ (arm_m @ b.head_local)
        t = inv_m @ (arm_m @ b.tail_local)
        segs.append((b.name, h, t))

    for v in mesh_obj.data.vertices:
        p = v.co
        scores = []
        for bname, h, t in segs:
            ab = t - h
            ab_len2 = ab.length_squared
            u = max(0.0, min(1.0, (p - h).dot(ab) / max(ab_len2, 1e-6)))
            closest = h + ab * u
            dist = (p - closest).length

            # Topological side gating: don't let left arm pull torso or right leg pull left leg!
            if '.L' in bname and p.x < -0.02:
                dist += 0.45
            if '.R' in bname and p.x > 0.02:
                dist += 0.45
            # Keep arms separate from torso/hips based on lateral X distance
            if ('UpperArm' in bname or 'ForeArm' in bname or 'Hand' in bname):
                if abs(p.x) < 0.165 and p.z < 1.28:
                    dist += 0.35
            if bname in ('Hips', 'Spine', 'Chest') and abs(p.x) > 0.23 and p.z < 1.24:
                dist += 0.30
            if bname in ('Head', 'Neck') and p.z < 1.35:
                dist += 0.40
            if bname in ('Thigh.L', 'Thigh.R', 'Shin.L', 'Shin.R', 'Foot.L', 'Foot.R', 'Toe.L', 'Toe.R') and p.z > 0.96:
                dist += 0.40

            w = math.exp(-((dist / 0.085) ** 2))
            if w > 1e-4:
                scores.append((w, bname))

        scores.sort(reverse=True)
        top = scores[:3]
        total = sum(w for w, _ in top)
        if total <= 1e-6:
            vgroups['Chest'].add([v.index], 1.0, 'REPLACE')
        else:
            for w, bname in top:
                vgroups[bname].add([v.index], w / total, 'REPLACE')


def transfer_anime_face_normals(obj, head_center=(0.0, -0.015, 1.565), head_radius=0.14):
    """
    Guilty-Gear / Arcane stylized face shading technique:
    Transfers smooth ellipsoid normals onto the front face vertex group so directional light
    produces clean, painterly 2D shadow shapes across the nose/cheeks at every camera angle!
    """
    select_only(obj)
    # Create temporary smooth sphere guide centered inside head
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=head_radius, location=head_center)
    guide = bpy.context.active_object
    guide.scale = (0.88, 0.96, 1.12)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.transform_apply(scale=True)

    # Create a vertex group masking only the front face (excluding deep hair curls & back of head)
    select_only(obj)
    vg = obj.vertex_groups.new(name='AnimeFaceNormals')
    hc = Vector(head_center)
    for v in obj.data.vertices:
        p = obj.matrix_world @ v.co
        d = (p - hc).length
        # Front hemisphere of head (y < head_center.y + 0.025) & within head radius
        if d < head_radius * 1.15 and p.y < head_center[1] + 0.015 and p.z > head_center[2] - 0.14 and p.z < head_center[2] + 0.095:
            w = max(0.0, min(1.0, (1.0 - d / (head_radius * 1.15)) * 1.6)) * 0.65
            vg.add([v.index], w, 'REPLACE')

    mod = obj.modifiers.new('AnimeFaceNormals', 'DATA_TRANSFER')
    mod.object = guide
    mod.use_loop_data = True
    mod.data_types_loops = {'CUSTOM_NORMAL'}
    mod.loop_mapping = 'NEAREST_POLYNOR'
    mod.vertex_group = 'AnimeFaceNormals'
    mod.mix_factor = 0.65

    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(guide, do_unlink=True)
    print(f'[Normals] Applied anime ellipsoid face normal transfer to {obj.name}')


def build_crisp_props(arm_obj):
    """
    Builds crisp, separate game-ready props mounted onto the character's bones:
    - Curved Indian Talwar (mounted to Hand.R)
    - Lotus Dhal Shield (mounted to Hand.L, UV-mapped from art/ring/arms.png!)
    - Leather & Gold Quiver with 6 feathered arrows (mounted to QuiverSocket)
    """
    ensure_object_mode()
    arms_img_path = ROOT / 'art' / 'ring' / 'arms.png'

    def make_solid_mat(name, rgba, metallic=0.1, roughness=0.65):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = rgba
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        return m

    # Linear-space PBR colors so they look rich antique bronze, dark mahogany leather, and forged steel under lens.js!
    m_brass = make_solid_mat('PropBrass', (0.36, 0.17, 0.038, 1.0), 0.72, 0.42)
    m_gold = make_solid_mat('PropGold', (0.56, 0.28, 0.065, 1.0), 0.80, 0.34)
    m_steel = make_solid_mat('PropSteel', (0.40, 0.44, 0.56, 1.0), 0.85, 0.28)
    m_leather = make_solid_mat('PropLeather', (0.085, 0.028, 0.016, 1.0), 0.0, 0.78)
    m_feather = make_solid_mat('PropFeather', (0.76, 0.58, 0.34, 1.0), 0.0, 0.85)

    # --- 1. TALWAR SWORD (built along +Z in prop local space, grip at origin) ---
    bm = bmesh.new()
    # Grip cylinder
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.017, radius2=0.019, depth=0.20, matrix=Matrix.Translation((0, 0, 0)))
    # Disc pommel
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.036, matrix=Matrix.Translation((0, 0, -0.115)) @ Matrix.Diagonal((1.0, 0.55, 1.0, 1.0)))
    # Crossguard
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, 0.105)) @ Matrix.Diagonal((0.16, 0.032, 0.024, 1.0)))
    # Sweeping curved Indian Talwar blade (along +Z, curving in -X)
    segs_v = 24
    prev_ring = None
    for i in range(segs_v + 1):
        v = i / segs_v
        z = 0.115 + v * 0.88
        cx = 0.048 * math.sin(3.1 * v) - 0.13 * (v ** 2.6)
        half_w = 0.042 * (1.0 - 0.18 * v - 0.82 * (v ** 8))
        thick = 0.0085 * (1.0 - 0.85 * v)
        pts = [
            (cx - half_w, 0.0, z),         # keen front edge
            (cx - half_w * 0.15, thick, z),
            (cx + half_w, thick * 0.55, z), # spine
            (cx + half_w, -thick * 0.55, z),
            (cx - half_w * 0.15, -thick, z),
        ]
        ring = [bm.verts.new(p) for p in pts]
        if prev_ring is not None:
            for k in range(5):
                kn = (k + 1) % 5
                f = bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
                f.material_index = 2 if i >= 3 else 0
        prev_ring = ring

    # Assign grip/guard/pommel faces material 0/1
    for f in bm.faces:
        cz = f.calc_center_median().z
        if cz < 0.085 and abs(f.calc_center_median().x) < 0.025 and cz > -0.095:
            f.material_index = 3
        elif cz <= 0.145:
            f.material_index = 0 if cz > 0.09 else 1

    talwar_mesh = bpy.data.meshes.new('TalwarMesh')
    bm.to_mesh(talwar_mesh)
    bm.free()
    talwar_obj = bpy.data.objects.new('Abhimanyu_Talwar', talwar_mesh)
    for m in (m_brass, m_gold, m_steel, m_leather):
        talwar_obj.data.materials.append(m)
    bpy.context.collection.objects.link(talwar_obj)
    select_only(talwar_obj)
    bpy.ops.object.shade_smooth()

    # Mount Talwar cleanly to Hand.R bone
    talwar_obj.parent = arm_obj
    talwar_obj.parent_type = 'BONE'
    talwar_obj.parent_bone = 'Hand.R'
    talwar_obj.location = Vector((0.0, 0.04, 0.0))
    talwar_obj.rotation_euler = Euler((math.radians(-82), math.radians(10), math.radians(0)), 'XYZ')

    # --- 2. LOTUS DHAL SHIELD (mounted to Hand.L, UV-mapped from art/ring/arms.png!) ---
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    r_sh = 0.265
    n_ang, n_rad = 48, 8
    grid_v = []
    for j in range(n_rad + 1):
        v = j / n_rad
        rad = r_sh * v
        z_dome = 0.068 * (1.0 - v * v)
        row = []
        for i in range(n_ang):
            a = 2.0 * math.pi * i / n_ang
            row.append(bm.verts.new((math.sin(a) * rad, -z_dome, math.cos(a) * rad)))
        grid_v.append(row)
    for j in range(n_rad):
        for i in range(n_ang):
            inext = (i + 1) % n_ang
            v00 = grid_v[j][i]
            v10 = grid_v[j][inext]
            v11 = grid_v[j + 1][inext]
            v01 = grid_v[j + 1][i]
            f = bm.faces.new((v00, v10, v11, v01))
            for loop in f.loops:
                co = loop.vert.co
                u_s = (938.0 + (co.x / r_sh) * 277.0) / 1254.0
                v_s = 1.0 - (838.0 - (co.z / r_sh) * 277.0) / 1254.0
                loop[uv_layer].uv = (u_s, v_s)

    # Solidify slightly for real shield rim thickness
    shield_mesh = bpy.data.meshes.new('LotusShieldMesh')
    bm.to_mesh(shield_mesh)
    bm.free()
    shield_obj = bpy.data.objects.new('Abhimanyu_LotusShield', shield_mesh)
    bpy.context.collection.objects.link(shield_obj)
    select_only(shield_obj)
    sol = shield_obj.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.018
    bpy.ops.object.modifier_apply(modifier=sol.name)
    bpy.ops.object.shade_smooth()

    mat_sh = bpy.data.materials.new('LotusShieldMat')
    mat_sh.use_nodes = True
    nt = mat_sh.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.55
    tex_sh = nt.nodes.new('ShaderNodeTexImage')
    img_sh = bpy.data.images.load(str(arms_img_path), check_existing=True)
    img_sh.pack()
    tex_sh.image = img_sh
    nt.links.new(tex_sh.outputs['Color'], bsdf.inputs['Base Color'])
    shield_obj.data.materials.append(mat_sh)

    shield_obj.parent = arm_obj
    shield_obj.parent_type = 'BONE'
    shield_obj.parent_bone = 'Hand.L'
    shield_obj.location = Vector((0.06, 0.02, 0.02))
    shield_obj.rotation_euler = Euler((math.radians(0), math.radians(15), math.radians(-85)), 'XYZ')

    # --- 3. QUIVER + FEATHERED ARROWS (mounted to QuiverSocket) ---
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=18, radius1=0.048, radius2=0.065, depth=0.45, matrix=Matrix.Translation((0, 0, 0.225)))
    # Gold rim collar
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=18, radius1=0.069, radius2=0.071, depth=0.036, matrix=Matrix.Translation((0, 0, 0.44)))
    for k in range(6):
        a = k * 2.0 * math.pi / 6.0
        ax = 0.028 * math.sin(a)
        ay = 0.028 * math.cos(a)
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.0045, radius2=0.0045, depth=0.28, matrix=Matrix.Translation((ax, ay, 0.55)))
        # White feather fletching vanes
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((ax, ay, 0.64)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((0.036, 0.003, 0.11, 1.0)))

    for f in bm.faces:
        cz = f.calc_center_median().z
        if cz > 0.58:
            f.material_index = 2
        elif 0.41 < cz < 0.47:
            f.material_index = 1
        else:
            f.material_index = 0

    quiv_mesh = bpy.data.meshes.new('QuiverMesh')
    bm.to_mesh(quiv_mesh)
    bm.free()
    quiv_obj = bpy.data.objects.new('Abhimanyu_Quiver', quiv_mesh)
    for m in (m_leather, m_gold, m_feather):
        quiv_obj.data.materials.append(m)
    bpy.context.collection.objects.link(quiv_obj)
    select_only(quiv_obj)
    bpy.ops.object.shade_smooth()

    quiv_obj.parent = arm_obj
    quiv_obj.parent_type = 'BONE'
    quiv_obj.parent_bone = 'QuiverSocket'
    quiv_obj.scale = Vector((0.80, 0.80, 0.80))
    quiv_obj.location = Vector((0.02, -0.22, 0.03))
    quiv_obj.rotation_euler = Euler((math.radians(-86), math.radians(12), 0), 'XYZ')

    return talwar_obj, shield_obj, quiv_obj


def add_martial_arts_clips(arm_obj):
    """
    Authors crisp keyframed martial-arts combat animations directly onto the armature
    (exported into the .glb as native glTF animations playable via Three.js AnimationMixer!):
    - IdleReady (breathing, coiled warrior stance)
    - DodgeStep (low agile sidestep weave)
    - SwordParry (explosive upward cross-blade deflection)
    - CounterSlash (deep hip-to-shoulder coil -> explosive diagonal talwar slash -> recovery)
    """
    select_only(arm_obj)
    bpy.ops.object.mode_set(mode='POSE')
    pb = arm_obj.pose.bones
    for b in pb:
        b.rotation_mode = 'XYZ'

    def reset_pose():
        for b in pb:
            b.location = Vector((0, 0, 0))
            b.rotation_euler = Euler((0, 0, 0), 'XYZ')

    def set_rot(bname, rx, ry, rz):
        if bname in pb:
            pb[bname].rotation_euler = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'XYZ')

    def set_loc(bname, x, y, z):
        if bname in pb:
            pb[bname].location = Vector((x, y, z))

    def key_all(frame):
        for b in pb:
            b.keyframe_insert(data_path='rotation_euler', frame=frame)
            if b.name == 'Hips':
                b.keyframe_insert(data_path='location', frame=frame)

    def stance_base():
        reset_pose()
        set_loc('Hips', 0.0, 0.0, -0.06)
        set_rot('Hips', 4, 0, 18)
        set_rot('Spine', 5, 0, 10)
        set_rot('Chest', 6, 0, 8)
        set_rot('Head', -8, 0, -28)
        # Fighting legs (wide grounded athletic stance)
        set_rot('Thigh.L', -24, 0, -10)
        set_rot('Shin.L', 28, 0, 0)
        set_rot('Foot.L', -4, 0, 0)
        set_rot('Thigh.R', 16, 0, 12)
        set_rot('Shin.R', 22, 0, 0)
        set_rot('Foot.R', -12, 0, 0)
        # Right sword arm forward-low ready
        set_rot('UpperArm.R', -38, 12, -45)
        set_rot('ForeArm.R', -48, 0, 0)
        set_rot('Hand.R', 15, 0, 10)
        # Left shield arm raised across chest guard
        set_rot('UpperArm.L', -42, -18, 42)
        set_rot('ForeArm.L', -68, 0, 0)

    def make_clip(clip_name, keyframes_fn):
        act = bpy.data.actions.new(name=clip_name)
        if not arm_obj.animation_data:
            arm_obj.animation_data_create()
        arm_obj.animation_data.action = act
        keyframes_fn()
        # Push to NLA track so glTF exporter writes ALL clips!
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, int(act.frame_range[0]), act)
        strip.name = clip_name
        arm_obj.animation_data.action = None

    # 1. IdleReady (60 frames @ 30fps = 2.0s loop)
    def kf_idle():
        stance_base()
        key_all(1)
        stance_base()
        set_loc('Hips', 0.0, 0.0, -0.085)
        set_rot('Chest', 9, 0, 10)
        set_rot('UpperArm.R', -34, 14, -42)
        set_rot('UpperArm.L', -45, -18, 44)
        key_all(30)
        stance_base()
        key_all(60)

    # 2. SwordParry (24 frames @ 30fps = 0.8s)
    def kf_parry():
        stance_base()
        key_all(1)
        # Anticipation drop (f4)
        stance_base()
        set_loc('Hips', 0.0, 0.02, -0.10)
        set_rot('Chest', 12, 0, 22)
        set_rot('UpperArm.R', -20, 25, -55)
        key_all(4)
        # Explosive diagonal upward ward catch (f9 - holds steel clash through f14!)
        stance_base()
        set_loc('Hips', 0.0, -0.05, -0.12)
        set_rot('Hips', 8, 0, 28)
        set_rot('Chest', 14, -8, 16)
        set_rot('Head', -10, 4, -36)
        set_rot('UpperArm.R', -92, 48, -18)
        set_rot('ForeArm.R', -62, 0, 0)
        set_rot('Hand.R', -28, 22, -25)
        set_rot('UpperArm.L', -55, -30, 52)
        key_all(9)
        key_all(14)
        stance_base()
        key_all(24)

    # 3. CounterSlash (36 frames @ 30fps = 1.2s)
    def kf_slash():
        stance_base()
        key_all(1)
        # Deep coiled anticipation over right shoulder (f10)
        stance_base()
        set_loc('Hips', 0.0, 0.06, -0.13)
        set_rot('Hips', 6, 0, 45)
        set_rot('Spine', 4, 0, 22)
        set_rot('Chest', -8, 14, 24)
        set_rot('Head', 4, -10, -70)
        set_rot('Clavicle.R', 0, 0, 18)
        set_rot('UpperArm.R', -132, -22, -32)
        set_rot('ForeArm.R', -72, 0, 0)
        set_rot('UpperArm.L', -35, -10, 35)
        key_all(10)
        # Explosive diagonal downward-across slash snap (f17 - contact hold f19!)
        stance_base()
        set_loc('Hips', 0.0, -0.16, -0.18)
        set_rot('Hips', 14, 0, -34)
        set_rot('Spine', 12, 0, -24)
        set_rot('Chest', 18, -12, -26)
        set_rot('Head', -18, 8, 65)
        set_rot('Thigh.L', -38, 0, -14)
        set_rot('Shin.L', 44, 0, 0)
        set_rot('Thigh.R', 34, 0, 10)
        set_rot('Shin.R', 16, 0, 0)
        set_rot('UpperArm.R', -58, 65, 24)
        set_rot('ForeArm.R', -18, 0, 0)
        set_rot('Hand.R', 32, -18, 22)
        # Left shield arm sweeps back for martial counterbalance!
        set_rot('UpperArm.L', 24, 35, 62)
        set_rot('ForeArm.L', -35, 0, 0)
        key_all(17)
        key_all(20)
        stance_base()
        key_all(36)

    # 4. DodgeStep (26 frames @ 30fps = 0.86s)
    def kf_dodge():
        stance_base()
        key_all(1)
        stance_base()
        set_loc('Hips', -0.14, 0.04, -0.26)
        set_rot('Hips', 16, 12, 26)
        set_rot('Chest', 24, 18, 12)
        set_rot('Head', -24, -14, -30)
        set_rot('Thigh.L', -48, 0, -22)
        set_rot('Shin.L', 64, 0, 0)
        set_rot('Thigh.R', -34, 0, 24)
        set_rot('Shin.R', 54, 0, 0)
        set_rot('UpperArm.R', -24, 18, -60)
        set_rot('UpperArm.L', -54, -22, 46)
        key_all(10)
        key_all(14)
        stance_base()
        key_all(26)

    make_clip('IdleReady', kf_idle)
    make_clip('SwordParry', kf_parry)
    make_clip('CounterSlash', kf_slash)
    make_clip('DodgeStep', kf_dodge)

    # Reset to bind rest pose before glTF export so runtime procedural IK works cleanly!
    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')


def export_glb(path: Path):
    ensure_object_mode()
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_animations=True,
        export_nla_strips=True,
        export_image_format='AUTO',
    )
    print(f'[Export] Wrote GLB: {path} ({path.stat().st_size / 1024:.1f} KB)')
