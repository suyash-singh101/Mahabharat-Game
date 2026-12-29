"""Verify the packed Vanguard model against the supplied skeleton and motion bank."""
from pathlib import Path
import json
import numpy as np
from scipy.spatial.transform import Rotation
from extract import read

root = Path(__file__).resolve().parents[1]
source = root.parent / 'output/Rotation-Lab-v2'
old, original = read(source / 'Einherjar.glb')
game, packed = read(root / 'assets/Enemies/Vanguard-Einherjar.glb')
rig, ref = game['skins'][0], old['skins'][0]
joints = rig['joints']
assert joints == ref['joints'] == list(range(1200))
assert np.array_equal(packed(rig['inverseBindMatrices']), original(ref['inverseBindMatrices']))

def local(node):
    if 'matrix' in node:
        return np.asarray(node['matrix']).reshape(4, 4).T
    m = np.eye(4)
    m[:3, :3] = Rotation.from_quat(node.get('rotation', [0, 0, 0, 1])).as_matrix() * node.get('scale', [1]*3)
    m[:3, 3] = node.get('translation', [0]*3)
    return m

max_error = 0.
for i in joints:
    a, b = old['nodes'][i], game['nodes'][i]
    assert a['name'] == b['name']
    assert [k for k in a.get('children', []) if k < len(joints)] == b.get('children', [])
    max_error = max(max_error, float(np.max(np.abs(local(a)-local(b)))))
assert max_error < 1e-5, max_error
report = dict(joints=len(joints), inverseBindsIdentical=True, maxLocalMatrixError=max_error,
              parts=[], clips=[], tracks=0, samples=0)
for mesh, (index, part) in zip(game['meshes'], [(18, 0), (18, 1), (19, 0), (21, 0)], strict=True):
    a, b = old['meshes'][index]['primitives'][part], mesh['primitives'][0]
    assert np.array_equal(original(a['indices']), packed(b['indices']))
    for key in ['WEIGHTS_0', 'JOINTS_0', 'TEXCOORD_0', 'POSITION']:
        src = original(a['attributes'][key])
        data = packed(b['attributes'][key])
        if key == 'POSITION' and index == 19:
            src = src.copy()
            src[:, 0] *= .77
            src[:, 2] *= .61
            src[:, 1] = 1.44 + (src[:, 1]-1.44)*.85
        assert np.array_equal(data, src), (index, key)
    report['parts'].append(dict(name=mesh['name'], vertices=len(data), triangles=len(packed(b['indices']))//3,
                                weightsIdentical=True, fittedUndercoat=index == 19))
assert len(game['animations']) == len(set(a['extras']['id'] for a in game['animations'])) == 22
with np.load(source / 'banks/Einherjar.npz') as bank:
    for a in game['animations']:
        meta = a['extras']
        key = meta['id']
        expected = {}
        for path, suffix in [('rotation', '_rot'), ('translation', '_trans')]:
            k = key+suffix
            if k not in bank:
                continue
            samples = bank[k]
            for col, joint in enumerate(bank[k+'_joints']):
                expected[(path, int(joint))] = samples[:, col]
        for ch in a['channels']:
            t = ch['target']
            sampler = a['samplers'][ch['sampler']]
            track = expected.pop((t['path'], t['node']))
            times = (np.arange(len(track))/meta['fps']).astype(np.float32)
            assert np.array_equal(packed(sampler['input']).ravel(), times)
            assert np.array_equal(packed(sampler['output']), track)
            report['samples'] += len(track)
        assert not expected
        report['tracks'] += len(a['channels'])
        report['clips'].append(dict(id=key, name=a['name'], frames=meta['frames'], channels=len(a['channels'])))
out = root / 'captures/Vanguard/formation.json'
out.write_text(json.dumps(report, indent=2)+'\n')
print('Verified', len(joints), 'joints,', report['tracks'], 'tracks,', report['samples'], 'samples, bind error', max_error)
