// Grip, leverage and camera regression on the production skeleton.
import assert from 'node:assert/strict'
import {game,cast,s,world,camera,start,step,tick,v,isolate} from './field.mjs'
import {weaponLoss} from '../disarm.mjs'
import {cinematography} from '../camera.mjs'
import {strokes} from '../../boss-moves.mjs'
import {strokeFor} from '../fight.mjs'
import {clamp} from '../math.mjs'

const {max,min,hypot,abs,PI,sin,atan2}=Math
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
function recovery(id,hz){
 const wheel=id==='disarm'
 const prop=wheel?cast.wheel:cast.mace
 const next=wheel?'wheel':'gada'
 const inspect=wheel?rim:haft
 const limit=wheel?7:5.97
 const lens=cinematography(world,cast,{})
 const dt=1/hz
 game.options.assist=true
 start(id)
 let frames=0,last=null,peak=0
 const count={haul:0,settle:0,beatContact:0,save:0}
 let budget=hz*18
 function go(){
   assert(--budget>0,'stalled '+id)
   const e=step(dt,s.age>limit-1.213)
   for(const x of e)if(x.type in count&&(x.type==='save'||x.effect===(wheel?'lift':'take')))count[x.type]++
   if(s.id!==id||s.age<limit-.084)return
   lens.update(s,dt,last===null)
   const n=camera.quaternion
   if(last)peak=max(peak,n.angleTo(last)*hz*180/PI)
   last=n.clone()
   for(const point of [cast.face(),hero.localToWorld(kit.grip(0)),hero.localToWorld(kit.grip(1))])
     assert(within(point.project(camera),.94),'framing '+[id,hz,s.age])
   inspect([id,hz,s.age])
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
 for(let i=0;i<hz*2.42;i++)go()
 assert(s.time>clock+.69&&s.age===age&&s.prompt.left===0)
 assert(cast.face().distanceTo(h)>.004,'holding breath')
 assert(rest.distanceTo(at(prop))<.001)
 const held=hero.localToWorld(kit.grip(0))
 game.press('finish')
 while(s.prompt?.holdTime<s.prompt?.hold*.82)go()
 assert(hero.localToWorld(kit.grip(0)).y>held.y+.111)
 const far=prop.localToWorld(v(0,wheel?.743:.869,0))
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
