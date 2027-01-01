import {ryseGuard} from '../native-rig/ryse-motion.mjs'
import {performanceBank,upperBody} from '../native-rig/poses.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {bar} from '../akasha/straps.mjs'
import {rotate} from './hold.mjs'
import {clamp,smooth,mix,shift} from './math.mjs'

const {abs,max,min}=Math
const mount=vec(0,-.05,-.026)
// Zero-based take, frame at contact, usable start and end, standing range.
// The warning varies with difficulty. The strike always runs at 30 Hz.
const styles={
 fast:[1213,19.9,1,24.5,1.742],
 hook:[1178,19.83,3,26,1.742],
 sweep:[1181,10.5,1,22,1.46],
 jab:[5770,6.85,0,28,1.673]
}

// The three cuts advance on the original root curve. Shorten the step in
// close quarters. A moving target can leave the line once the foot commits.
// The stationary thrust closes the distance before drawing the point back.
export function advanceSword(p,a,left,d,dt){
 const [clip,at,,,range]=styles[a.kind]
 const reach=p.scale*range
 const {advance}=ryseGuard[clip]
 function along(t){
   if(!advance)return 0
   const j=clamp(at-t*30,0,at)
   const i=Math.floor(j)
   return mix(advance[i],advance[i+1],j-i)
 }
 const end=along(0)
 const full=(end-along(a.wind))*.865*p.scale
 a.stride??=full?clamp((d-reach)/full):0
 const travel=t=>(end-along(t))*.865*p.scale*a.stride
 const to=travel(left)
 const step=travel(left+dt)-to
 if(left>.173){
    const speed=clamp((d-reach-to-step)*15,-2.43,3.74)
    shift(p,p.yaw,clamp(speed*dt+step,-2.55*dt,4.245*dt))
 }else shift(p,a.yaw,step)
}

export function swordsman(f,kit,weapon,sword,reaction){
 const {bone,group,node}=f,b=kit.body
 const left=node('HandL')
 const source=performanceBank(b,ryseGuard)
 // Match the curved blade to the two axes of the smaller palm. The two
 // shield types have different strap angles on the same grip socket.
 const grip=kit.arms[0].fit(vec(.042,.211,-.976),vec(.030,.101,.007)).invert().multiply(weapon.quaternion)
 const base=kit.arms[1].fit(bar(false),vec(.22,0,1)).invert()
 const plate=kit.arms[1].fit(bar(f.shieldRadius>.31),vec(.22,0,1))
 const chain=ryseGuard[6094].keys.map(name=>({o:bone(name),from:quat(),last:quat()}))
 const hip={from:vec(),last:vec()}
 let key=null,start=0,fade=0

 const steps=[b.lead,b.rear].map(leg=>({leg,w:0,origin:vec(),last:vec(),lift:0}))
 let feetTime=-1
 // Four low points along the local boot, with room for the outside edge.
 // The exact skinned pads still meet the terrain in the final drawing pass.
 const sole=[vec(.01,-.026,-.099),vec(0,.025,-.081),vec(.01,.171,-.021),vec(.01,.214,.009)]
 function reach(q){
   const down=vec(0,-1,0).applyQuaternion(q.clone().invert())
   const level=.058*abs(down.x)
   return max(...sole.map(v=>v.dot(down)))+level
 }
 // Frame marks indicate when the supporting foot changes. Keep the old
 // heel planted until the new foot can take the weight. Only adjust the
 // knee, ankle and any small vertical deficit needed to reach the mark.
 function seat(t,id,frame,weight,p){
   const dt=feetTime<0?1/30:clamp(t-feetTime,0,.083)
   feetTime=t
   const age=t-p.at
   const stroke=p.clip==='Attack'&&!(p.rebuff>=p.at)
   const returning=p.clip==='Attack'&&id===6094
   const phase=p.technique
   let stance=-1
   if(stroke){
     if(id===1213)stance=frame<6?1:frame<9.5?0:frame<19?1:0
     if(id===1178)stance=frame<7?1:frame<19.6?0:1
     if(id===1181)stance=age<.222?1:frame<16?0:1
     if(id===5770)stance=age<.191||frame>6?1:0
   }
   if(id===1332)stance=phase==='fast'?0:1
   if(id===5857)stance=1
   if(returning&&p.wind<=age){
      stance=phase==='fast'||phase==='jab'||weight>.403?1:0
   }
   let drop=0
   for(let j=0;j<2;j++){
     const foot=steps[j],leg=foot.leg
     const current=b.at(leg.c),want=stance===j
     const position=b.world(current)
     const speed=dt?position.distanceTo(foot.last)/dt:0
     foot.last.copy(position)
     if(!foot.w||want&&!foot.support){
       foot.w=want&&steps.every(o=>!o.w)&&current.y<.172?1:0
       foot.origin.copy(position)
       foot.facing=b.angle(leg.c)
     }
     foot.support=want
     const target=b.local(foot.origin)
     const drift=Math.hypot(target.x-current.x,target.z-current.z)
     if(want)foot.w=min(1,foot.w+dt*18.6)
     else if(stance<0||steps[stance].w>=.99)foot.w=max(0,foot.w-dt*10.14)

     const targetLift=stance>=0&&!want?.047*smooth(speed,.059,.83):0
     foot.lift=mix(foot.lift,targetLift,clamp(dt*28))
     foot.fit=!!foot.w||foot.lift>.001
     if(!foot.fit)continue
     if(drift>.436)target.lerp(current,1-.436/drift)
     target.y=.086
     const goal=foot.goal=current.clone().lerp(target,smooth(foot.w))
     foot.q=b.angle(leg.c).slerp(foot.facing,smooth(foot.w))
     const tip=reach(foot.q)
     const clear=tip+foot.lift+.014*(1-smooth(foot.w))+.027
     goal.y=mix(max(goal.y,clear),min(.082,tip-.013),smooth(foot.w,.773,.997))
     const h=b.at(leg.a),k=b.at(leg.b)
     const length=h.distanceTo(k)+k.distanceTo(current)-.002
     const span=(goal.x-h.x)**2+(goal.z-h.z)**2
     if(foot.w)drop=max(drop,h.y-goal.y-Math.sqrt(max(.04,length*length-span)))
   }
   if(drop>0)b.offset(b.pelvis,0,-min(.122,drop),0)
   for(const foot of steps)if(foot.fit)foot.leg.to(foot.goal,null,1,foot.q)
 }

 function reset(){
   key=null;feetTime=-1
   for(const h of steps){h.w=h.lift=0;h.support=false}
 }
 function stroke(p,t,age,moving){
   let id=6094,frame=(30*t+47*p.i)%202,span=.15
   const attacking=p.clip==='Attack'
   const kick=t-p.rebuff
   // A block interrupts the actual swing at the point of interception.
   // The dodge and the unopposed hit keep their original follow-through.
   if((attacking||p.clip==='Hit')&&kick>=0&&p.rebuff>=p.at){
     const stab=p.technique==='jab'
     id=stab?5857:1332
     frame=min(stab?23:29,30*kick)
     span=stab?.103:.113
   }else if(attacking){
     const [clip,contact,from,to]=styles[p.technique]
     const raw=contact+30*(age-p.wind)
     id=clip;frame=clamp(raw,from,to)
     span=clip===1181?.539:clip===5770?.406:.258
   }else if(p.clip==='Block'){
     id=5529;span=.108
     const kick=t-(p.guardHit??-5)
     frame=p.cover==='low'?6.8:p.cover==='high'?16:11.52
     if(kick<.41)frame=min(27,frame+30*kick)
   }else if(p.clip==='Hit'){
     id=5857;frame=min(24,age*30);span=.082
   }
   if(p.pair){id=6094;frame=0}
   if(attacking){
     const recovery=age-p.wind
     const back=p.recovery-(p.rebuff>=p.at?.126:p.technique==='jab'?.13:.262)
     if(recovery>back){id=6094;frame=(30*t+47*p.i)%202;span=p.technique==='jab'?.171:.315}
   }
   const tag=id+(moving?'m':'')+(id===5857?p.at:'')
   if(tag!==key){
     if(key!==null){
       for(const h of chain)h.from.copy(h.last)
       hip.from.copy(hip.last)
     }
     start=t
     fade=key===null?0:span
     key=tag
   }
   // A stopped forehand recoils with the other foot forward. Keep the
   // landing stance through the deflection so the feet never exchange.
   const high=id===1332&&p.technique==='fast'
   if(high)source(1213,20.11,1,null,true)
   // During navigation preserve the original stride below the waist
   // without letting the pelvis twist the upper guard away from its mark.
   const baseYaw=moving&&b.pelvis.quaternion.clone()
   source(id,frame,1,(moving||high)?upperBody:null,!moving&&!high)
   if(baseYaw){
     const torso=b.angle(b.low)
     b.pelvis.quaternion.copy(baseYaw)
     b.orient(b.low,torso)
   }
   const weight=fade?1-smooth(t-start,0,fade):0
   if(weight){
     for(const h of chain)h.o.quaternion.slerp(h.from,weight)
     b.pelvis.position.lerp(hip.from,weight)
   }
   if(!moving){
     const level=min(b.at(b.lead.c).y,b.at(b.rear.c).y)-.087
     b.offset(b.pelvis,0,-level,0)
   }
   seat(t,id,frame,weight,p)
   if(p.clip==='Block'){
     const dt=t-p.guardHit
     if(dt>=0&&dt<.24){
       const give=smooth(dt,0,.053)*(1-smooth(dt,.07,.24))
       b.turn(b.mid,-.049*give,-.067*give,.037*give)
       b.turn(b.left.c,-.093*give,.079*give,.088*give)
     }
   }
   if(p.pair)reaction(p,t)
   for(const h of chain)h.last.copy(h.o.quaternion)
   hip.last.copy(b.pelvis.position)
   group.userData.technique='talwar'
   group.userData.performance=id
   group.userData.nativeFrame=frame
   group.userData.entry=weight
   const q=b.angle(b.right.c).multiply(grip)
   const D=b.angle(b.left.c).multiply(base)
   b.orient(b.left.c,D.multiply(plate))
   left.quaternion.copy(plate).invert()
   sword.quaternion.copy(q)
   sword.position.copy(kit.grip(0)).sub(rotate(mount,q))
 }
 return {stroke,reset}
}
