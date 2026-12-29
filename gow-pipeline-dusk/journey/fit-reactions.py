"""Trim three complete local reactions onto the guard hierarchy for close combat.
The shoulders and hips stay on the native joints. Body facing, root movement,
the two contacts and the final fall are driven by the game.
"""
from pathlib import Path
import sys
import json
import base64
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / 'native-rig'))
from extract import read

source = here.parents[1] / 'output' / 'Rotation-Lab-v2'
nodes = read(source / 'Einherjar.glb')[0]['nodes']
ids = {n.get('name'): i for i,n in enumerate(nodes)}
bank = np.load(source / 'banks' / 'Einherjar.npz')

keys = ['joPelvis1','JOBack1','JOBack2','JOBack3','JONeck1','JoHead1']
keys += ['JO'+side+bone+'1' for side in ('Right','Left') for bone in
         ('UpperLeg','LowerLeg','Ankle','Clavicle','UpperArm','LowerArm','Wrist')]

def sample(number, end):
    prefix = f'{number:04d}'
    rotations = bank[prefix+'_rot'][:end+1]
    columns = bank[prefix+'_rot_joints'].tolist()
    pose = np.array([rotations[:,columns.index(ids[name])] for name in keys])
    for n in range(1,pose.shape[1]):
        pose[:,n][np.sum(pose[:,n]*pose[:,n-1],axis=1)<0]*=-1
    # Smooth abrupt reversals from the original impacts before fitting
    # our own. Work on hemisphere-correct quaternion samples, not angles.
    def filtered(a):
        padded = np.pad(a, ((0,0),(2,2),(0,0)), mode='edge')
        return sum(w*padded[:,i:i+a.shape[1]] for i,w in enumerate((1,4,6,4,1)))/16
    pose = filtered(pose)
    pose /= np.linalg.norm(pose, axis=-1, keepdims=True)
    integers = np.rint(np.clip(pose,-1,1)*32767).astype('<i2')
    pelvis = bank[prefix+'_trans_joints'].tolist().index(ids['joPelvis1'])
    loc = filtered(bank[prefix+'_trans'][None,:end+1,pelvis])[0]*np.array([-.855,.855,-.855])
    return dict(keys=keys,q=base64.b64encode(integers.tobytes()).decode(),
                first=0,end=end,pelvis=loc.round(5).reshape(-1).tolist())

with (here / 'reactions.mjs').open('w') as output:
    output.write('// Generated from the supplied joint curves by fit-reactions.py.\n')
    output.write('export const reactions={\n')
    for clip, end in [(286,37),(284,33),(290,38)]:
        output.write('  '+str(clip)+':'+json.dumps(sample(clip,end),separators=(',',':'))+',\n')
    output.write('}\n')
