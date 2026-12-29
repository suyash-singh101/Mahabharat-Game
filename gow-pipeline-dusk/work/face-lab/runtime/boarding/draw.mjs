import {Vector3,Quaternion,Euler,BufferGeometry,DynamicDrawUsage} from 'three'
import {ease,clamp,mix,arc} from '../math.mjs'
const V=(...p)=>new Vector3(...p)
const Q=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const UP=V(0,1,0),FWD=V(0,0,1)
const rotate=(p,q)=>p.clone().applyQuaternion(q)
const rest=V(-.024,.047,-.18)
const bend=y=>ease(Math.abs(y),.132,.784)
const guide=V(-.024,.047,.007)
// Angles fitted once against the indexed leather glove, not the hidden
// hand under it. Each triple is a proximal, middle and distal hinge.
// The split between index and middle is a separate abduction angle.
const grip=[-1.226,-1.132,-.87,-1.024,-1.474,-.712,-1.014,-1.316,-.755,-.846,-1.006,-1.073,2.907,-.472,-1.121]
const catchCurl=[-.793,-.89,-.672,-.703,-1.10,-.544,-.712,-1.046,-.553,-.554,-.876,-.764]
const pullCurl=[-.956,-1.055,-.79,-.916,-1.308,-.635,-.882,-1.361,-.725,-.709,-1.02,-1.016]
const catchGap=[-.077,-.156,.16,.337]
const pullGap=[-.056,-.152,.188,.295]
const fingers=['Index','Middle','Ring','Pinky','Thum']
const socketOffset=V(-.00363,0,-.00142)

// A private buffer per limb, using the same recurve and string sockets.
// The authored bend cache, nock and projectile outlet stay intact.
function limb(piece){
 const {mesh,cordEnd,base,string}=piece
 const src=mesh.geometry
 const g=new BufferGeometry()
 g.index=src.index;g.groups=src.groups.slice()
 const position=src.attributes.position.clone().setUsage(DynamicDrawUsage)
 g.attributes={...src.attributes,position}
 g.boundingSphere=src.boundingSphere?.clone()||null
 if(g.boundingSphere)g.boundingSphere.radius+=.21
 const tip=V()
 let old=-1
 const factor=Float32Array.from({length:position.count},(_,i)=>bend(base[3*i+1]))
 function place(weight,nock){
   if(Math.abs(old-weight)>.00008){
     for(let i=0;i<position.count;i++){
       const j=3*i,a=factor[i]*weight
       position.setXYZ(i,base[j],base[j+1]*(1-.113*a),base[j+2]-.156*a)
     }
     position.needsUpdate=true
     old=weight
   }
   mesh.geometry=g
   const k=bend(cordEnd.y)*weight
   tip.set(cordEnd.x,cordEnd.y*(1-.113*k),cordEnd.z-.156*k)
   string.position.copy(tip).lerp(nock,.5)
   const dir=nock.clone().sub(tip)
   string.scale.y=dir.length()
   string.quaternion.setFromUnitVectors(UP,dir.normalize())
 }
 return {place,reset(){mesh.geometry=src},dispose(){mesh.geometry=src;g.dispose()}}
}
export function fitDraw(cast,nodes){
 const {bow,kit,body:b}=cast
 const {root,shaft}=bow
 nodes.push(b.back,b.neck,shaft,...bow.parts.map(part=>part.string))
 const digits=['Left','Right'].map(side=>fingers.flatMap(key=>
   ['A','B','C'].map(j=>b.bone('JO'+side+key+j+'1'))))
 nodes.push(...digits.flat())
 function grasp(w,pick,u){
   for(const [i,o] of digits[0].entries())if(o)o.rotation.x=mix(o.rotation.x,grip[i],w)
   for(let i=0;i<pullCurl.length;i++){
     const joint=digits[1][i]
     if(!joint)continue
     joint.rotation.x=mix(joint.rotation.x,mix(catchCurl[i],pullCurl[i],u),pick)
     if(i%3===0)joint.rotation.z=mix(joint.rotation.z,mix(catchGap[i/3],pullGap[i/3],u),pick)
   }
 }
 // Use the metacarpals as part of the reach. First locate the elbow
 // with a virtual forearm ending at the contact. Then fit wrist roll around
 // the grip axis and resolve the two real bones to the wrist.
 function reach(i,point,axis,forward,pole,influence,follow,delta=V()){
   const {arm,fit,palm}=kit.arms[i]
   const a=b.at(arm.a),e=b.at(arm.b),r=b.at(arm.c)
   const offset=rotate(delta,fit(UP,FWD).invert()).add(palm)
   const d=point.clone().sub(a)
   const span=Math.max(1e-5,d.length()),A=a.distanceTo(e),B=e.distanceTo(r)+offset.length()
   const h=clamp((span*span+A*A-B*B)/(2*span),-A+.001,A-.001)
   d.normalize()
   const binormal=pole.clone().addScaledVector(d,-d.dot(pole)).normalize()
   const elbow=a.clone().addScaledVector(d,h).addScaledVector(binormal,Math.sqrt(A*A-h*h))
   const along=point.clone().sub(elbow).normalize()
   const aim=forward.clone().lerp(along,follow)
   const orientation=fit(axis,aim)
   const wrist=point.clone().sub(rotate(offset,orientation))
   arm.to(wrist,pole,influence,orientation)
   return b.at(arm.c).add(rotate(offset,b.angle(arm.c)))
 }
 let limbs
 function draw(q,o){
   const t=q.contact
   const w=ease(t,.561,1.038)
   const pick=ease(t,.777,1.096)
   const pull=ease(t,1.036,1.493)
   const relax=ease(t,1.804,2.787)
   const collect=ease(t,.617,1.104)
   const rot=Q(mix(.366,o.pitch??.164,pull)+.143*relax,
               mix(.201,o.yaw??.156,pull)-.041*relax,
               mix(-.317,o.roll??-.148,pull)-.058*relax)
   const bank=root.quaternion.clone().slerp(rot,w)
   const axis=rotate(UP,bank),ahead=rotate(FWD,bank)
   const neck=b.angle(b.neck)
   const coil=(o.coil??.685)*w*(.51+.49*pull-.274*relax)
   b.turn(b.back,.031*collect,-coil,-.092*collect)
   b.orient(b.neck,neck)
   const head=b.at(b.head)
   const dist=mix(.214,o.depth??.683,pull)-.139*relax
   const load=ease(dist,.359,.693)
   if(o.glove!==false)grasp(w,pick,load)
   const hook=V(-.01218,.02675,.0219).lerp(V(-.01049,.02566,.0226),load)
   if(o.hook)hook.fromArray(o.hook)
   const chin=V(...(o.chin||[-.146,-.067,.123]))
   const anchor=head.add(V(-.086,-.176,.179).lerp(chin,pull))
   anchor.x+=.038*relax
   anchor.z+=.069*relax
   const socket=V(-.024,.047,-dist)
   const hand=anchor.clone().sub(rotate(socket,bank))
   const left=reach(1,hand,axis,ahead,V(...(o.left||[1,-.667,-.221])),w,o.lfollow??.836,o.glove===false?V():socketOffset.clone().multiplyScalar(w))
   root.position.copy(left)
   root.quaternion.copy(bank)
   const nock=left.clone().add(rotate(socket,bank))
   const palm=rotate(V(...(o.palm||[.156,-.06,1])),bank)
   const contact=reach(0,nock,axis,palm,V(...(o.right||[-1,.223,-1.56])),collect,o.rfollow??.89,hook)
   const drawn=contact.clone().sub(left).applyQuaternion(bank.clone().invert())
   const at=bow.nock.clone().lerp(rest,w).lerp(drawn,pick)
   limbs??=bow.parts.map(limb)
   const tension=clamp((-at.z-.177)/.53)
   for(const p of limbs)p.place(tension,at)
   const d=guide.clone().sub(at).normalize()
   shaft.quaternion.setFromUnitVectors(UP,d)
   shaft.position.copy(at).addScaledVector(d,.779)
   const world=p=>rotate(p,bank).add(left)
   return {w,pick,pull,relax,tension,hook:hook.toArray(),socket:at.toArray(),
     nock:world(at).toArray(),tip:world(shaft.position).toArray(),
     gripError:left.distanceTo(hand),hookError:world(at).distanceTo(contact)}
 }
 return {draw,reset(){limbs?.forEach(p=>p.reset())},dispose(){limbs?.forEach(p=>p.dispose())}}
}
