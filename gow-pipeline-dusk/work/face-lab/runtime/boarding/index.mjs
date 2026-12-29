// Boarding corrections are evaluated over the game's completed pose, after
// its camera and contact marks. The transaction lasts for one draw only.
import {Vector3,Quaternion,Euler,Matrix4} from 'three'
import {arc,ease,clamp,mix} from '../math.mjs'
import {fitDraw} from './draw.mjs'
const V=(...p)=>new Vector3(...p)
const Q=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const {PI,sqrt}=Math
const up=()=>V(0,1,0)
const rotate=(p,q)=>p.clone().applyQuaternion(q)
const saveState=object=>({object,p:V(),q:new Quaternion(),s:V()})
function poseBuffer(nodes){
 const saved=nodes.filter(Boolean).map(saveState)
 let dirty=false
 return {
   save(){
     for(const {object,p,q,s} of saved){
       p.copy(object.position);q.copy(object.quaternion);s.copy(object.scale)
     }
     dirty=true
   },
   restore(){
     if(!dirty)return
     for(const {object,p,q,s} of saved){
       object.position.copy(p);object.quaternion.copy(q);object.scale.copy(s)
     }
     dirty=false
   }
 }
}

// Shape-preserving interpolation with a shared tangent on both sides
// of each knot. The game owns time, including the impact hold.
function path(t,knots){
 let j=1
 while(j<knots.length-1&&knots[j][0]<t)j++
 const a=knots[j-1],b=knots[j],dt=b[0]-a[0],u=clamp((t-a[0])/dt)
 const h=u*(1-u)
 function slope(i,k){
   const p=knots[i-1],q=knots[i],r=knots[i+1]
   if(!p||!r)return 0
   const left=(q[k]-p[k])/(q[0]-p[0]),right=(r[k]-q[k])/(r[0]-q[0])
   if(left*right<=0)return 0
   return 2*left*right/(left+right)
 }
 return a.slice(1).map((v,i)=>mix(v,b[i+1],u*u*(3-2*u))+
   dt*h*((1-u)*slope(j-1,i+1)-u*slope(j,i+1)))
}

// Relative to the deck. Position is the ankle, pitch is toe dorsiflexion.
// The toe lies along local Y. The actual sole is 119 mm ahead at the heel.
const strike=[
 [.112,-.184,.093,-.15,-1.955,.914],
 [.195,-.171,.177,-.083,-1.981,.667],
 [.293,-.15,.448,.108,-1.73,.389],
 [.373,-.124,.669,.268,-1.201,.235],
 [.427,-.096,.813,.436,-.803,.143],
 [.471,-.068,.899,.639,-.437,.071],
 [.522,-.047,.961,.845,-.058,.049],
 [.574,-.044,.967,.87,-.024,.039],
 [.654,-.061,.911,.811,-.237,.081],
 [.824,-.133,.665,.394,-1.122,.224],
 [.966,-.157,.401,.128,-1.698,.412],
 [1.154,-.153,.149,-.111,-1.908,.744],
 [1.283,-.149,.093,-.14,-1.972,.923]
]
function frameXY(x,y){
 const z=V().crossVectors(x,y).normalize()
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V().crossVectors(y,z),y,z))
}
function strikePose(cast,q,o){
 const b=cast.body,t=q.heave
 const w=arc(t,.092,.232,.921,1.304)
 if(w<=0)return
 const {rear,lead,pelvis,low,head,at,angle,orient}=b
 const plant=at(lead.c),support=angle(lead.c)
 const chest=angle(low),gaze=angle(head)
 const wind=arc(t,.139,.386,.672,1.076),drive=arc(t,.324,.506,.571,.793)
 const seat=at(pelvis).lerp(V(.084,.949,.049),wind)
 seat.z-=(o.depth??.094)*drive
 seat.y+=.013*drive
 const direction=angle(pelvis).slerp(Q(.062,PI-.16,.115),wind)
 b.hip(seat.x,seat.y,seat.z)
 orient(pelvis,direction)
 lead.to(plant,V(.32,0,1),1,support)
 orient(low,chest)
 b.turn(low,(o.incline??.254)*wind,-(o.coil??.912)*wind,(o.roll??.14)*wind)
 orient(head,gaze)
 if(o.guard!==false){
   const guard=arc(t,.229,.413,.661,.946)
   const w=guard*(o.guard??1)
   const origin=at(b.right.a)
   const hand=origin.add(V(...(o.hand||[-.517,-.331,-.111])))
   hand.z-=drive*.057
   const palm=V(...(o.palm||[-1,-.418,.314]))
   const axis=V(.11,1,-palm.y)
   cast.kit.place(0,hand,axis,palm,V(...(o.pole||[-.75,-.634,-1.24])),w)
 }
 const [x,y,z,pitch,toe]=path(t,strike)
 const target=V(x+wind*(o.x??-.07),y+wind*(o.y??-.031),z+drive*(o.z??.013))
 const toeUp=Q(pitch+drive*(o.pitch||0),PI+toe,.041*wind)
 // Keep the femur and tibia rotating about the same knee axis. Solving
 // the ankle alone lets the shin roll independently on the way through.
 const d=target.clone().sub(at(rear.a))
 const axis=V(-1,-.16-.125*wind,-.51+.415*wind)
 const pole=V().crossVectors(axis,d)
 const old=[rear.a,rear.b,rear.c].map(angle)
 rear.to(target,pole,1,toeUp)
 const a=at(rear.a),k=at(rear.b),f=at(rear.c)
 const u=k.sub(a).normalize(),v=f.sub(at(rear.b)).normalize()
 const hinge=V().crossVectors(v,u).normalize()
 const rot=[frameXY(hinge,u),frameXY(hinge,v),toeUp]
 for(const [i,bone] of [rear.a,rear.b,rear.c].entries())orient(bone,old[i].slerp(rot[i],w))
 cast.bow.root.position.copy(cast.kit.grip(1))
 return {w,wind,drive}
}
export function correction(cast,options={}){
 const {body:b,bow}=cast
 const joints=[b.pelvis,b.low,b.head,bow.root]
 for(const limb of [b.rear,b.lead,b.right,b.left])joints.push(limb.a,limb.b,limb.c)
 const string=fitDraw(cast,joints)
 const state=poseBuffer(joints),rendered=poseBuffer(joints)
 let dirty=false,values=null
 function restore(){
   if(!dirty)return
   state.restore()
   string.reset()
   b.pelvis.updateWorldMatrix(true,true)
   bow.root.updateWorldMatrix(true,true)
   dirty=false
 }
 function source(fn){
   if(!dirty)return fn()
   rendered.save()
   state.restore()
   b.pelvis.updateWorldMatrix(true,true)
   try{return fn()}finally{
     state.save()
     rendered.restore()
     b.pelvis.updateWorldMatrix(true,true)
   }
 }
 function apply(s,choice={}){
   restore()
   values=null
   if(s.id!=='boarding')return
   const q=cast.raid.targets.contest?.q
   if(!q?.won)return
   const kick=q.heave>.092&&q.heave<1.304&&choice.kick!==false
   const bowReady=q.contact>.561&&choice.draw!==false
   if(!kick&&!bowReady)return
   state.save();dirty=true
   b.frame()
   values={}
   if(kick)values.kick=strikePose(cast,q,choice.kick||{})
   if(bowReady)values.draw=string.draw(q,choice.draw||{})
 }
 return {apply,source,reset:restore,restore,dispose(){restore();string.dispose()},get values(){return values}}
}
