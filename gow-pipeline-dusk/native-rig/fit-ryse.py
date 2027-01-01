"""Fit selected local combat performances to the existing characters.

Run with NumPy and SciPy. RYSE_RIGS points to 03_Playable_Animated_Rigs if
the supplied library has moved. Only the joints used by performanceBank
and the keys needed at gameplay speed are written to the web bundle.
"""
import array
import base64
import json
import mmap
import os
from pathlib import Path
import re
import struct

import numpy as np
from numpy.linalg import norm
from scipy.spatial.transform import Rotation as R, Slerp

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'output' / 'Rotation-Lab-v2'
LIBRARY = Path(os.environ.get('RYSE_RIGS', HERE.parents[2] / 'Ryse_Extracted_Assets'
                              / '00_Animations' / '03_Playable_Animated_Rigs'))

# Inclusive frame windows in the supplied GLB, with names to detect a
# reordered export. The numbers are zero-based animation indices.
SWORD = {
    48:   (8, 25, 'barb_1hnd_cmb_atk1_qk_lft_up_from_chrg_rf_300_05'),
    364:  (36, 60, 'barb_shld_atk_strg_from_rf_150_lf_01'),
    526:  (9, 37, 'barbarians/barb_1hnd_atk_qk_lft_up_lf_to_rf_200_01'),
    1178: (0, 43, 'barbarians/barb_shld_atk_qk_lft_up_lf_to_rf_150_01'),
    1213: (8, 30, 'barbarians/barb_shld_cmb_atk1_from_antic_250_01'),
    1969: (7, 45, 'barbarians/romn_atk_0_fwd_stat_01'),
    5356: (6, 31, 'mrus_com_atk_throw_pilm_j_to_jx_0_fwd_01'),
    5379: (0, 44, 'mrus_com_b_to_b_swd_atk_swgl_fwd_01'),
    5391: (0, 45, 'mrus_com_b_to_i_swd_atk_0_fwd_220_01'),
    5416: (5, 19, 'mrus_com_block_stat_01'),
    5529: (1, 29, 'mrus_com_dfc_recoil_heavy_01'),
    5766: (0, 46, 'mrus_com_foc_chn_1_atk_1_to_2'),
    5767: (0, 56, 'mrus_com_foc_chn_1_atk_2_to_3'),
    5770: (0, 24, 'mrus_com_foc_chn_1_atk_5_to_6'),
    5775: (0, 65, 'mrus_com_foc_chn_1_atk_i_to_1'),
    5857: (0, 25, 'mrus_com_hit_front_short_01'),
    5922: (0, 50, 'mrus_com_i_to_b_swd_atk_swgl_fwd_02'),
    5990: (18, 44, 'mrus_com_i_to_gx_swd_atk_72_lft_stat_01'),
    6094: (0, 202, 'mrus_com_idle_lf_01'),
    6265: (0, 40, 'mrus_com_shf_to_atk_swd_fwd_0_150_lf_01'),
    6279: (4, 31, 'mrus_com_shf_to_psh_shld_050_lf_01'),
}

# The guard is shorter, carries a larger dhal and uses the other palm rig.
# Keep the whole approach on the three advancing cuts for foot placement.
GUARD = {
    1178: (0, 26, SWORD[1178][2]),
    1181: (0, 22, 'barbarians/barb_shld_atk_strg_from_rf_150_lf_02'),
    1213: (0, 25, SWORD[1213][2]),
    1332: (0, 29, 'barbarians/barb_shld_dfc_gen_rf_to_lf_01'),
    5529: (6, 27, SWORD[5529][2]),
    5770: (0, 28, SWORD[5770][2]),
    5857: SWORD[5857],
    6094: SWORD[6094],
}


class Library:
    """Read one animation at a time from the 1 GB character library.

    This GLB has flat float accessors, no interleaving, and orders its
    JSON by section. Index object offsets on disk to avoid constructing
    millions of Python dictionaries for the other 8,000 animations.
    """
    def __init__(self, path):
        with path.open('rb') as f:
            b = self.buffer = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        tag, version, size, length, kind = struct.unpack_from('<4sIII4s', b)
        assert tag == b'glTF' and version == 2 and size == len(b) and kind == b'JSON'
        end = 20 + length
        self.binary = end + 8
        anim = b.find(b'"animations":')
        mat = b.find(b'"materials":', anim)
        ac = b.find(b'"accessors":', mat)
        bv = b.find(b'"bufferViews":', ac)
        last = b.find(b'"buffers":', bv)
        assert 0 < anim < mat < ac < bv < last < end
        self.nodes = json.loads(b[20:anim] + b[mat:ac] + b[last:end])['nodes']
        headers = re.compile(rb'\{"name":"([^"]*)","channels":')
        self.shots = [x.start() for x in headers.finditer(b, anim, mat)] + [mat - 1]

        def offsets(lo, hi):
            return array.array('I', (x.start() for x in re.compile(rb'\{').finditer(b, lo, hi)))

        self.accessors = offsets(ac, bv)
        self.views = offsets(bv, last)

    def read(self, offset):
        b = self.buffer
        return json.loads(b[offset:b.find(b'}', offset) + 1])

    def floats(self, index):
        item = self.read(self.accessors[index])
        view = self.read(self.views[item['bufferView']])
        width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[item['type']]
        count = item['count'] * width
        start = self.binary + view.get('byteOffset', 0) + item.get('byteOffset', 0)
        assert item['componentType'] == 5126 and 'byteStride' not in view
        assert start + count * 4 <= len(self.buffer)
        return np.frombuffer(self.buffer, '<f4', count, start).reshape(-1, width)

    def take(self, index, first, end, name):
        seq = json.loads(self.buffer[self.shots[index]:self.shots[index + 1] - 1])
        assert seq['name'] == name, (name, seq['name'])
        tracks = {}
        for channel in seq['channels']:
            joint = channel['target']
            sampler = seq['samplers'][channel['sampler']]
            assert sampler.get('interpolation', 'LINEAR') == 'LINEAR'
            t = self.floats(sampler['input']).reshape(-1)
            data = self.floats(sampler['output'])
            tracks[joint['node'], joint['path']] = (t, data)
        assert end <= round(30 * max(t[-1] for t, _ in tracks.values()))
        return Rig(self.nodes, tracks, np.arange(first, end + 1) / 30.)


class Rig:
    def __init__(self, nodes, tracks=None, time=None):
        self.nodes = nodes
        self.ids = {n['name']: i for i, n in enumerate(nodes)}
        self.parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
        self.time = time
        self.tracks = tracks or {}
        self.cache = {}

    def sample(self, index, channel, default):
        if (index, channel) not in self.tracks:
            return np.array(self.nodes[index].get(channel, default))
        t, data = self.tracks[index, channel]
        if len(t) < 2:
            return data[0]
        if channel == 'rotation':
            return Slerp(t, R.from_quat(data))(self.time.clip(t[0], t[-1])).as_quat()
        return np.stack([np.interp(self.time, t, row) for row in data.T], axis=-1)

    def state(self, index):
        if isinstance(index, str):
            index = self.ids[index]
        if index not in self.cache:
            node = self.nodes[index]
            if 'matrix' in node:
                mat = np.array(node['matrix']).reshape(4, 4).T
                p, q = mat[:3, 3], R.from_matrix(mat[:3, :3])
            else:
                p = self.sample(index, 'translation', [0, 0, 0])
                q = R.from_quat(self.sample(index, 'rotation', [0, 0, 0, 1]))
            if index in self.parent:
                origin, basis = self.state(self.parent[index])
                p, q = origin + basis.apply(p), basis * q
            self.cache[index] = p, q
        return self.cache[index]

    def pos(self, key):
        return self.state(key)[0]

    def rot(self, key):
        return self.state(key)[1]


def rig(path):
    with path.open('rb') as f:
        length = struct.unpack_from('<4sIII4s', f.read(20))[3]
        return Rig(json.loads(f.read(length))['nodes'])


JOINTS = dict(joPelvis1='Pelvis', JOBack1='Spine01', JOBack2='Spine02',
              JOBack3='Spine03', JONeck1='Neck', JoHead1='Head')
for side in ['Right', 'Left']:
    for dest, src in zip(['UpperArm', 'LowerArm', 'Wrist', 'Clavicle', 'UpperLeg', 'LowerLeg', 'Ankle'],
                         ['UpperArm', 'Forearm', 'Hand', 'Clavicle', 'Thigh', 'Calf', 'Foot']):
        JOINTS['JO' + side + dest + '1'] = side[0] + '_' + src


def unit(vector):
    return vector / norm(vector)


def basis(primary, side):
    z = unit(primary)
    x = unit(np.cross(side, z))
    return R.from_matrix(np.stack([x, np.cross(z, x), z], axis=-1))


def rig_basis(src, dst):
    # Swing each long bone onto the new rest direction. Keep axial twist.
    pose = {}
    for bone, name in JOINTS.items():
        correction = R.identity()
        for parent, child in [('Clavicle', 'UpperArm'), ('UpperArm', 'LowerArm'),
                              ('LowerArm', 'Wrist'), ('UpperLeg', 'LowerLeg'), ('LowerLeg', 'Ankle')]:
            if parent in bone:
                tip = bone.replace(parent, child)
                a = unit(dst.pos(tip) - dst.pos(bone))
                b = unit(src.pos(JOINTS[tip]) - src.pos(name))
                correction = R.from_quat(np.r_[np.cross(a, b), 1 + a @ b])
        pose[bone] = src.rot(name).inv() * correction * dst.rot(bone)
    return pose


def fit(library, src, dst, index, first, end, name, guard=False):
    shot = library.take(index, first, end, name)
    bases = rig_basis(src, dst)
    world = {dst.ids[bone]: shot.rot(key) * bases[bone] for bone, key in JOINTS.items()}
    if guard:
        # The guard's two different shield straps use the same reference
        # mount here. The hand adapter applies their difference at draw time.
        right = basis([0, 1, 0], [-.026, 0, -.080]) * basis([-.23456, .12626, -1], [.052391, .103623, 0]).inv()
        left = basis([-.68497126, .72243792, .09432828], [.22, 0, 1]) * basis([.23456, .12626, -1], [-.052391, .103623, 0]).inv()
        world[dst.ids['JORightWrist1']] = shot.rot('R_Weapon') * right
        world[dst.ids['JOLeftWrist1']] = shot.rot('L_shield_ATTACH') * basis([-1, 0, 0], [0, 0, 1]) * left
    else:
        # Match the grip line and the palm, including the roll of the
        # weapon sockets. These are the fitted mounts in Abhimanyu-Grip.
        palm = basis([.042, .211, -.976], [.030, .101, .007])
        blade = basis([0, 1, 0], [-.026, 0, -.080])
        dhal = R.from_quat([.65148417, .1735571, .36613704, -.64139689])
        world[dst.ids['JORightWrist1']] = shot.rot('R_Weapon') * (blade * palm.inv())
        world[dst.ids['JOLeftWrist1']] = shot.rot('L_shield_ATTACH') * (basis([-1, 0, 0], [0, 0, 1]) * dhal.inv())

    def orientation(i):
        if i in world:
            return world[i]
        if i not in dst.parent:
            return dst.rot(i)
        p = dst.parent[i]
        return orientation(p) * dst.rot(p).inv() * dst.rot(i)

    curves = []
    for joint in JOINTS:
        i = dst.ids[joint]
        local = orientation(dst.parent[i]).inv() * world[i]
        q = local.as_quat().copy()
        if q.ndim == 1:
            q = np.repeat(q[None], len(shot.time), axis=0)
        for k in range(1, len(q)):
            if q[k - 1] @ q[k] < 0:
                q[k] *= -1
        curves.append(q)
    # Controller already consumes horizontal travel. Keep every pelvis key.
    hip = (shot.pos('Pelvis') - shot.pos('root')) * [-1, 1, -1]
    hip *= dst.pos('joPelvis1')[1] / src.pos('Pelvis')[1]
    if guard:
        hip *= .855
    assert np.isfinite(curves).all() and np.isfinite(hip).all()
    keys = np.rint(np.array(curves) * 32767).astype('<i2')
    output = dict(first=first, end=end, keys=list(JOINTS),
                  pelvis=hip.round(5).reshape(-1).tolist(),
                  q=base64.b64encode(keys.tobytes()).decode())
    if guard and index in (1178, 1181, 1213):
        output['advance'] = (-shot.pos('root')[:, 2]).round(5).tolist()
    return output


def build():
    library = Library(LIBRARY / 'mrus_base/glb/mrus_base.glb')
    src = Rig(library.nodes)
    hero = rig(LAB / 'Kratos.glb')
    guard = rig(LAB / 'Einherjar.glb')
    lines = ['// Fitted from the supplied local Ryse library by fit-ryse.py.']
    for label, moves, dst, soldier in [('ryseHero', SWORD, hero, False), ('ryseGuard', GUARD, guard, True)]:
        lines.append('export const ' + label + '={')
        for index, params in moves.items():
            data = fit(library, src, dst, index, *params, guard=soldier)
            lines.append(f'  {index}:' + json.dumps(data, separators=(',', ':')) + ',')
        lines.append('}')
    path = HERE / 'ryse-motion.mjs'
    path.write_text('\n'.join(lines) + '\n')
    print(path, path.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
