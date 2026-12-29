"""Fit the dedicated head to the collar, and sculpt the small facial forms."""

from pathlib import Path
import numpy as np
import trimesh

root = Path(__file__).resolve().parents[2]
src = root / "art/vijaya"
out = root / "vijaya/assets"


def part(name):
    return trimesh.load(src / f"{name}-clean.glb", force="mesh")


def write(mesh, name):
    mesh.remove_unreferenced_vertices()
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
        a = abs(x - 5)
        d = 686 - y
        mask = (z > 155) & (
            ((abs(a - 77) < 60) & (abs(d - 386) < 34))
            | ((a < 78) & (abs(d - 532) < 34))
            | ((a < 60) & (abs(d - 474) < 25))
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


body = part("suit")
v = body.vertices.copy()
x, y, z = v.T
d = 1015 - y
# Tuck the old jaw inside the neck while preserving the scarf silhouette.
mask = d > (152 + 16 * ramp((z - 27) / 18))
body.update_faces(mask[body.faces].all(axis=1))
blend = ramp((186 - d) / 19)
r = np.hypot(z + 2, x)
collar = 33.0 - 0.15 * (y - 840) - 11 * ramp((y - 844) / 13)
new_r = collar + 0.36 * np.maximum(r - 35.0, 0.0) * (1.0 - ramp((y - 840) / 8))
ratio = 1 + (new_r / np.maximum(r, 1) - 1) * blend
v[:, 0] = x * ratio
v[:, 2] = (z + 2) * ratio - 2
body.vertices = v
write(body, "suit")

head = refine(part("head"))
v = head.vertices.copy()
x, y, z = v.T
d = 686 - y
ax = abs(x - 5.0)
u = (ax - 76.0) / 34.0
w = (d - 385.0) + u * 2.4
corners = ramp((1.12 - abs(u)) / 0.32)
upper = -11.0 * (1.0 - u * u)
lower = 8.0 * (1.0 - u * u)
# Shape the orbital opening, upper lid fold, tear line and lower lid.
bulge = 6.1 * bell(u * 0.93) * bell(w / 17.0)
lids = 2.9 * bell((w - upper + 2) / 3.0) - 2.25 * bell((w - upper + 7) / 2.5)
lids += 2.2 * bell((w - lower - 1.0) / 3.1) - 0.98 * bell((w - lower - 7.0) / 4.0)
eyes = (bulge + corners * lids) * ramp((z - 143) / 34.0)
# Lip seam, philtrum, Cupid's bow, lower lip roll and nasal wings.
lipx = (x - 9) / 57.0
line = d - 534.0 + 0.9 * lipx * lipx + 1.32 * bell(lipx * 4)
lip = -4.4 * bell(line / 2.45) + 3.7 * bell((line + 7.6 - 2.3 * bell(6 * lipx)) / 6.5)
lip += 5.0 * bell((line - 9.0) / 7.3) * bell(lipx / 0.83) - 2.12 * bell(
    (line - 22.0) / 5.7
) * bell(lipx / 0.81)
lip *= ramp((1.12 - abs(lipx)) / 0.43)
lip -= 2.0 * bell((x - 8.0) / 6.0) * bell((d - 509.0) / 12.0)
nose = -5.9 * bell((ax - 25.0) / 9.0) * bell((d - 475.0 + (ax - 25.0) * 0.11) / 4.4)
nose += 2.6 * bell((ax - 32.0) / 11.0) * bell((d - 466.0) / 8.0)
v[:, 2] += eyes + (lip + nose) * ramp((z - 180.0) / 21.0)
# Extend the lower edge just inside the shoulders.
neck = ramp((d - 633.0) / 23.0)
v[:, 1] -= ramp((d - 652.0) / 25.0) * 15.0
height = v[:, 1] * 0.224 + 837.0
rx, rz = x * 0.224 - 1, z * 0.224 + 8
rad = np.hypot(rx, rz)
collar = 33.0 - 0.15 * (height - 840) - 6.0 * ramp((841 - height) / 7)
ratio = 1.0 + (collar / np.maximum(rad, 1) - 1) * neck * ramp((rad - 19.0) / 8)
v[:, 0] = (rx * ratio + 1) / 0.224
v[:, 2] = (rz * ratio - 8) / 0.224
head.vertices = v
write(head, "head")
