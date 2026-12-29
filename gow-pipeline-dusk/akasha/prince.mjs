// Sculpt in the reference coordinate system. The eyes have separate,
// animated sockets and a tear line, so the rim is left in place. Move
// the attached surface normals with the cofactor of the deformation.
import * as T from 'three'
const {abs,exp}=Math
const {smoothstep}=T.MathUtils
const bell=(x,r)=>exp(-x*x/(r*r))
const V=()=>new T.Vector3()
const intensity=1.

function warp(p,out){
 const x=-p.x/.001085-2,y=1570.71-(p.y-.111765703)/.001085,z=-(p.z+.010651681)/.001085-9
 const u=abs(x)
 const face=smoothstep(z,6,72)
 const jaw=smoothstep(u,12,43)*bell(y-63,28)*smoothstep(z,-42,24)
 const chin=smoothstep(y,64,91)*bell(u-7,31)*face
 const alar=bell(y-29,13)*bell(u-12,11)*smoothstep(z,77,94)
 const bridge=bell(x-.54,11)*bell(y-13,24)*smoothstep(z,77,93)
 const lip=bell(y-60,10)*bell(u,22)*smoothstep(z,68,83)
 const socket=bell(u-32,19)*bell(y-2,8)
 const cheek=bell(u-37,19)*bell(y-21,13)*face
 const cheekPlane=bell(u-44,16)*bell(y-43,17)*face
 const furrow=bell(x-1,5)*bell(y-46,5)*face
 const brow=bell(u-24,21)*bell(y+13-.19*(25-u),8)*face
 const weight=(1.-.97*socket)*intensity
 const dx=x*(.072*jaw+.075*lip+.043*cheek)+.51*bridge-.63*chin
 const dy=1.7*chin+.62*jaw+1.26*alar-.68*brow+.013*x*face*bell(y-38,42)+1.48*lip*Math.tanh((y-60.5)/5.0)
 const dz=1.85*chin+1.64*lip+1.62*bridge+.59*alar+1.47*cheek-1.9*cheekPlane-.88*furrow+1.18*brow
 out.set(-dx,-dy,-dz).multiplyScalar(.001085*weight).add(p)
}
export function sculptPrince(g){
 const {position:p,normal:n}=g.attributes
 const normals=g.morphAttributes.normal
 const point=V(),next=V(),tmp=V(),before=V(),after=V(),q=V()
 const along=[V(),V(),V()],cofactor=new T.Matrix3()
 for(let i=0;i<p.count;i++){
   point.fromBufferAttribute(p,i)
   if(point.y<1.606||point.z>.087)continue
   warp(point,next)
   p.setXYZ(i,next.x,next.y,next.z)
   for(let k=0;k<3;k++){
    const u=along[k]
    tmp.copy(point)
    tmp.setComponent(k,tmp.getComponent(k)+.000024)
    warp(tmp,u)
    u.sub(next).multiplyScalar(1./.000024)
   }
   const [a,b,c]=along
   cofactor.set(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z).invert().transpose()
   before.fromBufferAttribute(n,i)
   after.copy(before).applyMatrix3(cofactor).normalize()
   n.setXYZ(i,after.x,after.y,after.z)
   for(const d of normals){
     q.fromBufferAttribute(d,i).add(before).applyMatrix3(cofactor).normalize().sub(after)
     d.setXYZ(i,q.x,q.y,q.z)
   }
 }
}
