"""Generate colour transform coefficients. No input picture or frame matching.

uv run --with opencolorio==2.6.0 --with numpy==2.4.6 gow-pipeline-dusk/akasha/tones.py
"""
from pathlib import Path
import numpy as np
import PyOpenColorIO as ocio
config=ocio.Config.CreateFromBuiltinConfig('cg-config-v5.0.0_aces-v2.1_ocio-v2.6')
folder=Path(__file__).resolve().parent.parent/'assets'/'Akasha'
N=65
d=np.arange(N,dtype=np.float32)/(N-1)
b,g,r=np.meshgrid(d,d,d,indexing='ij')
linear=(np.exp2(np.stack([r,g,b],axis=-1)*14)-1.)/256.
for display,label in [('sRGB - Display','D65'),('Display P3 - Display','P3')]:
    v=config.getDefaultView(display)
    print(display,v)
    transform=config.getProcessor('Linear Rec.709 (sRGB)',display,v,
                                  ocio.TRANSFORM_DIR_FORWARD).getDefaultCPUProcessor()
    table=np.ones((N,N,N,4),np.float32)
    values=linear.copy().reshape(-1,3)
    transform.applyRGB(values)
    table[...,:3]=np.clip(values.reshape(linear.shape),0,1)
    table=table.astype('<f2')
    assert np.isfinite(table).all()
    table.tofile(folder/(label+'.bin'))
    # Assess hardware trilinear sampling against OCIO for two decades of
    # chroma and a 16-stop range of correlated scene colours.
    rng=np.random.default_rng(47)
    p=rng.uniform(-11,5,(32000,1))+rng.uniform(-3.,1.,(32000,3))
    rgb=np.ascontiguousarray(np.exp2(p),dtype=np.float32)
    a=np.clip(np.log2(1+rgb*256)/14,0,1)*(N-1)
    i=np.minimum(a.astype('i'),N-2)
    f=a-i
    z=np.zeros_like(rgb)
    for u in np.ndindex(2,2,2):
        x,y,b=(i+u).T
        weight=np.prod(np.where(u,f,1-f),axis=1)
        z+=table[b,y,x,:3]*weight[:,None]
    transform.applyRGB(rgb)
    err=np.max(np.abs(np.clip(rgb,0,1)-z),axis=1)
    print('code errors (8-bit) median, p95, p99, worst',np.round(255*np.percentile(err,[50,95,99,100]),2))
