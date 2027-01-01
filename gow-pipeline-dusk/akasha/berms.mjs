// Tessellate only the ground cells under a close shot on the outer
// wheelways. Both neighbours derive the split from the shared edge length.
// The 4 corners, diagonal and morphing back to the flat cell at the outside
// boundary are identical to the collision grid.
import * as T from 'three'
const {min,max,ceil,hypot,abs}=Math
const {smoothstep}=T.MathUtils
const subdivision=(metres,spacing)=>max(1,ceil(metres/spacing))
function cell(axis,stride,n,lo,x){
 let a=lo,b=n-lo-1
 while(b-a>1){
   const h=(a+b)>>1
   if(axis[h*stride]<=x)a=h
   else b=h
 }
 return a
}
const channels=['aBounds','aAlt','aSedA','aSedB','aSedC','aSlopeX','aSlopeZ','aSeam']
function patch(nx,nz,capacity,material){
 const pos=[],idx=[]
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
   const k=j*(nx+1)+i
   pos.push(i/nx,0,j/nz)
   if(i<nx&&j<nz)idx.push(k,k+nx+1,k+nx+2,k,k+nx+2,k+1)
 }
 const geom=new T.InstancedBufferGeometry()
 const n=pos.length/3
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geom.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(n*3),3))
 geom.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2))
 geom.setAttribute('aDatum',new T.Float32BufferAttribute(new Float32Array(n).fill(-1),1))
 geom.setAttribute('aSilt',new T.Float32BufferAttribute(new Float32Array(n*3),3))
 geom.setIndex(idx)
 const streams=channels.map(name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    a.setUsage(T.DynamicDrawUsage)
    geom.setAttribute(name,a)
    return a
 })
 geom.instanceCount=0
 const o=new T.Mesh(geom,material)
 o.name='Alluvial cut • '+nx+' by '+nz
 o.receiveShadow=true
 o.renderOrder=6
 o.frustumCulled=false
 o.visible=false
 o.matrixAutoUpdate=false
 return {capacity,o,geom,streams}
}

export function heave(earth,parts,width,rows,X,Z,soil){
 const {position,normal,aSilt}=earth.geometry.attributes
 const data=position.array
 const xs=data,zs=data.subarray(2)
 const n=normal.array,s=aSilt.array
 const mat=earth.material
 const cx=x=>cell(xs,3,width,X,x),cz=z=>cell(zs,3*width,rows,Z,z)
 const x=i=>xs[3*i],z=j=>zs[3*width*j]
 const batches=new Map()
 let previous='',visible=false
 const centre=new T.Vector3()
 function cut(left,right,bottom,top,step){
   const groups=new Map()
   for(let j=bottom;j<top;j++){
     const h=subdivision(z(j+1)-z(j),step)
     for(let i=left;i<right;i++){
       const w=subdivision(x(i+1)-x(i),step)
       // Snap to a shared set of edge lengths. This bounds the number
       // of drawings when a cut straddles the graded X and Z axes.
       const finer=n=>n<4?n:n<8?6:n<13?12:n<25?24:n<49?48:n<80?76:108
       const a=finer(w),b=finer(h),key=a+256*b
       let group=groups.get(key)
       if(!group){group={ix:[],a,b};groups.set(key,group)}
       group.ix.push(i+j*width)
     }
   }
   for(const {geom} of batches.values())geom.instanceCount=0
   for(const [key,{ix,a,b}] of groups){
      const count=ix.length
      let batch=batches.get(key)
      if(!batch||batch.capacity<count){
         if(batch){batch.o.removeFromParent();batch.geom.dispose()}
         batch=patch(a,b,Math.max(160,2**ceil(Math.log2(count*1.33))),mat)
         batches.set(key,batch);earth.add(batch.o)
      }
      const {geom,streams}=batch
      for(let i=0;i<count;i++){
        const k=ix[i],p=k*3,q=p+3*width
        streams[0].setXYZW(i,xs[p],zs[p],xs[p+3]-xs[p],zs[q]-zs[p])
        const col=k%width,row=(k-col)/width
        streams[7].setXYZW(i,+(col===left),+(col+1===right),+(row===bottom),+(row+1===top))
        streams[1].setXYZW(i,data[p+1],data[q+1],data[q+4],data[p+4])
        for(let j=0;j<3;j++)streams[2+j].setXYZW(i,s[p+j],s[q+j],s[q+j+3],s[p+j+3])
        streams[5].setXYZW(i,n[p],n[q],n[q+3],n[p+3])
        streams[6].setXYZW(i,n[p+2],n[q+2],n[q+5],n[p+5])
      }
      for(const attr of streams){
        attr.clearUpdateRanges();attr.addUpdateRange(0,4*count);attr.needsUpdate=true
      }
      geom.instanceCount=count
   }
   // Replace only the cells that this group covers. No coplanar overlap,
   // screen door, early-Z discard or changes to the ground height queries.
   for(const part of parts){
     const {i,j,w,h,detail}=part
     const l=max(i,left),r=min(i+w,right),u=max(j,bottom),v=min(j+h,top)
     part.sliced=false
     if(l>=r||u>=v)continue
     part.sliced=true
     // A moving cut can change a neighbouring tile without moving any
     // of this tile's edges. Keep its current index buffer in that case.
     if(part.left===l&&part.right===r&&part.bottom===u&&part.top===v)continue
     part.left=l;part.right=r;part.bottom=u;part.top=v
     const source=detail[0]
     // Alternate the two streams instead of rewriting the buffer the
     // GPU just submitted. Full rows preceding both cuts never change.
     const dest=part.spare??new T.BufferAttribute(source.array.slice(),1).setUsage(T.StreamDrawUsage)
     part.spare=part.open
     part.open=dest
     const prefix=(u-j)*w*6
     const start=min(prefix,dest.prefix??prefix)
     dest.prefix=prefix
     let count=start
     const copy=(lo,hi)=>{
       dest.array.set(source.array.subarray(lo,hi),count)
       count+=hi-lo
     }
     copy(start,prefix)
     for(let y=u;y<v;y++){
       const start=(y-j)*w*6
       copy(start,start+(l-i)*6)
       copy(start+(r-i)*6,start+w*6)
     }
     copy((v-j)*w*6,source.count)
     dest.clearUpdateRanges()
     if(count>start){
       dest.addUpdateRange(start,count-start)
       dest.needsUpdate=true
     }
     part.remaining=count
   }
 }
 function select(camera,options){
   const eye=camera?.position
   const limit=options.berms??.794
   if(!eye||!limit||camera.isOrthographicCamera)return false
   const r=hypot(eye.x,eye.z)
   if(r<18||r>163)return false
   const altitude=eye.y-soil.height(eye.x,eye.z)
   if(altitude>9.83||altitude<-.4)return false
   const reach=min(4.07,max(1.33,altitude*1.351))
   centre.setFromMatrixColumn(camera.matrixWorld,2).multiplyScalar(-reach).add(eye)
   const u=centre.x,v=centre.z
   // Remain inside the primary battlefield and away from the pressure
   // grid for the duel. Its diagonal is already finer than 22 mm.
   if(abs(u)>151||abs(v)>151||hypot(u,v)<26.)return false
   const l=cx(u-7.29),b=cz(v-7.29),right=cx(u+7.29)+1,top=cz(v+7.29)+1
   const spacing=.034/(options.bermDetail??1)
   const key=[l,b,right,top,spacing].join(':')
   if(key!==previous){
     cut(l,right,b,top,spacing)
     previous=key
   }
   const strength=smoothstep(hypot(u,v),26,36)*(1-smoothstep(altitude,3.12,9.83))
   soil.berm.value.set(u,v,strength*limit,0)
   for(const {o,geom} of batches.values())o.visible=geom.instanceCount>0
   visible=true
   return true
 }
 function restore(){
    if(!visible)return
    for(const {o} of batches.values())o.visible=false
    visible=false
 }
 return {select,restore}
}

export const bermVertex=/* glsl */`
 attribute vec4 aBounds,aAlt,aSedA,aSedB,aSedC,aSlopeX,aSlopeZ,aSeam;
 uniform vec4 uBerm;
 uniform sampler2D uRootMask;
 varying float vHeave;
 vec4 barycentric(vec2 local){
   float a=local.x,b=local.y;
   return vec4(1.-max(a,b),max(b-a,0.),min(a,b),max(a-b,0.));
 }
`

export const bermNormal=/* glsl */`
 // Join the uncut grid at precisely its vertices. Otherwise a straight
 // line broken into 108 edges can leave subpixel cracks along the
 // neighbouring single edge after perspective division and rounding.
 vec2 local=position.xz;
 if(aDatum<0.){
    vec2 stitch=step(local,vec2(.0))*aSeam.xz+step(vec2(1.),local)*aSeam.yw;
    local=mix(local,step(vec2(.5),local),stitch.yx);
 }
 vec4 bary=barycentric(local);
 vec3 objectNormal=normal;
 if(aDatum<0.){
    vec2 incline=vec2(dot(aSlopeX,bary),dot(aSlopeZ,bary));
    objectNormal=vec3(incline.x,sqrt(max(.00001,1.-dot(incline,incline))),incline.y);
 }
`

export const bermPosition=/* glsl */`
 vHeave=0.;
 vec3 deposit=aSilt;
 float datum=aDatum;
 if(aDatum<0.){
   vec2 xz=aBounds.xy+local*aBounds.zw;
   float radius=length(xz);
   mat2 frame;
   float edge;
   vec2 uv=travel(xz,radius,frame,edge);
   vec2 range=abs(xz-uBerm.xy);
   float nearby=(1.-smoothstep(4.016,6.378,max(range.x,range.y)))*uBerm.z;
   float fade=nearby*(1.-smoothstep(5.11,6.88,edge))*smoothstep(23.,34.,radius)*(1.-smoothstep(151.,164.,radius));
   vHeave=impression(uv,.822)*fade;
   transformed=vec3(xz.x,dot(aAlt,bary)+vHeave,xz.y);
   vec3 coordinates=vec3(xz*vec2(1.,-1.)/3.7,1.);
   vMapUv=(mapTransform*coordinates).xy;
   vNormalMapUv=(normalMapTransform*coordinates).xy;
   deposit=vec3(dot(aSedA,bary),dot(aSedB,bary),dot(aSedC,bary));
   datum=.42;
 }
`

