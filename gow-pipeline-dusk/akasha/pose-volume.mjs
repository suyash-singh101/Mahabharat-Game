// A visible patch of skin can never escape the convex hull of the joint
// transforms that influence it. Bound each joint's support once in the bind
// frame, then transport the union for the eye, reflection and both shadows.
import * as T from 'three'
const {min,max,sqrt}=Math
const ball=()=>new T.Sphere()
const cache=new WeakMap()
const arrayCache=new WeakMap()

function supports(g){
 if(cache.has(g))return cache.get(g)
 const {position:p,skinWeight:w,skinIndex:ix}=g.attributes
 const pad=g.morphAttributes.position?.length?.125:p.usage!==T.StaticDrawUsage?.22:.046
 const pa=p.array,wa=w.array,ia=ix.array
 if(pa&&wa&&ia&&!p.isInterleavedBufferAttribute&&!w.isInterleavedBufferAttribute&&!ix.isInterleavedBufferAttribute){
  const list=arrayCache.get(pa)
  if(list){
   for(let i=0;i<list.length;i++){
    const e=list[i]
    if(e.ia===ia&&e.wa===wa&&e.pad===pad&&e.count===p.count&&e.stride===ix.itemSize){
     cache.set(g,e.spans)
     return e.spans
    }
   }
  }
  const n=p.count,stride=ix.itemSize,pStride=p.itemSize
  let cap=64
  let minX=new Float32Array(cap),minY=new Float32Array(cap),minZ=new Float32Array(cap)
  let maxX=new Float32Array(cap),maxY=new Float32Array(cap),maxZ=new Float32Array(cap)
  let used=new Uint8Array(cap)
  minX.fill(Infinity);minY.fill(Infinity);minZ.fill(Infinity)
  maxX.fill(-Infinity);maxY.fill(-Infinity);maxZ.fill(-Infinity)
  const grow=need=>{
   const next=max(cap*2,need+1)
   const growF=(src,fill)=>{const dst=new Float32Array(next);dst.fill(fill,cap);dst.set(src);return dst}
   minX=growF(minX,Infinity);minY=growF(minY,Infinity);minZ=growF(minZ,Infinity)
   maxX=growF(maxX,-Infinity);maxY=growF(maxY,-Infinity);maxZ=growF(maxZ,-Infinity)
   const u=new Uint8Array(next);u.set(used);used=u;cap=next
  }
  let highest=-1
  for(let i=0,pi=0,wi=0;i<n;i++,pi+=pStride,wi+=stride){
   const x=pa[pi],y=pa[pi+1],z=pa[pi+2]
   for(let k=0;k<stride;k++){
    if(wa[wi+k]<=0)continue
    const j=ia[wi+k]
    if(j>=cap)grow(j)
    if(j>highest)highest=j
    used[j]=1
    if(x<minX[j])minX[j]=x;if(x>maxX[j])maxX[j]=x
    if(y<minY[j])minY[j]=y;if(y>maxY[j])maxY[j]=y
    if(z<minZ[j])minZ[j]=z;if(z>maxZ[j])maxZ[j]=z
   }
  }
  const spans=[]
  for(let j=0;j<=highest;j++){
   if(!used[j])continue
   const cx=.5*(minX[j]+maxX[j]),cy=.5*(minY[j]+maxY[j]),cz=.5*(minZ[j]+maxZ[j])
   const dx=maxX[j]-minX[j],dy=maxY[j]-minY[j],dz=maxZ[j]-minZ[j]
   const s=ball()
   s.center.set(cx,cy,cz)
   s.radius=.5*sqrt(dx*dx+dy*dy+dz*dz)+pad
   spans.push({id:j,s})
  }
  cache.set(g,spans)
  const bucket=list||[]
  bucket.push({ia,wa,pad,count:n,stride,spans})
  if(!list)arrayCache.set(pa,bucket)
  return spans
 }
 const boxes=new Map(),point=new T.Vector3()
 for(let i=0;i<p.count;i++){
  point.fromBufferAttribute(p,i)
  for(let k=0;k<ix.itemSize;k++){
   if(w.getComponent(i,k)<=0)continue
   const j=ix.getComponent(i,k)
   let box=boxes.get(j)
   if(!box)boxes.set(j,box=new T.Box3())
   box.expandByPoint(point)
  }
 }
 const spans=[]
 for(const [id,box] of boxes){
  const s=box.getBoundingSphere(ball())
  // Allow contact deformation, wind and morph displacements.
  s.radius+=pad
  spans.push({id,s})
 }
 cache.set(g,spans)
 return spans
}

function maxScale(e){
 const sx=e[0]*e[0]+e[1]*e[1]+e[2]*e[2]
 const sy=e[4]*e[4]+e[5]*e[5]+e[6]*e[6]
 const sz=e[8]*e[8]+e[9]*e[9]+e[10]*e[10]
 const m=sx>sy?(sx>sz?sx:sz):(sy>sz?sy:sz)
 return sqrt(m)
}

function animated(o,jointScale){
 const groups=supports(o.geometry)
 const count=groups.length
 const joints=new Array(count)
 const lx=new Float32Array(count),ly=new Float32Array(count),lz=new Float32Array(count),lr=new Float32Array(count)
 const m=new T.Matrix4(),s=ball()
 for(let i=0;i<count;i++){
  const {id,s:span}=groups[i]
  joints[i]=o.skeleton.bones[id]
  m.multiplyMatrices(o.skeleton.boneInverses[id],o.bindMatrix)
  s.copy(span).applyMatrix4(m)
  lx[i]=s.center.x;ly[i]=s.center.y;lz[i]=s.center.z;lr[i]=s.radius
 }
 const box=o.boundingSphere=ball()
 o.frustumCulled=true
 return ()=>{
  const bi=o.bindMatrixInverse.elements
  const b0=bi[0],b1=bi[1],b2=bi[2],b4=bi[4],b5=bi[5],b6=bi[6],b8=bi[8],b9=bi[9],b10=bi[10],b12=bi[12],b13=bi[13],b14=bi[14]
  const invScale=maxScale(bi)
  const isIdentity=b0===1&&b5===1&&b10===1&&b1===0&&b2===0&&b4===0&&b6===0&&b8===0&&b9===0&&b12===0&&b13===0&&b14===0
  let left=Infinity,bottom=Infinity,near=Infinity,right=-Infinity,top=-Infinity,far=-Infinity
  if(isIdentity){
   for(let i=0;i<count;i++){
    const joint=joints[i]
    const je=joint.matrixWorld.elements
    const x=lx[i],y=ly[i],z=lz[i]
    const px=je[0]*x+je[4]*y+je[8]*z+je[12]
    const py=je[1]*x+je[5]*y+je[9]*z+je[13]
    const pz=je[2]*x+je[6]*y+je[10]*z+je[14]
    const r=lr[i]*jointScale(joint,je)
    if(px-r<left)left=px-r;if(px+r>right)right=px+r
    if(py-r<bottom)bottom=py-r;if(py+r>top)top=py+r
    if(pz-r<near)near=pz-r;if(pz+r>far)far=pz+r
   }
  }else{
   for(let i=0;i<count;i++){
    const joint=joints[i]
    const je=joint.matrixWorld.elements
    const x=lx[i],y=ly[i],z=lz[i]
    const wx=je[0]*x+je[4]*y+je[8]*z+je[12]
    const wy=je[1]*x+je[5]*y+je[9]*z+je[13]
    const wz=je[2]*x+je[6]*y+je[10]*z+je[14]
    const px=b0*wx+b4*wy+b8*wz+b12
    const py=b1*wx+b5*wy+b9*wz+b13
    const pz=b2*wx+b6*wy+b10*wz+b14
    const r=lr[i]*invScale*jointScale(joint,je)
    if(px-r<left)left=px-r;if(px+r>right)right=px+r
    if(py-r<bottom)bottom=py-r;if(py+r>top)top=py+r
    if(pz-r<near)near=pz-r;if(pz+r>far)far=pz+r
   }
  }
  box.center.set(.5*(left+right),.5*(bottom+top),.5*(near+far))
  const a=right-left,b=top-bottom,c=far-near
  box.radius=.5*sqrt(a*a+b*b+c*c)
 }
}

export function poses(scene){
 const tracked=[],overrides=new Map(),boxes=[]
 const trsCache=new WeakMap()
 const boneScaleCache=new WeakMap()
 let active=false,prepared=false,serial=0,auto=false
 function jointScale(joint,je){
  let entry=boneScaleCache.get(joint)
  if(entry&&entry.serial===serial)return entry.scale
  const scale=maxScale(je)
  if(entry){entry.serial=serial;entry.scale=scale}
  else boneScaleCache.set(joint,{serial,scale})
  return scale
 }
 function updateVisibleWorld(obj,force){
  if(!obj.visible){
   if(force)obj.matrixWorldNeedsUpdate=true
   return
  }
  // SkinnedMesh also refreshes the inverse bind transform. Attached
  // armour and shields can share body joints without sharing the body
  // transform. Updating matrixWorld alone applies their travel twice.
  if(obj.isSkinnedMesh){
   obj.updateMatrixWorld(force)
   return
  }
  if(obj.matrixAutoUpdate){
   if(obj.pivot){
    obj.updateMatrix()
   }else{
    const p=obj.position,q=obj.quaternion,s=obj.scale
    let c=trsCache.get(obj)
    if(!c){
     c={p:obj.parent,v:new Float64Array([p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.x,s.y,s.z])}
     trsCache.set(obj,c)
     obj.updateMatrix()
    }else{
     const v=c.v
     if(c.p!==obj.parent||v[0]!==p.x||v[1]!==p.y||v[2]!==p.z||
        v[3]!==q.x||v[4]!==q.y||v[5]!==q.z||v[6]!==q.w||
        v[7]!==s.x||v[8]!==s.y||v[9]!==s.z){
      c.p=obj.parent
      v[0]=p.x;v[1]=p.y;v[2]=p.z;v[3]=q.x;v[4]=q.y;v[5]=q.z;v[6]=q.w;v[7]=s.x;v[8]=s.y;v[9]=s.z
      obj.updateMatrix()
     }
    }
   }
  }
  if(obj.matrixWorldNeedsUpdate||force){
   if(obj.matrixWorldAutoUpdate===true){
    if(obj.parent===null)obj.matrixWorld.copy(obj.matrix)
    else obj.matrixWorld.multiplyMatrices(obj.parent.matrixWorld,obj.matrix)
   }
   obj.matrixWorldNeedsUpdate=false
   force=true
  }
  const children=obj.children
  for(let i=0,l=children.length;i<l;i++){
   updateVisibleWorld(children[i],force)
  }
 }
 scene.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return
  const g=o.geometry
  if(o.isSkinnedMesh&&o.skeleton&&g?.attributes?.skinWeight){
   const bones=o.skeleton
   if(!overrides.has(bones)){
    const update=bones.update
    let last=-1
    overrides.set(bones,update)
    // WebGLRenderer has a new draw-frame id for every render target.
    // The same pose is shared across the passes of a single presentation.
    bones.update=function(){
     if(active&&serial===last)return
     if(active)last=serial
     return update.call(this)
    }
   }
   if(g.attributes.position.count>=1500){
    const restore={o,cull:o.frustumCulled,sphere:o.boundingSphere}
    boxes.push(restore)
    tracked.push({o,place:animated(o,jointScale)})
   }
  }else if(!o.frustumCulled&&(g?.attributes.fibre||g?.attributes.bend||/Combed ends|Dressed beard/.test(o.name))){
   boxes.push({o,cull:o.frustumCulled,sphere:o.boundingSphere})
   if(!g.boundingSphere)g.computeBoundingSphere()
   o.boundingSphere=g.boundingSphere.clone()
   o.boundingSphere.radius+=.12
   o.frustumCulled=true
  }
 })
 function start(shadow=false){
  auto=scene.matrixWorldAutoUpdate
  if(shadow||!prepared){
    serial++
    if(auto){
      if(serial===1)scene.updateMatrixWorld()
      else updateVisibleWorld(scene,false)
    }
    for(let i=0;i<tracked.length;i++){
      const {o,place}=tracked[i]
      let enabled=true
      for(let p=o;p;p=p.parent)if(!p.visible){enabled=false;break}
      if(enabled)place()
    }
  }
  prepared=shadow
  active=true
  scene.matrixWorldAutoUpdate=false
 }
 function end(){
   scene.matrixWorldAutoUpdate=auto
   active=false
 }
 function dispose(){
   for(const {o,cull,sphere} of boxes){
    o.frustumCulled=cull
    if(sphere!==undefined)o.boundingSphere=sphere
    else delete o.boundingSphere
   }
   for(const [s,fn] of overrides)s.update=fn
 }
 // Establish conservative first-frame bounds before PMREM generation.
 start()
 end()
 return {start,end,dispose,get active(){return active}}
}
