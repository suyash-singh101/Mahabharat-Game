import {vec,quat,fittedFrame} from '../native-rig/anatomy.mjs'
import {turn,rotate,UP,RIGHT,FORWARD} from './hold.mjs'
import {replica} from './weapons.mjs'
import {at,rotation,place,axis} from './fragments.mjs'
import {clamp,smooth,mix} from './math.mjs'

const {min,max,PI,sin,cos}=Math
import {landingSite,wheelSite,maceSite} from './blocking.mjs'
export {landingSite,wheelSite,maceSite}
export const wheelRest=turn(1.456,wheelSite.yaw,.14)
export const maceRest=turn(1.468,maceSite.yaw-1.367,0)

// An object on a wrist is seated by its unmodified grip transform.
// This also lets a hand meet a loose object before ownership changes.
export function gauntlet(cast){
 const {body:b,kit,player,hero}=cast
 const edge=fittedFrame(vec(.28746,.97987,.03203),RIGHT).invert()
 const props=[player.blade,player.shield]
 const arms=[b.right,b.left]
 function wrist(i,p,q,weight=1,pole){
   const o=props[i],limb=arms[i]
   const hand=q.clone().multiply(o.quaternion.clone().invert())
   const goal=p.clone().sub(rotate(o.position,hand))
   const dest=b.at(limb.c).lerp(goal,weight)
   const rot=b.angle(limb.c).slerp(hand,weight)
   limb.to(dest,pole??vec(i?.93:-.93,-.778,-.264),weight>.996?1:smooth(weight,0,.734),rot)
   return b.at(o).distanceTo(p)
 }
 function world(i,target,weight=1,pole){
   const q=rotation(target).premultiply(rotation(hero).invert())
   return wrist(i,b.local(at(target)),q,weight,pole)
 }
 function blade(p,direction,leading=RIGHT,amount=1){
   const q=fittedFrame(direction,leading).multiply(edge)
   return wrist(0,p,q,amount)
 }
 function shield(p,q=quat(),amount=1){return wrist(1,p,q,amount)}
 return {world,wrist,blade,shield}
}
export function steelOnSand(cast,parent){
 const {world,hero,body:b,kit,player}=cast
 const {soil}=world
 const find=gauntlet(cast)
 const gear=[player.blade,player.shield].map((o,i)=>replica(parent,o,i?'Loose dhal':'Loose blade'))
 const targets=[vec(-.186,.084,.708),vec(.364,.239,.303)]
 const orientation=[turn(PI*.5,1.673,0),turn(.978,.527,-.076)]
 const q=turn(0,landingSite.yaw)
 const landing=vec(landingSite.x,0,landingSite.z)
 landing.y=soil(landing.x,landing.z)-.022
 for(const [i,o]of gear.entries()){
   const p=rotate(targets[i],q).add(landing)
   p.y=soil(p.x,p.z)+targets[i].y
   place(o,p,orientation[i].clone().premultiply(q))
 }
 const errors=[0,0]
 const reset=()=>{for(const o of gear)o.visible=false}
 function update(clock,t){
   const join=[10.976,11.278]
   for(const [i,o]of gear.entries()){
     const attach=clock>=join[i]
     const prop=i?player.shield:player.blade
     prop.visible=attach
     o.visible=!attach&&clock>=6.703
     const w=smooth(clock,join[i]-(i?.341:.509),join[i]-.039)
     if(!w)continue
     const pull=smooth(clock,join[i]+.074,12.241)
     const orient=orientation[i].clone()
     const start=b.local(at(o))
     const goal=i?vec(.244,1.19,.524):vec(-.417,.987,.318)
     const q=i?turn(-.251,.284,.21):turn(.777,-.494,-.186)
     const draw=sin(pull*PI)
     const grip=orient.slerp(q,pull)
     if(!i)grip.slerp(turn(1.465,.271,.227),draw)
     const p=start.lerp(goal,pull)
     p.x+=(i?.031:-.087)*draw
     p.y+=(i?.114:.018)*draw
     p.z+=(i?.15:.174)*draw
     const power=w*(1-smooth(clock,12.248,12.73))
     errors[i]=find.wrist(i,p,grip,power)
     kit.open(i?'Left':'Right',smooth(clock,join[i]-.426,join[i]-.196)*(1-smooth(clock,join[i]-.081,join[i]+.084))*.817)
   }
   kit.settle(t)
 }
 reset()
 return {landing,gear,errors,update,reset}
}
