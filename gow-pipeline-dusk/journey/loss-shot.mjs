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
 [0,         .36,    3.75,     1.851,   44,     2.13, 1.767],
 [.92,      .839,    3.09,     1.627,   40,     1.97, 1.542],
 [1.53,    1.397,    2.446,    1.617,   32,     1.86, 1.227],
 [1.932,   1.977,    1.681,    1.807,   38.76,  1.32, .669],
 [2.177,   2.107,    1.878,    1.651,   37.47,  1.45, .732],
 [2.641,   2.626,    1.356,    1.623,   29.92,  1.27, .53],
 [3.379,   3.758,   11.591,    2.071,   27.73,  2.09, 1.541],
 [3.65,    3.787,   11.111,    1.942,   30.21,  2.18, 1.513],
 [4.104,   4.394,    1.713,    1.683,   35.62,  1.16, .589],
 [4.246,   4.584,    1.734,    1.417,   37.61,  1.26, .617],
 [4.696,   5.143,    2.563,    1.465,   45.37,  1.63, .966],
 [5.541,   5.916,    3.388,    1.156,   49.7,   2.52, 1.873],
 [6.369,   6.941,    2.243,     .954,   43.73,  1.77, .863],
 [6.912,   7.829,    2.156,     .887,   33.9,   1.43, .697],
 [7.076,   7.723,    2.343,    1.004,   36.9,   1.46, .754],
 [7.552,   7.083,    2.588,    1.259,   45.8,   1.54, .829],
 [7.872,   6.638,    2.472,    1.209,   43.8,   1.65, .894],
 [8.329,   6.571,    2.793,    1.042,   48.2,   2.45, 1.289],
 [8.899,   6.106,    2.463,    1.462,   42.3,   1.86, 1.019],
 [9.174,   6.301,    3.015,    1.624,   46.29,  1.96, 1.133],
 [9.972,   7.376,    3.489,    1.973,   48.12,  2.36, 1.756],
 [10.549,  7.516,    3.916,    2.079,   44.61,  2.28, 1.841]
]
const breakRim=[
 [0,        .573,   3.965,  2.072,   46.32, 2.282, 1.842],
 [.83,      .229,   3.422,  2.838,   49,    2.651, 2.011],
 [1.206,   -.328,   2.933,  1.666,   47.6,  1.924, 1.741],
 [1.953,  -.842,   2.291,  1.421,   42.3,  1.543, .927],
 [2.396,  -1.264,    2.204,  1.257,   42.2,  1.192, .752],
 [2.796,  -1.926,   2.429,   .938,   44.1,  1.984, 1.292],
 [3.307,  -2.429,   3.021,   .768,   48.2,  2.661, 1.692],
 [3.643,  -2.719,   3.387,  1.122,   51.3,  2.142, 1.671],
 [4.03,   -2.998,   2.973,  1.417,   46.9,  1.76,  1.318],
 [4.851,  -2.959,   2.862,  1.081,   49.2,  2.218, 1.614],
 [5.473,  -2.873,   2.141,   .981,   41.8,  1.392, .74],
 [5.961,  -2.516,   2.128,   .772,   34.83,  1.219, .657],
 [6.292,  -2.463,   2.242,   .753,   38.32,  1.382, .762],
 [7.055,  -2.993,   2.314,  1.224,   39.2,  1.553, 1.095],
 [7.761,  -3.536,   2.541,  1.483,   37.5,  1.737, .984],
 [8.387,  -3.354,   2.619,  1.718,   41.62, 1.927, 1.262],
 [9.058,  -2.714,   3.363,  1.962,   48.9,  2.379, 1.779],
 [9.52,   -2.321,   3.949,  2.069,   45.2,  2.254, 1.836]
]

export function lossShot(camera,cast,frame,s){
 const rim=s.id==='disarm'
 const {targets:m,lifts}=cast.raid.loss
 const {age:t,blocking:{stand,run,arrive}}=s
 const {centre,edge,dhal,face,hand,rise,aim}=m
 const current=lifts[rim?0:1]
 const u=s.blocking.pull,real=t-stand
 const narrow=max(0,1.712-camera.aspect)
 const breath=key(real,-.392,-.049,.036,.387)
 // Follow the hands during the pull. Keep most of the orbit on the
 // body clock so the camera never races the far edge of the wheel.
 const lead=(u-real)*(rim?.343:.222)
 const [yaw,d,h,fov,iris,zone]=drift(t+lead,rim?cut:breakRim)
 const danger=track(rim?'miss':'lock',clamp((t-(rim?1.791:1.773))*32.181,0,rim?43:74))
 const carry=track('toss',clamp((u+.531)*37.163,0,150))
 const shake=rim?key(t,1.788,1.971,2.128,2.707)+key(t,3.92,4.188,4.333,4.909):key(t,1.928,2.312,3.398,3.998)
 const driftIn=key(u,-.561,.114,1.874,3.058)
 const height=h+.163*carry.h*driftIn+.149*danger.h*shake+.023*breath*cos(s.elapsed*3.61)
 const distance=d*(1+.197*narrow)+carry.d*.16*driftIn+.056*breath*sin(s.elapsed*1.803)
 const eye=centre.clone().addScaledVector(axis(yaw),distance).addScaledVector(up,height)
 eye.addScaledVector(axis(yaw+PI/2),.154*danger.x*shake+.129*carry.x*driftIn+.079*breath*cos(s.elapsed*1.714))
 const chest=cast.chest()
 const mark=combo(face,chest,.391)
 const focus=face.clone()
 if(rim){
   const watch=key(t,.089,.743,1.348,1.814)
   if(m.hunter[0])mark.lerp(m.hunter[0].head,.104*watch)
   const sword=key(t,1.256,1.849,2.041,2.659)
   mark.lerp(combo(edge,face,.518),sword)
   focus.lerp(edge,sword*.731)
   const shoulder=key(t,2.789,3.39,3.701,4.007)
   const shot=m.hunter[1]
   if(shot&&shoulder){
     mark.lerp(combo(shot.muzzle,face,.465),shoulder)
     focus.lerp(shot.muzzle,shoulder*.89)
   }
   const shield=key(t,3.677,4.112,4.263,4.871)
   mark.lerp(combo(dhal,face,.46),shield)
   mark.y+=.163*key(t,4.172,4.261,4.673,5.017)
   focus.lerp(dhal,shield*.769)
 }else{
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
   mark.lerp(combo(face,support,.526),grab)
   if(!rim&&grab)mark.lerp(current.gear.localToWorld(vec(0,.824,0)),.327*grab)
   if(!rim)mark.y+=.121*key(u,-.6,-.158,.167,.83)
   focus.lerp(support,.68*grab)
   mark.lerp(combo(face,rise,rim?.61:.392),weight)
   focus.lerp(rise,weight*.46)
   const play=smooth(u,2.263,3.458)
   const aim=centre.clone().addScaledVector(axis(s.hero.yaw),1.313).addScaledVector(up,1.146)
   mark.lerp(aim,play);focus.lerp(aim,play)
 }
 return frame(eye,mark,fov+narrow*11,iris,zone,focus,
   .634*carry.roll*driftIn+.318*danger.roll*shake-.047*shake+.026*driftIn)
}
