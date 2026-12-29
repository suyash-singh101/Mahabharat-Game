"""Fast orthographic mesh check. No GL context needed."""
from generate import *
import numba as nb
from PIL import Image,ImageDraw
import sys
@nb.njit(cache=False)
def rast(pos,tri,col,img,z):
 for i,j,k in tri:
  x,y,d=pos[i]
  xx,yy,dd=pos[j]
  u,v,h=pos[k]
  xmin=max(0,int(min(x,xx,u)));xmax=min(img.shape[1]-1,int(max(x,xx,u)+1))
  ymin=max(0,int(min(y,yy,v)));ymax=min(img.shape[0]-1,int(max(y,yy,v)+1))
  xx-=x;yy-=y;u-=x;v-=y;dd-=d;h-=d
  den=xx*v-yy*u
  if abs(den)<.001:continue
  nx=yy*h-dd*v;ny=dd*u-xx*h;nz=den
  fac=.43+.57*abs((-.25*nx-.65*ny+.71*nz)/np.sqrt(nx*nx+ny*ny+nz*nz))
  for px in range(xmin,xmax+1):
   for py in range(ymin,ymax+1):
    a=((px-x)*v-(py-y)*u)/den;b=(xx*(py-y)-yy*(px-x))/den
    if a<0 or b<0 or a+b>1:continue
    depth=d+dd*a+h*b
    if depth<z[py,px]:continue
    z[py,px]=depth
    for r in range(3):img[py,px,r]=min(255,col[r]*fac)

G,acc=read(hero);mat=G['materials']
N=G['nodes'];off=next(v for v in G['skins'])
blob=G['accessors'][off['inverseBindMatrices']]
with open(hero,'rb') as f:
 f.seek(12);L=int.from_bytes(f.read(4),'little')
 v=G['bufferViews'][blob['bufferView']];f.seek(28+L+v.get('byteOffset',0)+blob.get('byteOffset',0))
 inv=np.fromfile(f,np.float32,16*blob['count']).reshape(-1,4,4).transpose(0,2,1)
par={j:i for i,n in enumerate(N) for j in n.get('children',[])}
parts=[]
for i,n in enumerate(N):
 if 'mesh' not in n:continue
 for p in G['meshes'][n['mesh']]['primitives']:
  a=p['attributes']
  label=mat[p['material']]['name']
  color=V([227,158,75])
  if i in (26,27):color=V([255,171,126])
  if 'quilt' in n['name'] or i in [45,47]:color=V([58,92,138])
  if 'silk' in n['name']:color=V([207,68,33])
  if 'Hair' in n['name']:color=V([48,32,24])
  if 'Steel' in label:color=V([182,237,255])
  if 'glove' in label:color=V([151,77,49])
  p0=acc(a['POSITION']);ps=np.c_[p0,np.ones(len(p0))]
  skin=(acc(a['JOINTS_0']),acc(a['WEIGHTS_0'])) if 'JOINTS_0' in a else None
  parts.append((i,ps,acc(p['indices']).reshape(-1,3).astype(np.int32),color,skin))
def draw(c,j,yaw=-65,s=79,w=244,h=252):
 cache={}
 def matrix(i):
  if i in cache:return cache[i]
  n=N[i];k=n['name']
  M=np.eye(4);q=c['rotations'][k][j] if k in c['rotations'] else n.get('rotation',[0,0,0,1])
  M[:3,:3]=R.from_quat(q).as_matrix()*n.get('scale',[1,1,1])
  M[:3,3]=c['hips'][j] if k=='Hips' else local.get(k,n.get('translation',[0,0,0]))
  cache[i]=matrix(par[i])@M if i in par else M
  return cache[i]
 skinmat=np.array([matrix(i) for i in off['joints']])@inv
 out=np.zeros((h,w,3),dtype=np.uint8);out[:]=[45,56,72]
 z=np.full((h,w),-1e7)
 screen=R.from_euler('YX', [yaw,-8],degrees=True).inv().as_matrix()
 for i,ps,tri,col,sk in parts:
  if sk is not None:
   idx,wt=sk
   pp=sum(np.einsum('nij,nj->ni',skinmat[index,:3],ps)*wt[:,u:u+1] for u,index in enumerate(idx.T))
  else:pp=ps@matrix(i)[:3].T
  pts=(pp-[0,1.33,.32])@screen.T*[s,-s,s]+[w/2,h/2,0]
  rast(np.ascontiguousarray(pts),tri,col,out,z)
 return Image.fromarray(out)
if __name__=='__main__':
 d=json.load(open('hero.json'))['clips']
 sheet=Image.new('RGB',(244*6,252*5))
 for y,(k,indices) in enumerate([('Slash',[0,22,29,33,39,52]),('Heavy',[15,34,41,45,51,62]),('Block',[17,30,37]),('Dodge',[12,29,40]),('Approach',[0,12,22,30,45,54]),('Evade',[7,15,23,30,45,53])]):
  for x,j in enumerate(indices):
   im=draw(d[k],j,int(sys.argv[1]))
   ImageDraw.Draw(im).text((7,7),f'{k} {j}')
   sheet.paste(im,((x+(3 if y==3 else 0))*244,(y-int(y>=3))*252))
 sheet.save('pose'+sys.argv[1]+'.jpg',quality=93)

