"""Fit the dedicated head to the collar, and sculpt the small facial forms."""

from pathlib import Path
import numpy as np
import trimesh
from scipy.sparse.csgraph import connected_components

root = Path(__file__).resolve().parents[2]
src = root / "art/abhimanyu-casting"
out = root / "archer/assets"


def part(name):
    return trimesh.load(src / f"{name}-clean.glb", force="mesh")


def write(mesh, name):
    mesh.remove_unreferenced_vertices()
    # Remove small disconnected scan fragments along the hair silhouette.
    _, components = connected_components(mesh.edges_sparse, directed=False)
    main = np.argmax(np.bincount(components))
    mesh.update_faces(components[mesh.faces[:, 0]] == main)
    mesh.remove_unreferenced_vertices()
    assert np.isfinite(mesh.vertices).all() and np.isfinite(mesh.vertex_normals).all()
    mesh.export(str(out / f"{name}.glb"), include_normals=True)
    print(name, len(mesh.faces))


def ramp(x):
    a = np.clip(x, 0.0, 1.0)
    return a * a * (3.0 - 2.0 * a)


def bell(x):
    return np.exp(-x * x)


def refine(mesh):
    # Split shared edges on both triangles. Avoid seams at the boundary of
    # the detail zones or introducing extra vertices in the hair mass.
    v = np.array(mesh.vertices)
    f = np.array(mesh.faces)
    for _ in range(7):
        x, y, z = v[f].mean(axis=1).T
        a = abs(x - 10)
        d = 690 - y
        mask = (z > 155) & (
            ((abs(a - 64) < 60) & (abs(d - 361) < 34))
            | ((a < 78) & (abs(d - 489) < 34))
            | ((a < 60) & (abs(d - 432) < 25))
        )
        edge = f[mask][:, [[0, 1], [1, 2], [2, 0]]]
        lengths = np.linalg.norm(v[edge[:, :, 1]] - v[edge[:, :, 0]], axis=-1)
        chosen = edge[np.arange(len(edge)), lengths.argmax(axis=1)][
            lengths.max(axis=1) > 2.5
        ]
        if len(chosen) == 0:
            break
        split = np.unique(np.sort(chosen, axis=1), axis=0)
        keys = np.array([i * 1000000 + j for i, j in split])
        first = len(v)
        v = np.vstack([v, v[split].mean(axis=1)])
        for _ in range(3):
            a, b, c = f.T
            code = np.minimum(a, b) * 1000000 + np.maximum(a, b)
            ix = np.searchsorted(keys, code).clip(max=len(keys) - 1)
            match = keys[ix] == code
            mid = first + ix[match]
            f = np.vstack(
                [
                    f[~match][:, [1, 2, 0]],
                    np.stack([mid, b[match], c[match]], axis=1),
                    np.stack([c[match], a[match], mid], axis=1),
                ]
            )
    return trimesh.Trimesh(v, f, process=False)


# Fit eyelid margins to iris and tear duct. Coordinates in the front scan
# are measured from the top down, while the mesh has a Y-up axis.
head = refine(part("head"))
head.remove_unreferenced_vertices()
v = head.vertices.copy()
x, y, z = v.T
d = 690 - y
ax = abs(x - 10)
u = (ax - 64.0) / 32.0
w = d - 361.0 + u * 2.3
ends = ramp((1.12 - abs(u)) / 0.33)
lid = -9.3 * (1.0 - u * u)
lower = 8.2 * (1.0 - u * u)
sphere = 6.15 * bell(u * 0.98) * bell(w / 15.0)
ridge = 2.15 * bell((w - lid + 2) / 3.2) - 1.78 * bell((w - lid + 7) / 2.55)
ridge += 2.06 * bell((w - lower - 0.6) / 2.8) - 0.97 * bell((w - lower - 5) / 3.1)
eyes = (sphere + ridge * ends) * ramp((z - 141.0) / 32.0)
# Nose, separation and volume of the lips
u = (x - 12) / 48.0
seam = d - 489.0 - 1.68 * u * u
mouth = -5.8 * bell(seam / 3.5) + 3.8 * bell((seam + 9.0 - 2.0 * bell(6.0 * u)) / 6.0)
mouth += 4.3 * bell((seam - 10) / 6.4) * bell(u / 0.9) - 1.6 * bell(
    (seam - 22) / 5.5
) * bell(u / 0.8)
mouth *= ramp((1.13 - abs(u)) / 0.39)
mouth -= 1.95 * bell((x - 12) / 5.5) * bell((d - 460.0) / 11.0)
nose = -5.0 * bell((ax - 21) / 7.8) * bell((d - 433.0 + (ax - 21) * 0.095) / 4.0)
nose += 1.9 * bell((ax - 29) / 9.0) * bell((d - 425.0) / 7.0)
v[:, 2] += eyes + (mouth + nose) * ramp((z - 185.0) / 20.0)
# Blend the captured stud impressions into a smooth earlobe. Jewelry
# has its own geometry so it can catch reflections from either direction.
ear = (
    ramp((ax - 107.0) / 20.0)
    * ramp((d - 400.0) / 28.0)
    * ramp((496.0 - d) / 22.0)
    * ramp((z + 35.0) / 23.0)
    * ramp((86.0 - z) / 18.0)
)
adj = trimesh.smoothing.laplacian_calculation(head)
for _ in range(19):
    v += 0.79 * ear[:, None] * (adj.dot(v) - v)
# The two cuts meet inside the collar.
cx, cz = x - 10, z + 10
edge = ramp((d - 623.0) / 46.0)
rad = np.hypot(cx, cz)
rr = 1 + (
    (115.0 - 27.0 * ramp((d - 664.0) / 21.0)) / np.maximum(rad, 1.0) - 1
) * edge * ramp((rad - 63.0) / 25.0)
v[:, 0] = cx * rr + 10
v[:, 2] = cz * rr - 10
v[:, 1] -= ramp((d - 664.0) / 22.0) * 10.0
head.vertices = v
write(head, "head")

body = part("suit")
v = body.vertices.copy()
x, y, z = v.T
d = 1015 - y
mask = d > 178.0 + 3 * ramp((z - 20) / 24.0)
body.update_faces(mask[body.faces].all(axis=1))
r = np.hypot(z, x)
# Smoothly widen the throat to the chest, keeping the shoulder slope intact.
blend = ramp((218.0 - d) / 10.0)
core = 31.8 - 0.095 * (y - 823.0) - 5.4 * ramp((y - 823) / 10)
target = core + ramp((d - 190.0) / 10.0) * np.maximum(0.0, r - core)
ratio = 1.0 + (target / np.maximum(1.0, r) - 1.0) * blend * ramp((r - 12.0) / 9.0)
v[:, 0] *= ratio
v[:, 2] *= ratio
# Set the underlying sleeve just inside the fitted bronze pieces.
fit = ramp((abs(x) - 60.0) / 21.0) * ramp((y - 727.0) / 42.0)
v[:, 2] -= (z + 15.0) * 0.113 * fit
v[:, 1] -= 1.57 * fit
body.vertices = v
write(body, "suit")
