import * as T from 'three'

const v=(...xyz)=>new T.Vector3(...xyz)
const q=()=>new T.Quaternion()
const pos=node=>node.getWorldPosition(v())
const {sin,cos,PI,min,max,abs}=Math
const {lerp,clamp,smoothstep:smooth}=T.MathUtils
const ahead=yaw=>v(sin(yaw),0,cos(yaw))
const side=yaw=>v(cos(yaw),0,-sin(yaw))

// Apply world-space rotations to the controlling joints, never the prop.
function turn(joint,delta) {
  const parent=joint.parent.getWorldQuaternion(q())
  joint.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent)).normalize()
}
function pointAt(joint,end,target,weight=1) {
  const pivot=pos(joint)
  const aim=q().setFromUnitVectors(end.clone().sub(pivot).normalize(),target.clone().sub(pivot).normalize())
  turn(joint,q().slerp(aim,weight))
}

// Blend from the last raw sample on cancel. The result is independent of the
// number of redraws at one timestamp and never feeds a fitted wrist back in.
function transition(joints) {
  const tracks=joints.map(node=>({node,old:q(),p:v(),last:q(),lp:v()}))
  let prior, began=-1
  return (id,time,span)=>{
    if(id!==prior){
      if(prior!==undefined){
        began=time
        for(const d of tracks){d.old.copy(d.last);d.p.copy(d.lp)}
      }
      prior=id
    }
    const blend=1-smooth(time-began,0,span)
    for(const d of tracks){
      const j=d.node
      if(blend>0){j.quaternion.slerp(d.old,blend);j.position.lerp(d.p,blend)}
      d.last.copy(j.quaternion)
      d.lp.copy(j.position)
    }
  }
}

// Shift the knees and ankles through a short stride, preserving the authored
// rotations at rest. Each support foot moves back at the root's travel speed.
function gait(node,p,soil,sole) {
  const legs=['L','R'].map((suffix,i)=>({
    hip:node('Thigh'+suffix),knee:node('Shin'+suffix),foot:node('Foot'+suffix),offset:i*.5,
  }))
  let dx=0,dz=0,px=p.x,pz=p.z
  return ()=>{
    const move=Math.hypot(p.x-px,p.z-pz)
    if(move>.00001){dx=(p.x-px)/move;dz=(p.z-pz)/move}
    px=p.x;pz=p.z
    const stride=smooth(p.speed,.04,1.16)
    for(const {hip,knee,foot,offset} of legs){
      const t=(p.travel/.84+offset)%1
      const swing=smooth(t,.5,1), along=.84*(.25-t+swing)*stride
      const rise=t<.5?0:sin(PI*(t-.5)*2)*.115*stride
      const ankle=pos(foot), a=pos(hip), b=pos(knee)
      const goal=ankle.clone().add(v(dx*along,0,dz*along))
      // Dropping the hips for a low feint bends the knees. The boot stays
      // planted on the terrain instead of inheriting the pelvis' translation.
      goal.y=soil(goal.x,goal.z)+sole+rise
      if(goal.distanceToSquared(ankle)<1e-8)continue
      const orientation=foot.getWorldQuaternion(q())
      const x=a.distanceTo(b),y=b.distanceTo(ankle)
      const line=goal.clone().sub(a),d=clamp(line.length(),abs(x-y)+.001,x+y-.001)
      line.normalize()
      const pole=b.clone().sub(a).projectOnPlane(line).normalize()
      const u=(x*x-y*y+d*d)/(2*d)
      const bend=a.clone().addScaledVector(line,u).addScaledVector(pole,Math.sqrt(max(0,x*x-u*u)))
      pointAt(hip,b,bend)
      pointAt(knee,pos(foot),goal)
      foot.quaternion.copy(knee.getWorldQuaternion(q()).invert().multiply(orientation))
    }
  }
}

function enemyFrame(s) {
  const t=s.time, a=s.intent??s.finalAttack, b=s.response
  if(s.state==='won')return ['Fall',t-s.ended]
  if(a){
    if(a.id==='elephant')return ['Block',min(.34,(t-a.start)*.57)+max(0,t-a.at)*.45]
    if(a.spec.flight){
      const release=a.at-a.spec.flight
      const draw=clamp((t-a.start)/(release-a.start),0,1)
      const follow=clamp((t-release)/(.76+a.spec.flight),0,1)
      return ['Attack',.60*smooth(draw,0,1)+.75*follow]
    }
    if(a.outcome==='parry')return ['Hit',min(.90,max(0,t-a.at)*.87)]
    if(a.resolved)return ['Attack',.60+min(.75,(t-a.at)*.75/a.spec.recovery)]
    const u=clamp((t-a.start)/a.wind,0,1)
    // Feint holds the loaded hip, then releases across the final fifth.
    if(a.id==='feint')return ['Attack',.309*smooth(u,0,.31)+.291*smooth(u,.73,1)]
    if(a.spec.red)return ['Attack',.32*smooth(u,0,.56)+.28*smooth(u,.62,1)]
    return ['Attack',.60*u]
  }
  if(b) {
    const age=t-b.start
    if(b.kind==='stagger')return ['Hit',min(.20,age*1.45)+.70*smooth(t,b.until-.41,b.until)]
    return b.kind==='block'?['Block',.23+age*1.8]:['Hit',age*2.48]
  }
  return ['Guard',s.elapsed%2]
}

// A spear is a rigid lever. Around the attack key, align the wrist and remove
// the remaining distance error at the feet, without scaling the shaft.
function directSpear(s,foe,shieldPoint,ground) {
  const a=s.intent??s.finalAttack
  if(!a||a.id==='elephant'||a.spec.flight)return
  const t=s.time-a.at
  if(t<-.9||t>.6)return
  const hand=foe.node('HandR'), tip=foe.node('SpearTip')
  const strength=smooth(t,-min(.46,a.wind*.78),-.09)*(1-smooth(t,.04,.47))
  if(a.id==='sweep') {
    const yaw=lerp(-1.45,1.25,smooth(t,-.26,.245))
    const axis=ahead(foe.group.rotation.y+yaw)
    const p=pos(hand).addScaledVector(axis,1.6)
    p.y=.63
    pointAt(hand,pos(tip),p,strength)
  } else if(a.id==='slam') {
    const pivot=pos(hand)
    const angle=lerp(1.14,-.97,smooth(t,-.28,.01))
    const target=pivot.clone().addScaledVector(ahead(foe.group.rotation.y),cos(angle)*1.6)
    target.y+=sin(angle)*1.6
    const w=smooth(t,-.87,-.42)*(1-smooth(t,.20,.68))
    pointAt(hand,pos(tip),target,w)
    const edge=pos(tip)
    const y=ground(edge.x,edge.z)+.025
    if(edge.y<y+.18){
      const dy=y-pivot.y
      const reach=edge.distanceTo(pivot)
      const flat=edge.sub(pivot).setY(0).setLength(Math.sqrt(max(0,reach**2-dy**2)))
      pointAt(hand,pos(tip),pivot.clone().add(flat).setY(y),smooth(t,-.106,0)*(1-smooth(t,.24,.56)))
    }
  } else {
    // Cock the throwing arm before the glint. At close quarters the baked
    // spear was already through the shield while the player could still parry.
    const chamber=smooth(t,-min(.56,a.wind*.91),-.26)*(1-smooth(t,-.20,-.012))
    const shaft=foe.node('LanceGrip'),scale=foe.group.scale.x
    if(chamber){
      const pull=q().setFromAxisAngle(side(foe.group.rotation.y),.49*chamber)
      turn(foe.node('UpperArmR'),pull)
      turn(hand,pull.invert())
      shaft.position.y=lerp(shaft.position.y,-.53,chamber)
    }
    const guarding=!a.spec.red && s.action?.id==='guard'
    const aim=guarding?shieldPoint:v(s.hero.x,ground(s.hero.x,s.hero.z)+1.19,s.hero.z).addScaledVector(ahead(s.hero.yaw),.15)
    const stroke=s.action?.stroke
    const gap=stroke?abs(s.time-s.action.start-stroke.hit):1
    const weight=smooth(t,-.32,-.002)*(1-smooth(t,.009,.235))*smooth(gap,.022,.165)
    if(!weight)return
    const dir=ahead(foe.group.rotation.y)
    const handPoint=pos(hand)
    // Feed the shaft through the fingers on a cramped thrust. Both the
    // pointed end and the counterweight move together along the local axis.
    const slide=clamp((handPoint.distanceTo(aim)-handPoint.distanceTo(pos(tip)))/scale,
      -.666-shaft.position.y,-shaft.position.y)
    shaft.position.y+=slide*weight*(1-chamber)
    const reach=handPoint.distanceTo(pos(tip))
    const span=aim.clone().sub(handPoint),along=span.dot(dir)
    const correction=along-Math.sqrt(max(0,reach*reach-span.lengthSq()+along*along))
    const measure=clamp(s.range-1.96*s.boss.scale-(guarding?.62:.15),-.16,.16)
    const lock=smooth(t,-.092,0)*(1-smooth(t,.009,.118))
    const shift=lerp(measure,correction,lock)
    foe.group.position.addScaledVector(dir,clamp(shift,-1.35,.32)*weight)
    if(a.outcome!=='evade')pointAt(hand,pos(tip),aim,weight)
  }
}

// Clear the curved tip during evades and the dhal's rim when falling.
// Turn the upper arm, leaving the hand and hilt rigid.
function lift(arm,point,y) {
  const pivot=pos(arm),d=point.clone().sub(pivot)
  const run=Math.sqrt(max(0,d.lengthSq()-(y-pivot.y)**2))
  const target=d.setY(0).setLength(run).add(pivot).setY(y)
  pointAt(arm,point,target)
}
function clearSand(player,soil) {
  const tip=player.tip(),ground=soil(tip.x,tip.z)
  if(tip.y-ground<.09)lift(player.upper.sword,tip,ground+.048+.042*smooth(tip.y-ground,.012,.09))
}
function settleShield(player,soil) {
  const {shield,upper}=player
  for(let i=0;i<3;i++){
    shield.updateWorldMatrix(true,false)
    const e=shield.matrixWorld.elements
    const rim=v(-e[1],-e[5],0).setLength(.277).setZ(e[9]>0?-.04:.04)
    const point=rim.applyMatrix4(shield.matrixWorld)
    const ground=soil(point.x,point.z)
    if(point.y-ground>=.012)break
    lift(upper.shield,point,ground+.014)
  }
}

// Once the shoulder and elbow land, let the talwar roll outwards under its
// own weight. Solve the blade's height on the circle about the forearm. The
// hand, its curled fingers and all the hilt hardware turn as one part.
function lowerSword(player,soil,t) {
  if(t<1.16)return
  const wrist=player.blade.parent,elbow=wrist.parent
  const pivot=pos(wrist),axis=pivot.clone().sub(pos(elbow)).normalize()
  const blade=player.tip().sub(pivot)
  const centre=pivot.clone().addScaledVector(axis,axis.dot(blade))
  const a=blade.y-centre.y+pivot.y,b=v().crossVectors(axis,blade).y
  const radius=Math.hypot(a,b),start=Math.atan2(b,a)
  const destination=centre.clone().addScaledVector(side(player.root.rotation.y),-.80)
  const ground=soil(destination.x,destination.z)+.045
  const end=start+Math.acos(clamp((ground-centre.y)/radius,-1,1))
  const roll=smooth(t,1.16,1.77)-.048*smooth(t,1.77,1.88)*(1-smooth(t,1.88,2.04))
  turn(elbow,q().setFromAxisAngle(axis,clamp(end,0,2.25)*roll))
}

export function createMotion(ctx,s) {
  const {player,foes,place,soil,align}=ctx
  const {tip,disc}=player
  const enemy=foes[s.index],bow=s.boss.archer
  const stepFoe=gait(enemy.node,s.foe,soil,(bow?.076:.074)*s.boss.scale-.009)
  const foeJoints=[]
  enemy.group.traverse(o=>{if(o.isBone||o.name==='LanceGrip')foeJoints.push(o)})
  const foeBlend=transition(foeJoints)
  const offset=v(),release=v(),base=v()
  let priorIntent=null,returnAt=-1
  let lastHit=null,broken=false

  function render(camera) {
    const a=s.action,t=s.time,age=a?t-a.start:0,b=s.intent??s.finalAttack
    const face=s.state==='ready'?s.elapsed:t
    player.play(s,camera)
    if(a?.id==='dodge')clearSand(player,soil)
    if(s.state==='lost'){
      settleShield(player,soil)
      lowerSword(player,soil,t-s.ended)
    }
    place(enemy.group,soil,s.foe.x,s.foe.z,s.foe.yaw)
    base.copy(enemy.group.position)
    if(b!==priorIntent){priorIntent=b;release.copy(offset);returnAt=t}
    enemy.group.position.addScaledVector(release,1-smooth(t-returnAt,0,.158))
    const fallen=s.state==='won'?smooth(t-s.ended,.11,1.09):0
    enemy.group.userData.fallen=fallen
    if(broken!==s.broken){broken=s.broken;enemy.gear.setBroken(broken)}
    const [foeName,foeTime]=enemyFrame(s)
    enemy.play(foeName,foeTime,()=>{
      const offset=t-(s.reaction?.start??-2)
      if(offset>=0 && offset<.43 && !fallen){
        const kick=smooth(offset,0,.085)*(1-smooth(offset,.105,.42))*s.reaction.power
        const spine=enemy.node('Spine')
        const {motion,kind}=s.reaction,blocked=kind==='block'
        const twist=motion==='return'||motion==='low'?-1:1
        const down=motion==='heavy'||motion==='chop'
        spine.rotateX(kick*(blocked?-.074:down?.20:motion==='rise'?-.31:-.21))
        spine.rotateY(twist*kick*(motion==='ram'||motion==='thrust'?.066:.16))
        if(!blocked)spine.rotateZ(twist*kick*(down?.16:.088))
      }
      if(b?.id==='slam') {
        const u=t-b.at
        enemy.node('Spine').rotateX(-.18*smooth(u,-1,-.5)+.41*smooth(u,-.26,0)-.23*smooth(u,.16,.71))
      }
      if(b?.id==='volley'&&!fallen){
        const u=t-b.at+b.spec.flight
        enemy.node('Spine').rotateX(-.56*smooth(u,-.58,-.14)*(1-smooth(u,.07,.56)))
      }
      if(s.broken&&!fallen)enemy.node('UpperArmL').rotateX(.55*(1-smooth(t-s.phaseTime,.02,1.28)))
      const key=foeName+(b?.start??s.response?.start??'')
      foeBlend(key,t,foeName==='Fall'?.113:.089)
      if(!fallen)stepFoe()
    },face)

    let trail=null,fit
    const m=a?.stroke,dt=m?age-m.hit:0
    const low=m?.motion==='low',ram=m?.motion==='ram'
    directSpear(s,enemy,disc(),soil)
    const block=m&&(a.landed?a.blocked:!bow&&!s.broken&&!m.slip&&s.guard>m.pressure&&!s.intent?.resolved&&
      (!s.index||s.intent&&s.intent.id!=='feint'||a.id==='thrust'))
    const shield=bow?enemy.node('Chest').localToWorld(v(0,.09,.205)):pos(enemy.node('ShieldBoss'))
    if(!bow){
      const hub=()=>pos(enemy.node('ShieldBoss'))
      if(block&&!ram){
        // Catch a high cut with a high guard. Only the receiving arm moves,
        // so the dhal, its central boss and the knuckles travel together.
        const read=smooth(dt,-.204,-.018)*(1-smooth(dt,.018,.29))
        const high={cut:1.48,return:1.43,thrust:1.41,rise:1.38,pursue:1.38,cleave:1.23,crush:1.13}
        const goal=shield.clone().addScaledVector(side(s.hero.yaw),clamp(
          player.root.position.clone().sub(shield).dot(side(s.hero.yaw)),-.145,.145))
        goal.y+=clamp(player.root.position.y+(high[a.id]??1.29)-shield.y,-.18,.286)
        pointAt(enemy.node('UpperArmL'),shield,goal,read)
        shield.copy(hub())
      }
      shield.addScaledVector(shield.clone().sub(pos(enemy.node('HandL'))),21/159)
    }
    if(m){
      const target=block||ram?shield:enemy.node('Chest').localToWorld(v(0,.092,.148))
      if(low)target.y-=.42
      fit=align(s,enemy,target)
      if(fit&&a.connected&&a.impact===t){
        const {contact,local,angle,travel}=fit
        lastHit={id:a.id,clip:player.pose.clip,frame:player.pose.frame,
          point:contact.toArray(),local:local.toArray(),target:target.toArray(),
          errorMm:contact.distanceTo(target)*1000,aim:angle,step:travel}
      }
    }
    const solar=a?.id==='burst'
    if(m && !ram && dt>(solar?-.32:-.18) && dt<(solar?.34:.22)){
      trail=player.trail(s.elapsed,a)
    }
    offset.copy(enemy.group.position).sub(base)
    const spear=pos(enemy.node(bow?'ArrowTip':'SpearTip'))
    return {spear,trail,contact:fit?.contact??tip(),shield:disc(),lastHit,guard:shield,body:player.body()}
  }
  return render
}
