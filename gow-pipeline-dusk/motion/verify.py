"""Check all exported poses in the hero coordinate frame."""
from generate import *
data=json.loads(Path('hero.json').read_text())
assert data['fps']==FPS
clips=data['clips']
p=clips['Guard']
for name,c in clips.items():
 count=int(round(c['duration']*FPS))+1
 assert len(c['rotations'])==21
 peak=0.;bend=[];distance=[];slip=[]
 for k,series in c['rotations'].items():
  v=V(series)
  assert v.shape==(count,4) and np.all(np.isfinite(v))
  assert np.max(abs(norm(v,axis=1)-1))<2e-6
  assert np.min(np.sum(v[:-1]*v[1:],axis=1))>=0
  q=R.from_quat(v)
  peak=max(peak,np.max(np.rad2deg((q[:-1].inv()*q[1:]).magnitude())))
  assert np.max(np.degrees((R.from_quat(p['rotations'][k][0]).inv()*q[[0,-1]]).magnitude()))<.01
 assert peak<30
 assert np.allclose(V(c['hips'])[[0,-1]],p['hips'][0])
 for j in range(count):
  rot={};pos={}
  for k,frames in c['rotations'].items():
   q=R.from_quat(frames[j])
   if k=='Hips':rot[k]=q;pos[k]=V(c['hips'][j])
   else:rot[k]=rot[parent[k]]*q;pos[k]=pos[parent[k]]+rot[parent[k]].apply(local[k])
  wrist=pos['Hand.R'];sq=rot['Hand.R']*sw
  assert norm(wrist+sq.apply(grip+point)-c['tip'][j])<.00001
  assert norm(pos['Hand.L']+rot['Hand.L'].apply(local[shield])-c['shield'][j])<.00001
  if 'edge' in c and j==round(c['contact']*FPS):
   u=V(c['edge'])+grip
   # Check that the contact point lies on an exported steel triangle edge.
   d=edge1-edge0
   alpha=np.clip(np.sum(d*(u-edge0),axis=1)/np.maximum(1.e-15,np.sum(d*d,axis=1)),0,1)
   err=np.min(norm(edge0+d*alpha[:,None]-u,axis=1))
   hit=norm(wrist+sq.apply(u)-target)
   assert err<.00001 and hit<.00001
   print(name,'edge error mm',round(1000*err,5),'chest target error mm',round(1000*hit,5))
  sv=wrist+sq.apply(grip+steel_v)
  assert sv[:,1].min()>0
  # Conservative shield collision test of blade vertices in disk coordinates.
  p0=(rot['Hand.L']*sh).inv().apply(sv-V(c['shield'][j]))
  near=(norm(p0[:,:2],axis=1)<.275)&(p0[:,2]<.09)&(p0[:,2]>-.025)
  assert not any(near)
  for k in 'RL':
   bend.append(np.degrees(np.arccos(np.clip(np.dot(rot['Hand.'+k].apply([0,1,0]),rot['ForeArm.'+k].apply([0,1,0])),-1,1))))
   foot=pos['Foot.'+k]
   if name=='Evade':
    t=j/FPS
    root=c['lateral']*smooth(t)
    assert foot[1]>=.11199
    if .30<=t<=.70: assert foot[1]>.255
    if .25<=t<=.75:
     assert abs(pos['Hips'][1]-(.786+.5*9.81*(t-.25)*(.75-t)))<.0001
     assert abs(pos['Hips'][0]+root-(.323+(2.36-.646)*2*(t-.25)))<.0001
    if t<=(.1 if k=='L' else .23) or t>=(.77 if k=='L' else .9):
     expected=V([.215,.112,.158] if k=='L' else [-.218,.112,-.158])
     slip.append(norm(foot+V([root-(2.36 if t>.5 else 0),0,0])-expected))
   elif name!='Approach' or (j<=FPS//2 if k=='L' else j>=FPS//2):
    advance=.88*((1 if k=='R' else 0)-j/FPS) if name=='Approach' else 0
    expected=V([.215,.112,.158] if k=='L' else [-.218,.112,-.158])
    slip.append(norm(foot-expected-V([0,0,advance])))
 assert max(bend)<75
 assert max(slip)<.0001
 print(name,count,'frames. Max step',round(peak,2),'deg. Peak palm bend',round(max(bend),1),'deg. Support ankle error',round(max(slip)*1000,5),'mm.')

