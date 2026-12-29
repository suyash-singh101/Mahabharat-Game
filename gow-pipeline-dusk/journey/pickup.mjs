import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,rotate,UP,FORWARD} from './hold.mjs'
import {wheelSite,wheelRest,maceSite,maceRest} from './gear.mjs'
import {terrain,at} from './fragments.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {turnFromGround} from './blocking.mjs'

const {max,min,sin,cos,PI,abs,exp}=Math
const bell=(v,w)=>exp(-((v/w)**2))
export function pickup(cast,rim){
 const {kit,hero,body:b,world}=cast
 const {soil}=world
 const gear=rim?cast.wheel:cast.mace
 const heft=rim?cast.leverage.wheel:cast.leverage.mace
 const from=rim?wheelSite:maceSite
 const rotation=rim?wheelRest:maceRest
 const rest=terrain(soil,from,rim?.169:.101)
 const marks={base:rest,rotation,centre:vec(),handle:vec(),error:0,pitch:0}
 // Catch the weight on a planted left sole and the ball of the
 // right foot. Keep both contacts behind the fallen tyre.
 function footwork(t,approach){
   const plant=approach*(1-smooth(t,.646,.972))
   if(!plant)return
   const rise=smooth(t,.154,.777)
   const foot=vec(.284,.084,.155+.134*rise)
   const toe=vec(-.312+.131*rise,.228-.148*rise,-.151-.136*rise)
   const yaw=turn(0,.229*(1-rise))
   const anchor=quat().set(-.153,.113,.982,.017).normalize()
   const rear=b.angle(b.rear.c)
   const lead=b.angle(b.lead.c)
   b.rear.to(toe,vec(-.424,-.227+rise*.516,1),plant,anchor.slerp(rear,rise))
   b.lead.to(foot,vec(.317,.698,1),plant,lead.premultiply(yaw))
 }
 // Six alternating steps turn the load back toward the formation.
 // Between steps each ankle is a fixed point on this piece of ground.
 function pivot(t){
   if(t<.961||t>3.487)return
   const amount=smooth(t,.961,1.409)*(1-smooth(t,2.946,3.487))
   const cadence=(t-1.073)/.322
   const hip=b.at(b.pelvis)
   b.hip(hip.x-.076*sin(cadence*PI)*amount,hip.y-.055*amount-.032*abs(sin(cadence*PI))*amount,hip.z)
   const current=turnFromGround(rim,t)
   const point=(side,k)=>{
     const pose=turnFromGround(rim,1.073+k*.322)
     const spot=rotate(vec(.214*side,0,.289*side),turn(0,pose.yaw))
     spot.x+=pose.x;spot.z+=pose.z
     spot.y=soil(spot.x,spot.z)+.079
     return {p:b.local(spot),yaw:pose.yaw-current.yaw}
   }
   for(const [index,leg]of [b.lead,b.rear].entries()){
     const side=index===0?1:-1
     const beat=max(0,cadence-index)
     const k=min(4,Math.floor(beat/2)*2)+index
     const a=point(side,max(0,k-.54)),d=point(side,k+1.554)
     const u=smooth(cadence,k+.01,k+1.037)
     const up=sin(PI*u)
     const p=a.p.lerp(d.p,u)
     p.y+=.168*up;p.x+=side*.045*up
     leg.to(p,vec(side*.713,0,1),amount,b.angle(leg.c).premultiply(turn(-.184*up,mix(a.yaw,d.yaw,u))))
   }
 }
 function lift(s){
   const {arrive,stand,pull:t}=s.blocking
   const started=!!s.taken[rim?'lift':'take']
   const locked=started||!!s.prompt?.wait
   const gather=smooth(s.age,arrive+.052,stand)*(1-smooth(t,.157,.497))
   const breath=sin(s.elapsed*4.172)
   const brace=sin(s.elapsed*11.823+.61)+.36*cos(s.elapsed*19.7)
   const approach=smooth(s.age,arrive-.419,arrive+.094)
   const settle=smooth(s.age,arrive-.038,stand-.073)
   const reach=smooth(s.age,arrive+.076,stand-.107)
   const braceLift=rim?.098*smooth(t,.068,.356)*(1-smooth(t,.437,.763)):0
   const rise=smooth(t,.069,1.362)
   const strain=smooth(t,.015,.321)*(1-smooth(t,.802,1.256))
   const jitter=.0058*strain*(.63*sin(t*31.2)+.37*brace)
   const upright=smooth(t,.984,1.647)
   const carry=smooth(t,1.414,2.113)
   const moving=smooth(t,1.665,2.047)*(1-smooth(t,2.553,2.993))
   const end=smooth(t,rim?2.577:2.472,rim?3.472:3.448)
   const frame=mix(35.436,15.814,Math.sqrt(approach))+.95*settle+28.132*rise
   const take=approach*(1-smooth(t,1.138,1.731))
   if(take){
     kit.take(325,frame,take,null,true)
     const crouch=approach*(1-smooth(t,.096,.762))
     b.turn(b.low,.014*crouch,.163*crouch,-.217*crouch)
     b.turn(b.mid,.037*crouch,.167*crouch,-.201*crouch)
     const hips=b.at(b.pelvis)
     b.hip(hips.x+.051*crouch-.011*gather*breath,hips.y-.034*crouch-.033*strain+jitter+.009*breath*gather+braceLift,
       hips.z+.039*crouch+.011*breath*gather-.019*strain)
     b.turn(b.back,.072*strain+.036*gather*breath,-.129*strain,.041*strain+.015*gather*brace)
     b.turn(b.neck,.029*breath*crouch,.06*cos(s.elapsed*3.151)*gather,0)
     b.face(.054*crouch-.212*rise-.106*strain,.376*crouch-.184*rise+.084*gather*breath+.143*strain,.876*take)
   }
   if(upright){
     const effort=upright*(1-end)
     b.turn(b.low,.126*effort,(rim?.361:-.163)*effort,-.093*effort)
     b.turn(b.mid,.067*effort,-.162*effort,.071*effort)
     b.turn(b.back,(-.128+.207*carry)*effort,.117*effort,.044*effort)
     b.face(.044,-.057,.81*upright)
   }
   footwork(t,approach)
   pivot(s.age-stand)
   const ground=b.local(rest)
   const root=hero.getWorldQuaternion(quat()).invert().multiply(rotation)
   const liftOff=smooth(t,.067,rim?.865:.707)
   const guarding=bell(t-2.204,.237)
   const bounce=.087*guarding
   let position,q
   if(rim){
     // Roll the tyre on its far edge to take the weight, then get both
     // elbows under it. It must clear his head before it turns edge-on.
     const seat=smooth(t,.019,.381)
     const toss=smooth(t,.381,.967)
     const edge=vec(0,.743,0),pad=vec(0,.654,.02)
     const far=ground.clone().add(rotate(edge,root))
     const land=hero.localToWorld(far.clone())
     far.y=mix(far.y,soil(land.x,land.z)+.072-hero.position.y,seat)
     far.z-=.035*seat
     q=root.clone().slerp(turn(1.762,.032,.036),seat)
     const h=far.sub(rotate(edge.add(pad),q))
     q.slerp(turn(.146,.097,.012),toss)
     q.slerp(turn(.513,.351,-.124),smooth(t,.854,1.323))
     q.slerp(turn(.076,-.13,.094),carry)
     const rise=smooth(t,.376,1.053)
     h.lerp(vec(.014,1.534,.65),rise)
     h.lerp(vec(-.036,.884,.592),carry)
     h.y+=jitter-bounce+.063*moving+.068*sin(PI*rise)
     h.z+=.094*sin(PI*rise)-bounce
     h.x-=.057*toss*(1-carry)
     position=h.add(rotate(pad,q))
   }else{
     // Lift the pommel first. The fluted iron head drags in the sand
     // until the hips come through and the rear hand draws it to guard.
     q=root.clone().slerp(turn(1.844,-1.12,.047),smooth(t,.088,.449))
     q.slerp(turn(.22,-.417,.881),smooth(t,.429,1.49))
     q.slerp(turn(.053,.134,.681),carry)
     position=ground.clone().lerp(vec(.046,1.215,.478),smooth(t,.082,1.291))
     position.lerp(vec(-.133,1.069,.439),carry)
     position.y+=.083*strain+jitter+.096*moving
     position.z+=.103*liftOff*(1-carry)
     const head=rotate(vec(0,.869,0),q).add(position)
     const p=hero.localToWorld(head)
     position.y+=max(0,soil(p.x,p.z)+.177-p.y)
   }
   const k={t:s.time,key:rim?'recover-wheel':'recover-mace',guard:rim?.362:0}
   if(end>0){
     const idle=sin(s.time*2.031)
     position.lerp(rim?vec(-.13+.038*idle,.883+.031*idle,.486).add(rotate(vec(0,.654,.02),turn(.254,-.381,-.173))):
       vec(-.192,1.093+.031*idle,.359),end)
     q.slerp(rim?turn(.254,-.381,-.173):turn(.102+.058*idle,.052,.63),end)
   }
   heft.sample(k,{body:true,position,rotation:q,lock:true,approach:reach,grounded:t<=.075})
   const fingers=smooth(s.age,arrive-.541,arrive+.116)*(1-smooth(t,-.118,.168))
   kit.open('Right',.641*fingers);kit.open('Left',.669*fingers)
   gear.visible=locked
   marks.handle.copy(hero.localToWorld(kit.grip(0))).lerp(hero.localToWorld(kit.grip(1)),.5)
   marks.error=gear.userData.gripError
   marks.centre.copy(locked?at(gear):rest)
   marks.pitch=q.x
   cast.target=marks.centre.clone().lerp(hero.localToWorld(vec(.049,1.414,6.032)),smooth(t,.47,1.324))
   Object.assign(hero.userData,{technique:started?(rim?'wheel':'gada'):'recover',performance:325,frame})
 }
 return {lift,marks,rest,rotation,gear}
}
