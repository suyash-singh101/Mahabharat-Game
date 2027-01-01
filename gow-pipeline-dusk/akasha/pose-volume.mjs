import {yieldTask,sliceBudget} from './loading.mjs'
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
  // A visible position stream can outlive both source skin buffers.
  // Keep only the small fitted bounds once immutable data is uploaded.
  let weights=arrayCache.get(pa)
  if(!weights)arrayCache.set(pa,weights=new WeakMap())
  let indices=weights.get(wa)
  if(!indices)weights.set(wa,indices=new WeakMap())
  const list=indices.get(ia)
  if(list){
   for(let i=0;i<list.length;i++){
    const e=list[i]
    if(e.pad===pad&&e.count===p.count&&e.stride===ix.itemSize){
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
  bucket.push({pad,count:n,stride,spans})
  if(!list)indices.set(ia,bucket)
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

export async function preparePoses(scene){
 const meshes=[],budget=sliceBudget()
 scene.traverse(o=>{
   if(o.isSkinnedMesh&&o.skeleton&&o.geometry?.attributes?.skinWeight&&o.geometry.attributes.position.count>=1500)
     meshes.push(o.geometry)
 })
 for(const g of meshes){
   supports(g)
   if(budget())await yieldTask()
 }
 return poses(scene)
}
// These authoring rigs retain over a thousand sockets. Preserve every
// transform for IK and attachments, but only flatten the joints sampled
// by the vertex shaders. Include every garment, even if currently hidden.
// Offsets and indices stay unchanged for motion history and shadows.
function palette(skeleton){
 const slots=[],seen=new Uint8Array(skeleton.bones.length)
 const bindings=new WeakMap(),offset=new T.Matrix4(),identity=new T.Matrix4()
 let full=false
 function include(g){
   const {skinWeight:w,skinIndex:i}=g.attributes
   if(!i||i.isInterleavedBufferAttribute||w.isInterleavedBufferAttribute){full=true;return}
   // Detail and portrait views can replace a geometry while sharing
   // its exact skin. Index by the binding, independent of the view.
   if(!bindings.has(i))bindings.set(i,new WeakMap())
   bindings.get(i).set(w,{iv:i.version,wv:w.version})
   for(const {id} of supports(g)){
     if(seen[id])continue
     seen[id]=1
     slots.push(id)
   }
 }
 function check(g){
   // A late-bound prop or a weight edit can introduce other joints.
   // Fall back to the complete palette without scanning live vertices.
   if(full)return false
   const {skinIndex:i,skinWeight:w}=g.attributes
   const skin=bindings.get(i)?.get(w)
   if(!skin||skin.iv!==i.version||skin.wv!==w.version||skeleton.bones.length!==seen.length){
     full=true
     return true
   }
   return false
 }
 function write(){
   const {bones,boneInverses,boneMatrices,boneTexture}=skeleton
   if(full||bones.length!==seen.length||slots.length===bones.length)return false
   for(let k=0;k<slots.length;k++){
     const i=slots[k]
     offset.multiplyMatrices(bones[i]?.matrixWorld??identity,boneInverses[i])
     offset.toArray(boneMatrices,i*16)
   }
   if(boneTexture)boneTexture.needsUpdate=true
   return true
 }
 return {include,check,write,weighted:i=>full||!!seen[i]}
}

// A fallen guard keeps his own fixed bone texture. Three's clone still
// lists the live joints but they are never sampled again after this copy.
const frozen=new WeakSet()
export function freezePalette(source){
 const pose=source.clone()
 pose.update()
 pose.update=()=>{}
 frozen.add(pose)
 return pose
}

// The source rigs include hundreds of terminal control bones per actor.
// All simulation and explicit world-matrix queries still see the full tree.
// For a draw, omit only childless sockets with no skin influence on *any*
// garment. A prop makes its parent live immediately, even mid-fight.
function idleSockets(skeletons,palettes){
 const idle=new WeakSet()
 for(const [s,p] of palettes){
   const joints=s.bones
   for(let i=0;i<joints.length;i++){
     const b=joints[i]
     if(b?.isBone&&!b.children.length&&!p.weighted(i))idle.add(b)
   }
 }
 // A joint may also belong to a second, shorter skeleton.
 for(const s of skeletons){
   const p=palettes.get(s)
   for(let i=0;i<s.bones.length;i++)if(!p||p.weighted(i))idle.delete(s.bones[i])
 }
 return idle
}

export function poses(scene){
 const tracked=[],overrides=new Map(),boxes=[],palettes=new Map()
 const trsCache=new WeakMap()
 // Collect only runs of bones with no attachments. All matrices and
 // bounds are updated normally. Skinning reads them directly, so the
 // renderer needn't search those same joints again for each pass.
 const bare=[]
 let tails=0,idle=null,revisit=false
 const added=new WeakSet()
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
  if(idle&&obj.isBone&&obj.children.length===0&&idle.has(obj)){
   obj.matrixWorldNeedsUpdate=true
   bare[tails++]=obj
   return true
  }
  // SkinnedMesh also refreshes the inverse bind transform. Attached
  // armour and shields can share body joints without sharing the body
  // transform. Updating matrixWorld alone applies their travel twice.
  if(obj.isSkinnedMesh){
   const s=obj.skeleton
   if(idle&&s&&!frozen.has(s)&&(palettes.get(s)?.check(obj.geometry)||!overrides.has(s)&&!added.has(s))){
     // A new skeleton can share nodes with one already in the pass.
     // Keep the sparse transform path for all unrelated actors.
     added.add(s)
     for(const b of s.bones)if(idle.delete(b))revisit=true
   }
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
  const children=obj.children,first=tails
  let bareBone=obj.isBone===true
  for(let i=0,l=children.length;i<l;i++){
   if(!updateVisibleWorld(children[i],force))bareBone=false
  }
  if(bareBone){
   // Fold adjacent bone-only branches into their common root. Rebuild
   // every frame in case a hand picked up a weapon or added a prop.
   bare[first]=obj
   tails=first+1
  }
  return bareBone
 }
 scene.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return
  const g=o.geometry
  if(o.isSkinnedMesh&&o.skeleton&&g?.attributes?.skinWeight){
   const bones=o.skeleton
   if(frozen.has(bones))return
   if(!overrides.has(bones)){
    const update=bones.update
    const sparse=bones.bones.length>=512&&update===T.Skeleton.prototype.update?palette(bones):null
    if(sparse)palettes.set(bones,sparse)
    let last=-1
    overrides.set(bones,update)
    // WebGLRenderer has a new draw-frame id for every render target.
    // The same pose is shared across the passes of a single presentation.
    bones.update=function(){
     if(active&&serial===last)return
     if(active){
       last=serial
       if(sparse?.write())return
     }
     return update.call(this)
    }
   }
   palettes.get(bones)?.include(g)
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
 if(palettes.size)idle=idleSockets(overrides.keys(),palettes)
 function start(shadow=false){
  auto=scene.matrixWorldAutoUpdate
  if(shadow||!prepared){
    serial++
    tails=0
    if(auto){
      if(serial===1)scene.updateMatrixWorld()
      else{
        revisit=false
        updateVisibleWorld(scene,false)
        if(revisit){
          // A late binding or edited skin can reference a socket we
          // already passed. Revisit it before publishing this palette.
          tails=0
          updateVisibleWorld(scene,true)
        }
      }
    }
    for(let i=0;i<tracked.length;i++){
      const {o,place}=tracked[i]
      let enabled=true
      for(let p=o;p;p=p.parent)if(!p.visible){enabled=false;break}
      if(enabled)place()
    }
  }
  prepared=shadow
  for(let i=0;i<tails;i++)bare[i].visible=false
  active=true
  scene.matrixWorldAutoUpdate=false
 }
 function end(){
   for(let i=0;i<tails;i++)bare[i].visible=true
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
