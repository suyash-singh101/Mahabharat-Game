// Shafts accumulated through the last volley and the ambush. Addresses
// are in the bind pose of the cuirass (mm, -Z faces the opponent). A
// single skin and draw range carry them through all poses, including the
// paired action. There is no attachment raycast or per-arrow draw call.
import {Vector3} from 'three'
import {Forge,TAU,metals as m} from '../champions-forge.mjs'

const {sin,cos}=Math
export const piercedAt=[2.735,2.966]
function shaft(g,joint,where,toward,h,snapped=false){
 const up=new Vector3(...toward).normalize()
 const across=new Vector3(0,1,0).cross(up).normalize()
 const deep=across.clone().cross(up).normalize()
 const [a,b,c]=where
 g.bind(joint.name,(x,y,z)=>[
   a+across.x*x+up.x*y+deep.x*z,b+across.y*x+up.y*y+deep.y*z,c+across.z*x+up.z*y+deep.z*z])
 const rod=(rows,n=9)=>g.loft(rows.map(([y,r,t,s])=>[y,r,r,t,s]),n)
 rod([[-46,6,m.ash],[0,7.2,m.ash],[12,7,m.leather],[23,6.9,m.wood],[h-2,5.6,m.wood],[h,5.5,m.ash]])
 // Crushed textile and curled metal at the strike. Different length
 // splinters leave the grain exposed on the broken ends.
 for(let i=0;i<8;i++){
   const t=i*TAU/8
   const r=11+4*sin(i*11)
   g.tube([[5*sin(t),-8,5*cos(t)],[r*sin(t),3,r*cos(t)],[(r+3)*sin(t),8+6*sin(i*7),(r+3)*cos(t)]],
     i%3?m.wine:m.bronze,3.1,4)
 }
 if(snapped){
   for(let i=0;i<5;i++){
     const t=i*TAU/5
     g.tube([[3*sin(t),h-9,3*cos(t),2.7],[4*sin(t),h-1,4*cos(t),2],
       [6*sin(t),h+12+10*cos(i*7),6*cos(t),.1]],i%2?m.cord:m.wood,2,4)
   }
   return
 }
 rod([[h-196,6.2,m.silk],[h-187,6.4,m.wine],[h-185,6.4,m.gold],
   [h-179,6.4,m.gold],[h-176,6.4,m.silk],[h-151,6.8,m.wine]])
 rod([[h-32,6.9,m.wine],[h-25,7.4,m.silk],[h-16,6.6,m.ivory],
   [h-12,6.9,m.cord],[h,6.4,m.leather],[h,1,m.ash]])
 for(let i=0;i<3;i++){
   const angle=TAU*i/3+.36
   // Distinct flights, cut in the direction of the feather barbs.
   for(let j=0;j<17;j++){
     const t=j/17
     const l=h-157+121*t
     const radius=6.1+25*Math.pow(sin(Math.PI*t*.82),.73)
     const coat=j===13||j===14?m.silk:i===2?m.silk:m.ivory
     g.grid(2,2,(x,y)=>{
       const r=x?radius:5,a=angle+.12*t+.039*x
       return [[r*sin(a),l+x*(16-5*t)+y*(j%5?7.6:6.24),r*cos(a)],coat,x?1:.61]
     })
   }
 }
}

export function battleWear(actor,b,material){
 const plate=actor.model.getObjectByName('Hastinapura • chasing and plates')
 const face=actor.model.getObjectByName('Abhimanyu_•_face')
 const g=new Forge(plate,2200)
 const counts=[0]
 // Store each point once in the same bone frame that skins the
 // embedded reed. The two rear shots arrive during the wheel barrage.
 const bone=g.joints.get(b.back.name)
 const local=plate.skeleton.boneInverses[bone].clone().multiply(plate.bindMatrix)
 const rear=[]
 function struck(where,from,h,snapped){
   shaft(g,b.back,where,from,h,snapped)
   rear.push({
     point:new Vector3(...where).multiplyScalar(.001).applyMatrix4(local),
     dir:new Vector3(...from).transformDirection(local)
   })
   counts.push(g.indices.length)
 }
 struck([-149,1435,93],[-.54,.137,1],167,true)
 struck([62,1343,123],[.25,.103,1],583,false)
 function impact(i,point,dir){
   const joint=plate.skeleton.bones[bone]
   joint.localToWorld(point.copy(rear[i].point))
   dir.copy(rear[i].dir).transformDirection(joint.matrixWorld)
 }
 shaft(g,b.rear.a,[207,762,46],[.912,.15,.749],135,true)
 counts.push(g.indices.length)
 shaft(g,b.back,[-53,1445,-145],[.052,-.37,-1],96,true)
 shaft(g,b.mid,[-124,1245,86],[-.12,-.324,1],352,true)
 shaft(g,b.back,[144,1525,99],[.67,.751,.957],644)
 counts.push(g.indices.length)
 const name='Arrows in the kavacha'
 g.attach(plate.parent,{skeleton:plate.skeleton,bindMatrix:plate.bindMatrix,material},name)
 const arrows=plate.parent.getObjectByName(name)
 const wear=plate.material.userData.battleWear
 let last=-1
 function update(s){
   const stage=s.id==='duel'||s.id==='fall'?4:s.id==='kalikeya'?3:s.id==='gada'?2:
     s.id==='splinter'?Number(s.age>=piercedAt[0])+Number(s.age>=piercedAt[1]):0
   if(stage===last)return
   last=stage
   arrows.visible=stage>0
   arrows.geometry.setDrawRange(0,counts[stage])
   const amount=[0,.23,.41,.68,1][stage]
   wear.value=amount
   if(face)face.userData.battleWear=amount
 }
 return {arrows,update,impact}
}
