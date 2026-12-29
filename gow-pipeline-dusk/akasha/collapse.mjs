// Fit a captured fall to the dressed figure. The original performance
// supplies the motion. A small constrained pose correction bears the load on
// the outer shell of the steelwork, then lets the head and limbs settle.
import * as T from 'three'
import {flexCrest} from './brush.mjs'
const {floor,min,max,hypot}=Math
const {smoothstep}=T.MathUtils
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()

// Sample a support shell for each rigid piece in joint space. A six-sided
// depth map keeps outermost samples along all three axes. Palms and fingers
// use the dominant joint from the continuous skin.
function shell(mesh,register){
 const {geometry:g,skeleton:s}=mesh
 const {position:p,skinIndex:index,skinWeight:w,finishFrame:frame}=g.attributes
 const groups=[],point=V(),maps=s.boneInverses.map(m=>new T.Matrix4().multiplyMatrices(m,mesh.bindMatrix))
 function keep(key,d){
   const cell=grid.get(key)
   if(cell&&cell.d>=d)return
   grid.set(key,{i,d})
 }
 let grid,i
 for(i=0;i<p.count;i++){
   if(frame?.getW(i)===18)continue
   let k=0
   for(let j=1;j<4;j++)if(w.getComponent(i,j)>w.getComponent(i,k))k=j
   const id=index.getComponent(i,k),bone=s.bones[id]
   if(bone.name==='Kaurava_HandL')continue
   grid=groups[id]??=new Map()
   point.fromBufferAttribute(p,i).applyMatrix4(maps[id])
   const {x,y,z}=point,a=floor(x*46),b=floor(y*46),c=floor(z*46)
   const u=a*4096+b*8,l=b*4096+c*8,h=c*4096+a*8
   keep(u,z);keep(u+1,-z);keep(l+2,x);keep(l+3,-x);keep(h+4,y);keep(h+5,-y)
 }
 for(const [k,cells] of groups.entries()){
   if(!cells)continue
   const ids=new Set()
   for(const {i} of cells.values())ids.add(i)
   const stream=new Float32Array(3*ids.size)
   let n=0
   for(const id of ids){
     point.fromBufferAttribute(p,id).applyMatrix4(maps[k]).toArray(stream,n)
     n+=3
   }
   register(s.bones[k],stream)
 }
}

function equipment(joint){
 const a=V(),rotation=Q(),origin=V(),basis=Q(),parent=Q()
 return {
   save(){
     a.copy(joint.position);rotation.copy(joint.quaternion)
     joint.getWorldQuaternion(basis);joint.getWorldPosition(origin)
   },
   restore(){joint.position.copy(a);joint.quaternion.copy(rotation)},
   free(){
     joint.position.copy(joint.parent.worldToLocal(origin))
     joint.quaternion.copy(joint.parent.getWorldQuaternion(parent).invert()).multiply(basis)
     joint.updateMatrixWorld(true)
   }
 }
}

export function collapse(actor,soil){
 const {group,node,bone}=actor
 const crest=flexCrest(group,node('Head'),soil)
 const weapons=[node('HandL'),node('LanceGrip')].map(equipment)
 const axes=[],pivots=new Map()
 function hinge(name,child,compliance,slack){
   const joint=bone(name)
   const pivot={joint,tip:child&&bone(child),compliance,slack,point:V(),q:Q(),result:Q(),
     x:0,z:0}
   pivots.set(joint,pivot)
   axes.push(pivot)
 }
 hinge('joPelvis1',null,.91,0)
 hinge('JONeck1','JoHead1',20.9,.179)
 for(const side of ['Left','Right']){
   const j=name=>'JO'+side+name+'1'
   hinge(j('UpperArm'),j('LowerArm'),10.3,.084)
   hinge(j('LowerArm'),j('Wrist'),20.2,.131)
   hinge(j('UpperLeg'),j('LowerLeg'),6.2,.098)
   hinge(j('LowerLeg'),j('Ankle'),11.77,.151)
 }
 const patches=[]
 function register(bone,data){
   const chain=[]
   for(let b=bone;b;b=b.parent)if(pivots.has(b))chain.push(pivots.get(b))
   // The knee cup follows the bisector between the thigh and shin.
   const slots=Array.from({length:4},()=>({gap:0,x:0,z:0,arms:chain.map(
    hinge=>({hinge,x:0,z:0,w:hinge.compliance*(bone.name.endsWith('knee cup')&&hinge===chain[0]?.5:1)}))}))
   patches.push({bone,data,slots})
 }
 for(const n of ['Vanguard • fitted armour','Kaurava regalia','Kuru • field shoes',
     'Einherjar Vanguard_Arms_and_hands','Einherjar Vanguard_Legs_and_boots']){
   const mesh=group.getObjectByName(n)
   if(mesh)shell(mesh,register)
 }
 const delta=Q(),q=Q(),pointer=V()
 const rows=[]
 let saved=false,root=0,lift=0,settled=false,cached=0,restY=0
 function reset(){
   if(!saved)return
   crest?.restore()
   group.position.y=root
   for(const a of axes)a.joint.quaternion.copy(a.q)
   for(const item of weapons)item.restore()
   saved=false
 }
 function refresh(){
   group.updateMatrixWorld(true)
   actor.cloth.plates()
   for(const a of axes)a.point.setFromMatrixPosition(a.joint.matrixWorld)
 }
 function measure(band){
   rows.length=0
   let worst=1
   for(const {bone,data,slots} of patches){
     const m=bone.matrixWorld.elements
     for(const slot of slots)slot.gap=band
     for(let i=0;i<data.length;i+=3){
       const u=data[i],v=data[i+1],w=data[i+2]
       const y=m[1]*u+m[5]*v+m[9]*w+m[13]
       if(y>band+.067)continue
       const x=m[0]*u+m[4]*v+m[8]*w+m[12]
       const z=m[2]*u+m[6]*v+m[10]*w+m[14]
       const k=(x>m[12]?1:0)+(z>m[14]?2:0),slot=slots[k]
       if(y>slot.gap+.067)continue
       const d=y-soil(x,z)
       if(d<slot.gap){slot.gap=d;slot.x=x;slot.z=z}
     }
     for(const s of slots){
       if(s.gap>=band)continue
       let mass=1
       worst=min(worst,s.gap)
       for(const a of s.arms){
         a.x=a.hinge.point.z-s.z
         a.z=s.x-a.hinge.point.x
         mass+=a.w*(a.x*a.x+a.z*a.z)
       }
       s.weight=1/mass
       s.lambda=0
       rows.push(s)
     }
   }
   return worst
 }
 function project(slack,count){
   // Differential y = dy + dot(cross(r, up), dAngle). Project the
   // unilateral ground constraints using nonnegative normal multipliers.
   // The compliance favours small joint rotations over lifting the trunk.
   lift=-.335*slack
   for(const a of axes){
     a.x=a.z=0
     if(a.tip&&slack>0){
       pointer.setFromMatrixPosition(a.tip.matrixWorld).sub(a.point)
       const w=a.slack*slack/max(.109,hypot(pointer.x,pointer.z))
       a.x=pointer.z*w;a.z=-pointer.x*w
     }
   }
   for(let pass=0;pass<count;pass++){
    for(const r of rows){
      let above=r.gap+.003+lift
      for(const a of r.arms)above+=a.x*a.hinge.x+a.z*a.hinge.z
      const dl=max(-r.lambda,-above*r.weight)
      if(!dl)continue
      r.lambda+=dl
      lift+=dl
      for(const a of r.arms){
        a.hinge.x+=a.x*a.w*dl
        a.hinge.z+=a.z*a.w*dl
      }
    }
   }
   group.position.y+=lift
   for(const h of axes){
     const angle=hypot(h.x,h.z)
     if(angle<.000001)continue
     pointer.set(h.x/angle,0,h.z/angle)
     delta.setFromAxisAngle(pointer,min(angle,.329))
     h.joint.parent.getWorldQuaternion(q)
     h.joint.quaternion.premultiply(delta.multiply(q).premultiply(q.invert()))
     h.joint.updateWorldMatrix(false,false)
   }
 }
 function fit(){
   const fall=group.userData.fallen
   if(!fall){settled=false;return}
   const done=actor.expression?.age>2.62,revision=soil.revision?.()??0
   root=group.position.y
   for(const a of axes)a.q.copy(a.joint.quaternion)
   for(const item of weapons)item.save()
   saved=true
   // Once the death animation holds, keep the exact same support pose for
   // every photo sample. Reproject if a later footstep disturbs the mud.
   if(done&&settled&&revision===cached){
     group.position.y=restY
     for(const a of axes)a.joint.quaternion.copy(a.result)
     for(const item of weapons)item.free()
     node('Head').updateWorldMatrix(true,false)
     crest?.fit()
     return
   }
   settled=false
   refresh()
   if(measure(.253)<.097){
     project(smoothstep(fall,.35,.884),38)
     refresh()
     for(let j=0;j<3;j++){
       const error=measure(.035)
       if(error>=-.005)break
       project(0,7)
       refresh()
     }
   }
   for(const item of weapons)item.free()
   crest?.fit()
   if(done){
     settled=true;cached=revision;restY=group.position.y
     for(const a of axes)a.result.copy(a.joint.quaternion)
   }
 }
 return {fit,reset}
}
