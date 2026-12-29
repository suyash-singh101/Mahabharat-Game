"""Pack the boss-only attack windows from the local Kratos bank, at source precision.

Run in gow-pipeline-dusk after native-rig/build.py. The shared GLB owns the
skeleton, materials, grip and common animations. This adds only missing keys.
"""
import base64
import json
from pathlib import Path
import sys
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here / 'native-rig'))
from extract import read, R
from grip import Grip

src = here.parent / 'output/Rotation-Lab-v2'
rig, _ = read(src / 'Kratos.glb')
model, _ = read(here / 'assets/Abhimanyu-Grip.glb')
motions = np.load(src / 'banks/Kratos.npz')
info = {c['id']: c for c in json.loads((src / 'banks/Kratos.json').read_text())['clips']}
nodes = rig['nodes'][:1458]
parents = {j:i for i, n in enumerate(nodes) for j in n.get('children', [])}
bind = {}
def world(i):
    n = nodes[i]
    if n['name'] not in bind:
        if 'matrix' in n:
            m = np.array(n['matrix']).reshape(4,4).T
        else:
            m = np.eye(4)
            m[:3, :3] = R.from_quat(n.get('rotation', [0,0,0,1])).as_matrix() * n.get('scale', [1,1,1])
            m[:3, 3] = n.get('translation', [0,0,0])
        bind[n['name']] = world(parents[i]) @ m if i in parents else m
    return bind[n['name']]

for i, n in enumerate(nodes):
    assert model['nodes'][i]['name'] == n['name']
    world(i)
hands = Grip(rig, bind, motions)
zero = next(i for i,n in enumerate(nodes) if n['name']=='ZeroJoint')
embedded = {a['name'] for a in model['animations']}
# Inclusive source frames. Keep a small margin for subframe contact fitting.
windows = {
    '0662':(3,24), '0041':(16,42), '0047':(12,36), '0040':(32,60),
    '0904':(16,40), '0017':(12,46), '0723':(5,34), '0899':(10,34),
    '0687':(0,35), '0200':(0,129), '0763':(0,19), '0760':(0,19),
}
def encode(values):
    return base64.b64encode(np.asarray(values,dtype='<f4').tobytes()).decode()

bank = {}
for tag in [*windows, '0018','0035','0051','0053','0054','0135','0136','0758','0761','1198','1199','1200','1202']:
    c = info[tag]
    assert c['bodyRotations'] == 22 and c['pelvis'] and c['fps'] == 30
    name = c['name'].split('#')[-1]
    trs = dict(zip(motions[tag+'_trans_joints'], motions[tag+'_trans'].transpose(1,0,2)))
    # The model is rotated by pi around Y. Keep the original horizontal
    # samples available for deterministic, renderer-free combat simulation.
    row = bank[tag] = dict(name=name, root=encode(-trs[zero][:,[0,2]]))
    if name in embedded:
        continue
    start, end = windows[tag]
    assert end < c['frames']
    row.update(start=start, end=end)
    # Include the same changing curls as the shared hero. All non-grip
    # channels remain byte-for-byte float32 copies of the source windows.
    for key, tracks in [('q',hands.rotations(tag)), ('p',trs)]:
        ids = []
        values = []
        for i,v in tracks.items():
            assert i < len(nodes)
            ids.append(int(i))
            values.append(v[start:end+1])
        row[key] = dict(ids=ids, samples=encode(values))

out = here / 'motion/boss-native.json'
out.write_text(json.dumps(bank, separators=(',',':'))+'\n')
print(f'{len(windows)} boss animation windows, {len(bank)} paths, {out.stat().st_size:,} bytes')
