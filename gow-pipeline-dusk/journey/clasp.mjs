import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,UP,rotate} from './hold.mjs'
import {hinge} from './lift-stance.mjs'
import {hiltGrips} from './heavy.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {axis,at} from './fragments.mjs'
import {maceHead} from './weapons.mjs'

const {max,sin,cos,exp,PI}=Math
const pulse=(x,w)=>exp(-((x/w)**2))
const gate=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const align=v=>quat().setFromUnitVectors(UP,v.normalize())
const hilt=(prop,t)=>prop.localToWorld(vec(0,t,0))
const between=(a,b,u)=>a.clone().lerp(b,u)

// Aim each palm down its own forearm. First estimate the elbow with
// wrist and palm as one segment, then let the normal two-hand solve
// fit each wrist to the rigid shaft.
function lockGrip({body:b,kit},p,q,t,draw){
  const shaft=rotate(UP,q),inverse=q.clone().invert()
  const poles=[],palms=[]
  for(const [i,{arm,axis,palm}] of kit.arms.entries()){
    const a=b.at(arm.a),e=b.at(arm.b)
    const upper=a.distanceTo(e)
    const fore=UP.clone().multiplyScalar(e.distanceTo(b.at(arm.c))).add(palm)
    const line=p.clone().addScaledVector(shaft,hiltGrips[i].y).sub(a)
    const d=max(.0001,line.length())
    line.normalize()
    const x=(d*d+upper*upper-fore.lengthSq())/(2*d)
    const radius=Math.sqrt(max(0,upper*upper-x*x))
    const pole=i?vec(1,-.443-.42*draw,.024-.286*draw):vec(-1,-.91,-.17)
    pole.projectOnPlane(line).normalize()
    // Allow the elbow to swivel around the reach line as the shaft
    // tilts. This takes up the bend that would otherwise hit the wrist.
    const error=(d-x)*line.dot(shaft)-radius*pole.dot(shaft)-fore.dot(axis)
    const tangent=shaft.clone().projectOnPlane(line)
    pole.addScaledVector(tangent,clamp(error*5,-.71,.71)).normalize()
    poles.push(pole)
    const along=line.multiplyScalar(d-x).addScaledVector(pole,-radius)
    // The palm socket sits off the centre of the wrist. Preserve its
    // signed angle around the handle when matching the forearm.
    const roll=axis.dot(vec().crossVectors(fore,palm))
    const radial=along.projectOnPlane(shaft).normalize()
    const offset=Math.atan2(roll,fore.dot(palm)-fore.dot(axis)*palm.dot(axis))
    palms.push(radial.applyAxisAngle(shaft,offset).applyQuaternion(inverse))
  }
  return {weight:smooth(t,0,.174),forearmRoll:smooth(t,0,.212),palms,poles}
}

// The two shafts are 38 mm in diameter before their bindings. The
// cylinders are tangent at a common normal, with the fingers below the X.
// Solve in world coordinates, then move each grip back into its rig.
function crossed(q,base,t,lift,effort,give){
  // The head of the incoming iron is still on the move as the haft
  // strikes. First yield along the blow, then turn under its strong end.
  // One shared contact and normal keep both bindings in the same place.
  const phi=q.theta
  const wedge=gate(t,.949,1.265,1.817,2.205)
  const drift=.014*sin(t*17.1)*wedge
  const contact=axis(phi).multiplyScalar(-.022-.071*give+.049*effort+.111*lift+drift)
  contact.addScaledVector(axis(phi+PI/2),.034*give-.063*wedge+.082*lift)
  contact.add(base)
  contact.y+=1.467-.109*give-.07*wedge+.051*effort+.102*lift+drift
  const a=vec(-.778+.197*lift+.083*give,.794-.078*lift,.152+.091*effort+.054*wedge).normalize().applyAxisAngle(UP,phi)
  const b=vec(-.639-.153*lift,.893-.116*give,.444-.202*effort-.056*wedge).normalize().applyAxisAngle(UP,phi+PI)
  const normal=vec().crossVectors(a,b).normalize()
  if(normal.dot(axis(phi))<0)normal.negate()
  return (rig,enemy)=>{
    const v=enemy?b:a,yaw=rig.group.rotation.y,scale=rig.group.scale.x
    const slide=.027*wedge+.021*give-.011*lift+.012*effort
    const length=enemy?.222+slide:.267-slide
    const center=contact.clone().addScaledVector(normal,enemy?.0225:-.021)
    const p=rig.local(center.addScaledVector(v,-length*scale))
    const local=v.clone().applyAxisAngle(UP,-yaw)
    return {p,q:align(local),length}
  }
}
function brace(k,rig,enemy){
  const {body:b}=rig
  const {t,bind,wind,heave,out,won,failure,swing,duck,through,drive,over,pain,press}=k
  const sc=enemy?.855:1
  const w=enemy?1:-1
  const losing=enemy?won:failure
  const lunge=drive+.053*bind+(enemy?.03:.07)*press
  const advance=enemy?wind:heave
  const drop=.089*bind+.045*k.absorb+.062*heave+.092*losing*out+.32*duck+.042*advance+.063*through+.072*pain
  const leg=enemy?b.rear:b.lead,trail=enemy?b.lead:b.rear
  const feet=[b.angle(leg.c),b.angle(trail.c)]
  const x=.13*duck+.057*through+.124*pain+.019*sin(t*3.17)+.053*k.absorb
  const z=.033-.052*bind-.052*k.absorb+.055*lunge-.084*losing*out-.112*pain
  b.hip(x*sc,(.93-drop)*sc,z*sc)
  // Both performers inherit a side-on weapon stance. Square the chest
  // to the lock, then coil from the hips for the answering strike.
  const coil=over*(1-swing)
  hinge(rig,smooth(t,0,.214),{
    fold:.107+.071*k.absorb+.148*bind+.11*drive-.184*losing*out+.176*through+.338*duck-.19*pain,
    yaw:-.196+.355*bind-.256*wind-.443*coil+.523*swing-.123*pain,
    bank:.056*wind-.04*heave+.127*pain+.052*duck,
    look:-.072*wind+.105*press+.208*pain,gaze:w*(.033+.19*through-.31*pain),
    reach:-.102-.084*bind
  })
  const step=sin(PI*smooth(t,enemy?.123:.157,.732))
  const driveStep=sin(PI*smooth(t,2.576,3.059))
  const rearHeel=.021+.033*bind+.083*heave+.082*through+.137*duck
  const leadZ=.218+.115*smooth(t,.166,.732)+.196*drive+.142*duck-.279*pain
  const foot=vec(-w*(.21+.141*duck),.09+.108*step+.09*driveStep,leadZ).multiplyScalar(sc)
  leg.to(foot,vec(-w*.633,0,1),1,feet[0])
  trail.to(vec(w*(.257+.141*duck),.09+rearHeel,-.313-.123*wind-.187*pain).multiplyScalar(sc),
    vec(w*.731,0,1),1,feet[1].premultiply(turn(rearHeel*5.44,w*.103,0)))
}
export function crossedMaces(cast){
  const {hero,body,leverage,player,mace,world}=cast
  const rival=cast.rivals[2],f=cast.unit[2],opponent=rival.body
  const {soil}=world
  const marks={clash:vec(),a:vec(),b:vec(),head:vec(),helm:vec(),hero:vec(),son:vec(),edge:vec(),iron:vec()}
  function pose(s){
    const q=s.clinch,t=q.clock
    const p=s.foe
    const tension=q.press??0,won=!!q.won,missed=!!q.missed
    const h=s.hero
    hero.position.set(h.x,soil(h.x,h.z)-.022,h.z)
    hero.rotation.set(0,h.yaw,0)
    player.apply('0569',s.time*30%200,'clinch',s.time,.11)
    body.frame()
    f.group.visible=true;f.gear.setBroken(false);rival.select('mace',p)
    rival.foundation(p,s.time,{tag:176,frame:15+3*sin(2.104*t)})
    f.expression={time:s.time,age:t,wind:.944,clip:'Attack',dead:false}
    const bind=gate(t,.77,.943,1.97,2.228)
    const bracing=gate(t,.336,.86,2.015,2.307)
    const lift=gate(t,1.668,2.07,2.142,2.823)
    const shove=gate(t,2.033,2.224,2.498,2.927)
    const since=Math.max(0,t-.943)
    const give=smooth(since,0,.071)*(exp(-since*4.19)*1.44+.144*sin(since*29)*exp(-since*5.71))
    const effort=bind*(tension+.091*sin(6.17*t)+.034*sin(21.1*t))
    const crunch=bind*pulse(t-.971,.078)
    const wind=gate(t,.074,.643,.651,.946)
    // Both fighters can load their next swing as the shafts part. The
    // answer chooses who follows through, without snapping to a new pose.
    const reply=s.taken.reverse
    const decide=reply?smooth(s.age-reply.age,0,.162):0
    const pull=gate(t,2.143,2.738,2.783,3.152)
    const parry=gate(t,.109,.454,.527,.907)
    const swing=gate(t,2.747,3.151,3.368,3.927)
    const through=gate(t,3.14,3.396,3.484,4.071)
    const hurt=gate(t,3.158,3.317,3.525,4.063)
    const duck=q.escape?gate(t,2.697,3.045,3.313,3.868):0
    const base=between(hero.position,rival.body.group.position,.5)
    const solve=crossed(q,base,t,lift*(won?1:-1),effort,give)
    for(const enemy of [false,true]){
      const rig=enemy?rival:cast,b=rig.body,sc=enemy?.855:1
      const fx=enemy?rival.heft:leverage.mace
      const attacker=enemy?!q.reversal:!!q.reversal
      const injured=enemy?!!q.reversal:missed
      const heavy=mix((enemy?!won:won)?1:0,attacker?1:0,decide)
      const impact=injured?hurt:0
      const escaped=enemy?0:duck
      const drive=attacker?swing:0
      const carry=attacker?through:0
      const tilt=enemy?wind:0
      const crush=crunch*(enemy?.339:1)
      const strain=bind*(.27+.419*effort)+crush
      const lost=enemy?won:q.failed
      const k={t,absorb:give*(enemy?.31:1),bind:bracing,wind:tilt,heave:lift,won:won?1:0,failure:q.failed?1:0,out:shove,
        swing:drive,duck:escaped,through:carry,drive:attacker?gate(t,2.624,3.062,3.423,3.927):0,over:pull*heavy,pain:impact,press:strain}
      brace(k,rig,enemy)
      const lock=solve(b,enemy)
      const p=vec(-.096*sc,1.156*sc,.534*sc),r=turn(.198,.061,.629)
      function to(x,y,z,rx,ry,rz,blend){
        if(blend<=0)return
        p.lerp(vec(x,y,z).multiplyScalar(sc),blend)
        r.slerp(turn(rx,ry,rz),blend)
      }
      if(enemy)to(-.164,1.702,.565,-.722,.116,.47,gate(t,.084,.623,.933,1.02))
      else to(-.117,1.059,.503,-.133,-.116,1.097,parry)
      // No ease-out in air. The block stops the swing, the shoulders
      // settle behind it, then the shafts slide as leverage changes.
      const caught=enemy?clamp((t-.643)/.3)**2.12*(1-smooth(t,1.97,2.228)):
        gate(t,.483,.903,2.015,2.307)
      p.lerp(lock.p,caught);r.slerp(lock.q,caught)
      to(-.086,lost?1.414:1.199,lost?.458:.642,
         lost?-.261:.395,lost?-.243:.113,lost?1.072:.85,shove)
      if(heavy>0){
        const age=Math.max(0,t-3.159)
        const recoil=q.escape?0:.086*sin(clamp(age/.173)*PI)*exp(-4.7*age)
        const angle=clamp((t-2.758)/.401)**1.81-recoil
        const clear=q.escape?1-(1-clamp(age/.367))**2:smooth(age,.027,.394)
        const u=gate(t,2.138,2.828,3.497,4.052)
        const aim=enemy?1.56:1.733
        const x=mix(-.105,.005,angle)+.061*clear
        const y=mix(enemy?1.731:1.257,aim-.118,angle)-.39*clear
        const pitch=enemy?mix(-.617,1.421,angle)+.42*clear:.94+.673*angle+.1*clear
        const side=enemy?-.013:mix(-1.416,0,angle)+.465*clear
        to(x,y,.57+(enemy?.123:.139)*angle+(enemy?.031:-.087)*clear,pitch,side,0,u*heavy)
      }
      if(!attacker){
        to(-.258,1.154,.363,-.3,-.256,.843,impact)
        to(-.318,.788,.51,1.318,-1.121,.819,escaped)
      }
      const draw=enemy?0:heavy*gate(t,2.173,2.563,2.654,2.88)
      const grip=lockGrip(rig,p,r,t,draw)
      fx.sample({enemy,t:s.time,age:t,guard:0,key:'clasp',hit:.943,end:4.074},
        {position:p,rotation:r,body:true,lock:t>.152,grip})
      const prop=enemy?rival.mace:mace
      const mark=enemy?marks.b:marks.a
      mark.copy(hilt(prop,lock.length))
    }
    f.gear.update(s.time)
    marks.clash.copy(marks.a).lerp(marks.b,.5)
    marks.edge.copy(hilt(mace,maceHead));marks.iron.copy(hilt(rival.mace,maceHead))
    marks.head.copy(at(body.head));marks.helm.copy(at(opponent.head))
    marks.hero.copy(at(body.back));marks.son.copy(at(opponent.back))
    cast.target=marks.helm
    cast.guards[p.i].trace()
    cast.guards[p.i].points[8].copy(marks.iron)
    marks.weight=effort;marks.flare=crunch;marks.hurt=hurt
    marks.gap=marks.a.distanceTo(marks.b)
  }
  function faces(s){
    const q=s.clinch,t=q.clock,r=cast.performers.rivals[2],h=cast.performers.hero
    for(const [actor,enemy] of [[h,false],[r,true]]){
      const force=marks.weight
      const swing=enemy?!q.reversal:q.reversal
      const hit=(!swing&&!q.escape)?marks.hurt:0
      const blow=pulse(t-3.151,.149)*swing
      const pressure=.382+.329*force+.216*sin(7.553*s.elapsed)+.127*marks.flare
      const w=gate(t,0,.214,3.718,4.068)
      actor.set('Blink',max(pulse(t-.954,.084),pulse(t-(enemy?1.782:2.251),.066),hit),w)
      actor.set('BrowFurrow',.416+.544*pressure+.236*blow,w)
      actor.set('Cry',.138+.192*force+.379*hit+.504*blow+.104*sin(6.49*s.elapsed),w)
      actor.set('BattleGrit',.237+.73*pressure+.421*blow,w)
      actor.set('Flinch',.196*marks.flare+.634*hit,w)
      actor.set('Breath',.28+.23*pressure,w)
      actor.watch(enemy?h.eye():r.eye(),w)
    }
  }
  return {marks,pose,faces}
}
