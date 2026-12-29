"""As-rigid-as-possible correction of the moving skin in saddle space.

A weighted frame prior prevents the thin surface from folding inside out
where the humerus changes direction. Hold each hoof, strap and the entire
head in their rigged pose. The coarse skeleton remains the runtime driver.
Reference: Sorkine and Alexa, As-Rigid-As-Possible Surface Modeling, 2007.
"""
import os
from pathlib import Path
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import splu


def polar(cov):
    u, _, v = np.linalg.svd(cov)
    r = u @ v
    neg = np.linalg.det(r) < 0
    if neg.any():
        u[neg, :, 2] *= -1
        r[neg] = u[neg] @ v[neg]
    return r


def mul(r, x):
    return np.einsum('nij,nj->ni', r, x)


def ease(x, a, b):
    u = np.clip((x-a)/(b-a), 0, 1)
    return u*u*(3-2*u)


with open('work/akash/legs.dat','rb') as f:
    num, nf, frames, nb = [int(n) for n in np.fromfile(f,'<u4',4)]
    def array(t, *shape):
        return np.fromfile(f, t, np.prod(shape)).reshape(shape)
    neutral = array('<f4', num, 3).astype('d')
    normal = array('<f4', num, 3).astype('d')
    tris = array('<u4', nf, 3)
    indices = array('<u2', num, 4)
    weights = array('<f4', num, 4).astype('d')
    poses = array('<f4', frames, nb, 4, 4).transpose(0,1,3,2).astype('d')
    assert f.read() == b''

x, y, z = neutral.T
bell = ease(y,.113,.193)*ease(y,1.569,1.336)*ease(z,-.69,-.492)
slip = ease(y,.47,1.)*ease(y,1.455,1.16)
# Tighten around the girth, where two breast straps cross the upper arm.
girth = np.exp(-((z+.032+.213*(y-1.38))/.095)**2)*ease(y,.825,.97)
skin = (.039+.372*slip)*(1-.576*girth)
affected = np.where(bell>.001)[0]
tri = tris[(bell[tris]>.001).any(axis=1)].astype('i')
print(len(affected), 'mobile of', num, 'vertices', len(tri), 'facets', flush=True)
a, b, c = tri.T
cross = np.cross(neutral[b]-neutral[a], neutral[c]-neutral[a])
area = np.linalg.norm(cross,axis=1)/2
lump = np.bincount(tri.flatten(), np.repeat(area/3,3), minlength=num)
i, j, k = (np.roll(tri,l,axis=1).flatten() for l in range(3))
cot = np.sum((neutral[i]-neutral[k])*(neutral[j]-neutral[k]),axis=1)/np.repeat(np.maximum(area,1e-12)*4,3)
edge = sparse.coo_matrix((cot, (i,j)),shape=(num,num)).tocsr()
edge = sparse.triu(edge+edge.T,k=1).tocoo()
i,j = edge.row,edge.col
w = np.clip(edge.data,.204,4.5)
e = neutral[i]-neutral[j]
# Sparse divergence restricted to the mobile vertices.
ids = np.arange(len(i))
d = sparse.coo_matrix((np.r_[w,-w],(np.r_[i,j],np.r_[ids,ids])),shape=(num,len(i))).tocsr()[affected]
ss = d.copy()
ss.data = np.abs(ss.data)
stiff = lump[affected]/np.square(skin[affected]*np.maximum(.011,bell[affected]))
extent = ss @ np.sum(e**2,axis=1)
lap = d @ sparse.coo_matrix((np.r_[np.ones(len(i)),-np.ones(len(i))],(np.r_[ids,ids],np.r_[i,j])),shape=(len(i),num)).tocsr()
system = (lap[:,affected]+sparse.diags(stiff)).tocsc()
linear = splu(system,permc_spec='MMD_AT_PLUS_A')
prior = float(os.environ.get('GUIDE','.026'))
passes = int(os.environ.get('PASSES','9'))
output, normals = [], []
for frame in range(frames):
    maps = np.einsum('nj,njkl->nkl',weights,poses[frame,indices,:3,:])
    mat = maps[:,:,:3]
    target = mul(mat,neutral)+maps[:,:,3]
    guide = polar(mat)
    local = guide.copy()
    now = target.copy()
    strain = []
    push = lap @ target
    for step in range(passes):
        field = d @ (.5*mul(local[i]+local[j],e))
        delta = linear.solve(field-push)
        now[affected] = target[affected]+delta
        deformed = now[i]-now[j]
        covariance = (ss @ (deformed[:,:,None]*e[:,None,:]).reshape(len(i),9)).reshape(-1,3,3)
        covariance += (prior*extent[:,None,None])*guide[affected]
        local[affected] = polar(covariance)
    newnorm = mul(local[affected],normal[affected])
    # Map displacement and unit normals through the inverse skin matrices.
    # Linear skinning will be applied after the terrain solve in WebGL.
    inv = np.linalg.inv(mat[affected])
    corrected = mul(inv,newnorm)
    corrected /= np.maximum(1.e-9, np.linalg.norm(corrected,axis=1,keepdims=True))
    output.append(mul(inv,delta))
    normals.append(corrected-normal[affected])
    if frame%8 == 0:
        l = np.linalg.norm(e,axis=1)
        def peak(p):
            k = l>.004
            stretch = np.linalg.norm(p[i[k]]-p[j[k]],axis=1)/l[k]
            return np.round([stretch.max(),np.quantile(stretch,.99),(stretch>1.65).sum()],2)
        print(frame, peak(target), peak(now), 'max shift mm',round(1000*np.linalg.norm(delta,axis=1).max(),2),flush=True)

# Smooth the fitted deltas cyclically. Keep values only for moving tissue.
pos, norm = np.array(output), np.array(normals)
active = (np.abs(pos).max(axis=(0,2))>.000074) | (np.abs(norm).max(axis=(0,2))>.004)
location = affected[active].astype('<u2')
data = np.concatenate((pos[:,active,:],norm[:,active,:]),axis=2)
data = data*.7+.15*(np.roll(data,1,axis=0)+np.roll(data,-1,axis=0))
axis = np.maximum(np.abs(data).max(axis=(0,1))/32750.,1.e-9).astype('<f4')
packed = np.rint(data/axis).astype('<i2')
assert num<65536 and np.isfinite(data).all()
dst=Path(os.environ.get('CACHE','assets/Akasha/Fascia.bin'))
with dst.open('wb') as file:
    np.array([num,nf,frames,len(location)],dtype='<u4').tofile(file)
    axis.tofile(file)
    location.tofile(file)
    packed.tofile(file)
print('Stored', len(location), 'active vertices and',frames,'angular samples,',dst.stat().st_size,'bytes')
