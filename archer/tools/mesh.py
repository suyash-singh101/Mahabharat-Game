"""Reduce dense marching cubes output. Coordinates use the scale of each reference sheet."""

import numpy as np, trimesh, sys, pymeshlab as ml
from pathlib import Path

root = Path(__file__).resolve().parents[2]
for kind in sys.argv[1:]:
    ishead = kind == "head"
    src = trimesh.load(root / f"art/abhimanyu-casting/{kind}-scan.glb", force="mesh")
    print(kind, src.bounds, src.faces.shape)
    ms = ml.MeshSet()
    ms.add_mesh(
        ml.Mesh(
            vertex_matrix=np.array(src.vertices),
            face_matrix=np.array(src.faces, dtype=np.int32),
        )
    )
    ms.meshing_remove_connected_component_by_face_number(mincomponentsize=350)
    ms.apply_coord_taubin_smoothing(lambda_=0.48, mu=-0.5, stepsmoothnum=4)
    ms.meshing_decimation_quadric_edge_collapse(
        targetfacenum=(155000 if ishead else 191000),
        preservenormal=True,
        qualitythr=0.54,
        planarquadric=True,
        autoclean=True,
    )
    ms.apply_coord_laplacian_smoothing(stepsmoothnum=2)
    m = ms.current_mesh()
    mesh = trimesh.Trimesh(m.vertex_matrix(), m.face_matrix(), process=True)
    xyz = mesh.vertices.copy()
    if not ishead:
        if np.ptp(xyz[:, 0]) < np.ptp(xyz[:, 2]):
            xyz = xyz[:, [2, 1, 0]] * [-1, 1, 1]
        ft = xyz[xyz[:, 1] < xyz[:, 1].min() + np.ptp(xyz[:, 1]) * 0.055, 2]
        if ft.mean() < xyz[:, 2].mean():
            xyz *= (-1, 1, -1)
    xyz -= np.array(
        [
            (xyz[:, 0].min() + xyz[:, 0].max()) * 0.5,
            xyz[:, 1].min(),
            (xyz[:, 2].min() + xyz[:, 2].max()) * 0.5,
        ]
    )
    xyz *= (673.0 if ishead else 1007.0) / xyz[:, 1].max()
    mesh.vertices = xyz
    if mesh.volume < 0:
        mesh.invert()
    print("oriented", mesh.bounds, mesh.is_watertight)
    mesh.export(
        str(root / f"art/abhimanyu-casting/{kind}-clean.glb"), include_normals=True
    )
