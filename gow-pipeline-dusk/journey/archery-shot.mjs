import {vec} from '../native-rig/anatomy.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {track} from './tracking.mjs'
import {royalShot} from './royal-shot.mjs'

const {max,min,sin,cos}=Math

// Sight along the moving deck, then cross to the bow side as a shaft
// reaches the player. Keep the change in bearing out of the steering.
export function archeryShot(camera,cast,frame,blend,s,at,{dir,right,narrow,roll,steady}){
 const t=s.time,aspect=camera.aspect
 const focus=s.drawFocus??0
 const speed=clamp(s.advance)
 const edge=clamp(aspect/1.69,.594,1.09)
 const u=steady?.681*focus:focus
 const y=s.sight??0
 const axis=dir.clone().multiplyScalar(cos(y)).addScaledVector(right,sin(y))
 const side=right.clone().multiplyScalar(cos(y)).addScaledVector(dir,-sin(y))
 const local=(x,h,z)=>cast.hero.position.clone().addScaledVector(side,x)
    .addScaledVector(axis,z).add(vec(0,h,0))
 const drop=.011*sin(t*12.5)+.009*cos(18*t)
 const draw=steady?0:u*edge
 const eye=local(edge*mix(1.011,.576,u)+.114*draw,1.831-.194*u-.133*draw+.143*narrow+(steady?0:drop),
    -2.041+.833*u-.569*narrow-.21*speed)
 const neck=1.173+.193*u+s.elevation*2.19
 const aim=local(edge*mix(-.632,-.534,u),neck,7.124+.434*u)
 const away=at(0,1.383,3.284+1.134*u)
 let shot=frame(eye,aim,45.76-14.11*u+narrow*10.81+2.3*speed,
    2.512+u*.49,2.47+u*.453,away,roll*(1-.76*u)-.009*draw)
 if(s.net){
   const show=(1-smooth(s.age,1.07,3.59))*(1-u*.716)
   const circle=frame(at(1.106,3.376,-3.582),at(.03,1.497,7.831),52+narrow*14,4.525,4.66,at(0,1.973,7.26),roll)
   shot=blend(shot,circle,show)
 }
 const p=s.braceShot
 if(p&&!steady&&t-p.at<.476){
   const age=t-p.at
   const active=s.riders[p.from]?.attack===p
   if(!active&&!p.outcome)return shot
   const wind=smooth(age,-.408,-.009)
   const caught=p.outcome==='parry'||p.outcome==='blocked'
   const turn=p.leanIn
   const closing=wind*(.534+.466*turn)*(1-smooth(age,.023,caught?.452:.317))
   if(closing>0){
     const a=track('catch',min(44,17+age*42))
     const start=local(1.389+.16*a.x,1.631+.367*a.h,-1.229-.128*a.d-.471*narrow)
     const edge=local(.318,1.432,.985)
     const ward=cast.bow.ward()
     const mark=edge.clone().lerp(ward,.239*turn)
     const read=frame(start,mark,36.44+narrow*13,1.987,.77,ward,.143*a.roll)
     shot=blend(shot,read,closing)
   }
 }
 return s.id==='prince'?royalShot(camera,cast,frame,blend,s,shot,at,{narrow,steady}):shot
}
