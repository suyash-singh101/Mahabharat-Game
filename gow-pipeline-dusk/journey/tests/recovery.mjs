// Grip, leverage and camera regression on the production skeleton.
import assert from 'node:assert/strict'
import {game,cast,s,world,camera,start,step,tick,v,isolate} from './field.mjs'
import {archery} from '../projectiles.mjs'
import {weaponLoss} from '../disarm.mjs'
import {maceHead,wheelRadius} from '../weapons.mjs'
import {cinematography} from '../camera.mjs'
import {strokes} from '../../boss-moves.mjs'
import {strokeFor} from '../fight.mjs'
import {clamp} from '../math.mjs'

const {max,min,hypot,abs,PI,sin,cos,atan2}=Math
const {hero,kit,body}=cast
const at=o=>o.getWorldPosition(v())
const within=(p,c)=>abs(p.x)<c&&abs(p.y)<c&&p.z<1
const nearest=(p,c,a,b)=>hypot(p.x,p.y-clamp(p.y,a,b),p.z)-c
function measure(prop,wheel){
 const local=o=>prop.worldToLocal(at(o))
 function solid(p){
   if(!wheel)return min(nearest(p,p.y<-.192?.029:.021,-.216,.731),hypot(p.x,p.y-.861,p.z)-.178)
   const r=hypot(p.x,p.y)
   const tyre=max(.618-r,r-.748,abs(p.z)-.051)
   const axle=max(r-.146,p.z-.141,-p.z-.204)
   const spoke=max(.139-r,r-.617,hypot(sin(atan2(p.x,p.y)*8)*r*.125,p.z)-(r>.555?.032:.025))
   return min(tyre,axle,spoke)
 }
 return function inspect(key,b=body,hands=kit){
   const enemy=b!==body
   const skull=prop.worldToLocal(b.head.localToWorld(enemy?v(0,.068,-.017):v(0,.084,-.019)))
   assert(solid(skull)>(enemy?.13:.143),'head '+key)
   assert(solid(local(b.back))>(enemy?.141:.164),'chest '+key)
   for(const [i,a] of [b.right,b.left].entries()){
     const grip=prop.worldToLocal(b.world(hands.grip(i)))
     const error=grip.distanceTo(prop.userData.pads[i])
     assert(error<.001,'lost grip '+key+' '+error)
     const wrist=local(a.c),elbow=local(a.b),joint=local(a.a)
     assert(solid(joint)>(enemy?.114:.138),'shoulder '+key)
     for(let j=1;j<8;j++){
       assert(solid(wrist.clone().lerp(elbow,j/8))>(enemy?.046:.052),'forearm '+key)
       assert(solid(elbow.clone().lerp(joint,j/8))>(enemy?.078:.1),'upper arm '+key)
     }
   }
 }
}
const rim=measure(cast.wheel,true),haft=measure(cast.mace,false)
function checkLift(wheel){
 const {rest,rotation,gear}=cast.raid.loss.lifts[wheel?0:1]
 const pivot=wheel?v(0,0,.141):v(0,maceHead,0)
 const anchor=pivot.clone().applyQuaternion(rotation).add(rest)
 let plant
 return function inspect(u){
   if(u>1.3)return
   plant??=at(body.lead.c)
   if(u<.96)assert(at(body.lead.c).distanceTo(plant)<.005,'front foot slid under load')
   for(const {c} of [body.right,body.left])
     assert(v(0,1,0).applyQuaternion(c.quaternion).angleTo(v(0,1,0))<PI/4,'wrist folded during pickup')
   const contact=gear.localToWorld(pivot.clone())
   if(wheel){
     const pulling=s.prompt?.wait&&s.blocking.load>.68
     if(pulling)assert(at(body.lead.c).distanceTo(at(body.rear.c))<.61,'split stance under the wheel')
     for(const {a,b,c} of [body.right,body.left]){
       const q=c.quaternion
       const roll=2*Math.atan2(abs(q.y),abs(q.w))
       assert(roll<PI/4,'wrist twisted away from bracer on wheel')
       const elbow=at(b)
       const bend=elbow.clone().sub(at(a)).angleTo(at(c).sub(elbow))
       if(pulling){
         assert(bend>.12&&bend<.48,'elbow locked or curled during first pull')
         assert(v(0,1,0).applyQuaternion(q).angleTo(v(0,1,0))<.48,'wrist kinked under load')
       }
       if(u>.85&&u<1.05)assert(bend>1,'arms did not fold to catch the wheel')
     }
     // The boss can rise once the far edge touches, but cannot skate
     // along the ground while the player holds or releases the spokes.
     if(s.prompt?.wait)assert(hypot(contact.x-anchor.x,contact.z-anchor.z)<.002,'wheel hub slid')
     const knee=gear.worldToLocal(at(body.lead.b))
     const radius=hypot(knee.x,knee.y)
     assert(hypot(radius-clamp(radius,.618,wheelRadius),max(0,abs(knee.z)-.051))>.1,'rim caught front knee')
     for(let i=0;i<16;i++){
       const a=i*PI/8
       const edge=gear.localToWorld(v(wheelRadius*sin(a),wheelRadius*cos(a),0))
       assert(edge.y>.045,'wheel rim below ground')
       assert(within(edge.project(camera),1),'rim cropped during pickup')
     }
     if(u>.19&&u<.34)assert(at(body.pelvis).y>at(gear).y+.12,'wheel rose ahead of the hips')
     if(u>.8&&u<1.1)assert(at(gear).y>at(body.head).y,'wheel missed the high catch')
     return
   }
   if(s.prompt?.wait)assert(contact.distanceTo(anchor)<.002,'gada slid during a hold or release')
   for(const y of [-.18,.18])
     assert(within(contact.clone().add(v(0,y,0)).project(camera),1),'gada head cropped during pickup')
   const span=kit.grip(0).distanceTo(kit.grip(1))
   if(u<.55)assert(span>.48,'hands too close to lever the gada up')
   if(u>1.04)assert(span<.31,'forward hand missed the combat grip')
   if(u>.2&&u<.36)assert(at(body.pelvis).y>contact.y+.1,'gada swung up before the legs extended')
 }
}
function recovery(id,hz){
 const wheel=id==='disarm'
 const prop=wheel?cast.wheel:cast.mace
 const next=wheel?'wheel':'gada'
 const inspect=wheel?rim:haft
 const inspectLift=checkLift(wheel)
 const limit=wheel?7:5.97
 const lens=cinematography(world,cast,{})
 const dt=1/hz
 game.options.assist=true
 start(id)
 let frames=0,last=null,peak=0
 const count={haul:0,settle:0,beatContact:0,save:0}
 let previousHead,closed=0
 const lashes=cast.actor.model.getObjectByName('Prince_lashes')
 let budget=hz*18
 function go(){
   assert(--budget>0,'stalled '+id)
   const e=step(dt,s.age>limit-1.213)
   for(const x of e)if(x.type in count&&(x.type==='save'||x.effect===(wheel?'lift':'take')))count[x.type]++
   if(s.id!==id)return
   if(s.age>limit-1.18&&s.blocking.pull<1.45){
     const q=body.angle(body.head)
     if(previousHead)assert(previousHead.angleTo(q)*hz<5,'head snapped on approach or release')
     previousHead=q
     assert(body.angle(body.back).angleTo(q)<PI/3,'head twisted away from the chest')
     if(wheel&&s.blocking.pull>-.71&&s.blocking.pull<0){
       const {rest,rotation}=cast.raid.loss.lifts[0]
       const inverse=rotation.clone().invert()
       for(const [i,side] of ['Right','Left'].entries()){
         if(s.blocking.pull<-.35){
           const palm=hero.localToWorld(kit.grip(i)).sub(rest).applyQuaternion(inverse)
           assert(palm.z<-.059,'hand reached through the rim')
           continue
         }
         // In the resting wheel's frame, each finger has to pass beside
         // a 46 mm spoke before it can curl around its underside.
         const sign=i?-1:1
         for(const name of ['Index','Middle','Ring','Pinky','Thum']){
           const p=at(body.bone('JO'+side+name+'C1')).sub(rest).applyQuaternion(inverse)
           const across=sign*p.x*cos(PI/8)-p.y*sin(PI/8)
           assert(hypot(across,p.z)>.027,'finger through spoke '+side+name)
           if(abs(p.z)<.015&&name!=='Thum')assert(across<0,'finger on thumb side of spoke')
         }
       }
     }
     if(s.prompt?.wait){
       const shoulder=max(at(body.right.a).y,at(body.left.a).y)
       assert(at(body.head).y>shoulder+.13,'jaw buried in the shoulder plates')
     }
   }
   if(s.age<limit-.084)return
   lens.update(s,dt,last===null)
   const n=camera.quaternion
   if(last)peak=max(peak,n.angleTo(last)*hz*180/PI)
   last=n.clone()
   for(const point of [cast.face(),hero.localToWorld(kit.grip(0)),hero.localToWorld(kit.grip(1))])
     assert(within(point.project(camera),.94),'framing '+[id,hz,s.age])
   if(s.prompt?.wait){
     const crown=body.head.localToWorld(v(0,.23,-.025))
     assert(within(crown.project(camera),.96),'head cropped at the pickup prompt')
   }
   inspect([id,hz,s.age])
   inspectLift(s.age-limit)
   if(s.prompt?.wait){
     assert(at(body.rear.b).y>.065,'rear knee below the soil')
     assert(at(body.lead.c).y<.128,'raised front foot')
     assert.equal(s.weapon,'none')
     assert(prop.visible)
     assert(!s.incoming)
     frames++
   }
 }
 while(!s.prompt?.wait&&s.age<limit+.14)go()
 game.options.assist=false
 assert(s.prompt?.wait)
 const clock=s.time,age=s.age
 const rest=at(prop)
 const h=cast.face()
 // Sample the whole breath. Two endpoints can share a phase after a film cut.
 let breath=0
 for(let i=0;i<hz*2.42;i++){
   go()
   breath=max(breath,cast.face().distanceTo(h))
   if(wheel){
     cast.performers.update(s)
     if(lashes.morphTargetInfluences[lashes.morphTargetDictionary.Blink]>.3)closed++
   }
 }
 assert(s.time>clock+.69&&s.age===age&&s.prompt.left===0)
 assert(breath>.004,'holding breath')
 if(wheel)assert(closed<hz*.25,'eyes frozen shut during the wheel prompt')
 assert(rest.distanceTo(at(prop))<.001)
 const held=hero.localToWorld(kit.grip(0))
 game.press('finish')
 while(s.prompt?.holdTime<s.prompt?.hold*.82)go()
 assert(hero.localToWorld(kit.grip(0)).y>held.y+.111)
 const far=prop.localToWorld(v(0,wheel?.743:maceHead,0))
 assert(wheel?far.y>.051&&far.y<.162:abs(far.y-.177)<.019,'weight '+[id,far.y])
 game.press('finish',false)
 while(s.prompt?.holdTime>0)go()
 assert(at(prop).distanceTo(rest)<.001)
 assert.equal(s.hp,100)
 game.press('finish')
 while(s.prompt)go()
 game.press('finish',false)
 for(let i=0;i<hz*4&&s.id===id;i++)go()
 assert.equal(s.id,next)
 assert.equal(game.checkpoint.id,next)
 assert.equal(s.weapon,wheel?'wheel':'mace')
 assert(frames>hz*3.25)
 assert(peak<220,'pan '+[id,hz,peak])
 assert.deepEqual(count,{haul:2,settle:1,beatContact:1,save:1})
 return peak
}

// The last volley can come from either flank. Check the full transition
// into the brace, including when an earlier volley was missed.
function wheelToBrace(){
 const dt=1/30
 const shots=archery(cast,()=>{})
 const lodged=()=>shots.arrows.filter(q=>q.node===cast.wheel)
 cast.raid.targets={volley:[]}
 for(const missed of [0,1,2]){
   const lens=cinematography(world,cast,{steady:true})
   start('wheel',{hero:{x:1.918,z:.41,yaw:-1.99},heading:-1.99})
   shots.clear()
   let last,peak=0
   for(let i=0;i<17*30;i++){
     if(i===missed*75)game.press('guard')
     const render=!missed||!!s.clearAt||s.id==='splinter'
     const events=step(dt,render)
     if(!missed)shots.update(s,events)
     if(!render)continue
     lens.update(s,dt,!last)
     const n=camera.quaternion
     if(last&&s.id==='splinter')peak=max(peak,n.angleTo(last)*180/(PI*dt))
     last=n.clone()
     if(s.id==='splinter'&&s.age>1.65)break
   }
   assert.equal(s.id,'splinter')
   assert(peak<220,'pan after last volley '+peak)
   if(!missed){
     const points=lodged().map(q=>q.position)
     assert.equal(points.length,15)
     for(const [i,p] of points.entries())for(const other of points.slice(i+1))
       assert(p.distanceTo(other)>.1,'Two arrows hit the same spoke')
     shots.clear()
     shots.update(s,[])
     assert.equal(lodged().length,15,'Missing arrows after restoring brace')
   }
 }
}

function swings(){
 for(const wheel of [true,false]){
   const weapon=wheel?'wheel':'mace',inspect=wheel?rim:haft
   start(wheel?'wheel':'gada')
   let time=s.time
   for(const name of [...Object.keys(strokes),'guard','drive','haft','high','right','left','hook','idle']){
     const driver=cast.leverage[weapon]
     driver.reset()
     const hit=strokes[name]&&strokeFor(weapon,name)
     const end=hit?.end??.48
     for(let i=-13;i<end*60;i++,time+=1/60){
       const age=i/60,active=i>=0
       cast.player.apply('0569',time*30%42,weapon,time,.011)
       driver.sample({t:time,age,key:active?name:'rest',move:active&&hit?name:null,
         guard:active&&!hit&&name!=='idle'?1:0,cover:hit?null:name,
         heavy:hit?.heavy,hit:hit?.hit??1,end,blockTime:age-.274})
       if(active)inspect([weapon,name,i])
       if(!wheel&&i===Math.round(hit?.hit*60)){
         const take={cut:47,return:47,cleave:17,crush:17,rise:506}[name]
         if(take)assert.equal(hero.userData.performance,take,'Missing gada motion for '+name)
       }
     }
   }
 }
 const {mace,body,kit}=cast.rivals[2]
 const guard=measure(mace,false)
 for(const move of ['drive','backhand','haft','breaker','sweep','slam']){
   const p=isolate('duel',0,2.37)
   s.nextAttack=0;p.flurry=[move]
   let at
   for(let j=0;j<295;j++){
     step(tick)
     if(!at&&p.attack)at=s.time
     if(!at)continue
     if(s.time-at>p.wind+.686)break
     guard([move,j],body,kit)
   }
   assert(at)
 }
}
const previous=cast.raid,oldAssist=game.options.assist
const loss=weaponLoss(cast)
cast.raid={loss,reset:loss.reset,before(){}}
let peak=0
try{
 wheelToBrace()
 for(const id of ['disarm','splinter'])for(const hz of [15,60,120])
   peak=max(peak,recovery(id,hz))
}finally{
 game.options.assist=oldAssist
 if(previous)cast.raid=previous
 else delete cast.raid
 loss.group.removeFromParent()
}
swings()
console.log('Heavy weapon grips, interrupted pickups and six enemy attacks passed. Peak lift pan',peak.toFixed(1),'degrees/s.')
