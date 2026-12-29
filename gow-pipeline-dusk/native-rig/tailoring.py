"""Geometry and glTF helpers for fitting Abhimanyu's costume in the native bind frame.
All pattern dimensions are in millimetres. Geometry is written to glTF in metres.
"""
import sys,os,math,struct,json
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.interpolate import PchipInterpolator
from collections import defaultdict
os.chdir(Path(__file__).resolve().parent.parent)

from extract import read
from math import cos,sin,pi,exp,sqrt,atan2
tau=2*pi
V=np.asarray
def norm(v):return np.linalg.norm(v,axis=-1)
def unit(v):return V(v)/np.maximum(np.expand_dims(norm(v),-1),1.e-10)
def smooth(x):
 t=np.clip(x,0,1);return t*t*(3-2*t)
def tilt(d):return R.from_euler('y',d,degrees=True)
def vec(a,b,c):return V([a,b,c],dtype=float)
def bytesof(path):
 b=Path(path).read_bytes()
 return bytearray(b[28+struct.unpack_from('<I',b,12)[0]:])
def save(g,raw,dest):
 raw+=b'\0'*(-len(raw)%4)
 g['buffers'][0]['byteLength']=len(raw)
 doc=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
 doc+=b' '*(-len(doc)%4)
 Path(dest).write_bytes(struct.pack('<4s4I',b'glTF',2,len(raw)+len(doc)+28,len(doc),0x4e4f534a)+doc+struct.pack('<II',len(raw),0x004e4942)+raw)
def buf(g,raw,data):
 raw+=b'\0'*(-len(raw)%4)
 i=len(g['bufferViews']);g['bufferViews'].append(dict(buffer=0,byteOffset=len(raw),byteLength=len(data)));raw.extend(data)
 return i
def attr(g,raw,v,integer=False):
 v=V(v);v=v.reshape(len(v),-1)
 n=v.shape[1]
 acc=dict(bufferView=buf(g,raw,v.astype('<u2' if integer and v.max()<65536 else '<u4' if integer else '<f4').tobytes()),componentType=(5123 if v.max()<65536 else 5125) if integer else 5126,count=len(v),type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[n])
 if n==3 or n==1:acc.update(min=v.astype('f').min(0).tolist(),max=v.astype('f').max(0).tolist())
 g['accessors'].append(acc)
 return len(g['accessors'])-1
def normal(p,f):
 a,b,c=p[f].transpose((1,0,2));v=np.cross(b-a,c-a);n=np.zeros_like(p,dtype='d')
 for i in range(3):np.add.at(n,f[:,i],v)
 n=unit(n);n[norm(n)<.5]=[0,0,1];return n
def weights(v):
 ix=(-v).argsort(1)[:,:4];vals=np.take_along_axis(v,ix,axis=1)
 assert vals.sum(1).min()>.01
 return ix,vals/vals.sum(1,keepdims=True)
def primitive(g,b,P,F,W,UV,C,M):
 p=V(P)*.001;f=V(F).reshape(-1,3).astype(int)
 assert np.isfinite(p).all() and f.max()<len(p) and f.min()>=0
 ix,s=weights(V(W))
 args={'POSITION':p,'NORMAL':normal(p,f),'TEXCOORD_0':V(UV),'COLOR_0':V(C).clip(0,1),'JOINTS_0':ix,'WEIGHTS_0':s}
 return dict(attributes={key:attr(g,b,v,key=='JOINTS_0') for key,v in args.items()},indices=attr(g,b,f.reshape(-1,1),True),material=M)
def srgb(c):
 v=np.array([int(c[i:i+2],16) for i in range(0,6,2)])/255.;return np.where(v<.04045,v/12.92,((v+.055)/1.055)**2.4)
class Loom:
 def __init__(self,names):
  self.names=names
  self.sets=defaultdict(lambda:[[],[],[],[],[]])
 def bone(self,*pairs):
  w=np.zeros(len(self.names))
  for i in range(0,len(pairs),2):w[self.names.index(pairs[i])]+=pairs[i+1]
  return w
 def surface(self,m,p,w,c,uv,f):
  if not len(f):return
  ps,fs,ws,ts,cs=self.sets[m]
  fs.extend(V(f)+len(ps));ps.extend(p);ws.extend(w);ts.extend(uv);cs.extend(c)
 def grid(self,m,a,b,fn,flip=False,loop=True):
  # Columns around a ring, rows ascending.
  p=[];w=[];c=[];t=[];f=[];stride=a if loop else a+1
  for j in range(b+1):
   for i in range(stride):
    u=i/a;v=j/b
    q,wt,rgb,*uv=fn(u,v)
    p.append(q);w.append(wt);c.append(rgb);t.append(uv[0] if uv else [u,v])
    if i<a and j<b:
     k=i+j*stride;l=(i+1)%stride+j*stride
     f.extend([[k,l,l+stride],[k,l+stride,k+stride]])
  self.surface(m,p,w,c,t,V(f)[:,::-1] if flip else f)
 def string(self,m,points,radius,tint,rings=7,aspect=1):
  p=V([a[0] for a in points]);w=V([a[1] for a in points])
  d=unit(np.gradient(p,axis=0));a=vec(0,0,1) if abs(d[0,2])<.82 else vec(1,0,0)
  xs=[];zs=[]
  for v in d:
   z=unit(np.cross(a,v));a=unit(np.cross(v,z));xs.append(a);zs.append(z)
  def fn(u,v):
   i=round(v*(len(p)-1));r=radius(v) if callable(radius) else radius
   return p[i]+r*(sin(tau*u)*xs[i]+cos(tau*u)*aspect*zs[i]),w[i],tint*(.91+.09*cos(tau*u)),[u,v]
  self.grid(m,rings,len(p)-1,fn)
 def jewel(self,m,pt,wt,tint,x,y,z,n=10,rows=6,orient=np.eye(3)):
  def fn(u,v):
   a,b=u*tau,(v-.5)*3.09
   q=orient@vec(x*cos(b)*sin(a),y*sin(b),z*cos(b)*cos(a))
   return pt+q,wt,tint*(.72+.26*sin(b))
  self.grid(m,n,rows,fn)
 def parts(self,g,b,mat):
  return [(k,primitive(g,b,*s,mat[k])) for k,s in sorted(self.sets.items())]

