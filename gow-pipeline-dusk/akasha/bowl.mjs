// Padded contact shell in the Lotus Shield's own frame. The bowl, boss
// and padded grip have different profiles. Keep a particle's previous
// side during a sweep. It can always leave by sliding past the rim.
import * as T from 'three'
const {smoothstep}=T.MathUtils
const {max,sqrt}=Math
export function bowl(shield){
 const from=new T.Vector3(),to=from.clone(),origin=from.clone(),size=from.clone()
 const a=new T.Quaternion(),b=a.clone(),rotation=a.clone(),inverse=a.clone()
 const local=from.clone(),move=from.clone()
 let begun=false
 function read(snap){
  from.copy(to);a.copy(b)
  shield.updateWorldMatrix(true,false)
  shield.matrixWorld.decompose(to,b,size)
  if(!begun||snap){from.copy(to);a.copy(b)}
  begun=true
  pose(0)
 }
 function pose(t){
  origin.lerpVectors(from,to,t)
  inverse.copy(rotation.slerpQuaternions(a,b,t)).invert()
 }
 function inside(p,limit){
  local.subVectors(p,origin)
  if(local.lengthSq()>limit*limit)return false
  local.applyQuaternion(inverse).divideScalar(size.x)
  return true
 }
 function side(p){
  if(!inside(p,.309))return 0
  const {x,y,z}=local,d=x*x+y*y
  return d>.275*.275?0:z<.048-.94*d?-1:1
 }
 function project(p,pad,previous=0){
  if(!inside(p,.335))return false
  const {x,y,z}=local,d=x*x+y*y,edge=.275+pad
  if(d>=edge*edge)return false
  const r=sqrt(d)
  const back=.02-.677*d-.145*(1.-smoothstep(r,.098,.16))-pad
  const face=.08-.987*d+.021*(1.-smoothstep(r,.033,.065))+pad
  if((previous<=0&&z<=back)||(previous>=0&&z>=face))return false
  const rear=previous?previous<0:z<.042-.94*d
  const dz=(rear?back:face)-z,dr=edge-r
  const slope=rear?1.354:1.974
  if(r>.0001&&dr*dr<dz*dz/(1+d*slope*slope)){
   move.set(x,y,0).multiplyScalar(dr/r)
  }else{
   // For the grip we also allow an exit towards the open back of the bowl.
   move.set(slope*x,slope*y,1).multiplyScalar(dz/(1+d*slope*slope))
  }
  p.addScaledVector(move.applyQuaternion(rotation),size.x)
  return true
 }
 function sweep(){
  return from.distanceTo(to)+.28*a.angleTo(b)
 }
 function near(x,y,z){
  x-=origin.x;y-=origin.y;z-=origin.z
  return x*x+y*y+z*z<=.335*.335
 }
 return {read,pose,side,project,sweep,near}
}
