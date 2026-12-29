// The horsehair crest is wound at the socket and loose above the binding.
// Bend the spine of each ribbon over the soil while conserving strand length.
// Offsets across a fibre survive the bend, including the split at its tip.
import * as T from 'three'
const {max,sqrt,hypot}=Math
const V=()=>new T.Vector3()
export function flexCrest(group,head,soil){
 const mesh=group.getObjectByName('Kaurava regalia')
 const {position:p,finishFrame:frame}=mesh.geometry.attributes
 const root=new T.Matrix4(),inverse=root.clone()
 const id=mesh.skeleton.bones.indexOf(head)
 const bind=mesh.skeleton.boneInverses[id].clone().multiply(mesh.bindMatrix)
 let begin=-1,end=-1
 for(let i=0;i<p.count;i++)if(frame.getW(i)===18){
   if(begin<0)begin=i
   end=i+1
 }
 const stride=33
 if(begin<0||(end-begin)%stride)return
 const curRange=mesh.geometry.userData.dynamicRange
 if(curRange){
  const rStart=Math.min(curRange[0],begin*3)
  const rEnd=Math.max(curRange[0]+curRange[1],end*3)
  mesh.geometry.userData.dynamicRange=[rStart,rEnd-rStart]
 }
 const rest=new Float32Array(3*(end-begin))
 const start=V(),point=V(),step=V(),prior=V(),bent=V(),shift=V(),ahead=V()
 let changed=false
 function restore(){
   if(!changed)return
   p.array.set(rest,begin*3)
   p.clearUpdateRanges()
   p.addUpdateRange(begin*3,rest.length)
   p.needsUpdate=true
   changed=false
 }
 function fit(){
   root.multiplyMatrices(head.matrixWorld,bind)
   inverse.copy(root).invert()
   rest.set(p.array.subarray(begin*3,end*3))
   for(let i=begin;i<end;i+=stride){
     start.fromBufferAttribute(p,i+1).applyMatrix4(root)
     if(start.y>.38)continue
     prior.copy(start)
     bent.copy(start)
     for(let j=3;j<stride;j+=3){
       const k=i+j
       point.fromBufferAttribute(p,k+1).applyMatrix4(root)
       step.subVectors(point,prior)
       prior.copy(point)
       ahead.addVectors(step,bent)
       const y=soil(ahead.x,ahead.z)+.0038
       if(ahead.y<y){
         const h=y-bent.y
         const s=sqrt(max(0,step.lengthSq()-h*h))/max(.0001,hypot(step.x,step.z))
         step.set(step.x*s,h,step.z*s)
       }
       bent.add(step)
       shift.subVectors(bent,point)
       if(shift.lengthSq()<1.e-12)continue
       changed=true
       for(let l=k;l<k+3;l++){
         ahead.fromBufferAttribute(p,l).applyMatrix4(root).add(shift).applyMatrix4(inverse)
         p.setXYZ(l,ahead.x,ahead.y,ahead.z)
       }
     }
   }
   if(changed){
     p.addUpdateRange(begin*3,rest.length)
     p.needsUpdate=true
   }
 }
 return {restore,fit}
}
