"""Pack the supplied Einherjar body and animation bank for the three spear guards.
Run from gow-pipeline-dusk with the same Python used by build.py. The scene
supplies the Kaurava clothing, replacement head, spear and destructible dhal.
"""
from tailoring import *
from copy import deepcopy
src=Path('../output/Rotation-Lab-v2')
G,get=read(src/'Einherjar.glb')
data=bytesof(src/'Einherjar.glb')
bank=np.load(src/'banks/Einherjar.npz')
index={c['id']:c for c in json.load(open(src/'banks/Einherjar.json'))['clips']}
raw=bytearray()
joints=G['skins'][0]['joints']
assert joints==list(range(1200))
nodes=deepcopy(G['nodes'][:len(joints)])
for n in nodes:
 if 'children' in n:
  kids=[k for k in n.pop('children') if k<len(joints)]
  if kids:n['children']=kids
g=dict(asset=dict(version='2.0',generator='Chakravyuha / Kaurava vanguard',extras=dict(
  body='Rotation-Lab-v2/Einherjar.glb',rigJoints=len(joints),motion='banks/Einherjar.npz',costume='Kaurava, fitted at load')),
  nodes=nodes,meshes=[],skins=deepcopy(G['skins']),animations=[],textures=[],images=[],materials=[],
  accessors=[],bufferViews=[],buffers=[{}],scenes=[dict(nodes=[0])],scene=0)
def copy_view(v):
 a=G['bufferViews'][v];off=a.get('byteOffset',0)
 return buf(g,raw,data[off:off+a['byteLength']])
def copy_accessor(i):
 a=deepcopy(G['accessors'][i]);a['bufferView']=copy_view(a['bufferView'])
 g['accessors'].append(a)
 return len(g['accessors'])-1
g['skins'][0]['inverseBindMatrices']=copy_accessor(G['skins'][0]['inverseBindMatrices'])
# LOD0 bare arms, wrists, hands, shoulder liner, torso and trouser/boot mesh.
# Leave the interchangeable helmet, face and layered Nordic armour behind.
for mesh,pi,name,tint in [(18,0,'Arms and hands',[.93,.57,.41]),(18,1,'Liner',[.16,.12,.13]),
                         (19,0,'Undercoat',[.18,.16,.15]),(21,0,'Legs and boots',[.57,.43,.38])]:
 p=deepcopy(G['meshes'][mesh]['primitives'][pi])
 m=deepcopy(G['materials'][p['material']]);m['name']='Vanguard '+name
 pbr=m['pbrMetallicRoughness']
 pbr.update(baseColorFactor=tint+[1],metallicFactor=.025,roughnessFactor=.71)
 for tex in [pbr['baseColorTexture'],m['normalTexture']]:
  image=deepcopy(G['images'][G['textures'][tex['index']]['source']])
  image['bufferView']=copy_view(image['bufferView'])
  tex['index']=len(g['textures'])
  g['textures'].append(dict(source=len(g['images'])))
  g['images'].append(image)
 m['normalTexture']['scale']=.68
 p['material']=len(g['materials']);g['materials'].append(m)
 source=p['attributes']
 p['attributes']={key:copy_accessor(i)for key,i in source.items() if key!='TEXCOORD_1'}
 if name=='Undercoat':
  # Take in the bulky lining under the fitted Kaurava brass lamellae.
  # Preserve topology, vertex weights, joint centres, tangent UVs and limbs.
  v=get(source['POSITION']).copy()
  v[:,0]*=.77
  v[:,2]*=.61
  v[:,1]=1.44+(v[:,1]-1.44)*.85
  p['attributes']['POSITION']=attr(g,raw,v)
  p['attributes']['NORMAL']=attr(g,raw,unit(get(source['NORMAL'])/[.77,.85,.61]))
 p['indices']=copy_accessor(p['indices'])
 g['scenes'][0]['nodes'].append(len(nodes))
 nodes.append(dict(name='Vanguard_'+name.replace(' ','_'),skin=0,mesh=len(g['meshes']),extras=dict(sourcePart=G['meshes'][mesh]['name'],primitive=pi)))
 g['meshes'].append(dict(name=name,primitives=[p]))
# The full 30 Hz local transforms include ZeroJoint travel. The encounter
# consumes ground travel separately so a lunge cannot pass through Abhimanyu.
ids=[5,176,1,2,3,4,137,144,140,127,130,172,177,23,24,25,12,13,14,15,395,403]
for number in ids:
 key=str(number).zfill(4);c=index[key]
 assert number>=389 or (c['bodyRotations']==22 and c['pelvis'] and not c['bodyMissing'])
 a=dict(name=c['name'].split('#')[-1],extras=dict(source='Einherjar',id=key,sourceClip=c['clip_id'],frames=c['frames'],fps=c['fps'],bodyRotations=c['bodyRotations']),channels=[],samplers=[])
 time=attr(g,raw,np.arange(c['frames'])/c['fps'])
 for typ,path in [('rot','rotation'),('trans','translation')]:
  if key+'_'+typ not in bank:continue
  v=bank[key+'_'+typ]
  for column,j in enumerate(bank[key+'_'+typ+'_joints']):
   j=int(j);n=nodes[j]
   if 'matrix'in n:
    mat=np.array(n.pop('matrix')).reshape(4,4).T
    assert np.max(abs(mat[:3,:3].T@mat[:3,:3]-np.eye(3)))<.0001
    n.update(translation=mat[:3,3].tolist(),rotation=R.from_matrix(mat[:3,:3]).as_quat().tolist())
   a['channels'].append(dict(sampler=len(a['samplers']),target=dict(node=j,path=path)))
   a['samplers'].append(dict(input=time,output=attr(g,raw,v[:,column]),interpolation='LINEAR'))
 g['animations'].append(a)
dst=Path('assets/Enemies/Vanguard-Einherjar.glb')
save(g,raw,dst)
print(dst,len(raw),len(joints),'joints',len(g['animations']),'actions')

