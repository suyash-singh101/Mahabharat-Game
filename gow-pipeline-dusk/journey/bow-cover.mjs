import * as T from 'three'
import {Forge,metals as m,TAU,frame} from '../champions-forge.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {smooth,clamp} from './math.mjs'
import {turn} from './hold.mjs'

const {PI,sin,cos,max}=Math
const at=o=>o.getWorldPosition(vec())
const rot=o=>o.getWorldQuaternion(quat())
const orient=(o,q)=>o.quaternion.copy(rot(o.parent).invert().multiply(q))
const circle=(r,y,a)=>[sin(a)*r,y,cos(a)*r]
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const across=vec(1,0,0)
const mounted=new WeakMap()

// A small convex dhal strapped to the outside of the bow arm. Both
// straps, the boss and every embedded shaft move with the forearm.
function plate(material){
 const g=new Forge(),base=new T.Group()
 g.bind('Chest',frame(0,0,0,PI/2))
 g.loft([[33,1,m.ash],[18,133,m.leather],[-16,221,m.leather],[-15,233,m.shadow],
    [-6,237,m.gold],[3,233,m.light],[9,223,m.bronze],[12,213,m.iron],[14,211,m.gold],
    [16,201,m.bronze],[18,199,m.blue],[32,149,m.enamel],[46,78,m.blue],
    [49,64,m.bronze],[52,57,m.gold],[61,49,m.iron],[76,31,m.steel],
    [81,12,m.gold],[82,1,m.bronze]].map(([y,r,c])=>[y,r,r,c]),48)
 const band=(r,h,width,mat)=>g.tube(path(48,t=>circle(r,h,TAU*t)),mat,width,5)
 band(228,6,4.1,m.gold)
 band(158,31,3.4,m.bronze)
 for(let j=0;j<6;j++){
   const a=j*TAU/6
   g.tube(path(8,t=>circle(65+76*sin(PI*t),48-15*sin(PI*t),a+(t-.5)*.661)),m.bronze,3,5)
   g.bead(circle(119,39,a+.512),14,13,14,m.gold)
 }
 for(let j=0;j<24;j++)g.bead(circle(184,22,TAU*j/24),4.4,6,4.4,m.light,5)
 for(const sign of [-1,1])g.tube(path(16,t=>[62*sign,21-121*sin(PI*t),57*cos(PI*t),9,6,m.leather]),m.leather,8,6)
 g.attach(base,{material},'Archers • brass and hide',false)
 base.name='Bow arm • round guard'
 return base
}
export function equipBows(shooters,material){
 let first
 for(const f of shooters){
   if(!f||mounted.has(f))continue
   const node=f.node
   const upper=node('UpperArmL'),arm=node('ForeArmL'),hand=node('HandL')
   if(!first)first=plate(material)
   const plateRoot=first.clone()
   const along=hand.position.clone().normalize()
   const normal=across.clone().addScaledVector(along,-along.x).normalize()
   const second=normal.clone().cross(along)
   plateRoot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(along,second,normal))
   plateRoot.position.copy(hand.position).multiplyScalar(.451).addScaledVector(normal,.069)
   plateRoot.visible=false
   arm.add(plateRoot)
   const cover=new T.Group()
   cover.position.z=.082
   cover.name='Shield boss'
   plateRoot.add(cover)
   const rig={upper,arm,hand,root:plateRoot,cover}
   f.guardMount=rig
   mounted.set(f,rig)
 }
}

// Block and shoot are mutually exclusive. Turn the body away, fold the
// elbow and put the crown of the shield between the ribs and the arrow.
// The wrist counter-rotates so the bow stays clear of the face.
export function coverPose(f,s,params){
 const rig=mounted.get(f)
 if(!rig)return
 const {upper,arm,hand,root}=rig
 root.visible=!!params.rider
 if(!root.visible)return
 const r=params.rider,t=s.time,raise=r.raisedAt??1e10
 const age=t-(r.shieldHit??-4)
 const shock=smooth(age,-.024,.051)*(1-smooth(age,.067,.242))
 const over=t-(r.loweredAt??r.guard)
 const recoil=smooth(over,0,.097)*(1-smooth(over,.124,.36))
 const amount=smooth(t,raise,raise+.177)*(1-smooth(over,0,.222))
 if(!(amount>0)&&!recoil)return
 const {group,node}=f
 const spine=node('Spine'),head=node('Head')
 const lift=amount*(1-.113*shock)
 spine.quaternion.multiply(turn(.143*lift-.188*recoil,.233*lift-.167*shock,-.066*lift))
 head.quaternion.multiply(turn(-.135*lift,-.208*lift,-.03*shock))
 const groupQ=rot(group)
 const q=rot(hand)
 const elbow=at(arm).sub(at(upper)).normalize()
 const line=vec(-.103+.065*shock,-.252-.17*shock,1).normalize().applyQuaternion(groupQ)
 const bend=quat().setFromUnitVectors(elbow,line)
 orient(upper,rot(upper).premultiply(quat().slerp(bend,amount)))
 const next=groupQ.clone().multiply(turn(-.119+.216*shock,-1.294-.13*lift+.56*recoil,.076-.16*shock))
 orient(arm,rot(arm).slerp(next,amount))
 const safe=groupQ.multiply(turn(.244-.311*shock,.563+.17*recoil,.201+.22*shock))
 orient(hand,q.slerp(safe,amount))
}

// Angle the elbow round the string as the bow arm crosses the body.
// Both lengths are the measured lengths of this archer's own joints.
export function stringHand(f,point){
 const a=f.node('UpperArmR'),b=f.node('ForeArmR'),hand=f.node('HandR')
 const A=at(a),B=at(b),C=at(hand)
 if(C.distanceToSquared(point)<1e-10)return
 const wrist=rot(hand)
 const fore=C.sub(B),upper=B.sub(A)
 const u=upper.length(),v=fore.length()
 const along=point.clone().sub(A)
 const l=clamp(along.length(),Math.abs(u-v)+.0001,u+v-.0001)
 along.normalize()
 const k=(l*l+u*u-v*v)/(2*l)
 const bend=vec(-.837,-.71,-.19).applyQuaternion(rot(f.group))
 bend.addScaledVector(along,-bend.dot(along)).setLength(Math.sqrt(max(0,u*u-k*k)))
 bend.addScaledVector(along,k)
 const tip=along.multiplyScalar(l).sub(bend)
 const first=quat().setFromUnitVectors(upper.normalize(),bend.normalize())
 orient(a,rot(a).premultiply(first))
 const second=quat().setFromUnitVectors(fore.normalize().applyQuaternion(first),tip.normalize())
 orient(b,rot(b).premultiply(second))
 orient(hand,wrist)
}

// One set of draw and release times for carts and howdahs.
export function mountedPose(s,r){
 const t=s.time
 const salvo=r.salvo&&t<r.salvo.at+.27
 const p=salvo?r.salvo:s.challenge?.r===r&&s.challenge.shoot?s.challenge.next:r.attack
 const flight=p?.flight??(salvo?.57:.409)
 const release=p?t-p.at+flight:t-(r.lastShot??-20)
 const cover=r.raisedAt!=null&&t<r.guard&&r.hp>0
 const arrowWound=t-(r.wound??-20)
 return {rider:r,cover,seed:r.i,release,red:salvo||p?.red,
   hurt:p||cover?-1:arrowWound,draw:max(.43,(p?.wind??1.2)-flight)}
}
