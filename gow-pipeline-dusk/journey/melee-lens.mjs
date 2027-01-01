import {exchange} from '../akasha/combat-framing.mjs'
import {vec} from '../native-rig/anatomy.mjs'
import {sites} from '../akasha/hearths.mjs'
import {edge} from './encircle.mjs'
import {smooth,clamp,mix,wrap,decay} from './math.mjs'
const {min,max,sin,cos,hypot,abs,PI}=Math
const fires=sites.filter(([x,z])=>hypot(x,z)<13)
const ease=(old,goal,rate,dt)=>mix(old,goal,decay(dt,rate))

// An obstacle between the eye and the action. Evaluate on the ground
// plane because the shoulder camera can be raised over a close soldier.
function cutsLine(x,z,eye,target,width){
  const dx=eye.x-target.x,dz=eye.z-target.z
  const u=((x-target.x)*dx+(z-target.z)*dz)/max(.18,dx*dx+dz*dz)
  if(u<.045||u>1.34)return 0
  const d=hypot(target.x+dx*u-x,target.z+dz*u-z)
  return (1-smooth(d,width*.36,width))*smooth(u,.045,.462)*(1-smooth(u,1,1.34))
}

export function meleeLens(world,clear){
  const {camera,soil}=world
  const sight=vec(),eye=vec(),point=vec(),desired=vec()
  let turn,depth,lift,lens,shoulder,blocked,lastTarget,bank
  function reset(){turn=null}
  reset()
  function penalty(s,origin,p,trial,distance,high){
    eye.set(point.x-sin(trial)*distance,high,point.z-cos(trial)*distance)
    let overlap=0,flames=0
    for(const q of s.men){
      if(q===p||!q.hp&&s.time-q.at>.31)continue
      const a=cutsLine(q.x,q.z,eye,origin,1.032)
      const b=cutsLine(q.x,q.z,eye,p,1.123)
      overlap=max(overlap,a,b)
    }
    for(const [x,z,r] of fires)flames=max(flames,
      cutsLine(x,z,eye,point,1.43+r*.971),1-smooth(hypot(eye.x-x,eye.z-z),.98,2.17+r))
    const gap=clear.gap(eye.x,eye.y,eye.z)
    const wall=1-smooth(gap,.38,1.61)
    // Near the last stride the foreground file clears the lens. Prefer a
    // legible view of the combatants over orbiting into a flanker.
    const rim=edge(s)
    const crowd=smooth(hypot(eye.x,eye.z),rim-2.072,rim-.775)*
      (1-.86*smooth(hypot(origin.x,origin.z),rim-3.69,rim-1.29))
    return {score:overlap*1.16+flames*1.47+wall*.671+crowd*1.375,overlap:max(overlap,crowd)}
  }
  function shot(s,dt,frame,origin,plane,yaw,weight,narrow,steady){
    const h=s.hero,p=s.foe||plane
    const actual=hypot(h.x-p.x,h.z-p.z)
    // Keep the lens on the player while the next line is still running in.
    const range=min(actual,4.524)
    const count=s.men.reduce((n,q)=>n+Number(q.hp>0),Number(!!s.cart?.hp))
    const group=smooth(count,1,3)
    const tight=1-smooth(range,1.36,3.24)
    const strike=s.action
    const cast=strike?.id==='burst'
    const age=cast?s.time-strike.start:0
    const burst=cast?smooth(age,0,min(strike.hit,.267))*(1-smooth(age-strike.hit,.121,.478)):0
    // Hold the line of a committed cut, even when its first target
    // dies. Let the living enemy take over as the Sun passes him.
    const wind=cast?smooth(age,strike.run,strike.hit)*(1-smooth(age-strike.hit,.144,.413)):0
    const crane=strike?.heavy?smooth(s.time-strike.start,0,.183)*(1-smooth(s.time-strike.start-strike.hit,.122,.396)):0
    const hold=s.danger,enemy=hold&&s.men.find(q=>q.attack===hold&&q.hp)
    const facing=enemy&&enemy!==p?1-smooth(hold.at-s.time,.273,.95):0
    const portrait=1-smooth(camera.aspect,.59,1.44)
    const duel=Number(!!s.scene.final)
    const wide=max(facing,smooth(range,3.09,4.772))
    const shift=(.435+.063*tight+.028*duel)*(p.hp||p.cart?1:.648)*(1-.87*wind)
    desired.copy(origin).lerp(plane,shift*range/max(.001,actual))
    if(wind){
      desired.x+=sin(strike.yaw)*.751*wind
      desired.z+=cos(strike.yaw)*.751*wind
    }
    desired.y+=1.124+.118*weight+.053*crane+.041*duel
    if(facing){
      desired.x+=clamp((enemy.x-p.x)*.128*facing,-.543,.543)
      desired.z+=clamp((enemy.z-p.z)*.128*facing,-.543,.543)
    }
    if(turn==null)point.copy(desired)
    else{
      const gap=point.distanceTo(desired)
      const changed=p!==lastTarget
      const amount=decay(dt,changed?6.51:11.791)
      point.lerp(desired,min(amount,dt*6.52/max(.01,gap)))
    }
    lastTarget=p
    // See the whole arc from the same shoulder as it reaches the rear
    // file. The boom eases back in when the swing ends or is cancelled.
    const sweep=strike?.groupSweep?burst:0
    const move=exchange(s,actual,camera.aspect,steady)
    const motion=move.weight*(1-.74*facing)*(1-burst)
    const scale=2.797+.685*sweep+.326*group+.285*weight+.167*crane+.441*burst+.304*wide+
      .536*max(0,range-1.754)+.057*duel
    const radius=max(mix(scale,move.depth+.165*group+.31*weight,motion)+.824*narrow,
      (range+1.358)/max(.792,camera.aspect*.881))
    const near=origin.y+mix(1.638+.312*group,move.height+.065*group,motion)+.138*weight+.096*crane
    const neutral=mix(1.031-.243*group-.128*wide-.338*portrait+.065*tight,move.orbit,motion)
    // Seek a clear angle on the same shoulder. A change has to buy a
    // visible improvement. Ease the orbit rather than cutting between views.
    let best=Infinity,chosen=neutral
    for(const angle of [neutral,.317,.553,.911,1.227,1.463]){
      const check=penalty(s,origin,p,yaw+angle,radius,near)
      const cost=check.score+.55*(angle-neutral)**2+.186*abs(angle-(shoulder??neutral))
      if(cost<best){best=cost;chosen=angle}
    }
    if(turn==null){
      shoulder=chosen;turn=yaw+chosen;depth=radius
      lift=near;blocked=0;lens=43.297;bank=0
    }
    const free=steady?.29:1
    shoulder+=clamp((chosen-shoulder)*decay(dt,6.181),-dt*1.74*free,dt*1.74*free)
    const speed=(steady?2.387:3.786)*(1-.704*wind)
    turn+=clamp(wrap(yaw+shoulder-turn)*decay(dt,10.49),-dt*speed,dt*speed)
    const rush=penalty(s,origin,p,turn,depth,lift).overlap
    blocked=ease(blocked,rush,blocked<rush?12.32:4.39,dt)
    depth=ease(depth,radius+.253*blocked,depth<radius?8.427:5.72,dt)
    sight.set(sin(turn),0,cos(turn))
    eye.copy(point).addScaledVector(sight,-depth)
    const height=max(near+1.628*blocked+1.075*sweep+.331*wide+.693*burst,soil(eye.x,eye.z)+1.27-.402*motion)
    lift=ease(lift,height,lift<height?9.98:5.236,dt)
    eye.y=lift
    const aperture=mix(42.61+2.318*group,move.fov,motion)+2.043*weight+3.38*wide+12.7*narrow+1.471*blocked+2.72*burst
    lens=ease(lens,aperture,6.024,dt)
    bank=ease(bank,move.bank*motion,8.82,dt)
    return frame(eye.clone(),point.clone(),lens,2.235,1.572+.681*group+.27*range,point.clone(),steady?0:bank)
  }
  return {shot,reset}
}
