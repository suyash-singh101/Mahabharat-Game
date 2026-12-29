"""Extract local-space, bind-axis rotation deltas from the supplied playable Ryse rig."""
from scipy.spatial.transform import Rotation, Slerp
import numpy as np,json,pathlib
from pathlib import Path
def load(path):
 b=open(path,'rb').read()
 sz=int.from_bytes(b[12:16],'little')
 j=json.loads(b[20:20+sz])
 def arr(i):
  ac=j['accessors'][i];v=j['bufferViews'][ac['bufferView']];num={'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1,'MAT4':16}[ac['type']]
  return np.frombuffer(b,{5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}[ac['componentType']],ac['count']*num,28+sz+v.get('byteOffset',0)+ac.get('byteOffset',0)).reshape(-1,num)
 return j,arr
ry=Path('../../../Ryse_Extracted_Assets/00_Animations/03_Playable_Animated_Rigs')

g,arr=load(ry/'mrus_base/glb/mrus_base.glb')
nodes=g['nodes']
source={'Guard':25,'Aim':114,'Attack':346,'Draw':111,'Release':113,'Hit':447,'Block':444,'Fall':446}
rest={}
parents={child:i for i,n in enumerate(nodes) for child in n.get('children',[])}
def world(i):
 if i is None:return Rotation.identity()
 if i not in rest:
  rest[i]=world(parents.get(i))*Rotation.from_quat(nodes[i].get('rotation',[0,0,0,1]))
 return rest[i]
clips={}
for key,index in source.items():
 a=g['animations'][index]
 out={'source':a['name'],'id':index,'deltas':{}}
 clips[key]=out
 for channel in a['channels']:
  i=channel['target']['node']
  name=nodes[i]['name']
  if channel['target']['path']!='rotation' or name not in ['Pelvis','Spine01','Spine02','Spine03','Spine04','Neck','Head','L_UpperArm','R_UpperArm','L_Thigh','R_Thigh']:continue
  s=a['samplers'][channel['sampler']]
  t=arr(s['input'])[:,0]
  if len(t)<2:continue
  q=Slerp(t,Rotation.from_quat(arr(s['output'])))(np.linspace(t[0],t[-1],91))
  frame=world(parents.get(i))
  delta=(frame*q*q[0].inv()*frame.inv()).as_rotvec()
  out['deltas'][name]=delta.round(6).tolist()
  out['seconds']=float(t[-1])
 print(key,out['source'],round(out['seconds'],2),{n:round(np.degrees(np.linalg.norm(x,axis=1).max()),1) for n,x in out['deltas'].items()},flush=True)
Path('motion.json').write_text(json.dumps(clips,separators=(',',':')))

