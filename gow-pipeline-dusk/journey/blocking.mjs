import {clamp,mix,smooth,bearing,distance,shift,wrap} from './math.mjs'

const {min,max,sin,cos,PI}=Math
export const landingSite={x:-.64,z:2.06,yaw:Math.atan2(.64,-2.06)}
export const wheelSite={x:3.393,z:.254,yaw:1.776}
export const maceSite={x:-2.198,z:-2.184,yaw:-2.314}
export const circle={x:0,z:0}
export const wheelStance=shift({...wheelSite},wheelSite.yaw,-1.146)
export const maceStance=shift({...maceSite},maceSite.yaw,-.563)
export const readyDuel={x:-.68,z:1.13,yaw:PI-.36}

const runner=(start,end,u)=>({x:mix(start.x,end.x,u),z:mix(start.z,end.z,u)})
const turn=(a,b,t)=>a+wrap(b-a)*t
function move(h,p){
  const dx=p.x-h.x,dz=p.z-h.z
  const d=Math.hypot(dx,dz)
  h.x=p.x; h.z=p.z; h.yaw=p.yaw
  h.walk=d>.001?Math.atan2(dx,dz):null
  h.travel+=d
}
export function turnFromGround(rim,u){
  const stance=rim?wheelStance:maceStance
  const bearingOut=bearing(stance,circle)
  const finish=rim?2.961:2.887
  const yaw=turn(stance.yaw,bearingOut,smooth(u,1.06,finish))
  const charge=smooth(u,1.91,finish)
  return {...shift({...stance},bearingOut,charge*(rim?.361:.573)),yaw,charge}
}
function weapons(s,isWheel){
  const t=s.age,h=s.hero,start=s.startPose
  const stance=isWheel?wheelStance:maceStance
  const meet=isWheel?{x:-.236,z:.826,yaw:2.72}:{x:.17,z:.119,yaw:-2.71}
  const after=shift({...meet},meet.yaw,-(isWheel?.487:.368))
  const step=isWheel?1.514:1.137
  const closed=smooth(t,.045,step)
  const back=smooth(t,isWheel?2.037:2.296,isWheel?2.711:2.945)
  const run=isWheel?4.776:3.748
  const arrive=isWheel?6.357:5.356
  const stand=isWheel?7:5.97
  const rush=smooth(t,run,arrive)
  const travel=bearing(start,meet)
  const face=turn(start.yaw,travel,smooth(t,.02,step*.47))
  let yaw=turn(face,meet.yaw,smooth(t,step*.34,step))
  if(isWheel)yaw+=.583*smooth(t,2.637,3.673)
  yaw=turn(yaw,bearing(after,stance),smooth(t,run-.18,run+.388))
  yaw=turn(yaw,stance.yaw,smooth(t,arrive-.468,arrive+.023))
  const exit=stand+(isWheel?2.961:2.887)
  const forward=turnFromGround(isWheel,t-stand)
  // Lead the heave with the player's hands. Keep the six pivot steps,
  // the incoming formation and its checkpoint on the scene clock.
  const load=s.prompt?.wait?s.prompt.holdTime/s.prompt.hold:s.taken[isWheel?'lift':'take']?1:0
  const u=t-stand
  const pull=u+(isWheel?.372:.348)*load*(1-smooth(u,.203,1.032))
  const charge=forward.charge
  const p=runner(runner(runner(start,meet,closed),after,back),forward,rush)
  move(h,{...p,yaw:t>stand?forward.yaw:yaw})
  return {closed,back,rush,stand,arrive,run,meet,after,stance,charge,exit,load,pull}
}

function arrival(s){
  const h=s.hero,t=s.age
  const stride=smooth(t,.107,3.627)
  const set=runner(s.startPose,readyDuel,stride)
  const pace=smooth(t,.224,5.926)
  const enemy=shift({...readyDuel},readyDuel.yaw,mix(9.816,2.26,pace))
  enemy.yaw=readyDuel.yaw+PI
  const yaw=turn(s.startPose.yaw,bearing(set,enemy),smooth(t,.021,1.924))
  move(h,{...set,yaw})
  return {enemy,pace,travel:pace*7.556,stride}
}

function finale(s){
  const h=s.hero,t=s.age
  const first=s.startPose
  const p=s.men[0]
  const other=p??shift({...first},first.yaw,1.413)
  const yaw=bearing(first,other)
  const reach=distance(first,other)
  const launched=smooth(t,.081,.962)
  const fallen=smooth(t,.707,1.728)
  const approach=smooth(t,4.073,7.201)
  const down=smooth(t,.228,1.42)
  const standing=s.taken.rise?.good!==false
  const effort=standing?smooth(t,4.461,6.679):smooth(t,5.205,7.57)*.676
  const loss=smooth(t,7.593,8.279)
  const x=-.989*down+.594*effort-.428*loss
  const a=shift({...first},yaw,x)
  shift(a,yaw+PI/2,.126*down-.109*effort)
  const goal=x+.428*loss+1.896+.382*effort
  const slide=reach+1.168*launched+.721*fallen
  const next=mix(slide,goal,approach)
  const enemy=shift({...first},yaw,next+.443*smooth(t,8.01,9.691))
  shift(enemy,yaw+PI/2,.206*fallen-.328*approach)
  enemy.yaw=yaw+PI
  move(h,{...a,yaw:turn(first.yaw,yaw,smooth(t,0,.278))})
  return {yaw,first,reach,enemy,launched,fallen,down,effort,standing,loss,approach}
}

// Camera, animation and the next encounter share this path. Entering the
// next fight within the same render tick still preserves the final stride.
export function blocking(s){
  if(s.id==='disarm'||s.id==='splinter')s.blocking=weapons(s,s.id==='disarm')
  else if(s.id==='silence')s.blocking=arrival(s)
  else if(s.id==='fall')s.blocking=finale(s)
  return s.blocking
}
