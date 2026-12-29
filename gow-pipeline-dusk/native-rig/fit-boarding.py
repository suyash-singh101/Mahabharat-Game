"""Fit the local moving-platform performances to the campaign rigs.

Run with NumPy and SciPy from the project root, after the validated export
described by output/Freya-Chase/HANDOFF.md. Only local rotations, positions
relative to the performers and changes in the lens track enter the game.
"""
import base64
import json
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation as R
from extract import read as glb

base=Path('output/Freya-Chase')
events=json.loads((base/'events.json').read_text())
hero_name='Kratos'
rival_name='Freya'
actors=(hero_name,rival_name)
mapping={}
banks={}
for who in actors:
 j=json.loads((base/f'banks/{who}.json').read_text())
 mapping[who]={bone['name']:bone['node'] for bone in j['joints']}
 banks[who]=np.load(base/f'banks/{who}.npz',allow_pickle=False)
boarder={name:i for name,i in mapping[rival_name].items() if name not in ('RootMotion','Sync')}
assert len(boarder)==20 and all(n in mapping[hero_name] for n in boarder)

def curves(actor,entry,span):
 # The capture ID and bank ID differ for a number of shots. Match by name.
 bank=banks[actor]
 key=entry['bankId']+'_'
 def channels(label):
  ids=bank[key+label+'_joints']
  values=bank[key+label]
  assert len(values)==entry['frames']
  return dict(zip(ids,values[:span].transpose(1,0,2).astype(float)))
 lookup=mapping[actor]
 rot=channels('rot')
 pos=channels('trans')[lookup['joPelvis1']]
 return pos,{n:rot[lookup[n]] for n in boarder}

def bind(nodes):
 parent={c:i for i,n in enumerate(nodes)for c in n.get('children',())}
 q={}
 def basis(i):
  if i not in q:
   n=nodes[i]
   local=R.from_matrix(np.array(n['matrix']).reshape(4,4).T[:3,:3]) if 'matrix' in n else R.from_quat(n.get('rotation',[0,0,0,1]))
   q[i]=basis(parent[i])*local if i in parent else local
  return q[i]
 for i in range(len(nodes)):basis(i)
 return parent,q

dst=glb('output/Rotation-Lab-v2/Einherjar.glb')[0]['nodes']
sp,sr=bind(glb(base/'banks/Freya.glb')[0]['nodes'])
dp,dr=bind(dst)
named={n['name']:i for i,n in enumerate(dst)}
def fit(curves):
 by_id={boarder[k]:R.from_quat(x) for k,x in curves.items()}
 cache={}
 def delta(i):
  if i not in cache:
   if i not in by_id:cache[i]=delta(sp[i]) if i in sp else R.identity()
   else:cache[i]=delta(sp[i])*sr[sp[i]]*by_id[i]*sr[i].inv()
  return cache[i]
 rig={named[k]:delta(i) for k,i in boarder.items()}
 def at(i):
  return rig[i] if i in rig else at(dp[i]) if i in dp else R.identity()
 def local(i):
  return ((at(dp[i])*dr[dp[i]]).inv()*rig[i]*dr[i]).as_quat()
 return {name:local(named[name]) for name in boarder}

def pack(p,q,span):
 assert len(p)>=span
 keys=list(q)
 curves=[]
 for name in keys:
  values=q[name][:span].copy()
  assert np.isfinite(values).all() and np.max(np.abs(np.linalg.norm(values,axis=1)-1))<.00001
  for i in range(1,span):
   if values[i]@values[i-1]<0:values[i]*=-1
  curves.append(values)
 raw=base64.b64encode(np.rint(np.array(curves)*32767).astype('<i2').tobytes()).decode()
 return dict(keys=keys,q=raw,first=0,end=span-1,pelvis=p[:span].round(5).reshape(-1).tolist())

def camera(entry,span):
 # The exporter has already reordered the source's packed ZYX / WZYX
 # components. Page 1, slot 2 is a separate reference, never a parent.
 with np.load(base/entry['capture'],allow_pickle=False) as ch:
  def vector(key):
   return ch['p1_'+key][:span,ch['p1_'+key+'_slots']==1][:,0].astype(float)
  ps=vector('trans')
  qr=R.from_quat(vector('rot'))
  curve=ch['p0_floats'][:span,ch['p0_float_slots']==3][:,0].astype(float)
 assert len(ps)==span
 if entry['key']=='0243_0024':
  np.testing.assert_allclose(ps[0],[.854021,1.275043,2.48753],atol=1e-5)
  np.testing.assert_allclose(qr[0].as_quat(),[.170207,.376319,-.047513,.909481],atol=1e-5)
 delta=ps-ps[0]
 angles=(qr*qr[0].inv()).as_rotvec()
 return np.column_stack([delta,angles,curve]).round(5).reshape(-1).tolist()

# Tags are original staging cues, in shared time at 30 Hz. Retain only
# the portion each action needs, always inside the common sample interval.
def pack_shots():
 out=[{},{},{}]
 for tag,event,limit,roles in [
  ('catch','ShieldParry01',46,'h'), ('miss','ShieldFail01',46,'h'),
  ('lock','ClashLoop',105,'hb'), ('push','ClashWin',145,'hb'), ('fail','ClashFail',106,'hb'),
  ('strain','FinaleMashStruggle',90,'hb'), ('swerve','GrindEnter',101,'h'),
  ('toss','GrindWin',161,'h'), ('chase','FinaleMashEnter',180,''),
 ]:
  data=events['csFreyaChase'+event]
  tracks=[data[n] for n in ('Camera',*actors) if n in data]
  assert all(t['fps']==30 and t['data'] for t in tracks)
  span=min([limit]+[t['frames'] for t in tracks])
  out[2][tag]=camera(data['Camera'],span)
  for idx,(role,who) in enumerate(zip('hb',actors)):
   if role not in roles:continue
   p,q=curves(who,data[who],span)
   if idx==1:q=fit(q)
   out[idx][tag]=pack(p*[-1,1,-1],q,span)
  print(tag,event,span,roles)
 return out

if __name__=='__main__':
 result=pack_shots()
 output=Path(__file__).with_name('boarding-motion.mjs')
 with output.open('w') as stream:
  stream.write('// Fitted by fit-boarding.py from the local moving-platform scene.\n')
  for key,data in zip(['heroBlock','boarderBlock','railData'],result):
   stream.write('export const '+key+'='+json.dumps(data,separators=(',',':'))+'\n')
 print(output.name,output.stat().st_size)
