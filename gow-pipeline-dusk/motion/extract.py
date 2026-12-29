"""Read world-space joint tracks from the supplied, unpacked GLBs."""
import numpy as np, json
from pathlib import Path
from scipy.spatial.transform import Rotation as R,Slerp
hero='../assets/Abhimanyu.glb'
gowa='../../output/Rotation-Lab-v2/Atreus-Motions.glb'
ryse='../../../Ryse_Extracted_Assets/00_Animations/03_Playable_Animated_Rigs/mrus_base/glb/mrus_base.glb'
def read(f):
 B=open(f,'rb');B.seek(12);L=int.from_bytes(B.read(4),'little');B.seek(20);g=json.loads(B.read(L))
 def acc(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
  B.seek(28+L+v.get('byteOffset',0)+a.get('byteOffset',0))
  return np.fromfile(B, {5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}[a['componentType']],a['count']*size).reshape(-1,size)
 return g,acc

def parse(f,clips,skeleton):
 g,a=read(f)
 names=[n.get('name','') for n in g['nodes']]
 byname={n:i for i,n in enumerate(names)}
 parent={n:-1 for n in range(len(names))}
 for i,node in enumerate(g['nodes']):
  for kid in node.get('children',[]):parent[kid]=i
 bones=set()
 for s in skeleton:
  k=byname[s]
  while k!=-1:
   bones.add(k);k=parent[k]
 def take(c):
  out={}
  def channel(path,i):return next((q for q in c['channels'] if q['target']['node']==i and q['target']['path']==path),None)
  def track(path,i,tt):
   q=channel(path,i)
   if q:
    sampler=c['samplers'][q['sampler']];u=a(sampler['input']).flatten();v=a(sampler['output'])
    if len(u)>1:
     if path=='rotation':return Slerp(u,R.from_quat(v))(np.clip(tt,u[0],u[-1])).as_quat()
     return np.array([np.interp(tt,u,z) for z in v.T]).T
    else: val=v[0]
   else: val=g['nodes'][i].get(path,[0.,0.,0.,1.] if path=='rotation' else [0.,0.,0.])
   return np.broadcast_to(val,(len(tt),len(val))).copy()
  dur=max(a(n['input']).ravel()[-1] for n in c['samplers'])
  tt=np.linspace(0,dur,1 if f==hero else round(dur*30)+1)
  def world(i):
   if i in out:return out[i]
   p=track('translation',i,tt);q=R.from_quat(track('rotation',i,tt))
   if parent[i]!=-1:
    u,v=world(parent[i]);out[i]=(u+v.apply(p),v*q)
   else:out[i]=(p,q)
   return out[i]
  outdata={}
  for i in bones:
   p,q=world(i);outdata[names[i]]=np.c_[p,q.as_quat()]
  return outdata
 data={}
 for c in g['animations']:
  name=c['name'] if f!=gowa else c['extras']['id']
  if not clips(name):continue
  data[name]=take(c)

 return data
def sources():
 mrnames=['root','Pelvis','Spine01','Spine02','Spine03','Spine04','Neck','Head']+[k+'_'+s for s in ['Thigh','Calf','Foot','Toe','Clavicle','UpperArm','Forearm','Hand','Weapon'] for k in 'LR']
 anames=['joPelvis1','JOBack1','JOBack3','JONeck1','JoHead1']+['JO'+k+s+'1' for s in ['UpperLeg','LowerLeg','Ankle','Toe','Clavicle','UpperArm','LowerArm','Wrist'] for k in ['Left','Right']]
 names={'marius/evr_stand_com_shld_atk_quik_01_lf_to_rf_01','mrus_com_a_to_c_swd_atk_fwd_01',
        'mrus_com_idle_arrw_dflct_0','marius/evr_stand_com_shld_dodge_bwd_01','mrus_com_idle_lf_01'}
 rig=['Hips','Abhimanyu_LotusShield','Abhimanyu_Talwar','Head']+[i+'.'+k for i in ['Toe','Hand'] for k in 'LR']
 m=parse(ryse,lambda name:name in names,mrnames)
 g=parse(gowa,lambda name:name in ['0019','0780'],anames)
 h=parse(hero,lambda _:True,rig)
 return m,g,next(iter(h.values()))

