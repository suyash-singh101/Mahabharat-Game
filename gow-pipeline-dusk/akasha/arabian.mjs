// Baked from the supplied Arabian Horse by vinish.dev (CC BY 4.0).
// Retargeted joint curves stay independent of the mesh materials and
// are shared by both teams. These are not in-place samples of the cart.
import * as T from 'three'
const {min,max,abs,floor,exp,sin,cos,PI}=Math
const {smoothstep,lerp}=T.MathUtils
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion()
const wrap=x=>x-floor(x)
const gaits=['Gallop','Trot','Walk','Idle']
const xAxis=V(1,0,0)
export function readArabian(buffer){
 const f=new Float32Array(buffer)
 let j=0
 const clips=gaits.map(name=>{
  const count=f[j++],size=f[j++],duration=f[j++],travel=f[j++]
  const contacts=[]
  for(let i=0;i<4;i++){
    const start=f[j++],length=f[j++],z=f[j++]
    contacts.push({start,length,z,centre:start+.5*length})
  }
  if(count<12||size!==61)throw Error('Incompatible Arabian motion cache')
  const keys=f.subarray(j,j+size*count)
  j+=size*count
  return {name,keys,count,size,duration,travel,contacts}
 })
 if(j!==f.length)throw Error('Incomplete Arabian motion cache')
 return clips
}
let loading
export function motionSource(){
 return loading??=fetch(T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Arabian.bin')).then(async r=>{
  if(!r.ok)throw Error('Arabian '+r.status)
  return readArabian(await r.arrayBuffer())
 })
}

// Preserve the velocity at ground contact when the chariot accelerates.
// In a faster gallop the foot passes through stance more quickly, then
// makes up the difference on the return swing. Horse and yoke stay in time.
function sample(clip,cycle,extension,amount,out,info){
 const {size,keys,count,contacts}=clip
 function fill(t,first,n){
  const x=wrap(t)*count
  const k=floor(x),u=x-k,h=u*u,r=h*u
  const a=(k+count-1)%count*size,b=k*size,c=(k+1)%count*size,d=(k+2)%count*size
  for(let i=first;i<first+n;i++){
   out[i]+=amount*(.5*(2*h-u-r)*keys[a+i]+(1-2.5*h+1.5*r)*keys[b+i]
    +.5*(u+4*h-3*r)*keys[c+i]+.5*(r-h)*keys[d+i])
  }
 }
 fill(cycle,0,33)
 for(let i=0;i<4;i++){
  const {centre,start,length,z}=contacts[i]
  const u=wrap(cycle-centre+.5)-.5
  const time=u*(1.+(extension-1.)*(1.-smoothstep(abs(u),.5*length/min(1.,extension),.446)))
  const k=33+i*7
  fill(centre+time,k,7)
  const leg=info[i]
  if(amount>leg.mix){
    leg.mix=amount;leg.time=wrap(time+centre-start);leg.duration=length
    leg.seconds=clip.duration*length
    leg.support=length>0?leg.time/length:0
    leg.planted=abs(time)<=.5*length+.00001
    leg.lead=start;leg.target=z;leg.phase=wrap(centre+time)
  }
 }
}

export function motionClock(clips,offset,length){
 const phase=new Float64Array([offset,offset,offset,offset])
 const weight=new Float64Array(4)
 const samplePose=new Float64Array(61),feet=Array.from({length:4},()=>({}))
 let speed=0,then=0,before=0,first=true,lift=-10,span=0
 const state={weights:weight,phase,pose:samplePose,feet}
 // Match the incoming clip at the four feet. A switch to trot can happen
 // under either diagonal pair. Minimise the distance of all four feet.
 function match(clip){
  let best=Infinity,at=0
  for(let j=0;j<clip.count;j+=4){
    let loss=0
    for(let i=0;i<4;i++){
      const k=33+7*i
      const r=j*clip.size+k
      const y=samplePose[k]-clip.keys[r],z=samplePose[k+1]-clip.keys[r+1]
      loss+=1.273*y*y+z*z
    }
    if(loss<best){best=loss;at=j/clip.count}
  }
  return at
 }
 return (t,d,vehicle)=>{
   const dt=t-then,ds=d-before
   state.vehicle=vehicle;state.dt=dt;state.ds=ds
   state.reset=first||dt<0||dt>.306||abs(ds)>max(.1,dt*33)
   if(!vehicle){
    phase[0]=wrap(offset+d/length)
    weight.set([1,0,0,0])
    samplePose.fill(0)
    for(const leg of feet)leg.mix=0
    sample(clips[0],phase[0],length/clips[0].travel,1,samplePose,feet)
   }else if(first||dt!==0||ds!==0){
    const snap=state.reset
    const advance=dt>0&&!snap?abs(ds)/dt:0
    if(snap){speed=advance;lift=-10}
    else if(speed<.061&&advance>.87){
      speed=advance;lift=t-dt;span=min(.216,1.12/advance)
    }else speed=lerp(speed,advance,1.-exp(-dt*11.8))
    const fast=smoothstep(speed,3.53,6.37),mid=smoothstep(speed,1.84,2.86)
    const slow=smoothstep(speed,.067,.864)
    const stride=min(6.39,max(4.153,clips[0].travel+(speed-9.06)*.213))*length/clips[0].travel
    const cycles=[stride,clips[1].travel,clips[2].travel]
    const go=span>0?smoothstep(t,lift,lift+span):1.
    const next=[fast*go,(mid-fast)*go,(slow-mid)*go,1.-slow*go]
    state.launch=go
    for(let i=0;i<3;i++)if(!snap&&next[i]>0&&!weight[i])phase[i]=wrap(match(clips[i])+(offset-.282)*(i===0?.914:.316))
    samplePose.fill(0)
    for(const leg of feet)leg.mix=0
    for(let i=0;i<4;i++){
      const clip=clips[i]
      const scale=cycles[i]||1
      phase[i]=i===3?wrap(t/clip.duration+offset):snap?wrap(d/scale+offset):wrap(phase[i]+ds/scale)
      weight[i]=next[i]
      if(weight[i]>0)sample(clip,phase[i],i===0?scale/clip.travel:1,weight[i],samplePose,feet)
    }
   }
   state.speed=speed;state.fast=weight[0];state.cycle=phase[0]
   first=false;then=t;before=d
   return state
 }
}

// Inverse hierarchy: the hind foot goes on the soil first. Place the
// longer target segments back along the transferred joint directions.
// The shoulder can slide under the skin. Segment lengths remain constant.
function limb(horse,code,links,sk,index){
 const front=code[0]==='F',side=code[1]==='L'?-1:1
 const rods=['Upper','Lower','Cannon','Pastern','Claw'].map(k=>sk.getBoneByName(k+code))
 const work=links.map(v=>v.clone()),[base,elbow,knee,heel,ankle,sole]=work
 const angles=[],lengths=[]
 for(let i=0;i<4;i++){
  const p=links[i],q=links[i+1]
  angles.push(Math.atan2(p.z-q.z,p.y-q.y))
  lengths.push(p.distanceTo(q))
 }
 const record={code,front,base,elbow,knee,heel,ankle,sole,rods}
 const k=33+7*index
 const dir=V(),unit=V(),q=Q(),bank=Q()
 const claw=rods[4]
 function update(state,track){
  const curve=state.pose
  const info=state.feet[index]
  const {time,duration,target}=info
  const y=curve[k],z=curve[k+1],pitch=curve[k+2]
  const flight=smoothstep(y,.097,.245)
  // In the gathered phase the hind feet pass outside the front
  // cannons. Preserve the wider hind track through the whole plant.
  const hind=.089*state.fast+.035*flight
  const x=links[4].x+side*(front?-.093*flight:hind)
  // Soil samples are shared by all five links of a limb. The tilt of the
  // bearing surface is additional to the pitching motion in the clip.
  bank.identity()
  ankle.set(x,y,z)
  sole.subVectors(links[5],links[4]).applyAxisAngle(xAxis,pitch).add(ankle)
  let planted=info.planted&&sole.y<.003&&abs(pitch)<.045
  info.grounded=planted
  if(track){
    dir.subVectors(ankle,sole)
    track(sole,bank,info,state)
    planted=info.grounded
    ankle.copy(sole).add(dir.applyQuaternion(bank))
  }
  claw.position.copy(ankle)
  claw.quaternion.setFromAxisAngle(xAxis,pitch).premultiply(bank)
  for(let j=3;j>=0;j--){
    const limb=rods[j],a=curve[k+3+j],L=lengths[j]
    const dx=(links[0].x-ankle.x)*[.38,.546,.074,0][j]
    unit.set(0,cos(a),sin(a))
    dir.copy(unit).multiplyScalar(Math.sqrt(max(.0001,L*L-dx*dx)));dir.x=dx
    const point=work[j].copy(work[j+1]).add(dir)
    limb.position.copy(point)
    limb.quaternion.setFromAxisAngle(xAxis,a-angles[j])
    if(abs(dx)>1.e-8)limb.quaternion.premultiply(q.setFromUnitVectors(unit,dir.normalize()))
  }
  const upper=curve[k+3],lower=curve[k+4],last=curve[k+5]
  const deg=180/PI
  Object.assign(record,info,{time,planted,step:target-sole.z,upper,lower,last,
    spring:curve[k+6]*deg,flex:(front?1:-1)*(lower-last)*deg,pitch:pitch*deg,
    shift:base.distanceTo(links[0])})
 }
 return {record,update}
}
export function retarget(horse,offset,length,restLeg){
 const sk=horse.root.getObjectByName('WarhorseMesh').skeleton
 const legs=['BL','BR','FL','FR'].map((code,i)=>limb(horse,code,restLeg(code),sk,i))
 const clock=motionClock(horse.motion,offset,length)
 horse.stride=legs.map(l=>l.record)
 const bone=k=>sk.getBoneByName(k)
 const bind=b=>Q().setFromRotationMatrix(sk.boneInverses[sk.bones.indexOf(b)]).invert()
 const trunk=bone('Barrel'),neck=bone('Neck'),poll=bone('Head'),dock=bone('Tail')
 const rest=trunk.position.clone()
 const bindBody=bind(trunk),bindNeck=bind(neck),bindPoll=bind(poll),bindDock=bind(dock)
 const e=new T.Euler(),head=Q(),shoulder=Q()
 return (t,distance,track,vehicle=false)=>{
    const state=clock(t,distance,vehicle)
    const {pose:p,cycle,fast}=state
    horse.action=state
    trunk.position.set(p[0],p[1],p[2]).add(rest)
    trunk.quaternion.setFromEuler(e.set(p[3],p[4],p[5])).multiply(bindBody)
    shoulder.setFromEuler(e.set(p[6],p[7],p[8])).multiply(bindNeck)
    head.setFromEuler(e.set(p[9],p[10],p[11])).multiply(bindPoll)
    neck.quaternion.copy(trunk.quaternion).invert().multiply(shoulder)
    poll.quaternion.copy(shoulder).invert().multiply(head)
    dock.quaternion.setFromEuler(e.set(.76*p[27],p[28],p[29])).multiply(bindDock)
      .premultiply(shoulder.copy(trunk.quaternion).invert())
    horse.face?.animate(t,cycle,horse.seed,p)
    for(const leg of legs)leg.update(state,track)
    horse.flex?.(cycle,fast)
    horse.groom?.(state,t)
 }
}
