"""Kratos weapon-pose layers, contact fit and the inside of the dhal."""
from tailoring import *
from scipy.spatial.transform import Slerp
from scipy.ndimage import gaussian_filter1d

clips=['0018','0035','0569','0052','0056','0136','1199','1202','1198','1200','0761','1207','1209','0758','0051','0053','0054','0059','0060','0135']
anchors={'Right':np.array([.030,.101,.007]),'Left':np.array([-.030,.101,.007])}
swordAxis=unit([.042,.211,-.976])
shieldAxis=unit([-.042,.167,-.985])
def mount(M,sword):
 if sword:
  rot=R.from_rotvec(np.deg2rad([0,1.20,0])).as_matrix()@M
  return tform(anchors['Right']-rot@vec(0,-.05,-.026),rot)
 rot=R.from_rotvec(np.deg2rad([-6,0,0])).as_matrix()@M*.924*1.035
 return tform(anchors['Left']+rot@vec(.014,-.032,.095),rot)
def tform(p,q):
 a=np.eye(4);a[:3,:3]=q;a[:3,3]=p
 return a

class Grip:
 def __init__(self,G,k,bank):
  self.names=[n['name']for n in G['nodes']]
  self.bank=bank
  self.par={i:t for t,n in enumerate(G['nodes']) for i in n.get('children',[])}
  self.k=k
  self.base=dict(zip(bank['0018_rot_joints'],bank['0018_rot'][0]))
  self.deltas={}
  for side,wep,fist in [('Right','0566','0561'),('Left','0558','0553')]:
   # Local additive rotations in the bank. The translation deltas are zero.
   assert abs(bank[wep+'_trans']).max()<1e-5
   curl=dict(zip(bank[fist+'_rot_joints'],bank[fist+'_rot'][0]))
   for idx,r in zip(bank[wep+'_rot_joints'],bank[wep+'_rot'][0]):
    n=self.names[idx]
    if idx not in self.base:
     m=np.linalg.inv(k[self.names[self.par[idx]]])@k[n]
     self.base[idx]=R.from_matrix(m[:3,:3]).as_quat()
    strength=next((x for label,x in [('Index',.026),('Middle',.054),('Ring',.14),('Pinky',.25),('Thum',.03)]if label in n),0.)
    self.deltas[int(idx)]=(side,Slerp([0,1],R.from_quat([r,curl.get(idx,r)])),strength)
 def layered(self,i,load):
  side,curve,amount=self.deltas[i]
  q=(R.from_quat(self.base[i])*curve(amount*(.58+.70*np.asarray(load)))).as_quat()
  return q
 def rotations(self,tag):
  bank=self.bank
  raw=bank[tag+'_rot'];ids=bank[tag+'_rot_joints']
  # The wrist angular velocity supplies the pressure envelope. No manual
  # contact times, foreign mocap or feedback from the previous frame.
  force={}
  for side in ['Right','Left']:
   w=raw[:,list(ids).index(self.names.index('JO'+side+'Wrist1'))]
   speeds=(R.from_quat(w[:-1]).inv()*R.from_quat(w[1:])).magnitude()*30
   force[side]=np.clip(gaussian_filter1d(np.r_[speeds,speeds[-1]],1.25)/8.,0,1)
  out={}
  for i,qs in zip(ids,raw.transpose(1,0,2)):
   if i not in self.deltas:out[int(i)]=qs
  for i,(side,_,_) in self.deltas.items():
   out[i]=self.layered(i,force[side])
  return out
 def local(self,side,load):
  W=self.names.index('JO'+side+'Wrist1')
  cache={W:np.eye(4)}
  def frame(i):
   if i in cache:return cache[i]
   p=self.par[i];m=np.linalg.inv(self.k[self.names[p]])@self.k[self.names[i]]
   if i in self.deltas:m[:3,:3]=R.from_quat(self.layered(i,load)).as_matrix()
   cache[i]=frame(p)@m
   return cache[i]
  for i,(s,*_) in self.deltas.items():
   if s==side:frame(i)
  return cache
 def glove(self,g,buf,gv,arms,hand):
  # Reuse the donor's complete hand topology and bone weights. Split at an
  # existing edge under each bracer so the leather is watertight at the wrist.
  src=arms['attributes'];p=gv(src['POSITION']).astype(float);j=gv(src['JOINTS_0']);w=gv(src['WEIGHTS_0'])
  faces=gv(arms['indices']).reshape(-1,3)
  select=np.zeros(len(p),bool);color=np.full_like(p,.8)
  for side,axis in [('Right',swordAxis),('Left',shieldAxis)]:
   key='JO'+side+'Wrist1';W=np.linalg.inv(self.k[key])
   v=p@W[:3,:3].T+W[:3,3]
   sel=(v[:,1]>-.063)&(norm(v)<.27)
   select|=sel
   frame=self.local(side,.46)
   mats=np.repeat(W[None],1458,axis=0)
   for i,m in frame.items():mats[i]=m@np.linalg.inv(self.k[self.names[i]])
   # Solve the soft leather's compression in the palm, then invert the
   # weighted skinning transform to bring it back to bind space.
   H=(mats[j[sel]]*w[sel,:,None,None]).sum(axis=1)
   local=(H[:,:3,:3]@p[sel,:,None])[:,:,0]+H[:,:3,3]-anchors[side]
   z=local@axis;rad=local-z[:,None]*axis;r=norm(rad)
   radius=.01745+.015*z if side=='Right' else .0166+0*z
   offset=np.maximum(0,radius-r-.0006)*smooth((.078-abs(z))/.012)
   delta=unit(rad)*offset[:,None]
   p[sel]+=(np.linalg.pinv(H[:,:3,:3],rcond=.18)@delta[:,:,None])[:,:,0]
   # Glazed knuckles and darker palm. A gold-edged seam at the cuff.
   back=smooth((v[sel,0]*(-1 if side=='Right' else 1)+.01)/.04)
   wear=.62+.40*back-.31*(1-smooth((r-.015)/.02))
   edge=np.abs(v[sel,1]+.018)
   color[sel]=np.where((edge<.004)[:,None],srgb('cd8d42'),srgb('71412b')*wear[:,None])
  f=select[faces].all(1)
  out=dict(POSITION=attr(g,buf,p),NORMAL=attr(g,buf,normal(p,faces)),COLOR_0=attr(g,buf,color))
  for key in ['WEIGHTS_0','JOINTS_0']:out[key]=attr(g,buf,gv(src[key]),key=='JOINTS_0')
  return dict(attributes=out,material=hand,indices=attr(g,buf,faces[f].reshape(-1,1),True)),faces[~f]

def hardware(g,B,node,mat,sword,gold,hide):
 # Both hilts have a solid core. The sword gets a wound cord and the shield
 # has a double-riveted crossbar with two brackets reaching its inner plate.
 prim=g['meshes'][g['nodes'][node]['mesh']]['primitives']
 def pipe(path,radius,material,sides=16):
  path=V(path);t=unit(np.gradient(path,axis=0))
  x=unit(np.cross(t[0],np.eye(3)[np.argmin(abs(t[0]))]))
  pts=[];fs=[];n=len(path)
  for i,(p,d) in enumerate(zip(path,t)):
   x=unit(x-d*(x@d));y=np.cross(d,x)
   for j in range(sides):
    angle=j*tau/sides
    pts.append(p+radius*(cos(angle)*x+sin(angle)*y))
    if i:
     a=(i-1)*sides+j;b=(i-1)*sides+(j+1)%sides
     fs.extend([(a,b,a+sides),(a+sides,b,b+sides)])
  for j in range(1,sides-1):
   h=(n-1)*sides;fs.extend([(0,j+1,j),(h,h+j,h+j+1)])
  pts=V(pts);fs=V(fs)
  prim.append(dict(material=material,attributes=dict(POSITION=attr(g,B,pts),NORMAL=attr(g,B,normal(pts,fs))),indices=attr(g,B,fs.reshape(-1,1),True)))
 if sword:
  a=vec(0,-.05,-.026);axis=unit([.03301,.19621,.020302])
  u=unit(np.cross(axis,[1,0,0]));v=np.cross(axis,u)
  path=lambda z,theta:a+z*axis+(.0176+.015*z)*(cos(theta)*u+sin(theta)*v)
  pipe([path(z,z*710) for z in np.linspace(-.081,.087,420)],.00116,hide,7)
  for z in [-.082,-.075,.072,.079,.087]:
   pipe([path(z,t) for t in np.linspace(0,tau,41)],.00165,gold,8)
 else:
  a=(np.linalg.inv(mat)@np.r_[anchors['Left'],1])[:3]
  axis=np.linalg.solve(mat[:3,:3],shieldAxis)
  p,q=a-.081*axis,a+.075*axis
  pipe([p,q],.01725,hide,24)
  for s in [p,q]:
   pipe([s-[0,0,.008],s*[1,1,0]+[0,0,.018]],.012,gold)
   pipe([s*[1,1,0]-[0,0,.015],s*[1,1,0]+[0,0,.011]],.024,gold,24)
   pipe([s-.006*axis,s+.006*axis],.021,gold,24)

