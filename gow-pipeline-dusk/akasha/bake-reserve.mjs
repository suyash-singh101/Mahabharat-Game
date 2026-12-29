// Only the extra motion is new. Each matrix is relative to the *same*
// dressed rest mesh the front line uses. No extra body, face or armament
// vertices, even in photo mode.
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {loader,workshop,parts,archive} from './atlas-bake.mjs'
import {soldier} from '../combat.mjs'
import {equip} from '../native-rig/formation.mjs'
import {sampler} from '../native-rig/legion.mjs'
import {spearman,reach} from './retinue-poses.mjs'
import {holdAxis} from '../native-rig/fingers.mjs'
import {bar} from './straps.mjs'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {entries,store,packageLibrary}=archive()
const {head,colorSample}=await workshop()
const lib=await loader.loadAsync('assets/Enemies/Vanguard-Einherjar.glb')
const {sin,cos,PI,max,min,abs}=Math
const {smoothstep,lerp}=T.MathUtils
const v=(...p)=>new T.Vector3(...p),q=()=>new T.Quaternion()
const at=o=>o.getWorldPosition(v()),rot=o=>o.getWorldQuaternion(q())
const world=(o,r)=>o.quaternion.copy(rot(o.parent).invert().multiply(r))
const angles=(x,y,z)=>q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const orient=(bone,delta)=>world(bone,delta.multiply(rot(bone)))
const M=new T.Matrix4()
async function company(id){
 const root=new T.Group()
 const kit=await soldier(id===1?'Spearman-B':'Spearman-A',root,loader,id,true)
 const rig=equip(kit,lib,id)
 head(rig,id)
 const waiting=spearman(rig,id)
 waiting.pose(0)
 const palette=[]
 parts(rig,id,palette,colorSample)
 const {bone,group,node,model}=rig
 const player=sampler(rig)
 const pose=[]
 group.traverse(o=>{if(o.isBone||o===node('HandR')||o===node('HandL')||o===node('LanceGrip'))pose.push([o,o.position.clone(),o.quaternion.clone()])})
 function recover(w){
  for(const [o,p,r] of pose){
   o.position.lerp(p,w)
   o.quaternion.slerp(r,w)
  }
 }
 const arm=side=>['UpperArm','LowerArm','Wrist'].map(k=>bone('JO'+side+k+'1'))
 const left=arm('Left'),right=arm('Right'),wrist=right[2]
 const grip=node('HandR'),shield=node('HandL'),pole=node('LanceGrip')
 const thong=holdAxis(-1),barAxis=bar(id===1),lance=holdAxis(1)
 const skull=bone('JoHead1'),pelvis=bone('joPelvis1')
 const channels=rig.clips.find(c=>+c.userData.id===2)
 const track=channels.tracks.find(t=>t.name==='ZeroJoint.position').values
 const period=channels.userData.frames-1
 const walk=n=>-track[3*n+2]*model.scale.x
 const delta=n=>walk(n%period+1)-walk(n%period)
 const data=[],takes=[]
 function sample(){
  for(const {o,rest} of palette){
   const m=M.multiplyMatrices(o.matrixWorld,rest).elements
   for(let r=0;r<3;r++)for(let c=0;c<4;c++){
    const x=m[4*c+r]
    if(!Number.isFinite(x)||abs(x)>5)throw Error('bad joint '+o.name)
    data.push(T.DataUtils.toHalfFloat(x))
   }
  }
 }
 for(const steps of [41,21]){
  const start=data.length/(palette.length*12),arc=[0]
  recover(1);player.reset()
  // The lead boot is returning forward at 37. The first and last six
  // frames take the weight from or onto two feet.
  const offset=37,end=steps+4
  let hand=rot(wrist)
  for(let f=0;f<=end;f++){
   const weight=n=>smoothstep(n,.3,6.9)*smoothstep(end-n,.57,9.7)
   const running=weight(f),phase=(f+offset)%period
   if(f>0)arc.push(arc[f-1]+weight(f-.5)*delta(f+offset-1))
   const t=f/30,w=phase*4*PI/period
   const load=smoothstep(f,0,5)*smoothstep(end-f,0,7)
   player.play(2,phase/period,t,.1,0,true)
   const lean=sin(2*w+.62)
   orient(bone('JOBack1'),angles(.045+.036*lean,.027*(1-id),.037*sin(w)))
   orient(skull,angles(-.082-.022*lean,.075*(id-1),-.025*sin(w)))
   // Hold the shield across the chest. Counterbalance the running
   // arm with the butt of the lance, then carry it into the brake.
   const target=v(.223+.042*sin(w-.14),1.031+id*.061+.048*cos(2*w),.399+.091*cos(w+.61))
   reach(...left,target,v(.35,-.83,-.38))
   const front=angles(-.263-.059*cos(w),.172+.231*sin(w),.114*cos(w))
   const gl=rot(left[2]),pin=thong.clone().applyQuaternion(gl)
   const handL=gl.premultiply(q().setFromUnitVectors(pin,barAxis.clone().applyQuaternion(front)))
   world(left[2],handL)
   shield.quaternion.copy(handL.clone().invert().multiply(front))
   const native=at(wrist)
   native.lerp(v(-.418+.032*cos(w),.987+.091*id+.076*lean,.118-.216*cos(w)),.696)
   reach(...right,native,v(-.69,-1,-.47))
   const d=v(-.136+.059*sin(w),1,[1.18,.427,2.53][id]+.277*cos(w+1)).normalize()
   const free=rot(wrist)
   const natural=q().setFromUnitVectors(lance.clone().applyQuaternion(free),d).multiply(free)
   hand.premultiply(q().setFromUnitVectors(lance.clone().applyQuaternion(hand),d))
   hand.rotateTowards(natural,.157)
   world(wrist,hand)
   grip.quaternion.copy(hand.clone().invert().multiply(q().setFromUnitVectors(v(0,1,0),d)))
   pole.position.y=max(-.077,1.093-(at(grip).y-.046)/d.y)
   recover(1-running)
   pelvis.position.y-=.042*(load-running+.53*load)*sin(PI*f/end)**4
   rig.gear.update(t)
   rig.cloth(t,()=>0)
   group.updateMatrixWorld(true)
   sample()
  }
  takes.push({start,end,arc})
 }
 entries.push({id,frameCount:data.length/(palette.length*12),bones:palette.length,levels:[],joints:palette.map(({o})=>o.name),atlas:store(Uint16Array.from(data)),takes})
 console.log(id,palette.length,'links',takes.map(k=>k.arc.at(-1)))
}
for(let i=0;i<3;i++)await company(i)
const data=gzipSync(packageLibrary(),{level:9})
writeFileSync(process.env.RESERVE_OUT||'assets/Akasha/Reserve.bin',data)
console.log(data.length,'bytes')
