"""Build the native rig, attach Abhimanyu's kit and compose Kratos weapon poses.
Run from gow-pipeline-dusk. No retargeter or combat motion generator is used.
"""
from tailoring import *
import grip
import copy
from collections import Counter
base=Path('../output/Rotation-Lab-v2')
bank=np.load(base/'banks/Kratos.npz')
manifest={v['id']:v for v in json.load(open(base/'banks/Kratos.json'))['clips']}
anatomy=base/'Kratos.glb'
costume=Path('sources/Abhimanyu-Regalia.glb')
G,gv=read(anatomy);A,av=read(costume)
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
m,k=matrices(A),matrices(G)
T=np.diag([-1,1,-1,1])
def fmt(p):return ' '.join(str(v)for v in (p[:3,3]*1000).round().astype(int))

nmes=[n['name'] for n in G['nodes']]
nid={s:i for i,s in enumerate(nmes)}
kit=[A['nodes'][i]['name'] for i in A['skins'][0]['joints']]
def alias(b):
 key,_,side=b.partition('.')
 if side:
  side='Left' if side=='L' else 'Right'
  return 'JO'+side+dict(UpperArm='UpperArm',ForeArm='LowerArm',Hand='Wrist',Thigh='UpperLeg',Shin='LowerLeg',Foot='Ankle').get(key,key)+'1'
 return dict(Hips='joPelvis1',Spine='JOBack1',Chest='JOBack3',Neck='JONeck1',Head='JoHead1',QuiverSocket='JOBack2',ScarfSocket='ZeroJoint')[b]
def xyz(key):return (T@k[alias(key)])[:3,3]
def native(index):return (T@k[nmes[index]])[:3,3]
def tform(x,rot=np.eye(3),scale=1.):
 q=np.eye(4);q[:3,:3]=rot*scale;q[:3,3]=x
 return q
def setTrs(node,M):
 node.pop('matrix',None)
 scl=norm(M[:3,:3].T);rot=M[:3,:3]/scl
 assert np.linalg.det(rot)>.996
 node.update(translation=M[:3,3].tolist(),rotation=R.from_matrix(rot).as_quat().tolist(),scale=scl.tolist())
def shoulderArc(V,side,prox,dist,r):
 # The axes in the asset's bind pose are different. Tailor the sleeve in a
 # cylindrical local frame using the actual elbow and wrist centres.
 a,b=prox+'.'+side,dist+'.'+side
 p,q=m[a][:3,3],m[b][:3,3];x,y=xyz(a),xyz(b)
 d=q-p;v=unit(d);u=unit(y-x);axis=np.cross(v,u)
 rot=R.from_rotvec(unit(axis)*math.acos(np.clip(u@v,-1.,1.)))
 t=((V-p)@v/norm(d))[:,None]
 return x+t*(y-x)+rot.apply(V-p-t*d)*r
faceScale=1.085
faceCentre=xyz('Head')+[0,.005,.018]
F=tform(faceCentre-faceScale*m['Head'][:3,3],scale=faceScale)
def garment(i,p):
 v=av(p['attributes']['POSITION']).astype(float)
 j=av(p['attributes']['JOINTS_0']);a=av(p['attributes']['WEIGHTS_0'])
 x,y,z=v.T
 joints=np.array(kit)[j[np.arange(len(j)),a.argmax(1)]]
 def I(ys,xs):return np.interp(y,ys,xs)
 if i==26:
  v=v*faceScale+F[:3,3]
  for tar in p['targets']:
   if 'POSITION'in tar:tar['POSITION']=attr(g,B,(av(tar['POSITION'])*faceScale)@T[:3,:3])
   for key in ['NORMAL','TANGENT']:
    if key in tar:tar[key]=attr(g,B,av(tar[key])@T[:3,:3])
  p['attributes']['NORMAL']=attr(g,B,av(p['attributes']['NORMAL'])@T[:3,:3])
  p['attributes']['POSITION']=attr(g,B,v@T[:3,:3]);return
 height=[.46,.89,1.03,1.18,1.29,1.39,1.44,1.50]
 vy=I(height,[.53,1.012,1.166,1.34,1.465,1.576,1.644,1.73])
 width=I(height,[1.27,1.25,1.24,1.26,1.36,1.28,1.21,1.12])
 depth=I(height,[1.29,1.23,1.28,1.3,1.38,1.34,1.22,1.14])
 off=I(height,[-.019,-.005,.004,.013,-.004,-.009,-.009,-.002])
 if i in (41,42,43,55):
  width*=.986;depth*=1.015
 new=np.stack([x*width,vy,z*depth+off],axis=-1)
 if i in [48,49]:
  # A continuous warp across the shoulder permits sliding over the plate.
  ease=smooth((y-1.285)/.147)
  new[:,0]=x*((1-ease)*width+ease*1.19)
  new[:,1]+=.011*ease
  new[:,2]+=(z-.024)*ease*.05
 if i in (44,45,46,47):
  # Shoulder lames pivot at the native clavicle and overlap the sleeve cap.
  s=np.sign(x)
  l=np.clip((np.abs(x)-.109)/.094,0,1)
  w=smooth(l)[:,None]
  sv=np.c_[s*(.196+(np.abs(x)-.176)*1.20+np.maximum(0,1.37-y)*.65),
            1.586+(y-1.387)*1.00+np.maximum(0,np.abs(x)-.2)*.21,z*1.28-.02]
  new=sv*w+new*(1.-w)
 if i in (60,61,63,65):
  for side in 'LR':
   key=np.isin(joints,['Shin.'+side])
   if key.any():
    new[key]=shoulderArc(v[key],side,'Shin','Foot',1.31)
    new[key,2]+=.018
   upper=joints=='UpperArm.'+side
   fore=np.isin(joints,['ForeArm.'+side,'Hand.'+side])
   if upper.any():new[upper]=shoulderArc(v[upper],side,'UpperArm','ForeArm',1.47)
   if fore.any():new[fore]=shoulderArc(v[fore],side,'ForeArm','Hand',1.44)
 # Use the intermediate thoracic joint for the lower plates.
 md=(y>1.043)&(y<1.229)
 if np.any(md) and i in (60,61,63,65):
  for src in ('Chest','Spine'):
   dest=(j==kit.index(src))&md[:,None];j[dest]=kit.index('QuiverSocket')
  p['attributes']['JOINTS_0']=attr(g,B,j,True)
 v=new@T[:3,:3]
 faces=av(p['indices']).reshape(-1,3).astype('i')
 p['attributes']['POSITION']=attr(g,B,v)
 p['attributes']['NORMAL']=attr(g,B,normal(v,faces))
def attach(node,parent,mat):
 idx=len(g['nodes']);g['nodes'].append(node)
 g['nodes'][parent].setdefault('children',[]).append(idx)
 if mat is not None:setTrs(node,mat)
 return idx
def part(i,parent=None,mat=None):
 node=copy.deepcopy(A['nodes'][i]);node.pop('children',None)
 if i==26:node['name']='Abhimanyu • face'
 if 'skin' in node:
  node['skin']=1
  for p in g['meshes'][node['mesh']]['primitives']:garment(i,p)
 if parent is None:
  parent=root
  if 'skin'in node:parent=None
 if parent is None:
  index=len(g['nodes']);g['nodes'].append(node);g['nodes'][root]['children'].append(index);return index
 return attach(node,parent,mat)
def kitParts():
 jointKeys=[nid[alias(v)] for v in kit]
 assert len(jointKeys)==len(set(jointKeys))
 bmat=np.stack([np.linalg.inv(k[nmes[i]]).T for i in jointKeys]).astype('<f4')
 g['accessors'].append(dict(bufferView=buf(g,B,bmat.tobytes()),count=len(bmat),componentType=5126,type='MAT4'))
 g['skins'].append(dict(name='Kavacha bindings',joints=jointKeys,inverseBindMatrices=len(g['accessors'])-1))
 # Native head and neck skin weights. The original rigid eye, ear, mouth and
 # hair objects receive a single shared placement relative to JoHead1.
 for i in [26,41,42,43,44,45,46,47,48,49,55,59,60,61,63,64,65,66]:part(i)
 hn=nid['JoHead1'];hm=np.linalg.inv(k['JoHead1'])@T@F@m['Portrait_HeadSocket']
 pivot=part(28,hn,hm)
 for i in A['nodes'][28]['children']:part(i,pivot)
 # Quiver on upper back
 q=m['Abhimanyu_Quiver'].copy();q[:3,3]=q[:3,3]*[1.21,1.12,1.32]+[-.01,.012,-.025]
 part(12,nid['JOBack3'],np.linalg.inv(k['JOBack3'])@T@q)
 for side,sword in [('Right',True),('Left',False)]:
  base=vec(0,-.05,-.026) if sword else vec(-.044,.044,-.036)
  Z=unit([-.524,0,.852] if sword else [-.555,-.45,.704])
  u=unit(np.cross([0,1,0],Z));v=np.cross(Z,u)
  angle=.195 if sword else 0
  X=u*cos(angle)-v*sin(angle);Y=v*cos(angle)+u*sin(angle)
  fwd=unit([.32 if sword else -.32,.948,0])
  up=unit([-.075 if sword else .075,.024,-1])
  right=unit(np.cross(up,fwd));up=unit(np.cross(fwd,right))
  M=np.stack([right,up,fwd],1)@np.stack([X,Y,Z])
  if not sword:
   M=R.from_rotvec(fwd*-.4).as_matrix()@M
  # A fixed fitting angle per hilt. These constants never change with
  # playback time and the native tracks are identical to the source.
  angle=[10.79,-8.68,4.39] if sword else [9.78,-9.73,11.21]
  M=R.from_rotvec(np.deg2rad(angle)).as_matrix()@M
  mat=grip.mount(M,sword)
  new=part(5 if sword else 0,nid['JO'+side+'Wrist1'],mat)
  grip.hardware(g,B,new,mat,sword,gold,wrap)
def tracks():
 tracks=[]
 for tag in grip.clips:
  c=manifest[tag]
  assert c['bodyRotations']==22 and c['pelvis']
  times=attr(g,B,np.arange(c['frames'])/float(c['fps']))
  channels=[];samplers=[]
  for key,prop in [('rot','rotation'),('trans','translation')]:
   if key=='rot':pairs=hands.rotations(tag).items()
   else:pairs=zip(bank[tag+'_trans_joints'],bank[tag+'_trans'].transpose(1,0,2))
   for idx,values in pairs:
    i=int(idx);node=g['nodes'][i]
    if 'matrix'in node:setTrs(node,np.array(node['matrix']).reshape(4,4).T)
    channels.append(dict(sampler=len(samplers),target=dict(node=i,path=prop)))
    samplers.append(dict(input=times,output=attr(g,B,values),interpolation='LINEAR'))
  tracks.append(dict(name=c['name'].split('#')[-1],samplers=samplers,channels=channels,extras={k:c[k] for k in ['id','name','frames','fps','bodyRotations','clip_id']}))
 return tracks
def scan(o):
 if isinstance(o,list):
  for d in o:yield from scan(d)
 if isinstance(o,dict):
  for key,val in o.items():
   if key.endswith('Texture') and isinstance(val,dict) and 'index'in val:yield val,'index'
   else:yield from scan(val)
def body():
 # Import original native primitives byte for byte. Offset GLB references only.
 offset=len(B);B.extend(bytesof(anatomy))
 view=len(g['bufferViews']);acc=len(g['accessors'])
 for d in copy.deepcopy(G['bufferViews']):
  d['byteOffset']=d.get('byteOffset',0)+offset;g['bufferViews'].append(d)
 for d in copy.deepcopy(G['accessors']):
  d['bufferView']+=view;g['accessors'].append(d)
 mi=len(g['materials']);ti=len(g['textures']);ii=len(g['images'])
 for d in copy.deepcopy(G['images']):
  d['bufferView']+=view;g['images'].append(d)
 for d in copy.deepcopy(G['textures']):
  d['source']+=ii;g['textures'].append(d)
 for d in copy.deepcopy(G['materials']):
  for obj,key in scan(d):obj[key]+=ti
  d['doubleSided']=True
  g['materials'].append(d)
 g['skins'][0]['inverseBindMatrices']+=acc
 for j in [21,17,18,30]:
  node=copy.deepcopy(G['nodes'][1458+j])
  assert node['mesh']==j and node['skin']==0
  M=copy.deepcopy(G['meshes'][j])
  if j in (17,18):
   p=M['primitives'][0]
   g['materials'][mi+p['material']]['pbrMetallicRoughness']['baseColorFactor']=[.23,.22,.25,1]
  if j==30:
   # The high waistband is hidden inside the pleated lower garment.
   p=M['primitives'][0];faces=gv(p['indices']).reshape(-1,3)
   y=gv(p['attributes']['POSITION'])[:,1]
   p['indices']=attr(g,B,faces[y[faces].min(1)<.748].reshape(-1,1),True)-acc
  if j==21:
   torso,head,arms=M['primitives']
   gloves,faces=hands.glove(g,B,gv,arms,leather)
   arms['indices']=attr(g,B,faces.reshape(-1,1),True)-acc
   M['primitives']=[torso,arms]
   for q in M['primitives']:
    pbr=g['materials'][mi+q['material']]['pbrMetallicRoughness']
    pbr.pop('baseColorTexture',None)
    pbr.update(baseColorFactor=[.028,.036,.062,1],roughnessFactor=.62,metallicFactor=.08)
  for p in M['primitives']:
   p['indices']+=acc;p['material']+=mi
   for key in p['attributes']:p['attributes'][key]+=acc
  if j==21:M['primitives'].append(gloves)
  node['mesh']=len(g['meshes']);g['meshes'].append(M)
  attach(node,root,None)
g=copy.deepcopy(A);B=bytesof(costume)
g['nodes']=copy.deepcopy(G['nodes'][:1458]);g['skins']=copy.deepcopy(G['skins'])
# Discard the donor's rigid eye / mouth accessories. Their old node
# numbers must never alias the new costume meshes when appending.
for bone in g['nodes']:
 if 'children'in bone:
  children=[n for n in bone['children'] if n<1458]
  if children:bone['children']=children
  else:del bone['children']
root=len(g['nodes'])
g['nodes'].append(dict(name='Abhimanyu_Native',rotation=[0,1,0,0],children=[0]))
g['scenes']=[dict(name='Abhimanyu',nodes=[root])]
g['asset'].update(generator='Chakravyuha • native performance',extras=dict(body='Kratos.glb',rigJoints=1458,costume='Abhimanyu Regalia',motion='Rotation Lab v2 / Kratos'))
def material(label,color,metal,rough):
 g['materials'].append(dict(name=label,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*color,1],metallicFactor=metal,roughnessFactor=rough)))
 return len(g['materials'])-1
leather=material('Kavacha leather gloves',[1,1,1],.04,.52)
wrap=material('Talwar leather cord',srgb('65291b'),.03,.68)
gold=material('Gilded wrist hardware',srgb('e7a656'),.8,.38)
hands=grip.Grip(G,k,bank)
g['asset']['extras'].update(hands=['0558','0566','0553','0561'],sourceIds=grip.clips)
body();kitParts();g['animations']=tracks()
def prune(key,refs):
 old=g[key];used=sorted({d[k] for d,k in refs})
 mapping={k:i for i,k in enumerate(used)}
 g[key]=[old[i] for i in used]
 for d,k in refs:d[k]=mapping[d[k]]
def entries(arr):return [(arr,i) for i in range(len(arr))]
prune('meshes',[(n,'mesh') for n in g['nodes'] if 'mesh' in n])
ps=[p for m in g['meshes'] for p in m['primitives']]
prune('materials',[(p,'material') for p in ps])
def scan(o):
 if isinstance(o,list):
  for d in o:yield from scan(d)
 if isinstance(o,dict):
  for k,d in o.items():
   if k.endswith('Texture') and isinstance(d,dict) and 'index' in d: yield (d,'index')
   else:yield from scan(d)
prune('textures',list(scan(g['materials'])))
prune('images',[(t,'source') for t in g['textures']])
ac=[(s,'inverseBindMatrices') for s in g['skins']]+[(s,k) for a in g['animations'] for s in a['samplers'] for k in ('input','output')]
for p in ps:
 ac.append((p,'indices'))
 for d in [p['attributes']]+p.get('targets',[]):ac.extend((d,k) for k in d)
prune('accessors',ac)
prune('bufferViews',[(s,'bufferView') for s in g['accessors']+g['images']])
raw=bytearray()
for d in g['bufferViews']:
 raw+=b'\0'*(-len(raw)%4)
 i=d.get('byteOffset',0);d['byteOffset']=len(raw)
 raw+=B[i:i+d['byteLength']]

dest=Path('assets/Abhimanyu-Grip.glb');save(g,raw,dest)
print(dest,len(raw),len(g['nodes']),len(g['meshes']),len(g['materials']))
for a in g['animations']:print(a['name'],len(a['channels']))

