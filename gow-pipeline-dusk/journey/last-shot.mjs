import {vec} from '../native-rig/anatomy.mjs'
import {axis} from './fragments.mjs'
import {track} from './tracking.mjs'
import {drift} from './loss-shot.mjs'
import {smooth,clamp,mix} from './math.mjs'
import {readyDuel} from './blocking.mjs'

const {sin,cos,abs,PI,max,min}=Math
const pair=(a,b,t)=>a.clone().lerp(b,t)
const high=(p,h)=>p.clone().add(vec(0,h,0))
const local=(yaw)=>(o,x,h,z)=>high(o,h).addScaledVector(axis(yaw),z).addScaledVector(axis(yaw+PI/2),x)
const window=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))

function approach(camera,frame,blend,s,m){
 const tight=max(0,1.728-camera.aspect)
 const {head,eye,son,hero,mine,his,iron,gold}=m
 const t=s.age
 const at=local(readyDuel.yaw)
 const swing=track('chase',clamp(t*30,0,179))
 const start=frame(at(hero,-1.812,2.069,-3.394),pair(mine,eye,.267),48+tight*8,3.141,2.118)
 const road=frame(at(son,1.736,.287,-2.517),pair(iron,his,.186),34.778+8*tight,1.754,1.08,iron,-.061)
 const ground=frame(at(son,1.922+.14*swing.x,.225+.082*swing.h,-.132-.147*swing.d),
    pair(iron,his,.205),35.187+tight*8,1.353,.713,iron,.419*swing.roll)
 const lift=frame(at(son,1.455,.691,-1.926),pair(his,iron,.427),38.84+8*tight,1.87,1.336,his,-.064)
 const dare=frame(at(eye,.451-.939*smooth(t,3.916,4.928)+.137*swing.x,.061+.129*swing.h,-1.488-.093*swing.d-.217*tight),
    high(eye,-.054),30.15+tight*10,1.371,.656,eye,.416*swing.roll)
 const look=frame(at(hero,-1.033,1.713,-1.134),pair(eye,head,.187),42+tight*8,1.922,1.446,eye,.032)
 const combat=frame(at(hero,-2.013,2.126,-3.317),pair(mine,his,.493),46.1+tight*9,2.488,1.863)
 let shot=blend(start,road,smooth(t,.296,1.437))
 shot=blend(shot,ground,smooth(t,1.349,2.392))
 shot=blend(shot,lift,smooth(t,2.426,3.533))
 shot=blend(shot,dare,smooth(t,3.41,4.297))
 const pass=smooth(t,4.739,5.674)
 shot=blend(shot,look,pass)
 const shoulder=sin(PI*pass)
 shot.eye.addScaledVector(axis(readyDuel.yaw+PI/2),-.662*shoulder)
 shot.eye.y+=shoulder*.215
 shot.target.addScaledVector(axis(readyDuel.yaw+PI/2),-.344*shoulder)
 return blend(shot,combat,smooth(t,5.576,6.361))
}

const trackside=[
 // Seconds, offsets along the field's three axes, vertical angle of view,
 // iris and depth of the sharp region. The subject moves under this rail.
 [0,     -2.216, 1.539, -.046, 44.3, 1.868, 1.329],
 [.174,  -2.154, 1.535,  .504, 41.7, 1.876, 1.189],
 [.452,  -2.824, 1.449,  .803, 43.8, 2.138, 1.586],
 [1.11,  -4.467, 1.107, 1.174, 49.2, 3.187, 2.467],
 [1.622, -4.613,  .811,  .743, 46.7, 2.712, 2.264],
 [2.301, -3.773, 1.419, -.382, 42.7, 2.317, 1.826],
 [2.925, -1.731, 1.852,-1.471, 37.9, 1.929, 1.143],
 [3.421,  .028,  1.243,-2.331, 33.4, 1.447,  .783],
 [4.119,  .598,   .935,-.797, 26.6, 1.146,  .436],
 [4.492,  .636,   .901,-.731, 26.7, 1.148,  .449],
 [4.927, 1.022,   .728,-.863,  32.8, 1.414,  .512],
 [5.527, 1.685,   .874,-.697,  43.2, 1.992, 1.283],
 [5.956, 2.437,   .925,-.366,  48.2, 2.317, 1.425],
 [6.274, 2.814,   .785, .175,  50.3, 2.406, 1.663],
 [6.573, 2.668,   .698, .748,  50.6, 2.311, 1.794],
 [7.112, 2.494,   .635,1.318,  51.4, 2.372, 1.584],
 [7.372, 2.039,   .814,1.562,  46.5, 2.081, 1.273],
 [7.582, 1.167,  1.047,1.272,  35.2, 1.249,  .677],
 [7.892, 1.661,   .608, .491,  46.6, 1.711, 1.121],
 [8.223, 1.638,   .329,-.262,  44.4, 1.634,  .918],
 [9.329,  .578,   .542,-1.064, 32.3, 1.237,  .621],
 [10.46,-.562,   .811,-1.014, 28.3, 1.243,  .501],
 [12.83,-.541,   .988, -.729, 26.6, 1.196,  .443],
 [14.49,-.664,  1.573, -.491, 31.4, 1.514,  .733],
 [16.74,-1.452, 5.316, -.062, 42.3, 4.691, 3.732],
 [18.97,-2.183,15.456,  .677, 54.8,12.875,12.97],
 [20.71,-2.619,28.173, 1.846, 57.1,23.682,22.14]
]
export function lastShot(camera,cast,frame,blend,s){
 const {marks:m}=cast.raid.last
 if(s.id==='silence')return approach(camera,frame,blend,s,m)
 const {head,eye,mine,his,hero,son,wound,iron,hand}=m
 const at=local(s.blocking.yaw)
 const t=s.age
 const tight=max(0,1.763-camera.aspect)
 const {yaw}=s.blocking
 const [x,h,z,fov,iris,zone]=drift(t,trackside)
 const slam=track('miss',clamp(t*36,0,45))
 const finish=track('fail',clamp((t-7.147)*37,0,112))
 const hit=window(t,0,.156,.833,1.516)
 const strike=window(t,7.284,7.598,8.431,9.25)
 // The low shot follows his turn on the ground, then stays on him as
 // the other fighter stands. Let the audience see the difference in time.
 const both=pair(pair(mine,head,.411),pair(his,eye,.372),.484)
 const wide=window(t,.261,.749,1.858,2.834)
 const rising=window(t,4.677,5.611,6.353,6.739)
 const overhead=window(t,5.817,6.484,7.203,7.551)
 const through=smooth(t,7.524,7.677)*(1-smooth(t,8.017,8.815))
 const far=smooth(t,13.557,18.921)
 const start=pair(pair(head,mine,.352),pair(his,eye,.352),window(t,0,.185,.279,.841)*.367)
 const aim=start.lerp(both,wide)
 aim.lerp(high(pair(mine,head,.986),.043),window(t,2.347,3.67,5.038,5.763))
 aim.lerp(pair(head,eye,.589),rising)
 aim.lerp(high(pair(head,eye,.403),.18*smooth(t,6.28,6.86)),overhead)
 aim.lerp(pair(head,mine,.195),through)
 aim.lerp(pair(head,mine,.114),smooth(t,8.318,9.264))
 aim.lerp(pair(hero,son,.155),far)
 const anchor=pair(hero,head,window(t,2.129,3.416,4.977,6.327))
 anchor.lerp(head,window(t,8.111,9.283,12.457,15.31))
 anchor.y=hero.y
 const focal=pair(head,pair(mine,his,.487),wide)
 focal.lerp(eye,window(t,5.081,5.612,5.904,6.421))
 focal.lerp(aim,far)
 const vertical=h+.147*hit*slam.h+.213*strike*finish.h
 const pan=.171*hit*slam.x+.097*strike*finish.x
 const range=1+.237*tight
 const point=at(anchor,(x+pan)*range,vertical,(z+.146*hit*slam.d+.175*strike*finish.d)*range)
 const incl=.035*wide+.573*hit*slam.roll+.49*strike*finish.roll-.092*through+.077*rising
 return frame(point,aim,fov+tight*10,iris,zone,focal,incl)
}
