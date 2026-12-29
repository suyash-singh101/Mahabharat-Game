// Drivers share one pair of curled hands. The shaft through each grip is a
// separate socket in the wrist frame. A turn of the wrist pulls the lead,
// without attaching the leather to an elbow joint or stopping at the wrist.
import {jamdani} from './jamdani.mjs'
import {pagri} from './pagri.mjs'
import {muslinRobe} from './muslin.mjs'
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,pow}=Math
const {smoothstep}=T.MathUtils
const V=(...x)=>new T.Vector3(...x)
const hard={color:new T.Color(0x653823),mask:[0,0,0,0]}
const tan={color:new T.Color(0x89604c),mask:[0,0,0,0]}
const ink={color:new T.Color(0x43251c),mask:[0,0,0,0]}
export function handData(buffer){
 const [points,tris]=new Uint32Array(buffer,0,2)
 return {p:new Float32Array(buffer,8,6*points),index:new Uint16Array(buffer,8+24*points,tris)}
}
export async function loadHand(){
 const res=await fetch(T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Fist.bin'))
 if(!res.ok)throw Error('Missing hand geometry')
 return handData(await res.arrayBuffer())
}
const pose=s=>new T.Quaternion().setFromEuler(new T.Euler(-.196,-.214*s,-.131*s,'YXZ'))
export function loopEnd(s){
 const wrist=s<0?V(-209,3734,1618):V(173,3698,1645)
 return wrist.add(V(0,-59,93.12).applyQuaternion(pose(s)).multiplyScalar(.911)).toArray()
}
function wrist(skeleton,name){
 const j=skeleton.getBoneByName(name),im=skeleton.boneInverses[skeleton.bones.indexOf(j)],mat=im.clone().invert()
 const x=V().setFromMatrixPosition(mat)
 return {j,im,x,q:new T.Quaternion().setFromRotationMatrix(mat)}
}
function cut(body){
 const g=body.geometry=body.geometry.clone(),I=g.index.array
 const {position:p,skinIndex:j}=g.attributes
 const keep=[]
 for(let k=0;k<I.length;k+=3){
   const ids=[I[k],I[k+1],I[k+2]]
   const keepPart=i=>{
     const y=p.getY(i)
     return y<.46||((j.getX(i)===11||j.getX(i)===12)&&y>1.382&&y<1.633)
   }
   if(ids.every(keepPart))keep.push(...ids)
 }
 g.setIndex(keep)
 // The rolled cuff encloses the source calf even when the knee bends.
 for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y>.47||y<.288)continue
    const x=p.getX(i),c=x<0?-.144:.144,z=p.getZ(i)
    const f=1-smoothstep(y,.288,.407)*Math.max(0,1-.071/Math.hypot(x-c,z))
    p.setXYZ(i,c+(x-c)*f,y,z*f)
 }
}
function bracer(g,o,e){
 const axis=e.x.clone().sub(o.x).normalize()
 const a=V(0,0,1),b=axis.clone().cross(a)
 const at=(u,d,r)=>o.x.clone().multiplyScalar(1000).addScaledVector(axis,d)
   .addScaledVector(a,r*sin(TAU*u)).addScaledVector(b,r*cos(TAU*u)).toArray()
 g.bind(e.j.name)
 const rings=[
  [-26,22,ink],[-14,47,m.leather],[-2,52,hard],[8,51,hard],[16,45,m.shadow],
  [25,44,m.cord],[31,46,m.leather],[46,49,hard],[62,46,hard],[91,54,m.leather],[123,61,hard],
  [155,65,hard],[171,67,ink],[185,68,hard],[192,71,m.shadow],[201,72,m.cord],[209,72,hard],
  [217,65,m.leather],[227,62,m.leather],[237,58,ink],[253,51,hard],[268,43,m.leather],[277,16,ink]
 ]
 g.grid(28,rings.length,(_,j,u)=>{
   const [d,r,c]=rings[j]
   return [at(u,d,r),c,.878+.17*sin(u*TAU*3)]
 },true,true)
 for(const [d,r] of [[6,52],[23,46],[38,49],[172,69],[192,72],[206,73],[234,59]]){
   g.tube(Array.from({length:29},(_,i)=>at(i/28,d,r)),d===23||d===192?m.gold:m.bronze,2.8,6)
 }
 // Overlapping diagonal straps and a narrow row of studs.
 for(let k=0;k<3;k++){
   const curve=(t,w)=>{
     const d=44+35*k+t*37+w*23
     return at(t,d,45.6+.154*(d-32)+3.1*sin(w*Math.PI))
   }
   g.grid(37,6,(_,j,t,w)=>[curve(t,w),k===1?m.leather:hard,.823+.14*cos(5*t)],false,true)
   for(let w of [0,1])g.tube(Array.from({length:37},(_,i)=>curve(i/36,w)),m.shadow,1.7,5)
   for(let i=0;i<6;i++)g.bead(curve(i/6,.5),3.1,3.4,3.1,m.gold,7)
 }
}
function hand(g,s,ref,data){
 const bind=ref.x.clone().multiplyScalar(1e3)
 g.bind(ref.j.name,(x,y,z)=>[x+bind.x,y+bind.y,z+bind.z])
 const base=g.points.length/3
 const {p,index}=data
 for(let k=0;k<p.length;k+=6){
   const v=.241+.38*p[k+3]/255+.327*pow(p[k+4]/255,2)+.086*p[k+5]/255
   g.vertex([-s*1000*p[k],1000*p[k+1],1000*p[k+2]],tan,v)
 }
 for(let k=0;k<index.length;k+=3){
   const a=index[k]+base,b=index[k+1]+base,c=index[k+2]+base
   if(s<0)g.indices.push(a,b,c)
   else g.indices.push(a,c,b)
 }
 g.loft([[-76,8,hard],[-72,16,m.shadow],[-68,19,m.gold],[-59,19,hard],
   [51,19,hard],[57,18,m.bronze],[64,19,m.gold],[69,17,m.leather],[79,7,m.shadow],[82,.7,m.gold]]
    .map(([h,r,c])=>[h,r,r,c,1,0,93.12]),18)
}
export function equipDriver(model,data){
 const body=model.getObjectByName('Sumitra_Body')
 cut(body)
 const g=new Forge(body)
 muslinRobe(g)
 pagri(g)
 for(const s of [-1,1]){
   const id=s<0?'R':'L'
   const o=wrist(body.skeleton,'Hand'+id),e=wrist(body.skeleton,'ForeArm'+id)
   bracer(g,o,e)
   hand(g,s,o,data)
   const end=new T.Group()
   end.name='Rein'+id
   end.position.copy(o.x).add(V(0,-.059,.09312)).applyMatrix4(o.im)
   o.j.add(end)
 }
 const material=new T.MeshStandardMaterial({name:'Regalia hide • charioteer',side:T.DoubleSide,
  vertexColors:true,metalness:.018,roughness:.667})
 jamdani(material)
 g.attach(body.parent,{skeleton:body.skeleton,bindMatrix:body.bindMatrix,material},'Driver • bracers and gloves')
 return body.parent.children.at(-1)
}
export function grasp(rider){
 const body=rider.getObjectByName('Sumitra_Body')
 const hands=[-1,1].map(s=>{
   const o=wrist(body.skeleton,'Hand'+(s<0?'R':'L'))
   return {o:o.j,q:pose(s).multiply(o.q)}
 })
 const modelQ=new T.Quaternion(),parent=new T.Quaternion()
 return ()=>{
   body.getWorldQuaternion(modelQ)
   for(const {o,q} of hands){
     o.parent.getWorldQuaternion(parent)
     o.quaternion.copy(parent.invert().multiply(modelQ).multiply(q))
   }
 }
}
