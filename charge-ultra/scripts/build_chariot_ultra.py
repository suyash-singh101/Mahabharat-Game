#!/usr/bin/env python3
"""
Blender 5.3.1 AAA War Chariot (Ratha) Builder -> public/charge-ultra/models/chariot_ultra.glb
Constructs an authentic, battle-worn ancient Indian war chariot with real mortise-and-tenon teak
framing, planked deck floor, curved deeply carved oxidized bronze relief parapet, iron-rimmed
16-spoke wooden wheels with nave hubs & linchpins, suspension axle, curved draft poles & yoke.
Separate named child objects ('Wheel_L', 'Wheel_R', 'Hull') so Three.js drives exact wheel spin!

Run: blender --background --python charge-ultra/scripts/build_chariot_ultra.py
"""
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
TEX_DIR = ROOT / 'public' / 'charge-ultra' / 'tex'
OUT_DIR = ROOT / 'public' / 'charge-ultra' / 'models'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, tex_prefix=None, base_rgba=(0.35, 0.25, 0.16, 1.0), metallic=0.0, roughness=0.7, normal_str=1.0, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    if tex_prefix is None:
        bsdf.inputs['Base Color'].default_value = base_rgba
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        return mat

    texcoord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (uv_scale[0], uv_scale[1], 1.0)
    nt.links.new(texcoord.outputs['UV'], mapping.inputs['Vector'])

    alb_p = TEX_DIR / f'{tex_prefix}_albedo.png'
    orm_p = TEX_DIR / f'{tex_prefix}_orm.png'
    nrm_p = TEX_DIR / f'{tex_prefix}_normal.png'

    if alb_p.exists():
        ta = nt.nodes.new('ShaderNodeTexImage')
        img = bpy.data.images.load(str(alb_p), check_existing=True)
        img.pack()
        ta.image = img
        nt.links.new(mapping.outputs['Vector'], ta.inputs['Vector'])
        # Subtle weathering tint multiply
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs['B'].default_value = base_rgba
        nt.links.new(ta.outputs['Color'], mix.inputs['A'])
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = base_rgba

    if orm_p.exists():
        to = nt.nodes.new('ShaderNodeTexImage')
        img = bpy.data.images.load(str(orm_p), check_existing=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pack()
        to.image = img
        nt.links.new(mapping.outputs['Vector'], to.inputs['Vector'])
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(to.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        if metallic > 0.01:
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
        else:
            bsdf.inputs['Metallic'].default_value = 0.0
    else:
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness

    if nrm_p.exists():
        tn = nt.nodes.new('ShaderNodeTexImage')
        img = bpy.data.images.load(str(nrm_p), check_existing=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pack()
        tn.image = img
        nt.links.new(mapping.outputs['Vector'], tn.inputs['Vector'])
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = normal_str
        nt.links.new(tn.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def add_curved_parapet(bm, uv_layer, r_x=0.79, r_z=1.15, y0=0.77, y1=1.24, thick=0.045, segs=48, mat_bronze=0, mat_trim=1):
    """Builds a thick sculpted curved U-shaped chariot wall with clean cylindrical UVs (no z-fighting!)."""
    # Note: Blender Z is up; glTF exporter maps Blender (X, Y, Z) -> Three.js (X, Z, -Y)!
    # So in Blender: +X is right, +Y is forward (Three.js -Z), +Z is up (Three.js +Y)!
    a_start = -0.18 * math.pi
    a_end = 1.18 * math.pi
    rows_h = 8

    def pt(u, v, rad_off):
        a = a_start + (a_end - a_start) * u
        rx = r_x + rad_off
        ry = r_z + rad_off
        # Slight outward flare near top rail like historical curved ratha woodwork
        flare = 0.025 * (v * v)
        x = (rx + flare) * math.cos(a)
        y = (ry + flare) * math.sin(a)
        z = y0 + (y1 - y0) * v
        return Vector((x, y, z))

    outer = []
    inner = []
    for j in range(rows_h + 1):
        v = j / rows_h
        ro_row, ri_row = [], []
        for i in range(segs + 1):
            u = i / segs
            ro_row.append(bm.verts.new(pt(u, v, thick * 0.5)))
            ri_row.append(bm.verts.new(pt(u, v, -thick * 0.5)))
        outer.append(ro_row)
        inner.append(ri_row)

    # Outer carved bronze relief wall (3x horizontal tile along curve)
    for j in range(rows_h):
        v0, v1 = j / rows_h, (j + 1) / rows_h
        for i in range(segs):
            u0, u1 = (i / segs) * 3.0, ((i + 1) / segs) * 3.0
            f = bm.faces.new((outer[j][i], outer[j][i + 1], outer[j + 1][i + 1], outer[j + 1][i]))
            f.material_index = mat_bronze
            f.smooth = True
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    # Inner curved carved bronze/wood wall facing player camera!
    for j in range(rows_h):
        v0, v1 = j / rows_h, (j + 1) / rows_h
        for i in range(segs):
            u0, u1 = (i / segs) * 3.0, ((i + 1) / segs) * 3.0
            f = bm.faces.new((inner[j][i + 1], inner[j][i], inner[j + 1][i], inner[j + 1][i + 1]))
            f.material_index = mat_bronze
            f.smooth = True
            uvs = [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    # Top curved rim bevel + bottom cap + end caps
    for i in range(segs):
        u0, u1 = i / segs, (i + 1) / segs
        ft = bm.faces.new((outer[rows_h][i], outer[rows_h][i + 1], inner[rows_h][i + 1], inner[rows_h][i]))
        ft.material_index = mat_trim
        ft.smooth = True
        fb = bm.faces.new((inner[0][i], inner[0][i + 1], outer[0][i + 1], outer[0][i]))
        fb.material_index = mat_trim
    for j in range(rows_h):
        f1 = bm.faces.new((inner[j][0], outer[j][0], outer[j + 1][0], inner[j + 1][0]))
        f1.material_index = mat_trim
        f2 = bm.faces.new((outer[j][segs], inner[j][segs], inner[j + 1][segs], outer[j + 1][segs]))
        f2.material_index = mat_trim

    # Moulded top & mid horizontal bronze handrail tubes + sculpted corner posts & finials!
    for z_rail, r_tube, m_idx in [(y1 + 0.015, 0.030, mat_trim), (y0 + 0.02, 0.028, mat_trim), ((y0 + y1) * 0.5, 0.018, mat_trim)]:
        prev = None
        for i in range(segs + 1):
            u = i / segs
            a = a_start + (a_end - a_start) * u
            flare = 0.025 if z_rail > y1 else 0.0
            cx = (r_x + flare) * math.cos(a)
            cy = (r_z + flare) * math.sin(a)
            # Radial outward unit vector
            nx, ny = math.cos(a), math.sin(a)
            ring = []
            for k in range(10):
                ka = k * 2.0 * math.pi / 10.0
                px = cx + nx * math.cos(ka) * r_tube
                py = cy + ny * math.cos(ka) * r_tube
                pz = z_rail + math.sin(ka) * r_tube
                ring.append(bm.verts.new((px, py, pz)))
            if prev is not None:
                for k in range(10):
                    kn = (k + 1) % 10
                    f = bm.faces.new((prev[k], prev[kn], ring[kn], ring[k]))
                    f.material_index = m_idx
                    f.smooth = True
            prev = ring

    # 9 vertical structural bronze stanchions + lotus bud finials around the parapet
    for idx in range(9):
        u = idx / 8.0
        a = a_start + (a_end - a_start) * u
        cx = (r_x + 0.018) * math.cos(a)
        cy = (r_z + 0.018) * math.sin(a)
        ret = bmesh.ops.create_cone(
            bm, cap_ends=True, segments=12, radius1=0.026, radius2=0.022, depth=(y1 - y0) + 0.08,
            matrix=Matrix.Translation((cx, cy, (y0 + y1) * 0.5 + 0.02)),
        )
        for v in ret['verts']:
            for f in v.link_faces:
                f.material_index = mat_trim
                f.smooth = True
        # Sculpted lotus finial cap on top of each stanchion
        ret2 = bmesh.ops.create_uvsphere(
            bm, u_segments=12, v_segments=8, radius=0.036,
            matrix=Matrix.Translation((cx, cy, y1 + 0.075)) @ Matrix.Diagonal((0.9, 0.9, 1.35, 1.0)),
        )
        for v in ret2['verts']:
            for f in v.link_faces:
                f.material_index = mat_trim
                f.smooth = True


def add_plank_deck(bm, uv_layer, z_top=0.79, thick=0.085, mat_wood=2, mat_iron=3):
    """Planked heavy weathered rosewood deck floor + heavy undercarriage chassis beams & axle."""
    # Individual slightly bevelled wooden deck planks (real physical seam gaps!)
    n_planks = 9
    for p in range(n_planks):
        x0 = -0.74 + p * (1.48 / n_planks) + 0.005
        x1 = -0.74 + (p + 1) * (1.48 / n_planks) - 0.005
        cx = 0.5 * (x0 + x1)
        # Clip forward extent to match curved elliptical nose
        frac = min(0.95, abs(cx) / 0.78)
        y_front = 1.12 * math.sqrt(max(0.02, 1.0 - frac * frac))
        y_back = -0.68
        ret = bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation((cx, 0.5 * (y_front + y_back), z_top - thick * 0.5))
            @ Matrix.Diagonal((x1 - x0, y_front - y_back, thick, 1.0)),
        )
        for v in ret['verts']:
            for f in v.link_faces:
                f.material_index = mat_wood
                for loop in f.loops:
                    co = loop.vert.co
                    loop[uv_layer].uv = (co.x * 0.9 + 0.5, co.y * 0.9 + 0.5)

    # Heavy undercarriage cross-beams + main iron-shod wooden axle shaft (x = -1.04 .. +1.04 at z = 0.745, y = 0)
    ret_axle = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=16, radius1=0.068, radius2=0.068, depth=2.14,
        matrix=Matrix.Translation((0, 0, 0.745)) @ Matrix.Rotation(math.radians(90), 4, 'Y'),
    )
    for v in ret_axle['verts']:
        for f in v.link_faces:
            f.material_index = mat_wood
            f.smooth = True

    # Two structural longitudinal chassis stringers + curved twin draft poles & horse yoke!
    for s in (-1.0, 1.0):
        # Under-chassis beam
        ret_b = bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation((s * 0.52, 0.15, 0.69)) @ Matrix.Diagonal((0.085, 1.85, 0.09, 1.0)),
        )
        for v in ret_b['verts']:
            for f in v.link_faces:
                f.material_index = mat_wood

        # Sweeping timber draft pole reaching forward to horse yoke (Three.js z=-4.43 => Blender y=+4.43)
        pts = [
            Vector((s * 0.48, 0.72, 0.74)),
            Vector((s * 0.72, 1.75, 0.92)),
            Vector((s * 0.88, 2.85, 1.12)),
            Vector((s * 0.89, 4.35, 1.28)),
        ]
        prev = None
        for k in range(18):
            t = k / 17.0
            # Cubic Bezier evaluation
            u = 1 - t
            p = (u**3)*pts[0] + 3*(u**2)*t*pts[1] + 3*u*(t**2)*pts[2] + (t**3)*pts[3]
            r = 0.048 * (1.0 - 0.25 * t)
            ring = []
            for j in range(10):
                a = j * 2.0 * math.pi / 10.0
                ring.append(bm.verts.new((p.x + math.cos(a) * r, p.y, p.z + math.sin(a) * r)))
            if prev is not None:
                for j in range(10):
                    jn = (j + 1) % 10
                    f = bm.faces.new((prev[j], prev[jn], ring[jn], ring[j]))
                    f.material_index = mat_wood
                    f.smooth = True
            prev = ring

    # Central sculpted teak & bronze chariot pole + carved wooden horse yoke bar at y = 3.85, z = 1.46
    ret_cp = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=14, radius1=0.056, radius2=0.042, depth=3.75,
        matrix=Matrix.Translation((0, 2.25, 1.10)) @ Matrix.Rotation(math.radians(-78), 4, 'X'),
    )
    for v in ret_cp['verts']:
        for f in v.link_faces:
            f.material_index = mat_wood
            f.smooth = True

    ret_yoke = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=14, radius1=0.045, radius2=0.045, depth=1.92,
        matrix=Matrix.Translation((0, 3.88, 1.56)) @ Matrix.Rotation(math.radians(90), 4, 'Y'),
    )
    for v in ret_yoke['verts']:
        for f in v.link_faces:
            f.material_index = mat_wood
            f.smooth = True

    # Iron axle brackets & leather lashings
    for s in (-1.0, 1.0):
        ret_br = bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation((s * 0.78, 0.0, 0.745)) @ Matrix.Diagonal((0.12, 0.16, 0.16, 1.0)),
        )
        for v in ret_br['verts']:
            for f in v.link_faces:
                f.material_index = mat_iron


def build_wheel(name, side, mats):
    """High-detail 16-spoke iron-rimmed wooden war chariot wheel with bronze nave hub & bosses."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    n_seg = 48
    r_inner = 0.625
    r_wood = 0.720
    r_tire = 0.748
    half_w = 0.052

    # 1. Bevelled wooden felloe rim + outer hammered iron tire band!
    def add_ring_band(r0, r1, hw, mat_idx):
        rings = []
        profile = [(r0, -hw), (r1, -hw * 0.88), (r1, hw * 0.88), (r0, hw)]
        for i in range(n_seg):
            a = i * 2.0 * math.pi / n_seg
            ca, sa = math.cos(a), math.sin(a)
            ring = [bm.verts.new((px, ca * rad, sa * rad)) for rad, px in profile]
            rings.append(ring)
        for i in range(n_seg):
            inext = (i + 1) % n_seg
            for k in range(4):
                kn = (k + 1) % 4
                f = bm.faces.new((rings[i][k], rings[inext][k], rings[inext][kn], rings[i][kn]))
                f.material_index = mat_idx
                f.smooth = True
                for loop in f.loops:
                    loop[uv_layer].uv = (i / n_seg * 4.0, k / 4.0)

    add_ring_band(r_inner, r_wood, half_w, 2)       # Wooden felloe
    add_ring_band(r_wood, r_tire, half_w * 0.96, 3) # Hammered iron outer tire!
    add_ring_band(r_inner - 0.022, r_inner + 0.005, half_w * 0.72, 1) # Inner bronze decorative band

    # 2. 16 Sculpted Tapered Wooden/Bronze Spokes + Outer Rim Rivet Bosses
    for j in range(16):
        a = j * 2.0 * math.pi / 16.0
        rot = Matrix.Rotation(a, 4, 'X')
        # Tapered turned spoke from hub to felloe
        ret = bmesh.ops.create_cone(
            bm, cap_ends=True, segments=10, radius1=0.026, radius2=0.017, depth=0.52,
            matrix=rot @ Matrix.Translation((0, 0, 0.37)),
        )
        for v in ret['verts']:
            for f in v.link_faces:
                f.material_index = 2 if (j % 2 == 0) else 1
                f.smooth = True
        # Bronze collar ring midway on each spoke
        ret_c = bmesh.ops.create_cone(
            bm, cap_ends=True, segments=10, radius1=0.028, radius2=0.028, depth=0.055,
            matrix=rot @ Matrix.Translation((0, 0, 0.22)),
        )
        for v in ret_c['verts']:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True
        # Outer bronze felloe bolt boss
        ret_b = bmesh.ops.create_uvsphere(
            bm, u_segments=8, v_segments=6, radius=0.024,
            matrix=rot @ Matrix.Translation((side * (half_w + 0.005), 0, 0.675)),
        )
        for v in ret_b['verts']:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    # 3. Sculpted Bronze Nave Hub + Flared Cap + Iron Linchpin!
    ret_h = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=24, radius1=0.145, radius2=0.125, depth=0.28,
        matrix=Matrix.Rotation(math.radians(90), 4, 'Y'),
    )
    for v in ret_h['verts']:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True
    ret_cap = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=20, radius1=0.105, radius2=0.045, depth=0.13,
        matrix=Matrix.Translation((side * 0.17, 0, 0)) @ Matrix.Rotation(math.radians(side * 90), 4, 'Y'),
    )
    for v in ret_cap['verts']:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True
    # Iron linchpin piercing axle end
    ret_pin = bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((side * 0.20, 0, 0)) @ Matrix.Diagonal((0.024, 0.024, 0.16, 1.0)),
    )
    for v in ret_pin['verts']:
        for f in v.link_faces:
            f.material_index = 3

    mesh = bpy.data.meshes.new(name + 'Mesh')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    for m in mats:
        obj.data.materials.append(m)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector((side * 0.907, 0.0, 0.745))
    return obj


def build_chariot(out_path: Path, enemy: bool = False):
    clear_scene()
    # Grounded weathered AAA materials (NO cartoon yellow gold!)
    bronze_tint = (0.72, 0.62, 0.52, 1.0) if not enemy else (0.58, 0.44, 0.36, 1.0)
    trim_rgba = (0.44, 0.32, 0.17, 1.0) if not enemy else (0.34, 0.22, 0.13, 1.0)
    wood_tint = (0.68, 0.56, 0.46, 1.0) if not enemy else (0.46, 0.34, 0.28, 1.0)

    m_bronze_relief = make_pbr_mat('Chariot_BronzeRelief', 'bronze', base_rgba=bronze_tint, metallic=0.85, roughness=0.42, normal_str=1.55)
    m_bronze_trim = make_pbr_mat('Chariot_TarnishedBronze', None, base_rgba=trim_rgba, metallic=0.86, roughness=0.38)
    m_wood = make_pbr_mat('Chariot_AgedTeak', 'wood', base_rgba=wood_tint, metallic=0.0, roughness=0.82, normal_str=1.25)
    m_iron = make_pbr_mat('Chariot_WroughtIron', None, base_rgba=(0.14, 0.13, 0.13, 1.0), metallic=0.88, roughness=0.46)
    mats = [m_bronze_relief, m_bronze_trim, m_wood, m_iron]

    root = bpy.data.objects.new('ChariotRoot', None)
    bpy.context.collection.objects.link(root)

    # Hull
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    add_curved_parapet(bm, uv_layer, mat_bronze=0, mat_trim=1)
    add_plank_deck(bm, uv_layer, mat_wood=2, mat_iron=3)
    hull_mesh = bpy.data.meshes.new('ChariotHullMesh')
    bm.to_mesh(hull_mesh)
    bm.free()
    hull = bpy.data.objects.new('Hull', hull_mesh)
    for m in mats:
        hull.data.materials.append(m)
    bpy.context.collection.objects.link(hull)
    hull.parent = root

    w_l = build_wheel('Wheel_L', -1.0, mats)
    w_r = build_wheel('Wheel_R', +1.0, mats)
    w_l.parent = root
    w_r.parent = root

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        export_normals=True,
        export_texcoords=True,
        export_materials='EXPORT',
        export_yup=True,
    )
    print(f'[Chariot Blender] Exported {out_path} ({len(hull_mesh.polygons)} hull polys + 2x {len(w_l.data.polygons)} wheel polys)')


if __name__ == '__main__':
    build_chariot(OUT_DIR / 'chariot_pandava.glb', enemy=False)
    build_chariot(OUT_DIR / 'chariot_kaurava.glb', enemy=True)
