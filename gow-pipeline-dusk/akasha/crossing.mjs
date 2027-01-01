// A swept strip over the true cutting edge. Find the earliest of all
// segment/triangle crossings between two 120 Hz poses. The point and its
// two material anchors survive changes of camera, skeleton and time step.
import * as T from 'three'
const V=(...p)=>new T.Vector3(...p)
const {min,max}=Math
const palette=[],inverse=new T.Matrix4(),peel=new T.Matrix4()
let positions=new Float64Array(0),flags=new Uint8Array(0)
const A=V(),B=V(),C=V(),P=V(),bary=V(),weights=V()
const ray=new T.Ray(),temp=V()
const box=new T.Box3(),slab=new T.Box3()

// Bound contiguous triangles, never individual corners. A blade can cross
// a face even when every vertex is outside the swept region. Preserve the
// original index order so coincident intersections keep their tie break.
const batches=new WeakMap()
export function prepareCrossing(g){
 const {position:p,skinIndex:j,skinWeight:w}=g.attributes
 const previous=batches.get(g),dynamic=g.userData.dynamicRange
 if(previous?.index===g.index&&previous.version===g.index.version&&
    previous.positions===p&&previous.joints===j&&previous.weights===w&&
    previous.dynamic===dynamic&&(dynamic||previous.pose===p.version))return previous.list
 const list=skinBlocks(g,g.index.array,384)
 batches.set(g,{index:g.index,version:g.index.version,positions:p,pose:p.version,joints:j,weights:w,dynamic,list})
 return list
}
export function skinBlocks(g,I,width){
 const {position:p,skinIndex:j,skinWeight:w}=g.attributes
 const list=[],dynamic=g.userData.dynamicRange
 const rest=new T.Box3(),point=V(),bones=new Set()
 for(let start=0;start<I.length;start+=width){
   const end=min(start+width,I.length)
   rest.makeEmpty();bones.clear()
   let fixed=!!dynamic||p.usage===T.StaticDrawUsage
   for(let k=start;fixed&&k<end;k++){
     const i=I[k]
     if(dynamic&&i*3>=dynamic[0]&&i*3<dynamic[0]+dynamic[1]){fixed=false;break}
     rest.expandByPoint(point.fromBufferAttribute(p,i))
     let sum=0
     for(let slot=0;slot<4;slot++){
       const weight=w.getComponent(i,slot)
       if(weight<0){fixed=false;break}
       if(weight)bones.add(j.getComponent(i,slot))
       sum+=weight
     }
     if(Math.abs(sum-1)>1e-6)fixed=false
   }
   list.push({start,end,bones:fixed?[...bones]:null,center:rest.getCenter(V()),half:rest.getSize(V()).multiplyScalar(.5)})
 }
 return list
}

// Linear blend skinning stays inside the convex hull of the joint boxes.
// Only reject a batch if every joint lies outside the same slab plane.
// Allow for small weight normalization errors, and always test moving
// cloth and unconstrained blends with the exact vertex calculation.
export function outside({bones,center:c,half:h},region,matrices){
 if(!bones)return false
 const {min:a,max:b}=region
 let mask=63
 for(const joint of bones){
   const m=matrices[joint].elements
   const x=m[0]*c.x+m[4]*c.y+m[8]*c.z+m[12]
   const y=m[1]*c.x+m[5]*c.y+m[9]*c.z+m[13]
   const z=m[2]*c.x+m[6]*c.y+m[10]*c.z+m[14]
   const dx=Math.abs(m[0])*h.x+Math.abs(m[4])*h.y+Math.abs(m[8])*h.z
   const dy=Math.abs(m[1])*h.x+Math.abs(m[5])*h.y+Math.abs(m[9])*h.z
   const dz=Math.abs(m[2])*h.x+Math.abs(m[6])*h.y+Math.abs(m[10])*h.z
   const pad=2e-6*(1+max(Math.abs(x)+dx,Math.abs(y)+dy,Math.abs(z)+dz))
   mask&=(x+dx+pad<a.x?1:x-dx-pad>b.x?2:0)|
         (y+dy+pad<a.y?4:y-dy-pad>b.y?8:0)|
         (z+dz+pad<a.z?16:z-dz-pad>b.z?32:0)
   if(!mask)return false
 }
 return true
}

function projector(o,region){
 const {bones,boneInverses}=o.skeleton
 const {position:p,skinIndex:j,skinWeight:w}=o.geometry.attributes
 if(p.count>flags.length){
   positions=new Float64Array(p.count*3);flags=new Uint8Array(p.count)
 }
 for(let k=0;k<bones.length;k++){
   const m=palette[k]??=new T.Matrix4()
   m.multiplyMatrices(inverse,bones[k].matrixWorld).multiply(boneInverses[k]).multiply(o.bindMatrix)
 }
 const {min:a,max:b}=region
 // A valid outcode has at most three bits set. Reserve 255 for an
 // unvisited vertex, shared by any number of the surviving triangles.
 flags.fill(255,0,p.count)
 return function project(i){
   if(flags[i]!==255)return flags[i]
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const t=w.getX(i),m=palette[j.getX(i)].elements
   let u=m[0]*x+m[4]*y+m[8]*z+m[12]
   let v=m[1]*x+m[5]*y+m[9]*z+m[13]
   let r=m[2]*x+m[6]*y+m[10]*z+m[14]
   if(t<.99999999){
     u*=t;v*=t;r*=t
     for(let l=1;l<4;l++){
       const s=w.getComponent(i,l)
       if(!s)continue
       const n=palette[j.getComponent(i,l)].elements
       u+=s*(n[0]*x+n[4]*y+n[8]*z+n[12])
       v+=s*(n[1]*x+n[5]*y+n[9]*z+n[13])
       r+=s*(n[2]*x+n[6]*y+n[10]*z+n[14])
     }
   }
   flags[i]=(u<a.x?1:u>b.x?2:0)|(v<a.y?4:v>b.y?8:0)|(r<a.z?16:r>b.z?32:0)
   positions[3*i]=u;positions[3*i+1]=v;positions[3*i+2]=r
   return flags[i]
 }
}
function intersects(a,b,c,d,e){
 ray.origin.copy(a)
 ray.direction.subVectors(b,a)
 return ray.intersectTriangle(c,d,e,false,P)&&P.distanceToSquared(a)<=ray.direction.lengthSq()+1.e-12
}

export function crossing(prop,surfaces,previous,start){
 const blade=prop.getObjectByName('GoWTalwarMesh_2')?.geometry
 if(!blade?.userData.edge)return
 inverse.copy(prop.matrixWorld).invert()
 peel.multiplyMatrices(inverse,previous)
 const strips=[],sections=[]
 const edge=blade.userData.edge
 const before=edge.map(p=>p.clone().applyMatrix4(peel))
 slab.makeEmpty()
 // Group each pair of ruled triangles under one cheap bounding box.
 for(let k=0;k<edge.length-1;k++){
   const a=before[k],b=before[k+1],c=edge[k],d=edge[k+1]
   const extent=new T.Box3().setFromPoints([a,b,c,d]).expandByScalar(.000001)
   slab.union(extent)
   if(k%8===0)sections.push({start:k,end:min(edge.length-1,k+8),box:new T.Box3()})
   sections.at(-1).box.union(extent)
   strips.push({k,a,b,c,d,extent})
 }
 let first=1.0001,hit
 let skin,i0,i1,i2
 function candidate(a,b,c,k,late){
   if(!T.Triangle.getBarycoord(P,a,b,c,bary))return
   const time=late?1-bary.x:bary.z
   if(time>=first)return
   const frac=late?1-bary.y:bary.y
   const point=temp.copy(P).applyMatrix4(prop.matrixWorld)
   if(point.distanceToSquared(start)>.668**2)return
   if(!T.Triangle.getBarycoord(P,A,B,C,weights))return
   first=time
   const i=weights.x>weights.y&&weights.x>weights.z?i0:weights.y>weights.z?i1:i2
   const local=V().lerpVectors(edge[k],edge[k+1],frac)
   const face={ids:[i0,i1,i2],weights:weights.toArray()}
   hit={i,o:skin,face,point:point.clone(),local,source:prop.localToWorld(local.clone()),advance:time}
 }
 function patch(a,b,c,k,late){
   if(intersects(A,B,a,b,c))candidate(a,b,c,k,late)
   if(intersects(B,C,a,b,c))candidate(a,b,c,k,late)
   if(intersects(C,A,a,b,c))candidate(a,b,c,k,late)
   if(intersects(a,b,A,B,C))candidate(a,b,c,k,late)
   if(intersects(b,c,A,B,C))candidate(a,b,c,k,late)
   if(intersects(c,a,A,B,C))candidate(a,b,c,k,late)
 }
 for(const o of surfaces){
   skin=o
   const g=o.geometry
   const project=projector(o,slab)
   const limit=min(g.index.count,g.drawRange.start+g.drawRange.count)
   const I=g.index.array,F=g.attributes.finishFrame
   for(const range of prepareCrossing(g)){
    if(range.end<=g.drawRange.start||range.start>=limit||outside(range,slab,palette))continue
    const end=min(range.end,limit)
    for(let j=max(g.drawRange.start,range.start);j<end;j+=3){
     i0=I[j];i1=I[j+1];i2=I[j+2]
     if(F?.getW(i0)===18)continue // loose plume fibres
     if(project(i0)&project(i1)&project(i2))continue
     A.fromArray(positions,3*i0);B.fromArray(positions,3*i1);C.fromArray(positions,3*i2)
     box.min.copy(A).min(B).min(C)
     box.max.copy(A).max(B).max(C)
     for(const section of sections){
       if(!section.box.intersectsBox(box))continue
       for(let k=section.start;k<section.end;k++){
         const {a,b,c,d,extent}=strips[k]
         if(!extent.intersectsBox(box))continue
         patch(a,b,c,k,false)
         patch(b,c,d,k,true)
       }
     }
    }
   }
 }
 return hit
}

export function locate(h,dst,posed=true){
 const {o,i,face}=h
 const p=o.geometry.attributes.position
 const get=k=>posed?o.getVertexPosition(k,temp).applyMatrix4(o.matrixWorld):temp.fromBufferAttribute(p,k)
 if(!face)return dst.copy(get(i))
 dst.setScalar(0)
 for(let j=0;j<3;j++)dst.addScaledVector(get(face.ids[j]),face.weights[j])
 return dst
}
