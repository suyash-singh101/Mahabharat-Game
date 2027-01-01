import * as T from 'three'
import {shieldFace} from '../boss-contact.mjs'
import {parryFrame} from './sword-forms.mjs'
import {talwar} from './talwar.mjs'
import {strikeFrame,stride,evadePose,forwardWeight} from '../boss-strides.mjs'

const v=()=>new T.Vector3()

// Both modes use the very same sampler, including the native hand layers
// and support-foot correction. Only the group fight needs a swept edge.
export function driver(actor,player){
 const {model,root,clips}=actor
 const nodes=new Map()
 model.traverse(o=>nodes.set(o.name,o))
 const clipData=clips.map(c=>{
  const rootTrack=c.tracks.find(t=>t.name==='ZeroJoint.position')
  return {id:c.userData.id,end:c.duration,rootPosition:rootTrack?.createInterpolant()??{evaluate:()=>[0,0,0]}}
 })
 const sword=player.blade,shield=player.shield,style=talwar(actor,player)
 const old=v(),now=v(),delta=v(),save=v()
 const body=nodes.get('JOBack3'),hip=nodes.get('joPelvis1'),head=nodes.get('JoHead1')
 // Thirteen longitudinal sections of the actual steel. Each sample spans its real
 // width, including the curved point. These points are used by both hits and FX.
 const steel=sword.children.find(o=>o.material?.name?.includes('Damascus'))
 const verts=steel.geometry.userData.sweepEnvelope??steel.geometry.attributes.position
 const edge=Array.from({length:13},(_,j)=>{
   const y=.152+j*.778/12,p=v(),s=v()
   let count=0
   for(let i=0;i<verts.count;i++){
    if(Math.abs(verts.getY(i)-y)>.034)continue
    p.add(s.fromBufferAttribute(verts,i));count++
   }
   if(!count)throw Error('Empty talwar section '+j)
   return p.multiplyScalar(1/count)
 })
 edge[12].set(.28746042,.9298748,.00602594)
 // Use the same raised lotus surface as the single-opponent encounters.
 // The shield is rigid, so only the initial pose needs a ray intersection.
 const hub=shieldFace(shield)()
 const blade=edge.map(v),disc=v(),chest=v(),pelvis=v(),crown=v()
 function trace(){
  sword.updateWorldMatrix(true,false)
  for(let j=0;j<edge.length;j++)blade[j].copy(edge[j]).applyMatrix4(sword.matrixWorld)
  shield.localToWorld(disc.copy(hub))
  body.getWorldPosition(chest);hip.getWorldPosition(pelvis);head.getWorldPosition(crown)
 }
 let current=-1,t=0,fade=0,age=0,data,loop=false,key=0
 const evade={10:Math.PI/2,11:-Math.PI/2,12:Math.PI,13:0}
 let deflect=false,lift=null,foot=0,slipAngle=null
 function sample(walk){
  if(current===18){player.apply(data.id,t*30,key,age,fade);return}
  const guard=current===3||current===4
  const state={guard,parry:deflect,walk,travel:foot,impact:current===4?age:10}
  if(current===3&&lift!=null&&age<lift+.045){
    player.apply('0053',parryFrame(age,lift,false),'lift-'+key,age,Math.min(.072,lift*.76))
  }else if(evade[current]!=null){
    const {clip,frame,drift}=evadePose({yaw:slipAngle,facing:0},age)
    style.carry(clip,frame,key,age,fade,{drift})
  }else if(current===4&&deflect)player.apply('0053',3.75+age*30,key,age,fade)
  else{
    if(walk!=null&&!guard){
      const axis=current===6?0:current===7?Math.PI:current===8?-Math.PI/2:Math.PI/2
      const diff=walk-axis
      state.drift=Math.atan2(Math.sin(diff),Math.cos(diff))
    }
    style.carry(data.id,t*30,key,age,fade,state)
  }
 }
 function play(id,repeating=false,blend=.12,offset=0,reply=false,heading=null,lead=null){
  lift=lead
  slipAngle=heading??evade[id]
  current=id;data=clipData[id];age=0;fade=blend;loop=repeating;t=offset
  deflect=reply
  if(!blend)foot=0
  key++
  sample()
 }
 function advance(dt,walk=null,distance=null){
  old.fromArray(data.rootPosition.evaluate(t));age+=dt
  t+=current>=6&&current<=9&&distance!=null?distance/3:dt
  delta.set(0,0,0)
  if(t>data.end&&loop){
    delta.add(old).sub(save.fromArray(data.rootPosition.evaluate(data.end)))
    old.fromArray(data.rootPosition.evaluate(0));t-=data.end
  }
  t=Math.min(data.end,t)
  delta.add(old).sub(now.fromArray(data.rootPosition.evaluate(t)));delta.y=0
  // Use the same committed slips to either side. The normal backward
  // run has neither the low shoulder nor the plant of a sudden dodge.
  const facing=slipAngle
  if(facing!=null){
    const pose={yaw:facing,facing:0}
    const length=2.29*(evadePose(pose,age).progress-evadePose(pose,age-dt).progress)
    delta.set(Math.sin(facing)*length,0,Math.cos(facing)*length)
  }else if(current===3){
    const advance=walk==null?0:distance??dt*1.61
    foot+=advance
    delta.set(Math.sin(walk??0)*advance,0,Math.cos(walk??0)*advance)
  }
  sample(walk)
  return delta.applyQuaternion(root.quaternion)
 }
 function strike(a,elapsed,dt,gap){
  current=-1
  const running=elapsed<a.run
  const clip=running?'1199':a.clip
  const frame=running?elapsed*55:strikeFrame(a,elapsed)
  const blend=running?.068:Math.min(.096/a.stroke.speed,(a.stroke.hit-a.run)*.46)
  if(running)style.carry(clip,frame,clip+'-'+a.serial,elapsed,blend)
  else style.strike(a,elapsed,blend)
  t=frame/30
  const movement=stride(a,Math.max(0,elapsed-dt),elapsed)
  // Respect the same planted distance as the single-opponent moves.
  const space=a.connected?Math.min(a.reach,1.32):a.reach
  const forward=Math.min(movement.z*forwardWeight(a.retreat),Math.max(0,gap-space),a.landed?Infinity:a.measure)
  a.measure-=forward
  return delta.set(movement.x,0,forward).applyQuaternion(root.quaternion)
 }
 return {play,advance,strike,trace,disc,blade,chest,pelvis,crown,shield,sword,
  get id(){return current},get time(){return t}}
}
