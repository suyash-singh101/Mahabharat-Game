import {vec,quat} from '../native-rig/anatomy.mjs'
import {driver} from '../native-rig/driver.mjs'
import {clamp} from './math.mjs'
import {crossBlades} from './blade-clash.mjs'
import {surface} from './cart.mjs'
import {maceHead,wheelRadius} from './weapons.mjs'

const {min,max,hypot,sin,cos,PI}=Math
const axis=vec(),offset=vec(),test=vec()
function distance(p,a,b){
 axis.subVectors(b,a)
 offset.subVectors(p,a)
 const den=axis.lengthSq()
 if(den>0)offset.addScaledVector(axis,-clamp(offset.dot(axis)/den))
 return offset.length()
}
function sphere(points,prior,radius,segments){
 let least=Infinity,out
 for(let i=0;i<points.length;i++){
   const count=min(7,Math.ceil(points[i].distanceTo(prior[i])/.05))||1
   for(let j=1;j<=count;j++){
     test.lerpVectors(prior[i],points[i],j/count)
     for(const [a,b,r,guard] of segments){
       const err=distance(test,a,b)-r-radius
       if(err>0||err>=least)continue
       least=err
       out={point:test.clone(),guard:!!guard,penetration:-err}
     }
   }
 }
 return out
}

function sweep(size,r){
 const now=Array.from({length:size},()=>vec()),prior=now.map(()=>vec())
 let previous=-1
 function copy(){for(let i=0;i<size;i++)prior[i].copy(now[i])}
 function step(t,sample){
   copy()
   sample(now)
   if(t<previous || t-previous>.027)copy()
   previous=t
 }
 return {now,prior,r,step,reset(){previous=-1}}
}

const wheelPoints=Array.from({length:48},(_,i)=>{
 const a=i*PI/24
 return vec(.714*sin(a),.714*cos(a),0)
})
const spokes=Array.from({length:16},(_,i)=>Array.from({length:4},(_,j)=>{
 const r=.184+.136*j
 const a=i*PI/8
 return vec(r*sin(a),r*cos(a),0)
})).flat()
function transform(target,mesh,points){
 mesh.updateWorldMatrix(true,false)
 for(let i=0;i<points.length;i++)target[i].copy(points[i]).applyMatrix4(mesh.matrixWorld)
}
// Keep the actual vertices' centre line for both sets of talwars. Rigid
// weapons, even on the same skeleton, do not share a reach or impact frame.
export function contactModel(cast){
 const {actor,player,body,wheel,mace,guards,rivals,world}=cast
 const rig=driver(actor,player)
 const steel=sweep(13,.049),dhal=sweep(1,.177),head=sweep(1,.172),rim=sweep(48,.063)
 const hub=sweep(1,.158),wood=sweep(spokes.length,.042)
 const incoming=guards.map(()=>({sword:sweep(13,.049),spear:sweep(1,.024),mace:sweep(1,.168)}))
 const localBlade=steel.now.map(()=>vec())
 const inv=rig.sword.matrixWorld.clone()
 const hammer=vec(0,maceHead,0)
 const shell=[]
 let weapon,cover,defence
 function reset(){
   for(const c of [steel,dhal,head,rim,hub,wood,...incoming.flatMap(Object.values)])c.reset()
 }
 function record(s){
   rig.trace()
   const t=s.time
   steel.step(t,points=>{
     inv.copy(player.blade.matrixWorld).invert()
     for(let i=0;i<points.length;i++){
       points[i].copy(rig.blade[i])
       localBlade[i].copy(points[i]).applyMatrix4(inv)
     }
   })
   dhal.step(t,p=>p[0].copy(rig.disc))
   if(s.weapon==='wheel'){
     rim.step(t,p=>transform(p,wheel,wheelPoints))
     wood.step(t,p=>transform(p,wheel,spokes))
     hub.step(t,p=>p[0].setFromMatrixPosition(wheel.matrixWorld))
   }
   if(s.weapon==='mace')head.step(t,p=>transform(p,mace,[hammer]))
   const ram=s.action?.stroke?.motion==='ram'||s.action?.pair&&t<s.action.pair.swap
   weapon=s.weapon==='wheel'?rim:s.weapon==='mace'?head:ram?dhal:steel
   const {chest,crown,pelvis}=rig
   shell.length=0
   shell.push([crown,chest,.172],[chest,pelvis,.281])
   for(const leg of [body.rear,body.lead])shell.push([pelvis,leg.b.getWorldPosition(vec()),.165])
   if(s.weapon==='wheel'){
     const a=wheel.localToWorld(vec(0,0,.13))
     cover=a
     defence=[[a,a,.186,true]]
     for(let i=0;i<rim.now.length;i+=2)defence.push([a,rim.now[i],.076,true])
   }else if(s.weapon==='mace'){
     const a=mace.localToWorld(vec(0,-.168,0))
     cover=mace.localToWorld(vec(0,.166,0))
     defence=[[a,head.now[0],.094,true],[head.now[0],head.now[0],.184,true]]
   }else{
     cover=rig.disc
     defence=[[cover,cover,.242,true]]
   }
   for(const p of s.men){
     if(!p.hp)continue
     const i=p.i,f=rivals[i]
     if(p.weapon==='sword')incoming[i].sword.step(t,a=>transform(a,f.sword,localBlade))
     else incoming[i][p.weapon].step(t,a=>a[0].copy(guards[i].points[8]))
   }
 }
 function cart(s,p){
   const y=world.soil(p.x,p.z)
   const end=weapon.now[0],from=weapon.prior[0]
   const n=max(1,Math.ceil(from.distanceTo(end)/.034))
   for(let j=1;j<=n;j++){
     test.lerpVectors(from,end,j/n)
     const hit=surface(p,test.x,test.y-y,test.z,weapon.r)
     if(hit)return {...hit,point:test.clone(),guard:false}
   }
 }
 function strike(s,p){
   if(p.cart)return cart(s,p)
   const f=guards[p.i]
   const bind=p.raised||p.attack&&!p.red&&p.attack.at-s.time<.347
   if(p.weapon==='mace'&&bind&&!s.action.slip&&s.action.id!=='finish'){
     const bar=rivals[p.i].mace
     const near=bar.localToWorld(vec(0,-.254,0))
     const far=incoming[p.i].mace.now[0]
     const clash=sphere(weapon.now,weapon.prior,weapon.r,[[near,far,.062*p.scale,true],[far,far,.173*p.scale,true]])
     if(clash)return {...clash,club:true}
   }
   const slip=s.action.id!=='burst'&&(s.action.slip||s.action.stroke.slip)
   const body=slip&&!p.broken?{...p,broken:true}:p
   // The raised lotus is already on the shield's forward surface.
   // In the close check a full shield-radius sphere in front of it
   // would stop the action with daylight between metal and armour.
   if(s.action.pair&&weapon===dhal)return f.contact(body,dhal.now,dhal.prior,false,.027)
   const touch=c=>{
     if(!slip&&p.raised&&p.guard>0){
       const shield=f.contact(p,c.now,c.prior,true,c.r)
       if(shield)return shield
     }
     return f.contact(body,c.now,c.prior,false,c.r)
   }
   return touch(weapon)||(weapon===rim&&(touch(hub)||touch(wood)))
 }
 function defend(s,p){
   const aim=s.action?.id==='guard'&&!p.red
   const u=incoming[p.i][p.weapon]
   const tip=u.now.at(-1)
   if(p.weapon==='spear'){
     // The socket fit brings the point to the selected surface. Require
     // the point itself to reach that surface, not the haft behind it.
     const d=(aim?cover:rig.chest).distanceTo(tip)
     if(d<.095)return {point:tip.clone(),guard:aim,error:d}
     return null
   }
   if(aim){
     if(s.action.blade&&p.weapon==='sword'){
       const bind=crossBlades(steel,u)
       if(bind)return {...bind,guard:true}
     }
     const stop=sphere(u.now,u.prior,u.r*p.scale,defence)
     if(stop)return stop
   }
   return sphere(u.now,u.prior,u.r*p.scale,shell)
 }
 return {record,reset,strike,defend,rig,get weapon(){return weapon},get cover(){return cover}}
}
