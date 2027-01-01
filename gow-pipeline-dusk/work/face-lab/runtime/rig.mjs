import {Euler,Quaternion,Vector3} from 'three'
import {clamp,ease,mix} from './math.mjs'
import {bindFields,portraitPages} from './fields.mjs'
import {follow,readPose} from './tissue.mjs'
import {buildSteps,finishSteps} from '../../../akasha/loading.mjs'
import {queueStress} from './volume/upload.mjs'
import {fitLids} from './volume/lids.mjs'
import {dental} from './volume/dental.mjs'
import {labialContact} from './volume/lips.mjs'
import {malar} from './volume/malar.mjs'
import {mountVolume} from './volume/index.mjs'
import {bindBrows} from './follicles.mjs'
import {surface} from './surface.mjs'

const {max,min,abs,asin,atan2,sign,sin}=Math
export function visible(o){
 for(;o;o=o.parent)if(!o.visible)return false
 return true
}
const vector=(...a)=>new Vector3(...a)
const angles=new Euler(0,0,0,'YXZ')
const rotation=(pitch,yaw)=>new Quaternion().setFromEuler(angles.set(pitch,yaw,0,'YXZ'))
export function findPortrait(root){
 const list=[]
 root?.traverse(o=>{if(o.isMesh&&o.userData.portraitPiece==='face')list.push(o)})
 return list[0]
}
export function fittings(face,model){
 let socket=face.parent
 if(face.isSkinnedMesh){
   let eye
   model.traverse(o=>{if(o.userData.portraitPiece==='eye')eye=o})
   if(!eye)return
   socket=eye.parent
 }
 const parts=socket.children.filter(o=>o!==face&&o.userData.portraitPiece)
 parts.push(face)
 const eyes=parts.filter(o=>o.userData.portraitPiece==='eye')
 if(eyes.length!==2)return
 const center=eyes[0].position.clone().lerp(eyes[1].position,.5)
 return {face,eyes,parts,socket,center,position:()=>socket.localToWorld(center.clone())}
}

// Build one writer per unique array/index pair. On the hero four meshes
// alias the same eleven floats. Reading and blending those four times makes
// a lip outrun the incisors every time the shot eases in.
export function channels(parts){
 const buffers=new Map()
 for(const o of parts){
   const weights=o.morphTargetInfluences
   if(!weights)continue
   if(!buffers.has(weights))buffers.set(weights,{weights,keys:new Map(),saved:weights.slice()})
   const bucket=buffers.get(weights)
   for(const [key,index] of Object.entries(o.morphTargetDictionary||{})){
     if(!['Breeze','Lift'].includes(key))bucket.keys.set(index,key)
   }
 }
 const joints=[...buffers.values()].filter(b=>b.keys.size)
 let dirty=false
 function write(values){
   for(const {weights,keys,saved} of joints)for(const [i,key] of keys){
     if(!dirty)saved[i]=weights[i]
     if(values[key]!=null)weights[i]=values[key]
   }
   dirty=true
 }
 function restore(){
   if(!dirty)return
   for(const {weights,keys,saved} of joints)for(const [i] of keys)weights[i]=saved[i]
   dirty=false
 }
 return {write,restore,count:joints.reduce((n,b)=>n+b.keys.size,0)}
}
function focus(eyes,p,target){
 let avg=0
 for(const o of eyes){
   const lateral=sign(o.position.x)
   const direction=vector(0,0,1).applyQuaternion(o.quaternion)
   let yaw=atan2(direction.x,direction.z),pitch=-asin(clamp(direction.y,-1,1))
   if(target){
     const ray=o.parent.worldToLocal(target.clone()).sub(o.position).normalize()
     const w=ease(ray.z,-.12,.47)
     yaw=mix(yaw,clamp(atan2(ray.x,ray.z),-.39,.39),w)
     pitch=mix(pitch,clamp(-asin(clamp(ray.y,-1,1)),-.274,.267),w)
   }
   if(p.gaze){
     // Small convergence toward a common point. The far gate and the
     // guard an arm's length away should not use the same vergence.
     yaw=mix(yaw,p.gaze[0]-lateral*atan2(.03162,max(.47,p.depth)),p.focus)
     pitch=mix(pitch,p.gaze[1],p.focus)
   }
   yaw=clamp(yaw+p.microX,-.405,.405)
   pitch=clamp(pitch+p.microY+.033*p.blink,-.253,.267)
   o.quaternion.copy(rotation(pitch,yaw))
   p[lateral<0?'yawR':'yawL']=yaw
   avg+=pitch
 }
 p.pitch=avg*.5
}
function solve(p){
 const blink=clamp(p.blink)
 const pain=clamp(p.flinch||0)
 // Let upper and lower lids seal before relaxing them into the tuck.
 const shut=blink*(.913+.027*clamp(p.tight))
 const contact=clamp(p.contact||0)
 const jaw=clamp(p.jaw,0,.997)
 const values={Blink:shut,BrowFurrow:clamp(p.furrow),Cry:jaw,Guard:0,
   Flinch:.068*pain,Breath:0,Brace:0,Vigil:0,Squint:0,Release:0,Settle:0}
 p.jawRoll=jaw
 p.rest=1
 for(const side of ['L','R']){
   const opening=1-ease(shut,.055,.88)
   p['wide'+side]*=opening
   p['squeeze'+side]*=1-.88*ease(shut,.05,.902)
   p['lidFollow'+side]=clamp(3.58*p.pitch,-.846,.964)*opening
   p['sweep'+side]=4*shut*(1-shut)
   p['closed'+side]=shut
   p['offset'+side]=(side==='L'?1:-1)*.073*p['sweep'+side]
 }
 if(contact>.01){
   p.dropLip*=1-contact;p.liftLip*=1-contact
 }
 return values
}
export const bindPortrait=actor=>finishSteps(buildPortrait(actor))
export const preparePortrait=actor=>buildSteps(buildPortrait(actor))
function* buildPortrait(actor){
 const {face,parts,eyes}=actor
 const start=performance.now()
 const {include,readAhead}=portraitPages()
 const offsets=[face,...parts.filter(o=>o!==face&&o.userData.portraitPiece!=='eyebrows')].map(o=>bindFields(o,actor.id,null,include)).filter(Boolean)
 const groom=parts.filter(o=>o.userData.portraitPiece==='eyebrows').map(o=>bindBrows(o,face)).filter(Boolean)
 let solver,simulated=false
 yield
 const contact=labialContact(face)
 yield
 const lids=yield* fitLids(actor,include)
 yield
 const molars=dental(actor)
 yield
 const cheek=actor.kind==='hero'?malar(face,include):null
 const display=surface(actor)
 const slots=channels(parts)
 const saved=eyes.map(o=>o.quaternion.clone())
 let dirty=false
 function recover(){
   if(!dirty)return
   slots.restore()
   for(let i=0;i<2;i++)eyes[i].quaternion.copy(saved[i])
   dirty=false
 }
 function sync(){
   for(let i=0;i<eyes.length;i++)saved[i].copy(eyes[i].quaternion)
   slots.write(readPose(actor))
   dirty=true
 }
 function deform(s,rendering=true,level=null,options={},fitLids=!!level,useCpu=true){
   const p=follow(actor,s)
   slots.write(p.source)
   dirty=true
   for(let i=0;i<eyes.length;i++)saved[i].copy(eyes[i].quaternion)
   if(!useCpu&&!level&&!fitLids){
     if(simulated){
       for(const m of offsets)m.restore()
       for(const m of groom)m.restore()
       simulated=false
     }
     // Keep the hero's muscle state continuous across camera turns. The
     // hidden surface needs neither the dense offsets nor any GPU writes.
     if(options.trackHidden&&actor.kind==='hero')solver?.track?.(p,s,options)
     display.pose(p,rendering)
     return p
   }
   if(level&&solver?.level!==level)solver=mountVolume(actor,level,options)
   if(level){p.placedSin=p.hingeSin;p.placedCos=p.hingeCos}
   for(const m of offsets)m.pose(p,simulated&&m.mutated!==false,rendering)
   if(level){
     solver.pose(p,s,options)
     offsets[0].seal?.(p)
     if(options.dental!==false)molars?.(p)
   }
   if(fitLids)lids.pose(p,options.lids)
   if(level||rendering)contact.resolve(p,{project:!!level&&options.contact!==false})
   if(cheek&&fitLids&&options.cheek!==false){
     cheek(p,options.cheek)
     p.softJaw=options.cheek?.light!==false
   }
   queueStress(face)
   simulated=!!level||fitLids
   for(const m of groom)m.pose(p)
   display.pose(p,rendering)
   return p
 }
 function restore(){
   recover()
   for(const m of offsets)m.restore()
   for(const m of groom)m.restore()
   display.restore()
 }
 function pose(p,target,rendering=true){
   for(let i=0;i<2;i++)saved[i].copy(eyes[i].quaternion)
   dirty=true
   focus(eyes,p,target)
   const legacy=solve(p)
   slots.write(legacy)
   for(const m of offsets)m.pose(p,simulated&&m.mutated!==false,rendering)
   simulated=false
   for(const m of groom)m.pose(p)
   display.pose(p,rendering)
   return legacy
 }
 function dispose(){restore();for(const m of [...offsets,...groom])m.dispose();display.dispose();solver=null}
 // Split construction of the dense close-up data from the first
 // deformation. Preparing a field does not switch the visible geometry.
 async function prepareDetails(options,yieldTask){
   await cheek?.prepare()
   for(const m of offsets)if(m.prepare){
     await yieldTask()
     m.prepare()
   }
   await yieldTask()
   solver??=mountVolume(actor,'live',options,include)
 }
 return {pose,deform,sync,prepareDetails,get solver(){return solver},display,recover,restore,dispose,readAhead,slots:slots.count,bindMs:performance.now()-start,
   actions:[...new Set(offsets.flatMap(m=>m.keys))]}
}
