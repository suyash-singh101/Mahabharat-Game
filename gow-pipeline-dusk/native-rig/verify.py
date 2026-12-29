"""Reopen the packed result. Compare every sample, hierarchy, bind and source primitive."""
import json
import numpy as np
from extract import *
G,gv=read('../output/Rotation-Lab-v2/Kratos.glb')
def matrices(j):
 n=j['nodes'];par={i:k for k,t in enumerate(n) for i in t.get('children',[])}
 mat={}
 def get(i):
  if i in mat:return mat[i]
  t=n[i];m=np.eye(4)
  if 'matrix'in t:m=np.array(t['matrix']).reshape(4,4).T
  else:
   m[:3,:3]=R.from_quat(t.get('rotation',[0,0,0,1])).as_matrix()*np.array(t.get('scale',[1,1,1]))[None,:]
   m[:3,3]=t.get('translation',np.zeros(3))
  mat[i]=get(par[i])@m if i in par else m
  return mat[i]
 return {t['name']:get(i) for i,t in enumerate(n)}
k=matrices(G)
T=np.diag([-1,1,-1,1])
def fmt(p):return ' '.join(str(v)for v in (p[:3,3]*1000).round().astype(int))
def forward(id,ss=1):
 npz=np.load('../output/Rotation-Lab-v2/banks/Kratos.npz')
 n=len(npz[id+'_rot'])
 rr={k:v for k,v in zip(npz[id+'_rot_joints'],npz[id+'_rot'].transpose(1,0,2))}
 pp={k:v for k,v in zip(npz[id+'_trans_joints'],npz[id+'_trans'].transpose(1,0,2))}
 if ss>1:
  f=np.arange((n-1)*ss+1)/ss
  pp={i:v[np.floor(f).astype(int)]*(1.-(f%1)[:,None])+v[np.ceil(f).astype(int)]*(f%1)[:,None] for i,v in pp.items()}
  rr={i:Slerp(np.arange(n),R.from_quat(v))(f).as_quat() for i,v in rr.items()}
  n=len(f)
 d={}
 names=[t['name'] for t in G['nodes']]
 par={i:j for j,t in enumerate(G['nodes'])for i in t.get('children',[])}
 def go(i):
  if i in d:return d[i]
  base=k[names[i]]
  if i in par:base=np.linalg.inv(k[names[par[i]]])@base
  M=np.repeat(base[None,:,:],n,axis=0)
  if i in rr:M[:,:3,:3]=R.from_quat(rr[i]).as_matrix()
  if i in pp:M[:,:3,3]=pp[i]
  if i in par:M=go(par[i])@M
  else:M=T@M
  d[i]=M
  return M
 return {names[i]:go(i) for i in range(1458)}

H,hv=read('assets/Abhimanyu-Grip.glb')
idx={t['name']:t for t in H['nodes']}
def mat(n):return np.block([[R.from_quat(n['rotation']).as_matrix()*np.array(n['scale']),np.array(n['translation'])[:,None]],[np.array([[0.,0.,0.,1.]])]])
def marker(key):return mat(idx[key])
S=marker('Abhimanyu_Talwar')
B=marker('Abhimanyu_LotusShield')
steel=hv(H['meshes'][idx['Abhimanyu_Talwar']['mesh']]['primitives'][2]['attributes']['POSITION'])
def local(p,M):return p@M[:3,:3].T+M[:3,3]
def vmult(A,v):return A[:,:3,:3]@v.T+A[:,:3,3,None]
def check(r,l,pel,ch,head,C=S,Q=B):
 pts=vmult(r,local(steel,C)).transpose(0,2,1)
 sh=(np.linalg.inv(l@Q))
 d=pts@(sh[:,:3,:3].transpose(0,2,1))+sh[:,None,:3,3]
 collide=((np.linalg.norm(d[:,:,:2],axis=-1)<.275)&(d[:,:,2]>-.02)&(d[:,:,2]<.077)).any(1)
 mn=pts[:,:,1].min(1)
 def dist(a):return np.min(np.linalg.norm(pts-a[:,None,:3,3],axis=-1),axis=1)
 return mn,collide,dist(pel),dist(ch),dist(head)
def poses(tag):
 d=forward(tag,4)
 return [d[k]for k in ['JORightWrist1','JOLeftWrist1','joPelvis1','JOBack3','JoHead1']]
import grip

source=np.load('../output/Rotation-Lab-v2/banks/Kratos.npz')
hands=grip.Grip(G,k,source)
report={'asset':'Abhimanyu-Grip.glb','rig':{},'parts':{},'clips':[]}
S0=G['skins'][0];sn=H['skins'][0]
assert S0['joints']==sn['joints']==list(range(1458))
assert np.array_equal(gv(S0['inverseBindMatrices']),hv(sn['inverseBindMatrices']))
from collections import Counter
parents=Counter(i for n in H['nodes']for i in n.get('children',[]))
assert all(parents[i]==(0 if i==1458 else 1) for i in range(len(H['nodes'])))
rest=matrices(H);anchor=np.linalg.inv(rest['Abhimanyu_Native'])
worst=0
for i in sn['joints']:
 original=G['nodes'][i];native=H['nodes'][i]
 assert original['name']==native['name']
 assert [c for c in original.get('children',[]) if c<1458]==[c for c in native.get('children',[]) if c<1458]
 worst=max(worst,float(np.abs(anchor@rest[native['name']]-k[original['name']]).max()))
assert worst<1e-5
report['rig']=dict(joints=len(sn['joints']),sameParents=True,identicalInverseBinds=True,restMatrixMaxError=worst)
for n in H['nodes']:
 if 'mesh' not in n or n.get('skin')!=0:continue
 no=next(r for r in G['nodes'] if r['name']==n['name'])
 before=G['meshes'][no['mesh']]['primitives'];after=H['meshes'][n['mesh']]['primitives']
 ids=[0,2] if len(before)==3 else [0]
 for i,p in zip(ids,after):
  u=before[i]
  for key,ix in u['attributes'].items():assert np.array_equal(gv(ix),hv(p['attributes'][key]))
  report['parts'][n['name']+' / '+str(i)]=dict(vertices=len(hv(p['attributes']['POSITION'])),identicalAttributes=True,originalTriangles=len(gv(u['indices']))//3,visibleTriangles=len(hv(p['indices']))//3)
for i,a in enumerate(H['animations']):
 tag=a['extras']['id'];n=a['extras']['frames']
 keys=set();rot=0;trans=0;fingers=0;expected=hands.rotations(tag)
 for c in a['channels']:
  target=c['target'];key=target['path'];id=target['node'];sig=(id,key)
  assert id<1458 and sig not in keys;keys.add(sig)
  sampler=a['samplers'][c['sampler']]
  v=hv(sampler['output']);times=hv(sampler['input']).ravel()
  assert np.array_equal(times,(np.arange(n)/30).astype('f'))
  tt='rot' if key=='rotation' else 'trans'
  if tt=='rot' and id in hands.deltas:
   assert np.allclose(expected[id],v,atol=1e-6)
   fingers+=1;continue
  slots=source[tag+'_'+tt+'_joints'];col=np.flatnonzero(slots==id)
  assert len(col)==1 and np.array_equal(v,source[tag+'_'+tt][:,col[0]]) and np.isfinite(v).all()
  rot+=int(key=='rotation');trans+=int(key=='translation')
 assert fingers==36 and rot==len(set(source[tag+'_rot_joints'])-hands.deltas.keys()) and trans==len(source[tag+'_trans_joints'])
 d=forward(tag,4);r,l,pel,ch,head=[d[k] for k in ['JORightWrist1','JOLeftWrist1','joPelvis1','JOBack3','JoHead1']]
 mn,col,dp,dc,dh=check(r,l,pel,ch,head)
 assert not col.any() and mn.min()>.022, (tag,col.sum(),mn.min())
 q=d['ZeroJoint'][:,:3,3]
 report['clips'].append(dict(id=tag,name=a['name'],frames=n,rate=30,rotationChannels=rot,translationChannels=trans,exactValues=(rot+trans)*n,nativeBodyTracksIdentical=True,gripChannels=fingers,rootDeltaMetres=(q[-1]-q[0]).tolist(),rootTravelMetres=float(np.linalg.norm(q[-1]-q[0])),clearancePoses=len(mn),bladeThroughShield=int(col.sum()),minBladeAbovePlaneMetres=float(mn.min()-.022)))
print('Verified',len(report['clips']),'clips',sum(t['exactValues']for t in report['clips']),'unchanged body samples')
Path('captures/Vanguard/verification.json').write_text(json.dumps(report,indent=2))

