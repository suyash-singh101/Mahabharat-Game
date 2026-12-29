"""Offline UV layout only. Input is a sequence of independent triangle
meshes in the reference stance. stdout holds seam indices and charts."""
import sys
import numpy as np
import xatlas

def read(n,dtype='u4'):
    return np.frombuffer(sys.stdin.buffer.read(n*4),dtype=dtype)
def send(a):
    sys.stdout.buffer.write(np.ascontiguousarray(a).tobytes())
for _ in range(int(read(1)[0])):
    n,ni,res,pad=map(int,read(4))
    points=read(n*3,'f4').reshape((-1,3))
    indices=read(ni).reshape((-1,3))
    atlas=xatlas.Atlas()
    atlas.add_mesh(points,indices)
    charts=xatlas.ChartOptions()
    charts.max_iterations=2
    opts=xatlas.PackOptions()
    opts.resolution=res
    opts.padding=pad
    opts.bilinear=True
    atlas.generate(chart_options=charts,pack_options=opts)
    original,triangles,uv=atlas[0]
    assert atlas.atlas_count==1 and triangles.size==ni
    send(np.array([len(original),atlas.width,atlas.height,atlas.chart_count],dtype='u4'))
    send(original.astype('u4'))
    send(triangles.astype('u4'))
    send(uv.astype('f4'))

