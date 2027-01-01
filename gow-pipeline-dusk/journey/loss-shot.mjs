import {vec} from '../native-rig/anatomy.mjs'
import {axis} from './fragments.mjs'
import {track} from './tracking.mjs'
import {smooth,clamp,mix,wrap} from './math.mjs'

const {sin,cos,abs,PI,min,max}=Math
const up=vec(0,1,0)
const combo=(x,y,u)=>x.clone().lerp(y,u)
const key=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))

// Interpolate the camera rail as distance and unwrapped bearing around
// the moving subject. A change of side must travel around his body.
export function drift(t,points){
 const i=points.findIndex(p=>p[0]>t)
 if(i<0)return points.at(-1).slice(1)
 if(!i)return points[0].slice(1)
 const a=points[i-1],b=points[i],before=points[max(i-2,0)],after=points[min(i+1,points.length-1)]
 const d=b[0]-a[0],u=clamp((t-a[0])/d)
 return a.slice(1).map((v,n)=>{
   const j=n+1
   const slope=(p,q)=>(q[j]-p[j])/(q[0]-p[0])
   const limited=(v,w)=>v*w<=0?0:2*v*w/(v+w)
   const delta=slope(a,b)
   const m0=i===1?0:limited(slope(before,a),delta)
   const m1=i===points.length-1?0:limited(delta,slope(b,after))
   return mix(v,b[j],smooth(u))+d*u*(1-u)*(m0*(1-u)-m1*u)
 })
}

const cut=[
 // time    bearing  distance   height   angle   iris   zone
 [4.696,   5.143,    2.563,    1.465,   45.37,  1.63, .966],
 [5.541,   5.916,    3.388,    1.156,   49.7,   2.52, 1.873],
 [6.369,   6.838,    3.021,    1.238,   44.8,   1.77, .863],
 [6.912,   7.333,    3.239,    1.073,   41.3,   1.52, .812],
 [7.076,   7.344,    3.351,     .919,   41.5,   1.52, .848],
 [7.552,   6.988,    3.127,    1.162,   44.1,   1.54, .829],
 [7.872,   6.879,    2.864,    1.117,   43.8,   1.65, .894],
 [8.329,   6.682,    2.793,    1.042,   48.2,   2.45, 1.289],
 [8.899,   6.106,    2.463,    1.462,   42.3,   1.86, 1.019],
 [9.174,   6.301,    3.015,    1.624,   46.29,  1.96, 1.133],
 [9.972,   7.376,    3.489,    1.973,   48.12,  2.36, 1.756],
 [10.549,  7.516,    3.916,    2.079,   44.61,  2.28, 1.841]
]
const breakRim=[
 [0,      -2.545,   3.965,  2.072,   46.32, 2.282, 1.842],
 [.83,    -2.212,   3.422,  2.838,   49,    2.651, 2.011],
 [1.206,  -1.835,   2.933,  1.666,   47.6,  1.924, 1.741],
 [1.953,  -1.038,   2.291,  1.421,   42.3,  1.543, .927],
 [2.396,  -1.264,    2.204,  1.257,   42.2,  1.192, .752],
 [2.796,  -1.926,   2.429,   .938,   44.1,  1.984, 1.292],
 [3.307,  -2.429,   3.021,   .768,   48.2,  2.661, 1.692],
 [3.643,  -2.719,   3.387,  1.122,   51.3,  2.142, 1.671],
 [4.03,   -2.998,   2.973,  1.417,   46.9,  1.76,  1.318],
 [4.851,  -2.959,   2.862,  1.081,   49.2,  2.218, 1.614],
 [5.473,  -2.873,   2.74,   1.057,   45.6,  1.392, .74],
 [5.961,  -2.516,   2.811,   .917,   41.07,  1.219, .657],
 [6.292,  -2.463,   2.829,   .901,   42.6,  1.382, .762],
 [7.055,  -2.993,   2.580,  1.224,   40.32,  1.553, 1.095],
 [7.761,  -3.536,   2.541,  1.483,   37.5,  1.737, .984],
 [8.387,  -3.354,   2.619,  1.718,   41.62, 1.927, 1.262],
 [9.058,  -2.714,   3.363,  1.962,   48.9,  2.379, 1.779],
 [9.52,   -2.321,   3.949,  2.069,   45.2,  2.254, 1.836]
]

export function lossShot(camera,cast,frame,s){
 const rim=s.id==='disarm'
 const {targets:m,lifts}=cast.raid.loss
 const {age:t,blocking:{stand,run,arrive}}=s
 const {centre,face,rise,aim}=m
 const current=lifts[rim?0:1]
 const u=s.blocking.pull,real=t-stand
 const narrow=max(0,1.712-camera.aspect)
 const breath=key(real,-.392,-.049,.036,.387)
 // Follow the hands during the pull. Keep most of the orbit on the
 // body clock so the camera never races the far edge of the wheel.
 const lead=(u-real)*(rim?.343:.222)
 const [yaw,d,h,fov,iris,zone]=drift(t+lead,rim?cut:breakRim)
 const danger=track('lock',clamp((t-1.773)*32.181,0,74))
 const carry=track('toss',clamp((u+.531)*37.163,0,150))
 const shake=rim?0:key(t,1.928,2.312,3.398,3.998)
 const driftIn=key(u,-.561,.114,1.874,3.058)
 const height=h+.163*carry.h*driftIn+.149*danger.h*shake+.023*breath*cos(s.elapsed*3.61)
 const distance=d*(1+.197*narrow)+carry.d*.16*driftIn+.056*breath*sin(s.elapsed*1.803)
 const eye=centre.clone().addScaledVector(axis(yaw),distance).addScaledVector(up,height)
 eye.addScaledVector(axis(yaw+PI/2),.154*danger.x*shake+.129*carry.x*driftIn+.079*breath*cos(s.elapsed*1.714))
 const chest=cast.chest()
 const mark=combo(face,chest,.391)
 const focus=face.clone()
 if(!rim){
   const high=key(t,.092,.841,3.294,3.906)
   mark.lerp(combo(m.wheel,face,.531),high)
   mark.y+=.439*key(t,3.443,3.874,4.096,4.349)
   focus.lerp(m.wheel,.51*high)
   if(t<1.74){
     const threat=key(t,.122,.852,1.142,1.691)
     mark.lerp(aim[0],.15*threat)
   }
 }
 if(t>run-.451){
   const onGround=key(t,run-.451,run+.331,arrive-.531,arrive+.222)
   const grab=key(u,-.958,-.236,.413,1.141)
   const weight=key(u,.19,.814,1.491,2.879)
   const support=current.marks.handle
   mark.lerp(combo(centre,current.rest,.424).addScaledVector(up,.801),onGround)
   mark.lerp(combo(face,support,rim?.41:.526),grab)
   if(rim)mark.lerp(current.rest,.306*grab*(1-smooth(real,.08,.593)))
   if(!rim&&grab){
     const mace=current.gear.visible?current.gear:cast.raid.loss.loose
     mark.lerp(mace.localToWorld(vec(0,.824,0)),.327*grab)
     mark.y+=.128*key(u,-.878,-.357,.04,.444)
   }
   focus.lerp(support,(rim?.32:.68)*grab)
   mark.lerp(combo(face,rise,rim?.61:.392),weight)
   if(!rim)mark.y+=.161*key(real,.485,.854,1.129,1.834)-.153*key(real,.011,.302,.328,.691)
   focus.lerp(rise,weight*.46)
   const play=smooth(u,2.263,3.458)
   const aim=centre.clone().addScaledVector(axis(s.hero.yaw),1.313).addScaledVector(up,1.146)
   mark.lerp(aim,play);focus.lerp(aim,play)
 }
 return frame(eye,mark,fov+narrow*11,iris,zone,focus,
   .634*carry.roll*driftIn+.318*danger.roll*shake-.047*shake+.026*driftIn)
}
