import {vec} from '../native-rig/anatomy.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {standoff} from './cart.mjs'

const {hypot,sin,cos,max,min}=Math

// The tempo belongs to the implement. The gada releases the wave from its
// last and widest sweep, at the height of the wheel.
export const rhythm={
 sword:{hit:.362,link:.652,end:.833,speed:1},
 wheel:{hit:.478,link:.789,end:1.029,speed:1},
 mace:{hit:.512,link:.933,end:1.084,speed:1}
}
const travel={sword:.288,wheel:.357,mace:.391}
const reach=4.31
export const groundBeat=.104

// The edge can catch an outstretched arm before the shield bearer’s
// centre enters the circle. Decide once, while everyone is still standing.
export function groupSweep(s,primary){
 return s.men.some(p=>p!==primary&&p.hp&&!p.entering&&
   hypot(p.x-s.hero.x,p.z-s.hero.z)<reach+.9)
}

// During an empty swing the edge still carries the Sun. Never infer a
// sword contact from this point. It only gives the wave its source.
function source(s,rig){
 const {x,z,yaw}=s.hero
 if(!rig)return vec(x+sin(yaw)*1.171,1,z+cos(yaw)*1.171)
 if(s.weapon==='sword')return rig.contacts.weapon.now.at(-1).clone()
 if(s.weapon==='wheel')return rig.leverage.wheel.edge()
 return rig.contacts.weapon.now[0].clone()
}

export function radiate({s,emit,rig,shock},a,touch){
 if(a.cast)return
 const age=s.time-a.start-a.hit
 if(!touch&&age<.001)return
 const origin=touch?.point?touch.point.clone():source(s,rig)
 const {x,z}=s.hero
 // Keep the centre and the edge on the combat clock. A deep hit can
 // hold them for a few frames while sparks continue in real time.
 const floor=rig?.world.soil(x,z)??0
 a.cast=true;a.landed=true
 const wave=s.wave={a,at:s.time,origin,center:vec(x,floor,z),point:origin.clone(),
   duration:travel[s.weapon],radius:0,weapon:s.weapon,fraction:0}
 emit('releaseSun',{weapon:s.weapon,point:origin,serial:a.serial})
 if(s.weapon==='mace')shock(a.connected?.82:1.25,a.connected?.05:.086)
 return wave
}

export function expand(s){
 const w=s.wave
 if(!w)return
 const u=clamp((s.time-w.at)/w.duration)
 w.fraction=u
 const move=u*(1.461-.461*u)
 w.point.lerpVectors(w.origin,w.center,move)
 const high=w.weapon==='sword'?.926:.726
 w.point.y=mix(w.origin.y,w.center.y+high,smooth(u,0,.55))
 w.radius=move*reach
 return w
}

export function edgeHit({rig},wave,p){
 const {point:c,radius}=wave
 const joints=rig&&!p.cart&&rig.guards[p.i].points
 const shield=!p.cart&&!p.broken&&p.weapon!=='mace'&&p.guard>0
 let nearest=Infinity,point
 function check(mark,r){
   const dx=c.x-mark.x,dz=c.z-mark.z
   const distance=hypot(dx,dz)
   const d=distance-r
   if(d>radius||d>=nearest)return
   nearest=d
   const along=min(1,r/max(.001,distance))
   point=vec(mark.x+along*dx,c.y,mark.z+along*dz)
 }
 if(!joints)check(p,p.cart?standoff(p,c):.209)
 else{
   check(joints[1],.268*p.scale)
   check(joints[2],.231*p.scale)
   if(shield)check(joints[7],.088*p.scale)
 }
 if(!point)return
 return {point,wave:true,guard:false,force:1-.38*smooth(radius,.893,reach)}
}
