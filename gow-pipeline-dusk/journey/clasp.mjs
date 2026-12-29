import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,UP} from './hold.mjs'
import {clamp,mix,smooth} from './math.mjs'
import {axis,at} from './fragments.mjs'
import {maceHead} from './weapons.mjs'

const {max,sin,cos,exp,PI}=Math
const pulse=(x,w)=>exp(-((x/w)**2))
const gate=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const align=v=>quat().setFromUnitVectors(UP,v.normalize())
const hilt=(prop,t)=>prop.localToWorld(vec(0,t,0))
const between=(a,b,u)=>a.clone().lerp(b,u)

// The two shafts are 38 mm in diameter before their bindings. The
// cylinders are tangent at a common normal, with the fingers below the X.
// Solve in world coordinates, then move each grip back into its rig.
function crossed(q,base,t,lift,effort){
  const phi=q.theta
  const contact=axis(phi).multiplyScalar(.056*effort-.053+.051*sin(6.39*t)+.143*lift)
  contact.addScaledVector(axis(phi+PI/2),-.018+.029*sin(7.733*t))
  contact.add(base)
  contact.y+=1.387+.061*effort-.118*lift+.028*cos(8.34*t)
  const a=vec(-.731+.143*lift,.784-.115*lift,.275+.191*effort).normalize().applyAxisAngle(UP,phi)
  const b=vec(-.657-.169*lift,.846,.576-.262*effort).normalize().applyAxisAngle(UP,phi+PI)
  const normal=vec().crossVectors(a,b).normalize()
  if(normal.dot(axis(phi))<0)normal.negate()
  return (rig,enemy)=>{
    const v=enemy?b:a,yaw=rig.group.rotation.y,scale=rig.group.scale.x
    const length=enemy?.308:.307
    const center=contact.clone().addScaledVector(normal,enemy?.0225:-.021)
    const p=rig.local(center.addScaledVector(v,-length*scale))
    const local=v.clone().applyAxisAngle(UP,-yaw)
    return {p,q:align(local),length}
  }
}
function brace(k,b,enemy){
  const {t,bind,wind,heave,out,won,failure,swing,duck,through,drive,over,pain,press}=k
  const sc=enemy?.855:1
  const w=enemy?1:-1
  const losing=enemy?won:failure
  const lunge=drive+.053*bind+(enemy?.03:.07)*press
  const advance=enemy?wind:heave
  const drop=.089*bind+.062*heave+.092*losing*out+.32*duck+.042*advance+.063*through+.072*pain
  const arch=.057+.081*bind+.086*drive+.137*advance-.261*losing*out+.187*through+.346*duck-.238*pain
  const twist=w*(-.097*bind+.327*advance+.547*swing-.468*through-.146*pain)
  const leg=enemy?b.rear:b.lead,trail=enemy?b.lead:b.rear
  const feet=[b.angle(leg.c),b.angle(trail.c)]
  const x=.13*duck+.057*through+.124*pain+.019*sin(t*3.17)
  const z=.038+.048*bind+.099*lunge-.143*losing*out-.154*pain
  b.hip(x*sc,(.93-drop)*sc,z*sc)
  b.turn(b.pelvis,arch*.231,twist*.431,-.041*over)
  b.turn(b.low,arch*.354,twist*.381,.154*pain)
  b.turn(b.mid,arch*.258,twist*.357,.071*duck)
  b.turn(b.back,arch*.31,.12*twist,-.028*heave)
  const step=sin(PI*smooth(t,.183,.793))
  const driveStep=sin(PI*smooth(t,2.627,3.146))
  const rearHeel=.021+.033*bind+.083*heave+.082*through+.137*duck
  const leadZ=.218+.115*smooth(t,.173,.794)+.196*swing+.142*duck-.279*pain
  const foot=vec(-w*(.21+.141*duck),.09+.108*step+.09*driveStep,leadZ).multiplyScalar(sc)
  leg.to(foot,vec(-w*.633,0,1),1,feet[0])
  trail.to(vec(w*(.257+.141*duck),.09+rearHeel,-.313-.119*advance-.187*pain).multiplyScalar(sc),
    vec(w*.731,0,1),1,feet[1].premultiply(turn(rearHeel*5.44,w*.103,0)))
  b.face(w*(.033+.19*through-.31*pain),-.137*wind+.132*press+.268*pain,.905)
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
    const effort=bind*(tension+.16*sin(4.22*s.elapsed)+.044*sin(21.1*s.elapsed))
    const crunch=bind*pulse(t-.964,.081)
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
    const solve=crossed(q,base,s.elapsed,lift*(won?1:-1),effort)
    for(const enemy of [false,true]){
      const b=enemy?opponent:body,sc=enemy?.855:1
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
      const k={t,bind:bracing,wind:tilt,heave:lift,won:won?1:0,failure:q.failed?1:0,out:shove,
        swing:drive,duck:escaped,through:carry,drive,over:pull*heavy,pain:impact,press:strain}
      brace(k,b,enemy)
      const lock=solve(b,enemy)
      const p=vec(-.19*sc,1.089*sc,.353*sc),r=turn(.198,.061,.629)
      function to(x,y,z,rx,ry,rz,blend){
        if(blend<=0)return
        p.lerp(vec(x,y,z).multiplyScalar(sc),blend)
        r.slerp(turn(rx,ry,rz),blend)
      }
      if(enemy)to(-.137,1.69,.173,-.493,.48,.164,wind)
      else to(-.159,.975,.333,-.133,-.116,1.097,parry)
      const caught=enemy?bind:gate(t,.49,.91,2.015,2.307)
      p.lerp(lock.p,caught);r.slerp(lock.q,caught)
      to(-.179,lost?1.441:1.153,lost?.19:.601,
         lost?-.419:.841,lost?-.53:.21,lost?1.27:.926,shove)
      if(heavy>0){
        const angle=smooth(t,2.854,3.153)
        const clear=smooth(t,3.159,3.546)
        const u=gate(t,2.138,2.828,3.497,4.052)
        const aim=enemy?1.496:1.581
        const x=mix(-.361,.009,angle)+.324*clear
        const y=mix(enemy?1.731:1.118,aim-.118,angle)-.39*clear
        const pitch=enemy?mix(-.617,1.421,angle)+.673*clear:1.562+.051*angle+.296*clear
        const side=enemy?-.013:mix(-1.416,0,angle)+1.236*clear
        to(x,y,.068+(enemy?.505:.381)*angle-.318*clear,pitch,side,0,u*heavy)
      }
      if(!attacker){
        to(-.354,1.154,.134,-.584,-.356,.843,impact)
        to(-.318,.788,.51,1.318,-1.121,.819,escaped)
      }
      fx.sample({enemy,t:s.time,age:t,guard:0,key:'clasp',hit:.943,end:4.074},
        {position:p,rotation:r,body:true,lock:t>.152})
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
