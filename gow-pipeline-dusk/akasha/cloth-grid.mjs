import {BufferAttribute,Vector3} from 'three'

// Separable B-spline sampling. There are four contributing knots on each
// axis. Process them on the short control columns first, then interpolate
// entire rows of coordinates. Accumulate in double up to the GPU buffer.
export function sampler(horizontal,vertical,width,height){
 const pitch=3*horizontal.length
 const rows=new Float64Array(pitch*height)
 const ranges=new Int32Array(horizontal.length+1),parts=[]
 for(let i=0;i<horizontal.length;i++){
   for(const [slot,weight] of horizontal[i])parts.push(slot,weight)
   ranges[i+1]=parts.length
 }
 const x=new Float64Array(parts)
 const starts=new Int32Array(vertical.length+1),coeff=[]
 for(let j=0;j<vertical.length;j++){
   for(const [slot,w] of vertical[j])coeff.push(slot*pitch,w)
   starts[j+1]=coeff.length
 }
 const y=new Float64Array(coeff)
 return function resample(points,attribute){
  const positions=attribute.array
  for(let j=0;j<height;j++){
   const row=j*width
   for(let i=0,k=j*pitch;i<horizontal.length;i++,k+=3){
    let a=0,b=0,c=0
    for(let s=ranges[i];s<ranges[i+1];s+=2){
     const point=points[row+x[s]],w=x[s+1]
     a+=w*point.x;b+=w*point.y;c+=w*point.z
    }
    rows[k]=a;rows[k+1]=b;rows[k+2]=c
   }
  }
  for(let j=0;j<vertical.length;j++){
   const base=j*pitch,lo=starts[j],hi=starts[j+1],s=hi-lo
   const a=y[lo],b=s>2?y[lo+2]:0,c=s>4?y[lo+4]:0,d=s>6?y[lo+6]:0
   const wa=y[lo+1],wb=s>2?y[lo+3]:0,wc=s>4?y[lo+5]:0,wd=s>6?y[lo+7]:0
   for(let i=0;i<pitch;i++)positions[base+i]=wa*rows[a+i]+wb*rows[b+i]+wc*rows[c+i]+wd*rows[d+i]
  }
 }
}

// Forged pieces also have packed float attributes. Share the cloth
// accumulator so making a large caparison doesn't block on several
// million individual BufferAttribute getters during startup.
export function indexedNormals(g){
 const {position:p,normal:n}=g.attributes
 const packed=a=>a?.itemSize===3&&!a.isInterleavedBufferAttribute&&!a.normalized&&a.array instanceof Float32Array
 if(!g.index||!packed(p)||n&&!packed(n))return g.computeVertexNormals()
 if(!n)g.setAttribute('normal',new BufferAttribute(new Float32Array(3*p.count),3))
 clothNormals(g)
}

// Area-weighted normals with the same winding and vertex order as the GPU
// fabric and piping. Both meshes have contiguous three-component attributes.
export function clothNormals(g){
 const p=g.attributes.position.array,n=g.attributes.normal.array,idx=g.index.array
 n.fill(0)
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
  const dx=p[c]-p[b],dy=p[c+1]-p[b+1],dz=p[c+2]-p[b+2]
  const ex=p[a]-p[b],ey=p[a+1]-p[b+1],ez=p[a+2]-p[b+2]
  const x=dy*ez-dz*ey,y=dz*ex-dx*ez,z=dx*ey-dy*ex
  n[a]+=x;n[a+1]+=y;n[a+2]+=z
  n[b]+=x;n[b+1]+=y;n[b+2]+=z
  n[c]+=x;n[c+1]+=y;n[c+2]+=z
 }
 for(let i=0;i<n.length;i+=3){
   const x=n[i],y=n[i+1],z=n[i+2],f=1/(Math.sqrt(x*x+y*y+z*z)||1)
   n[i]=x*f;n[i+1]=y*f;n[i+2]=z*f
 }
 g.attributes.normal.needsUpdate=true
}

export function fluting(U,L,wrap,g,depth){
 const row=3*(U+1)
 const foot=new Float32Array(row*3)
 const inverse=new Float64Array(L+1)
 for(let j=0;j<=L;j++)inverse[j]=.5*U/(wrap?1.32+.81*j/L:.205+.069*j/L)
 const q=new Vector3()
 return function pleat(guard){
  const p=g.attributes.position.array
  // Cache 3 rows so the stencil always sees the original samples, even
  // while a preceding row is being corrugated in place.
  for(let j=0;j<=L;j++){
   const prev=Math.max(0,j-1)%3*row,cur=j%3*row,next=Math.min(j+1,L)%3*row
   if(j===0)foot.set(p.subarray(0,row))
   if(j<L)foot.set(p.subarray((j+1)*row,(j+2)*row),next)
   const width=inverse[j]
   for(let i=0,k=j*row;i<=3*U;i+=3,k+=3){
    const a=cur+(i===0?wrap?3*(U-1):0:i-3)
    const b=cur+(i===3*U?wrap?3:i:i+3)
    const x=foot[b]-foot[a],y=foot[b+1]-foot[a+1],z=foot[b+2]-foot[a+2]
    const l=next+i,r=prev+i
    const u=foot[l]-foot[r],v=foot[l+1]-foot[r+1],w=foot[l+2]-foot[r+2]
    const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x
    const across=Math.sqrt(x*x+y*y+z*z)*width*((!wrap&&(i===0||i===3*U))?2:1)
    const h=Math.min(1,Math.max(0,(across-.82)*2.5))
    const fold=depth[(k/3)|0]*(1-.466*h*h*(3.-2.*h))/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
    const X=p[k]+Math.fround(nx*fold),Y=p[k+1]+Math.fround(ny*fold),Z=p[k+2]+Math.fround(nz*fold)
    p[k]=X;p[k+1]=Y;p[k+2]=Z
    if(j<2||!guard.near(X,Y,Z))continue
    q.set(X,Y,Z)
    if(guard.project(q,.004,0)){
      q.x-=X;q.y-=Y;q.z-=Z
      const scale=Math.min(1,.008/q.length())
      p[k]=X+q.x*scale;p[k+1]=Y+q.y*scale;p[k+2]=Z+q.z*scale
    }
   }
  }
 }
}
