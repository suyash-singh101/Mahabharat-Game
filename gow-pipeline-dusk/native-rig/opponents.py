"""Bake the vanguard's existing spear and shield constraints with Kratos motion."""
from pathlib import Path
import json,numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
from extract import read
root=Path('../output/Rotation-Lab-v2')
glb,_=read(root/'Kratos.glb')
d=np.load(root/'banks/Kratos.npz')
keys={j['name']:i for i,j in enumerate(glb['nodes'])}
mapping={'Pelvis':'joPelvis1','Spine01':'JOBack1','Spine02':'JOBack2','Spine03':'JOBack3','Spine04':'JOBack4','Head':'JoHead1','Neck':'JONeck1'}
for char,side in zip('LR',['Left','Right']):
 mapping[char+'_Thigh']='JO'+side+'UpperLeg1'
 mapping[char+'_UpperArm']='JO'+side+'UpperArm1'
out={}
for name,tag,start,end in [('Guard','0569',0,60),('Attack','0051',0,31),('Block','0056',0,20),('Hit','0136',0,25),('Fall','0060',0,42)]:
 joints=d[tag+'_rot_joints']; tracks=d[tag+'_rot']
 poses={}
 for n,k in mapping.items():
  if k not in keys or keys[k] not in joints:continue
  qs=R.from_quat(tracks[:,list(joints).index(keys[k])])
  poses[n]=(Slerp(np.arange(len(qs)),qs)(np.linspace(start,end,91))*qs[0].inv()).as_rotvec().round(6).tolist()
 if 'Spine04' not in poses:poses['Spine04']=[[0,0,0]]*91
 assert len(poses)==len(mapping),set(mapping)-set(poses)
 out[name]=dict(source='Kratos / '+tag,deltas=poses)
Path('native-rig/spears.json').write_text(json.dumps(out,separators=(',',':')))

