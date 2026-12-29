// Only the armour moves. Project a decimated set of support points out of
// the skull, jaw and bridge of the nose, in the pose of the current frame.
// All contact calculations are local to the portrait socket, in metres.
import * as T from 'three'
const V=(...a)=>new T.Vector3(...a)
const M=()=>new T.Matrix4()
const {floor,sqrt,min,max}=Math
const envelopes=[
 [0,1.651,.000,.091,.108,.098],
 [0,1.609,.028,.077,.061,.073],
 [0,1.584,.049,.056,.038,.052],
 [0,1.629,.088,.034,.037,.032]
].map(([x,y,z,w,h,d])=>[x,y,z,1/(w*w),1/(h*h),1/(d*d)])

function supports(model,skeleton,pegs){
 const point=V(),group=new Map(),lookup=new Map()
 pegs.flat().forEach((bone,i)=>lookup.set(bone,i))
 const refs=new Set()
 model.traverse(mesh=>{
  if(mesh.skeleton!==skeleton)return
  const {position:p,skinIndex:j,skinWeight:w}=mesh.geometry.attributes
  for(let i=0;i<p.count;i++){
   point.fromBufferAttribute(p,i).applyMatrix4(mesh.bindMatrix)
   const {x,y,z}=point
   if(y<1.389||Math.abs(x)>.433)continue
   // Voxel clustering keeps the density stable across different mesh resolutions.
   const id=floor(x*84)*65536+floor(y*84)*256+floor(z*84)
   if(group.has(id))continue
   const weights=[]
   let influence=0
   for(let q=0;q<4;q++){
    const bone=j.getComponent(i,q),w0=w.getComponent(i,q)
    if(w0<.001)continue
    const slot=lookup.get(bone)
    if(slot!=null)influence+=w0
    weights.push({bone,w:w0,k:slot})
   }
   if(influence<.83)continue
   for(const {bone} of weights)refs.add(bone)
   group.set(id,{bind:point.clone(),p:V(),weights})
  }
 })
 return {points:[...group.values()],refs:[...refs]}
}

export function clearance(model,skeleton,pegs,chest){
 const skull=model.getObjectByName('Portrait_HeadSocket')
 if(!skull)return ()=>{}
 const {points,refs}=supports(model,skeleton,pegs)
 const toSkull=M(),toFrame=new T.Matrix3(),pose=refs.map(()=>M())
 const map=[]
 refs.forEach((id,i)=>map[id]=pose[i])
 const pins=pegs.flat().map(k=>skeleton.bones[k])
 const corrections=pins.map(()=>V()),motion=pins.map(()=>V())
 const total=new Float64Array(6),limit=new Float64Array(6)
 const nearby=[]
 const q=V(),n=V(),offset=V(),delta=V()
 return function separate(){
  skull.updateWorldMatrix(true,false)
  toSkull.copy(skull.matrixWorld).invert()
  toFrame.setFromMatrix4(chest.matrixWorld).invert()
    .multiply(new T.Matrix3().setFromMatrix4(skull.matrixWorld))
  for(let i=0;i<pose.length;i++){
    const k=refs[i]
    pose[i].multiplyMatrices(toSkull,skeleton.bones[k].matrixWorld).multiply(skeleton.boneInverses[k])
  }
  nearby.length=0
  for(const pt of points){
    const {p,bind,weights}=pt
    p.set(0,0,0)
    for(const {w,bone} of weights)p.addScaledVector(q.copy(bind).applyMatrix4(map[bone]),w)
    if(p.y<1.515||p.y>1.77||p.z<-.122||p.z>.15||Math.abs(p.x)>.12)continue
    nearby.push(pt)
  }
  if(!nearby.length)return
  for(const d of motion)d.set(0,0,0)
  for(let it=0;it<8;it++){
   total.fill(0);limit.fill(0)
   for(const d of corrections)d.set(0,0,0)
   let largest=0
   for(const {p,weights} of nearby){
    q.copy(p)
    for(const {k,w} of weights)if(k!=null)q.addScaledVector(motion[k],w)
    let dist=.0
    for(const [x,y,z,rx,ry,rz] of envelopes){
     const a=q.x-x,b=q.y-y,c=q.z-z
     const d=a*a*rx+b*b*ry+c*c*rz
     if(d>=1.)continue
     delta.set(a*rx,b*ry,c*rz)
     const depth=(1.-sqrt(d))*sqrt(d)/max(.001,delta.length())
     if(depth>dist){dist=depth;n.copy(delta).normalize()}
    }
    if(dist<.0004)continue
    largest=max(largest,dist)
    for(const {k,w} of weights)if(k!=null){
      const priority=w*dist*dist
      total[k]+=priority
      limit[k]=max(limit[k],dist*min(1.,w*2.))
      corrections[k].addScaledVector(n,priority)
    }
   }
   if(largest<.00065)break
   for(let k=0;k<6;k++){
    if(!total[k])continue
    corrections[k].normalize().multiplyScalar(.91*limit[k])
   }
   for(let k=0;k<6;k++){
    const i=k%3
    // Springs carry part of the movement into the neighbouring lames.
    offset.copy(corrections[k])
    if(i>0)offset.addScaledVector(corrections[k-1],.35)
    if(i<2)offset.addScaledVector(corrections[k+1],.35)
    motion[k].add(offset).clampLength(0,.081)
   }
  }
  for(let k=0;k<6;k++){
   const pin=pins[k]
   pin.position.add(motion[k].applyMatrix3(toFrame))
   pin.updateMatrixWorld(true)
  }
 }
}
