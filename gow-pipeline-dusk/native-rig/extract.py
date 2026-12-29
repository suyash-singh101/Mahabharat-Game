"""Read world-space joint tracks from the supplied, unpacked GLBs."""
import numpy as np, json
from pathlib import Path
from scipy.spatial.transform import Rotation as R,Slerp



def read(f):
 B=open(f,'rb');B.seek(12);L=int.from_bytes(B.read(4),'little');B.seek(20);g=json.loads(B.read(L))
 def acc(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
  B.seek(28+L+v.get('byteOffset',0)+a.get('byteOffset',0))
  return np.fromfile(B, {5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}[a['componentType']],a['count']*size).reshape(-1,size)
 return g,acc


