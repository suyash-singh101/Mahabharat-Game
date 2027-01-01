// Attach a fibre ONCE, at its root. Sampling the eyelid delta at every
// point on its centreline stretched the longest inner hairs by 55%.
// Units at the fitting table are mm, +Y inferior and +Z anterior.
import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three'
import {counterGroom} from './filament-data.mjs'
import {ease,bell,clamp} from './math.mjs'
const {floor,abs,min,max,sqrt,sin,cos}=Math
const bucket=(x,y)=>floor(x/4)+128*floor(y/4)
const slot=new WeakMap()

// A small ray table shared by all grooms on one fitted face. Barycentric
// coordinates refer to the actual portrait triangles, not an ellipsoid.
export function atlas(face){
 if(slot.has(face))return slot.get(face)
 const g=face.geometry,p=g.attributes.position.array,I=g.index.array
 const native=face.isSkinnedMesh&&face.skeleton.bones.some(b=>b.name==='JoHead1')
 const sy=native?1000/1.085:1000,sx=native?-sy:sy
 const y0=native?.111765703:0,z0=native?-.010651681:0
 const bins=new Map(),screen=new Float32Array(p.length)
 for(let i=0;i<p.length;i+=3){
   screen[i]=p[i]*sx-2
   screen[i+1]=1570.71-(p[i+1]-y0)*sy
   screen[i+2]=(p[i+2]-z0)*sx-9
 }
 for(let q=0;q<I.length;q+=3){
   const a=3*I[q],b=3*I[q+1],c=3*I[q+2]
   const x=screen[a],y=screen[a+1],z=screen[a+2]
   if(z<5||y>107||y< -101)continue
   const u=screen[b]-x,v=screen[b+1]-y,s=screen[c]-x,t=screen[c+1]-y
   const det=u*t-v*s
   if(abs(det)<.0001)continue
   // Store only the triangle offset. The projected vertices are immutable
   // and the ray table is queried during fitting, never per hair per frame.
   const x0=floor((x+min(0,u,s))/4),x1=floor((x+max(0,u,s))/4)
   const y1=floor((y+max(0,v,t))/4)
   for(let j=floor((y+min(0,v,t))/4);j<=y1;j++)for(let i=x0;i<=x1;i++){
     const index=i+j*128
     if(!bins.has(index))bins.set(index,[])
     bins.get(index).push(q)
   }
 }
 function sample(x,y){
   let hit=null,depth=3
   for(const q of bins.get(bucket(x,y))||[]){
     const a=3*I[q],b=3*I[q+1],c=3*I[q+2]
     const ax=screen[a],ay=screen[a+1]
     const u=screen[b]-ax,v=screen[b+1]-ay,s=screen[c]-ax,t=screen[c+1]-ay
     const d=1/(u*t-v*s)
     const dx=x-ax,dy=y-ay
     const f=(t*dx-s*dy)*d,h=(u*dy-v*dx)*d,l=1-f-h
     if(min(l,f,h)<-.0001)continue
     const z=screen[a+2]*l+screen[b+2]*f+screen[c+2]*h
     if(z<depth)continue
     hit={a,b,c,l,f,h,x,y,z}
     depth=z
   }
   return hit
 }
 const data={sample,sx:sx/1000,sy:sy/1000,rest:p}
 slot.set(face,data)
 return data
}

// Only interpolate displacements at the triangle corners used by the groom.
// This includes the original expression deltas AND the lab's corrective
// fields, after contact. Bilateral muscle asymmetries reach the follicles.
export function attachments(face,bind,roots){
 const pieces=new Map(),unique=[]
 const pick=i=>{
   if(!pieces.has(i)){pieces.set(i,unique.length*3);unique.push(i)}
   return pieces.get(i)
 }
 const links=roots.map(({a,b,c,l,f,h,start,end})=>({a:pick(a),b:pick(b),c:pick(c),l,f,h,start,end}))
 const ids=Int32Array.from(unique),offsets=new Float32Array(3*ids.length)
 const src=face.geometry.morphAttributes.position.map(a=>a.array)
 const {sx,sy,rest}=bind
 return function update(out,p){
   const pose=face.geometry.attributes.position.array,W=face.morphTargetInfluences
   for(let i=0;i<ids.length;i++){
     const j=ids[i]
     let x=pose[j]-rest[j],y=pose[j+1]-rest[j+1],z=pose[j+2]-rest[j+2]
     for(let k=0;k<src.length;k++){
       const w=W[k]
       if(!w)continue
       const arr=src[k]
       x+=arr[j]*w;y+=arr[j+1]*w;z+=arr[j+2]*w
     }
     offsets[i*3]=x*sx;offsets[i*3+1]=y*sy;offsets[i*3+2]=z*sx
   }
   const data=out.array
   for(const {a,b,c,l,f,h,start,end} of links){
     const x=offsets[a]*l+offsets[b]*f+offsets[c]*h
     const y=offsets[a+1]*l+offsets[b+1]*f+offsets[c+1]*h
     const z=offsets[a+2]*l+offsets[b+2]*f+offsets[c+2]*h
     for(let i=start;i<end;i+=3){
       data[i]=p[i]+x;data[i+1]=p[i+1]+y;data[i+2]=p[i+2]+z
     }
   }
   out.needsUpdate=true
 }
}

export function bindBrows(mesh,face){
 const source=mesh.geometry,attr=source.attributes
 const {position:p,fibre}=attr
 if(!fibre)return null
 const bind=atlas(face)
 const rest=p.array.slice(),axis=attr.fibreAxis.array.slice()
 const g=new BufferGeometry()
 g.index=source.index
 g.attributes={...attr}
 const roots=[]
 for(let i=0,end;i<p.count;i=end){
   end=i+2
   while(end<p.count&&fibre.getW(end)>.0001)end+=2
   let root
   for(let j=i;j<end;j+=2){
     const x=p.getX(j)*1000,y=1655.71-p.getY(j)*1000
     const u=abs(x),s=fibre.getW(j)
     // Keep the cast's irregular, tapered outline. Re-bed the very
     // lowest roots just above the mobile lid fold, not inside its arc.
     const arch=bell(u-21,20)
     const y1=y-arch*(.28+.62*max(0,y+11.64))
     const r=bind.sample(x,y1)
     if(!r)continue
     if(j===i)root=r
     const lift=-.126+.167*cos(i*.315)+1.27*sin(s*2.39)+.186*sin(2.4*s+i*.161)
     for(let k=j;k<j+2;k++){
       rest[3*k+1]=(1655.71-y1)*.001
       rest[3*k+2]=(r.z+lift)*.001
     }
   }
   if(!root)continue
   roots.push({...root,start:i*3,end:end*3})
   for(let j=i;j<end;j+=2){
     const a=max(i,j-2)*3,b=min(end-2,j+2)*3
     const dx=rest[b]-rest[a],dy=rest[b+1]-rest[a+1],dz=rest[b+2]-rest[a+2]
     const n=1/sqrt(dx*dx+dy*dy+dz*dz+1.e-16)
     for(let k=j;k<j+2;k++){axis[k*3]=dx*n;axis[k*3+1]=dy*n;axis[k*3+2]=dz*n}
   }
 }
 const update=attachments(face,bind,roots),cancel=counterGroom(mesh)
 const position=new BufferAttribute(rest.slice(),3).setUsage(DynamicDrawUsage)
 const direction=new BufferAttribute(axis,3)
 g.setAttribute('position',position)
 g.setAttribute('fibreAxis',direction)
 g.userData.bindPosition=new BufferAttribute(rest,3)
 g.name='Brow • follicle anchors'
 function pose(){mesh.geometry=g;update(position,rest);cancel?.(position.array)}
 function restore(){if(mesh.geometry===g)mesh.geometry=source}
 function dispose(){
   restore()
   g.index=null;g.attributes={position,fibreAxis:direction};g.dispose()
 }
 return {pose,restore,dispose,keys:['follicles'],count:roots.length}
}
