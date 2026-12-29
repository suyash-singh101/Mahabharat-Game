// The full grid is the canonical pressure and collision surface. Work
// in its integer coordinates for every draw, including the coarsest shot.
// Tiles share the original attributes. A 1-cell perimeter never changes,
// so two adjacent patches may independently select their resolutions.
import * as T from 'three'
import {heave} from './berms.mjs'
const {floor,round,max,min,abs}=Math
function meshIndices(width,i,j,w,h,step){
 const ix=[]
 const nx=max(1,floor(w/step)),nz=max(1,floor(h/step))
 const vert=(a,b)=>i+a+width*(j+b)
 for(let row=0;row<nz;row++){
  const z=round(row*h/nz),v=round((row+1)*h/nz)
  for(let col=0;col<nx;col++){
   const x=round(col*w/nx),u=round((col+1)*w/nx)
   const a=vert(x,z),b=vert(x,v),c=vert(u,v),d=vert(u,z)
   if(step===1||x>0&&z>0&&u<w&&v<h){
    ix.push(a,b,c,a,c,d)
    continue
   }
   const root=vert(floor((u+x)*.5),floor((v+z)*.5))
   // Fan only the cells that meet a tile edge. Keep the diagonal and
   // winding of the contact sampler everywhere else.
   if(!x)for(let p=a;p<b;p+=width)ix.push(p,p+width,root)
   else ix.push(a,b,root)
   if(v===h)for(let p=b;p<c;p++)ix.push(p,p+1,root)
   else ix.push(b,c,root)
   if(u===w)for(let p=c;p>d;p-=width)ix.push(p,p-width,root)
   else ix.push(c,d,root)
   if(!z)for(let p=d;p>a;p--)ix.push(p,p-1,root)
   else ix.push(d,a,root)
  }
 }
 return new T.Uint32BufferAttribute(ix,1)
}

export function fields(earth,width,edge,soil){
 const g=earth.geometry,p=g.attributes.position,rows=p.count/width
 const parts=[]
 function split(n,q){
  const count=max(1,round(n/92))
  return Array.from({length:count+1},(_,i)=>q+round(n*i/count))
 }
 let x=0,z=0
 while(p.getX(x)<-edge&&x<width)x++
 while(p.getZ(z*width)<-edge&&z<rows)z++
 if(p.getX(x)!==-edge||p.getZ(z*width)!==-edge)throw Error('Incorrect ground axes')
 const xs=split(width-1-2*x,x),zs=split(rows-1-2*z,z)
 const lo=new T.Vector3(),hi=new T.Vector3()
 let full=0
 for(let row=0;row+1<zs.length;row++)for(let col=0;col+1<xs.length;col++){
  const i=xs[col],j=zs[row],w=xs[col+1]-i,h=zs[row+1]-j
  const geo=new T.BufferGeometry()
  geo.userData.regional=true
  geo.attributes={...g.attributes}
  lo.fromBufferAttribute(p,j*width+i)
  hi.fromBufferAttribute(p,(j+h)*width+i+w)
  let bottom=Infinity,top=-Infinity,spacing=0
  for(let a=j;a<=j+h;a++)for(let b=i;b<=i+w;b++){
   const k=a*width+b,y=p.getY(k)
   bottom=min(y,bottom)
   top=max(y,top)
   if(b>i)spacing=max(spacing,p.getX(k)-p.getX(k-1))
   if(a>j)spacing=max(spacing,p.getZ(k)-p.getZ(k-width))
  }
  lo.y=bottom-.032
  hi.y=top+.016
  const box=geo.boundingBox=new T.Box3(lo.clone(),hi.clone())
  geo.boundingSphere=box.getBoundingSphere(new T.Sphere())
  const strides=spacing>.24?[1]:spacing>.057?[1,2,4]:[1,2,4,8,16]
  const detail=strides.map(s=>meshIndices(width,i,j,w,h,s))
  geo.setIndex(detail[0])
  full+=geo.index.count
  const o=new T.Mesh(geo,earth.material)
  o.name='Loam • pressure grid'
  o.receiveShadow=true
  // Ground.onBeforeRender uploads boot contacts before the first patch.
  o.renderOrder=6
  o.visible=false
  o.frustumCulled=false
  o.matrixAutoUpdate=false
  earth.add(o)
  parts.push({o,box,spacing,detail,geo,i,j,w,h})
 }
 if(full!==g.index.count)throw Error('Incomplete soil tiling')
 const relief=heave(earth,parts,width,rows,x,z,soil)
 let drawing=false
 const restore=()=>{
  if(!drawing)return
  relief.restore()
  for(const {o} of parts)o.visible=false
  g.setDrawRange(0,Infinity)
  drawing=false
 }
 const error=[0,.00621,.0153,.0337,.095]
 earth.renderOrder=5
 earth.userData.terrain={
  select(frustum,eye,pitch,options,camera){
   if(!earth.visible||options.fields===false)return
   g.setDrawRange(0,0)
   drawing=true
   const weight=options.pixelError===0?0:options.fieldError??1
   const cut=relief.select(camera,options)
   for(const {o,box,spacing,detail,geo,sliced,open,remaining} of parts){
    if(!frustum.intersectsBox(box))continue
    o.visible=true
    if(cut&&sliced){
      geo.index=open;geo.setDrawRange(0,remaining);continue
    }
    geo.setDrawRange(0,Infinity)
    const unit=box.distanceToPoint(eye)*weight*pitch
    let k=0
    while(k+1<detail.length&&unit>error[k+1]*max(1,spacing/.025))k++
    geo.index=detail[k]
   }
  },
  restore
 }
}

