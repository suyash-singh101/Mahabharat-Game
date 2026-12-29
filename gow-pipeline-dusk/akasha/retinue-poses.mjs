// Build-time pose director for the men behind the duel. Angles in the
// shoulder girdle are layered over the same two takes as a live guard.
// Plant the ankles in the first stance. Elbows and hands move independently
// of the breastplate as the call travels down the line.
import * as T from 'three'
import {sampler} from '../native-rig/legion.mjs'
import {holdAxis,mountPoint} from '../native-rig/fingers.mjs'
import {bar} from './straps.mjs'
import {footing} from './plant.mjs'
const v=(...p)=>new T.Vector3(...p),q=()=>new T.Quaternion()
const loc=o=>o.getWorldPosition(v()),rot=o=>o.getWorldQuaternion(q())
const {min,max,sin,cos,PI,sqrt}=Math
const {clamp,smoothstep}=T.MathUtils
const world=(o,r)=>o.quaternion.copy(rot(o.parent).invert().multiply(r))
const angles=(x,y,z)=>q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const turn=(j,x,y,z)=>world(j,angles(x,y,z).multiply(rot(j)))

// Two circles meet on a plane normal to the vector between their centres.
export function reach(a,b,c,tip,pole){
 const A=loc(a),B=loc(b),C=loc(c)
 const ab=A.distanceTo(B),bc=B.distanceTo(C)
 const aim=tip.clone().sub(A)
 const len=clamp(aim.length(),Math.abs(ab-bc)+.002,ab+bc-.001)
 aim.normalize()
 const u=(ab*ab+len*len-bc*bc)/(2*len)
 const bend=pole.clone().addScaledVector(aim,-pole.dot(aim)).normalize()
 const wanted=aim.clone().multiplyScalar(u).addScaledVector(bend,sqrt(max(0,ab*ab-u*u)))
 const at=aim.multiplyScalar(len).sub(wanted)
 const match=(bone,dir,dst)=>world(bone,q().setFromUnitVectors(dir.normalize(),dst.normalize()).multiply(rot(bone)))
 match(a,B.sub(A),wanted)
 match(b,loc(c).sub(loc(b)),at)
}

export function spearman(f,id){
 const {bone,node,group}=f,player=sampler(f),floor=()=>0,plant=footing(f.model,floor)
 const elbow=side=>['UpperArm','LowerArm','Wrist'].map(k=>bone('JO'+side+k+'1'))
 const left=elbow('Left'),right=elbow('Right'),wrist=right.at(-1)
 const grip=node('HandR'),shield=node('HandL'),pole=node('LanceGrip')
 mountPoint(grip,1);mountPoint(shield,-1)
 const barDirection=bar(id===1),lance=holdAxis(1),thong=holdAxis(-1)
 const hips=bone('joPelvis1'),head=bone('JoHead1')
 const idle=[.55,.68,.43][id]
 const legs=['Right','Left'].map(side=>['UpperLeg','LowerLeg','Ankle'].map(k=>bone('JO'+side+k+'1')))
 const frameCount=[278,307,331][id]
 player.play(5,0,0,.1,idle)
 group.updateMatrixWorld(true)
 plant.fit()
 group.updateMatrixWorld(true)
 const contact=legs.map(([a,b,c])=>[loc(c),rot(c),loc(b).sub(loc(a)).lerp(v(0,-.3,.32),.49)])
 const pelvis=hips.position.clone()
 const height=hips.position.y
 const rest=rot(head)
 let hand
 function pose(index){
   const u=index/frameCount,w=2*PI*u,t=index/30
   const lift=smoothstep(cos(w-2.65-.42*id),.59,.976)
   const rally=smoothstep(cos(2*w+1.43*id-2.67),.64,.984)
   const down=smoothstep(cos(w+.46*id),.09,.94)
   const shift=sin(w+.66+id)
   // Natural periods of the two takes are different. One complete idle
   // against two shield cycles, joined at the common neutral stance.
   player.play(5,u*260,t,.12,idle+.184*lift-.131*down,false,0,320*u%160)
   hips.position.lerp(pelvis,.55)
   hips.position.x+=.027*shift
   hips.position.y=height+.29*(hips.position.y-height)-.049*down-.016*rally
   hips.position.z+=.019*cos(2*w+id)
   for(let i=0;i<2;i++){
     const pair=legs[i],target=contact[i]
     reach(...pair,target[0],target[2])
     world(pair[2],target[1])
   }
   turn(bone('JOBack1'),.075*down-.038*lift,.122*shift,.061*shift)
   turn(bone('JOBack3'),-.088*rally,.078*cos(3*w-.975*id),.037*lift)
   const glance=smoothstep(cos(w*3+id),.42,.959)
   const follow=angles(.035-.112*lift+.036*sin(w*4),.12*shift+(.31+.11*id)*glance-.21*lift,.065*sin(2*w+id))
   world(head,follow.multiply(rot(head).slerp(rest,.57)))
   const shieldHigh=(id===1?.085:id===2?-.067:.003)+.261*lift+.133*rally
   const near=v(.174+.04*shift,.972+shieldHigh-.061*down,.374+.094*lift+.031*sin(2*w+1.1))
   near.lerp(loc(left[2]),.167)
   reach(...left,near,v(.42,-.79,-.46))
   const gauntlet=rot(left[2])
   const front=angles(-.105-.255*lift+.081*shift,.085+.176*sin(w+id)+.214*glance,-.085+.148*shift)
   const pin=thong.clone().applyQuaternion(gauntlet)
   const swing=q().setFromUnitVectors(pin,barDirection.clone().applyQuaternion(front))
   const desired=gauntlet.premultiply(swing)
   world(left[2],desired)
   shield.quaternion.copy(desired.invert().multiply(front))

   const high=[.063,.18,.0][id]
   const thrust=id===1?.187*lift:.186*down
   const p=v(-.329-.033*cos(w*2)-.069*lift,1.011+high+.249*rally+.077*lift-.127*down,.018+thrust+.034*shift)
   reach(...right,p,v(-.62,-1,-.72))
   const d=v(-.176+.094*shift+.08*cos(3*w+id),1,
     [.158,-.061,.38][id]+.064*sin(3*w+.271)+thrust*2.7-.156*rally).normalize()
   const free=rot(wrist)
   const natural=q().setFromUnitVectors(lance.clone().applyQuaternion(free),d).multiply(free)
   if(!hand)hand=natural.clone()
   else{
     hand.premultiply(q().setFromUnitVectors(lance.clone().applyQuaternion(hand),d))
     hand.rotateTowards(natural,.078)
   }
   world(wrist,hand)
   grip.quaternion.copy(hand.clone().invert().multiply(q().setFromUnitVectors(v(0,1,0),d)))
   pole.position.y=max(-.097,1.078-(loc(grip).y-.036)/d.y)
   f.gear.update(t)
   f.cloth(t,floor)
   group.updateMatrixWorld(true)
 }
 return {pose,frameCount}
}

import {fitSoldier} from '../grip.mjs'
// A release is a sample of the moving nock. The field uses this same
// position, direction and subframe clock to spawn the free arrow.
export function bowman(f,id){
 const {node,play,group}=f,fit=fitSoldier(f)
 const release=id===3?87:106,frameCount=id===3?221:246
 const nock=node('Arrow'),head=node('Head'),chest=node('Chest')
 const spine=node('Spine')
 const draw=['UpperArmR','ForeArmR','HandR'].map(node)
 function pose(frame){
   const t=(frame-release)/30,w=2*PI*frame/frameCount
   const move=t<-.6||t>.75?'Guard':'Attack'
   const sec=move==='Guard'?((t+(t<-.6?frameCount/30:0)-.75)*180/(frameCount-40.5))%2:Math.max(0,t+.6)
   play(move,sec,null,frame/30)
   fit.fit(move,sec)
   const raised=smoothstep(t,-1.32,-.03)*(1-smoothstep(t,.28,1.05))
   const high=id===3?.53:.44
   turn(spine,-.31*high*raised,0,.005*sin(4*w))
   turn(chest,-.69*high*raised,.071*cos(2*w+id)*(1-raised),.088*sin(2*w)*(1-raised))
   turn(head,-.065*raised,.151*sin(w*3)*(1-raised),.021*cos(4*w))
   // Draw another shaft over the shoulder before rejoining the string.
   const reachBack=smoothstep(t,.061,.71)*(1-smoothstep(t,.81,1.68))
   if(t>.03&&t<1.69){
    const target=loc(draw[2]).lerp(loc(chest).add(v(-.264,.534,-.218)),reachBack)
    const hand=rot(draw[2])
    reach(...draw,target,v(-.95,-.71+reachBack*1.49,-.29))
    world(draw[2],hand)
    nock.scale.setScalar(smoothstep(t,1.49,1.673))
   }
   group.updateMatrixWorld(true)
 }
 return {pose,frameCount,release}
}
