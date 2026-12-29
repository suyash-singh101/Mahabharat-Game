"""Generate a disk quadrature for occluder silhouette edges.

An ideal straight edge sees the CDF of projections of the unit disk. Under
translations, integral of the squared CDF error is the energy distance of
the distributions on that line, up to a constant. Integrating orientations
turns the projected distance into a multiple of Euclidean distance. Thus
only a precomputed radial potential and pairwise distances are needed.
"""
import math
import numpy as np
from scipy import optimize,interpolate,special
from pathlib import Path

# Ring-averaged distances via the complete elliptic integral of second kind.
# Uniform solid angle can use uniform unit disc here since radius <.01 rad.
r=np.linspace(0,1.43,4097)
s=np.sqrt((np.arange(768)+.5)/768)
v=r[:,None]+s[None,:]
potential=interpolate.CubicSpline(r,(v*special.ellipe(4*r[:,None]*s[None,:]/v**2)).mean(axis=1)*(2/math.pi))

def vogel(n,angle=0.):
    k=np.arange(n-1)
    a=angle+k*math.pi*(3-math.sqrt(5))
    rad=np.sqrt((k+.82)/(n-1))
    return np.stack([rad*np.cos(a),rad*np.sin(a)],axis=1)

def points(x):
    return np.concatenate([np.zeros((1,2)),x.reshape((-1,2))])

def loss(x):
    p=points(x)
    n=len(p)
    r=np.linalg.norm(p,axis=1)
    diff=p[:,None,:]-p[None,:,:]
    d=np.linalg.norm(diff,axis=2)
    cost=2*potential(r).mean()-d.mean()
    grad=(p*(potential(r,1)/np.maximum(r,1e-9))[:,None]-(diff/np.maximum(d[:,:,None],1e-9)).mean(axis=1))*2/n
    return cost,grad[1:].ravel()

def assess(x):
    p=points(x)
    angles=np.arange(180)*math.pi/180
    axes=np.stack([np.cos(angles),np.sin(angles)],axis=0)
    slopes=np.sort(p @ axes,axis=0)
    # Each texel covers part of the edge. Measure the area vs. analytic
    # projection for a thin line shifted through the penumbra.
    center=np.linspace(-1,1,301)
    expected=.5+(np.arcsin(center)+center*np.sqrt(1-center**2))/math.pi
    results=[]
    for ramp in [0.001,.055,.171]:
        s=(center[None,None,:]-slopes[:,:,None])/ramp
        actual=np.clip(.5+.5*s,0,1).mean(axis=0)
        delta=np.abs(expected-actual)
        results.extend((np.mean(delta**2)**.5,np.percentile(delta,99)))
    return np.round(np.array(results)*100,3)
def solve(n):
    best=None
    for i in range(5):
        x=vogel(n).reshape(-1)
        x+=np.random.default_rng(i).normal(size=x.shape)*.04*i
        res=optimize.minimize(loss,x,jac=True,method='L-BFGS-B',bounds=[(-1,1)]*len(x),options={'ftol':1e-16,'gtol':1e-9,'maxiter':170})
        if best is None or res.fun<best.fun:best=res
    print(n,'baseline RMS & P99 percent',assess(vogel(n)),'fit',assess(best.x))
    return best.x.reshape((-1,2))

def formatArray(name,p):
    return f'const vec2 {name}[{len(p)}]=vec2[{len(p)}](\n  '+',\n  '.join(f'vec2({x:.6f},{y:.6f})' for x,y in p)+'\n);'
out=[formatArray('disk'+str(n),solve(n)) for n in [7,31]]
target=Path(__file__).with_name('sun-samples.mjs')
header=target.read_text().split(chr(96),1)[0]
target.write_text(header+chr(96)+'\n'+'\n\n'.join(out)+'\n'+chr(96)+'\n')
