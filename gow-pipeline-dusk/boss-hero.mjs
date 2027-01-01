import * as T from 'three'
import {talwar} from './native-rig/talwar.mjs'
import {parryFrame} from './native-rig/sword-forms.mjs'
import {shieldFace} from './boss-contact.mjs'
import {bank, unpack, strikeFrame, evadePose, fallFrame} from './boss-strides.mjs'

const vec=(...xyz)=>new T.Vector3(...xyz)
const pos=o=>o.getWorldPosition(vec())
const {min,max,sin,cos,abs}=Math
const {smoothstep}=T.MathUtils

// Bind once to the GLB joints. A deterministic seek is important here. A
// parried strike can hold the same time for several frames, or be cancelled
// into a counter while the other actor is still playing its recoil.
function makeSampler(actor,align) {
  const {byId,model,clips}=actor
  const objects=new Map(),slots=new Map(),sequences={}
  model.traverse(o=>objects.set(o.name,o))
  function bind(node,prop,track) {
    const current=node[prop]
    if(!slots.has(current)){
      slots.set(current,{current,rest:current.clone(),last:current.clone(),from:current.clone()})
    }
    return {current,curve:track.createInterpolant()}
  }
  for(const clip of clips){
    const id=clip.userData.id
    const channels=clip.tracks.map(track=>{
      const {nodeName,propertyName}=T.PropertyBinding.parseTrackName(track.name)
      return bind(objects.get(nodeName),propertyName,track)
    })
    sequences[id]={name:clip.name,channels}
  }
  for(const [id,raw] of Object.entries(bank)){
    if(sequences[id])continue
    if(!raw.q)throw Error('Missing native motion '+raw.name)
    const count=raw.end-raw.start+1
    const times=Float32Array.from({length:count},(_,i)=>(raw.start+i)/30)
    const channels=[]
    for(const [chunk,prop,Type,width] of [
      [raw.q,'quaternion',T.QuaternionKeyframeTrack,4],
      [raw.p,'position',T.VectorKeyframeTrack,3],
    ]){
      const data=unpack(chunk.samples)
      chunk.ids.forEach((id,i)=>{
        const o=byId[id]
        const track=new Type(o.name+'.'+prop,times,data.subarray(i*count*width,(i+1)*count*width))
        channels.push(bind(o,prop,track))
      })
    }
    sequences[id]={name:raw.name,channels}
  }

  const all=[...slots.values()]
  const left=objects.get('JOLeftAnkle1'),right=objects.get('JORightAnkle1')
  const lowest=()=>min(pos(left).y,pos(right).y)-actor.root.position.y
  let previous=null,began=-1,fromY=0
  return {
    reset(){previous=null;began=-1},
    apply(id,frame,key,now,span,adjust,bridge){
      if(previous!==key){
        if(previous!==null){
          began=now
          if(span>0)bridge?.start()
          fromY=lowest()
          for(const a of all)a.from.copy(a.last)
        }
        previous=key
      }
      const blend=span>0?1-smoothstep(now-began,0,span):0
      model.position.y=0
      for(const a of all)a.current.copy(a.rest)
      const sequence=sequences[id]
      for(const {current,curve} of sequence.channels)current.fromArray(curve.evaluate(frame/30))
      // Capture the fitted performance before blending, so cancelling a
      // move starts from the pose that was actually on screen.
      if(adjust){align();adjust()}
      if(bridge&&blend>0)bridge.end()
      const toY=blend>0?lowest():0
      if(blend>0){
        for(const {current,from} of all){
          if(current.isQuaternion)current.slerp(from,blend)
          else current.lerp(from,blend)
        }
      }
      // Opposing leg rotations can straighten the knees mid-blend. Blend
      // the support height as well, so neither foot tunnels into the sand.
      // The height of a genuine airborne key is preserved at either end.
      if(blend>0)model.position.y=T.MathUtils.lerp(toY,fromY,blend)-lowest()
      align()
      if(bridge&&blend>0)bridge.fit(blend)
      // Capture the fitted pose for a subsequent cancel. Terrain
      // corrections and presentation layers run after this sampler.
      for(const {current,last} of all)last.copy(current)
      return sequence.name
    },
  }
}

function actionPose(s) {
  const {action:a,hero:h,intent:b}=s
  const age=a?s.time-a.start:0
  if(s.state==='lost')return ['0200',fallFrame(s.time-s.ended),.103]
  if(!a){
    if(h.walk!=null&&s.state==='fighting'){
      const dir=h.walk-h.yaw,x=sin(dir),z=cos(dir)
      const id=abs(z)>=.707?(z>0?'1199':'1202'):(x>0?'1200':'1198')
      return [id,h.travel*10%(id==='1202'?45:44),.112]
    }
    return ['0569',s.elapsed*30%200,.14]
  }
  if(a.stroke){
    if(age<a.run)return ['1199',age*55,.068]
    if(s.state==='won'&&age>a.stroke.end)return ['0569',(age-a.stroke.end)*30%200,.216]
    const impact=a.connected&&s.time===a.impact
    return [a.clip,strikeFrame(a,impact?a.stroke.hit:age),min(.096,(a.stroke.hit-a.run)*.46)]
  }
  if(a.id==='dodge'){
    const {clip,frame}=evadePose(a,age)
    return [clip,frame,.066]
  }
  if(a.id==='guard'){
    // The rising shield in the parry clip meets a spear at frame 3.5.
    // The planted crouch from the combo holds a lower guard indefinitely.
    const dt=s.time-(b?.impact??0)
    if(b?.outcome==='parry'&&dt<.41)return ['0053',parryFrame(age,b.at-a.start,true),.072]
    if(b?.outcome==='guard'&&dt<.24)return ['0056',dt*30,.092]
    if(b&&!b.resolved&&!b.spec.red&&b.at-a.start<=.255)
      return ['0053',parryFrame(age,b.at-a.start,false),min(.072,max(.001,(b.at-a.start)*.76))]
    return ['0018',44+6*sin(age*2.3),.077]
  }
  return [a.clip,min(22,age*53),.057]
}

// Check both ends of each handle against fixed points on the wrist. This
// catches a prop rotating away from the hand even if its origin stays put.
function mounting(prop,wrist) {
  if(prop.parent!==wrist)throw Error('Unbound '+prop.name)
  prop.updateMatrix()
  const anchors=[vec(),vec(0,.12,0),vec(0,0,.1)]
  const local=anchors.map(p=>p.clone().applyMatrix4(prop.matrix))
  return ()=>{
    const errors=anchors.map((a,i)=>prop.localToWorld(a.clone()).distanceTo(wrist.localToWorld(local[i].clone()))*1000)
    return {wrist:wrist.name,socketErrorMm:errors[0],cuffErrorMm:max(errors[1],errors[2])}
  }
}

// Interpolate the actual joint chain between rendered samples. A fast
// underhand lift can cover more than a metre in one frame. Connecting only
// the two tips would cut straight through the arc and through the fighter.
function bladeSweep(root,blade,tip) {
  const chain=[]
  for(let node=blade;node;node=node.parent){
    chain.unshift({node,p:vec(),q:new T.Quaternion()})
    if(node===root)break
  }
  const matrix=new T.Matrix4(),part=new T.Matrix4(),p=vec(),q=new T.Quaternion()
  const previous=vec(),point=vec(.28746042,.9298748,.00602594)
  let serial,last=-1
  return (time,action)=>{
    const end=tip(),sweep=[]
    if(action.serial===serial&&time>last&&time-last<.109){
      const pieces=min(10,Math.ceil(end.distanceTo(previous)/.172))
      for(let i=1;i<pieces;i++){
        const u=i/pieces
        matrix.copy(root.parent.matrixWorld)
        for(const item of chain){
          const {node}=item
          p.lerpVectors(item.p,node.position,u)
          q.slerpQuaternions(item.q,node.quaternion,u)
          matrix.multiply(part.compose(p,q,node.scale))
        }
        sweep.push({base:vec().setFromMatrixPosition(matrix),tip:point.clone().applyMatrix4(matrix),u})
      }
    }
    for(const item of chain){
      item.p.copy(item.node.position)
      item.q.copy(item.node.quaternion)
    }
    previous.copy(end)
    last=time;serial=action.serial
    return {base:pos(blade),tip:end,power:action.stroke.heavy?1.34:.92,solar:action.id==='burst',sweep,serial}
  }
}

export function nativeFighter(actor,soil) {
  const {root,model,features}=actor
  const find=key=>model.getObjectByName(key)
  const zero=find('ZeroJoint'),chest=find('JOBack3'),pelvis=find('joPelvis1'),head=find('JoHead1')
  const blade=find('Abhimanyu_Talwar'),shield=find('Abhimanyu_LotusShield')
  const tip=()=>blade.localToWorld(vec(.28746042,.9298748,.00602594))
  const face=shieldFace(shield),hub=face()
  const disc=()=>shield.localToWorld(hub.clone())
  const swordMount=mounting(blade,find('JORightWrist1')),dhalMount=mounting(shield,find('JOLeftWrist1'))
  const bind=model.position.clone()
  // Consume horizontal root motion once in the movement controller.
  // Preserve the original height, including airborne keys.
  const sampler=makeSampler(actor,()=>{
    model.position.x=bind.x+zero.position.x
    model.position.z=bind.z+zero.position.z
  })
  const upper={sword:find('JORightUpperArm1'),shield:find('JOLeftUpperArm1')}
  const trail=bladeSweep(root,blade,tip)
  const ankles=[find('JOLeftAnkle1'),find('JORightAnkle1')]
  function step(){
    const [left,right]=ankles.map(pos)
    return left.y<right.y?left:right
  }
  let pose
  function reset(){
    sampler.reset()
    model.position.copy(bind)
    actor.reset()
    pose=null
  }
  function apply(id,frame,key,t,span,adjust,bridge) {
    const clip=sampler.apply(id,frame,key,t,span,adjust,bridge)
    pose={clip,id,frame}
  }
  let sword
  function perform(a,age,span,clock){
    sword??=talwar(actor,fighter)
    sword.strike(a,age,span,clock)
  }
  function play(s,camera){
    const [id,frame,blend]=actionPose(s)
    const h=s.hero
    root.position.set(h.x,soil(h.x,h.z)-.022,h.z)
    root.rotation.y=h.yaw
    const a=s.action
    if(a?.form&&id===a.form.clip){
      perform(a,a.connected&&s.time===a.impact?a.stroke.hit:s.time-a.start,blend,s.time)
    }else apply(id,frame,id+'-'+(a?.serial??0),s.time,blend)
    features.update(s.state==='ready'?s.elapsed:s.time,camera,{})
  }
  function report(){
    return {pose,player:root.position.toArray(),head:pos(head).toArray(),tip:tip().toArray(),
      shield:disc().toArray(),grips:{sword:swordMount(),shield:dhalMount()}}
  }
  const body=()=>pos(chest).lerp(pos(pelvis),.19).addScaledVector(vec(sin(root.rotation.y),0,cos(root.rotation.y)),.14)
  const fighter={root,model,soil,blade,shield,upper,play,tip,disc,face,body,reset,report,apply,perform,trail,step,get pose(){return pose}}
  return fighter
}
