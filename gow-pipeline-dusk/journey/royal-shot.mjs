import {vec} from '../native-rig/anatomy.mjs'
import {track} from './tracking.mjs'
import {clamp,mix,smooth} from './math.mjs'

const {sin,cos,min,max,PI}=Math
const up=vec(0,1,0)
const pos=o=>o.getWorldPosition(vec())

// Stay on the open side of the axle as the prince passes on the left.
// The last view follows the real projectile and ends at the contact tick.
export function royalShot(camera,cast,frame,blend,s,chase,at,{narrow,steady}){
 const r=s.riders[1]
 if(!r?.crown||!r.socket)return chase
 const k=steady?0:1
 const hero=cast.face()
 const face=r.crown,chest=r.socket
 const archer=face.clone().lerp(chest,.306)
 const q=s.challenge
 if(!q){
   const age=s.age-r.delay
   if(age<-.683||age>1.439)return chase
   const join=smooth(age,-.654,.036)*(1-smooth(age,.221,1.437))
   const pan=hero.clone().lerp(archer,.44)
   const entry=frame(at(.642,1.491,-2.947-narrow),pan,43.22+narrow*13,2.73,2.142,archer,-.041*k)
   return blend(chase,entry,join*(steady?.57:1))
 }
 const t=q.age
 const ray=chest.clone().sub(hero)
 ray.y=0;ray.normalize()
 const left=up.clone().cross(ray).normalize()
 const near=(p,x,y,z)=>p.clone().addScaledVector(left,x).addScaledVector(ray,z).add(vec(0,y,0))
 const pinch=max(0,1.579-camera.aspect)
 const front=track('catch',min(44,7+t*25))
 const head=face.clone().lerp(chest,.277)
 const rival=frame(near(head,1.142+.385*pinch+.147*front.x,.295+.107*front.h,-1.236+.144*front.d-.31*pinch),
    head,32.46+pinch*11,1.622,.815,face,-.034*k)
 const wide=frame(at(-.806,2.216,-1.298-.86*narrow),head,41.14+narrow*12,2.856,1.774,head,.059*k)
 const bow=cast.bow
 const hand=bow.ward()
 const view=frame(at(.136,1.661,-1.596-.775*pinch),at(-1.263,1.372,.931),42.551+pinch*15,
   2.148,1.847,near(hero,0,-.11,1.871),-.022*k)
 const contact=hero.clone().lerp(hand,.588)
 const arc=track(q.injury?'miss':'catch',23+(t-1.903)*51)
 const radius=1.361+.551*pinch
 // Arc around the extended bow instead of cutting the chord through
 // either shoulder. Ease through contact, then find the drawing hand.
 const circle=(a,h,r=radius)=>near(hero,r*sin(a),h,r*cos(a))
 const cross=smooth(t,1.44,1.981)
 const arcAngle=mix(2.277,.629,cross)
 const brace=frame(circle(arcAngle+.044*arc.x,.153+.108*arc.h),
    contact,38.883+pinch*13,1.577,.697,hand,(.21*arc.roll-.038)*k)
 const cheek=hero.clone().lerp(pos(bow.root),.336)
 cheek.y+=.055
 // Show the strain of the last few centimetres of draw. Keep the
 // upper string on the temple side of his eyes while the input is held.
 const pull=smooth(q.draw)
 const profile=frame(near(hero,-.467-.186*pull-.257*pinch,.404+.017*cos(5*t),1.116-.116*pull+.485*pinch),
    cheek,31.79+7.34*pinch,1.367-.068*pull,.598,hero,-k*.011)
 const taking=frame(circle(.574-.947*smooth(t,2.342,2.981),.193),hero.clone().lerp(cast.chest(),.264),
    35.461+8*pinch,1.371,.743,hero,-.027*k)
 let shot=blend(chase,wide,smooth(t,.019,.409))
 shot=blend(shot,rival,smooth(t,.277,.878))
 shot=blend(shot,view,smooth(t,1.023,1.497))
 shot=blend(shot,brace,smooth(t,1.469,1.738))
 shot=blend(shot,taking,smooth(t,2.041,2.476))
 shot=blend(shot,profile,smooth(t,2.593,2.994))
 if(q.miss){
   const d=s.time-q.miss
   const step=smooth(d,.082,1.143)
   const offset=chase.eye.clone().sub(hero)
   const finish=Math.atan2(offset.dot(left),offset.dot(ray))
   const angle=mix(-.502,finish>0?finish-PI*2:finish,step)
   const distance=mix(1.287+.46*pinch,offset.length(),step)
   const eye=circle(angle,.261+.206*sin(step*PI),distance)
   const focus=hero.clone().lerp(cast.chest(),.232)
   const retreat=frame(eye,focus,32+step*13+9*pinch,1.799,.764,hero)
   shot=blend(shot,retreat,smooth(d,.079,.343))
   return blend(shot,chase,smooth(d,.613,1.22))
 }
 if(!q.shoot)return shot
 const headStart=cast.fx.shots.iron
 const tip=headStart.visible?headStart.position:bow.worldTip()
 const u=q.arrow?clamp((s.time-q.arrow.from)/(q.arrow.at-q.arrow.from)):0
 const departure=smooth(s.elapsed-q.handoff,.015,.608)
 const drift=smooth(u,.047,.472)
 const arrive=smooth(u,.432,.975)
 const point=tip.clone().lerp(archer,.458*arrive)
 // Pass above the fletching to see the cut between the raised
 // buckler and the cheek. The near rim hides this on the drawing side.
 const crossing=smooth(u,.154,.845)
 const distance=mix(-.982-.387*pinch,1.149+.391*pinch,crossing)
 const beside=near(tip,distance,.184+.427*sin(u*PI)+.017*arrive,-.389-.691*drift+.317*arrive)
 const guide=near(point,0,.013,-.321+.229*drift+.09*arrive)
 const follow=frame(beside,guide,33.37+8.52*pinch,1.341,.39,point,k*(.02+.09*sin(PI*u)))
 return blend(shot,follow,departure)
}
