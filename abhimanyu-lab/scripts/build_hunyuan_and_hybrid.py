import sys
import math
import shutil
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
from build_blender_sculpt import add_facial_shape_keys


def import_and_join_glb(glb_path: Path, name: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    added = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in added if o.type == 'MESH']
    assert len(meshes) > 0, f'No meshes found in {glb_path}'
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


def orient_and_normalize_hunyuan_mesh(obj, target_height=1.72, align_feet_z=0.0):
    select_only(obj)
    verts = np.array([list(obj.matrix_world @ v.co) for v in obj.data.vertices], dtype=np.float32)
    span = verts.max(axis=0) - verts.min(axis=0)
    print(f'[Orient] Raw imported span X={span[0]:.3f} Y={span[1]:.3f} Z={span[2]:.3f}')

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
    print(f'[Orient] Final normalized bounds X:[{verts[:,0].min():.3f},{verts[:,0].max():.3f}] Y:[{verts[:,1].min():.3f},{verts[:,1].max():.3f}] Z:[{verts[:,2].min():.3f},{verts[:,2].max():.3f}]')
    return verts


def decimate_and_clean(obj, target_faces=24000):
    select_only(obj)
    cur_faces = len(obj.data.polygons)
    print(f'[Clean] Initial faces: {cur_faces}')
    if cur_faces > target_faces:
        dec = obj.modifiers.new('Decimate', 'DECIMATE')
        dec.ratio = max(0.03, target_faces / cur_faces)
        bpy.ops.object.modifier_apply(modifier=dec.name)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'[Clean] Final faces: {len(obj.data.polygons)}')


def build_contender2_hunyuan():
    """
    Contender 2: Full-Body Hunyuan3D-2mv Mesh textured STRICTLY from the exact 4 turnaround views
    it was sculpted from (zero secondary face overlay misalignment, 2px white-fringe erosion!).
    """
    raw_path = ROOT / 'art' / 'abhimanyu-lab' / 'hunyuan_fullbody_raw.glb'
    assert raw_path.exists(), f'Missing {raw_path}'
    print('\n=== BUILDING CONTENDER 2: HUNYUAN3D-2MV FULL-BODY (EXACT 4-VIEW REGISTRATION) ===')
    clear_scene()
    body = import_and_join_glb(raw_path, 'Abhimanyu_HunyuanBody')
    verts = orient_and_normalize_hunyuan_mesh(body, target_height=1.72, align_feet_z=0.0)
    decimate_and_clean(body, target_faces=26000)

    arm_spread_x = max(0.28, min(0.42, float(verts[:, 0].max()) - 0.17))
    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    albedo_path = ROOT / 'art' / 'abhimanyu-lab' / 'hunyuan_albedo.png'
    ao_path = ROOT / 'art' / 'abhimanyu-lab' / 'hunyuan_ao.png'
    # Project STRICTLY from the exact 4 turnaround views that generated this mesh!
    bake_multiview_texture(
        body,
        albedo_path,
        ao_path,
        tex_size=1536,
        use_face_closeup=False,
        suppress_torso_flank=True,
        erode_iters=2,
    )
    assign_textured_material(body, 'AbhimanyuHunyuanMat', albedo_path, ao_path)
    shutil.copy2(ao_path, OUT_GLB_DIR / 'hunyuan_ao.png')

    transfer_anime_face_normals(body, head_center=(0.0, -0.010, 1.565), head_radius=0.145)
    add_facial_shape_keys(body)

    arm = create_humanoid_armature('AbhimanyuRig', height=1.72, arm_spread_x=arm_spread_x)
    bind_mesh_to_armature(body, arm)
    build_crisp_props(arm)
    add_martial_arts_clips(arm)

    out_glb = OUT_GLB_DIR / 'abhimanyu_hunyuan.glb'
    export_glb(out_glb)


def build_contender4_hybrid():
    """
    Contender 4 (Hybrid Master — Best of Everything):
    - BODY: Full-Body Hunyuan3D-2mv (1536px exact 4-view turnaround texture on pauldrons, chest yoke,
      saffron sash, lotus belt, split tunic, dhoti, sculpted bronze greaves, hands, boots!)
    - HEAD: Dedicated 863K-face Hunyuan3D-2mv Hero Head/Hair sculpt, textured in its OWN exact native
      untrimmed bounding box from 1024px face_ortho_rgba.png + head_{left,back,right}.png (sub-mm
      eye/brow/tilak/lip/curl registration on a dedicated 1024x1024 head texture atlas!)
    - PROPS: Crisp Blender-modeled Curved Talwar, UV-mapped Lotus Shield, and Quiver + Feathered Arrows
    - RIG: Full 28-bone humanoid skeleton + Blink/BrowFurrow/BattleGrit Shape Keys + 4 martial-arts clips!
    """
    raw_body_path = ROOT / 'art' / 'abhimanyu-lab' / 'hunyuan_fullbody_raw.glb'
    raw_head_path = ROOT / 'art' / 'abhimanyu-lab' / 'hunyuan_head_raw.glb'
    assert raw_body_path.exists() and raw_head_path.exists()
    print('\n=== BUILDING CONTENDER 4: HYBRID MASTER (DEDICATED 1024px HERO HEAD + 1536px FULL BODY + CRISP GEAR) ===')
    clear_scene()

    # 1. Import, orient, decimate, and texture FULL BODY in its native exact bbox FIRST!
    body = import_and_join_glb(raw_body_path, 'Abhimanyu_HybridBody')
    bverts = orient_and_normalize_hunyuan_mesh(body, target_height=1.72, align_feet_z=0.0)
    decimate_and_clean(body, target_faces=24000)
    arm_spread_x = max(0.28, min(0.42, float(bverts[:, 0].max()) - 0.17))

    # Measure exact head/neck position on the full body so the dedicated Hero Head drops in seamlessly!
    head_region = bverts[bverts[:, 2] >= 1.44]
    target_head_top = float(bverts[:, 2].max())  # ~1.720
    neck_slice = bverts[(bverts[:, 2] > 1.40) & (bverts[:, 2] < 1.45)]
    neck_cx = float(neck_slice[:, 0].mean()) if len(neck_slice) > 10 else 0.0
    neck_cy = float(neck_slice[:, 1].mean()) if len(neck_slice) > 10 else 0.0
    print(f'[Hybrid] Body neck center=({neck_cx:.4f}, {neck_cy:.4f}), crown Z={target_head_top:.4f}')

    smart_uv_unwrap(body, angle_limit=66.0, island_margin=0.005)
    body_albedo = ROOT / 'art' / 'abhimanyu-lab' / 'hybrid_body_albedo.png'
    body_ao = ROOT / 'art' / 'abhimanyu-lab' / 'hybrid_ao.png'
    bake_multiview_texture(
        body,
        body_albedo,
        body_ao,
        tex_size=1536,
        use_face_closeup=False,
        suppress_torso_flank=True,
        erode_iters=2,
    )
    assign_textured_material(body, 'AbhimanyuHybridBodyMat', body_albedo, body_ao)
    shutil.copy2(body_ao, OUT_GLB_DIR / 'hybrid_ao.png')

    # Strip old lower-res head above mid-neck Z=1.445 cleanly AFTER texturing!
    select_only(body)
    bm_b = bmesh.new()
    bm_b.from_mesh(body.data)
    bmesh.ops.delete(bm_b, geom=[v for v in bm_b.verts if v.co.z > 1.448], context='VERTS')
    bm_b.to_mesh(body.data)
    bm_b.free()

    # 2. Import dedicated 863K-face HERO HEAD, decimate, and texture in its OWN exact native untrimmed bbox
    #    using the EXACT 4 views it was sculpted from (face_ortho_rgba.png + head_left/back/right.png)!
    head = import_and_join_glb(raw_head_path, 'Abhimanyu_HybridHead')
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

    # Normalize temporarily to a clean 0.38m untrimmed bust at origin for exact 4-view texture baking!
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    s_temp = 0.385 / max(float(hmax[2] - hmin[2]), 1e-4)
    head.scale = (s_temp, s_temp, s_temp)
    bpy.ops.object.transform_apply(scale=True)
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hmin, hmax = hverts.min(axis=0), hverts.max(axis=0)
    head.location = Vector((-0.5 * (hmin[0] + hmax[0]), -0.5 * (hmin[1] + hmax[1]), -float(hmin[2])))
    bpy.ops.object.transform_apply(location=True)

    decimate_and_clean(head, target_faces=18000)
    smart_uv_unwrap(head, angle_limit=64.0, island_margin=0.005)
    head_albedo = ROOT / 'art' / 'abhimanyu-lab' / 'hybrid_head_albedo.png'
    head_ao = ROOT / 'art' / 'abhimanyu-lab' / 'hybrid_head_ao.png'
    # Project STRICTLY from the exact 4 hero-head views! Sub-mm face & curl alignment!
    bake_multiview_texture(
        head,
        head_albedo,
        head_ao,
        tex_size=1024,
        use_face_closeup=False,
        view_files={
            'front': VIEWS_DIR / 'face_ortho_rgba.png',
            'left': VIEWS_DIR / 'head_left.png',
            'back': VIEWS_DIR / 'head_back.png',
            'right': VIEWS_DIR / 'head_right.png',
        },
        suppress_torso_flank=False,
        erode_iters=2,
    )
    assign_textured_material(head, 'AbhimanyuHybridHeadMat', head_albedo, head_ao)
    shutil.copy2(head_ao, OUT_GLB_DIR / 'hybrid_head_ao.png')

    # Trim lower collar flare cleanly off the already-textured Hero Head (skin neck only, zero indigo collar edge!)
    select_only(head)
    bm_h = bmesh.new()
    bm_h.from_mesh(head.data)
    bmesh.ops.delete(bm_h, geom=[v for v in bm_h.verts if v.co.z < 0.116], context='VERTS')
    bm_h.to_mesh(head.data)
    bm_h.free()

    # Position the razor-sharp Hero Head onto Abhimanyu's exact neck & crown height!
    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hz0, hz1 = float(hverts[:, 2].min()), float(hverts[:, 2].max())
    s_fit = 0.286 / max(hz1 - hz0, 1e-4)
    head.scale = (s_fit, s_fit, s_fit)
    bpy.ops.object.transform_apply(scale=True)

    hverts = np.array([list(head.matrix_world @ v.co) for v in head.data.vertices], dtype=np.float32)
    hcx = 0.5 * (hverts[:, 0].min() + hverts[:, 0].max())
    h_neck = hverts[hverts[:, 2] < hverts[:, 2].min() + 0.04]
    hny = float(h_neck[:, 1].mean()) if len(h_neck) > 10 else 0.5 * (hverts[:, 1].min() + hverts[:, 1].max())
    head.location = Vector((neck_cx - hcx, neck_cy - hny, 1.442 - float(hverts[:, 2].min())))
    bpy.ops.object.transform_apply(location=True)

    # Apply smooth anime ellipsoid face normals & facial Shape Keys directly on the high-res Hero Head!
    transfer_anime_face_normals(head, head_center=(neck_cx, neck_cy - 0.015, 1.568), head_radius=0.145)
    add_facial_shape_keys(head)

    # Rig BOTH high-res body and dedicated Hero Head to the SAME 28-bone humanoid armature!
    arm = create_humanoid_armature('AbhimanyuRig', height=1.72, arm_spread_x=arm_spread_x)
    bind_mesh_to_armature(body, arm)
    bind_mesh_to_armature(head, arm)
    build_crisp_props(arm)
    add_martial_arts_clips(arm)

    out_glb = OUT_GLB_DIR / 'abhimanyu_hybrid.glb'
    export_glb(out_glb)


if __name__ == '__main__':
    if '--hybrid-only' not in sys.argv:
        build_contender2_hunyuan()
    build_contender4_hybrid()
