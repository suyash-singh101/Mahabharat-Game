// One-handed sword and shield. Feet, hips, spine and both arms come
// from one performance. Only the approach is owned by the controller.
import {MathUtils} from 'three'
import {anatomy,fittedFrame,quat,vec} from './anatomy.mjs'
import {ryseHero} from './ryse-motion.mjs'
import {performanceBank} from './poses.mjs'
import {sourceFrame} from './sword-forms.mjs'
import {readySword} from './watch.mjs'

const {min,max,sqrt}=Math
const {smoothstep:ease}=MathUtils
const palm=vec(.030,.101,.007)
const edge=vec(-1,0,0)
const tip=vec(.28746042,.9298748,.00602594)
const guard=vec(0,-.05,-.026)

// [local clip, frame crossing the target line]. Contacts themselves
// come from the swept steel or the boss of the shield in world space.
const strokes={
  cut:[1969,16.94],return:[1969,27.46],thrust:[5770,7.6],
  low:[5990,28.4],ram:[6279,15.32],rise:[48,19.69],
  pursue:[5990,28.85],crush:[6265,17.48],cleave:[1178,20.15],
  riposte:[1213,20],punish:[526,20],flank:[364,46.99],
  dash:[1213,20.2],burst:[1213,20.1],finish:[6265,17.6],
  close:[1969,29.13],
}
const turnaround=23.812

// The talwar is longer than the source sword. These short arcs clear
// the outside of the raised rim and the temple during a change of move.
// Angles are rotation vectors in radians, offsets are in actor metres.
// At both ends the weight is zero. No corrections run during the hit.
function clearance(id,from,wrist,rot,weight){
  function arc(x,y,z,dx=0,dy=0,dz=0){
    const axis=vec(x,y,z)
    const roll=axis.length()*weight
    rot.premultiply(quat().setFromAxisAngle(axis.normalize(),roll))
    wrist.addScaledVector(vec(dx,dy,dz),weight)
  }
  const p=from.p
  // When changing hands across the guard, pass in front of the rim.
  if(id==='protect'&&p.x>.085){
    arc(.61,-.101,0,0,0,.312)
  }
  if((id==='cut'||id==='cleave'||id==='punish')&&p.z<.08&&
    (p.z<-.168||vec(.042,.211,-.976).applyQuaternion(from.q).y>.612)){
    arc(.21,-.31,.39,0,0,.086)
    return
  }
  switch(id){
    case 'cleave':arc(.06,-.09,-.37,-.01,-.02,-.044);break
    case 'punish':arc(.021,.452,-.31,-.235,-.026,.001);break
    case 'cut':
      if(p.x>0)arc(.565,-.141,.359)
      else arc(0,-.02,-.39,-.02,0,-.025)
      break
    case 'rise':if(p.x>.29)arc(0,0,-.18);break
    case 'ram':wrist.y+=.052*weight;break
    case 'pursue':case 'crush':
      // A cut can finish across the opposite hip, pointing straight
      // up, or over the head. Keep the hand on its side of the edge.
      if(p.x>.45){
        const along=vec(.042,.211,-.976).applyQuaternion(from.q)
        if(along.y>.87)arc(-.626,-.159,0,.049,-.022,-.085)
        else if(id==='crush')arc(.619,-.363,-.229,.063,-.023,.203)
        else if(along.y>.41)arc(.39,0,-.36,0,0,.185)
      }
      if(p.y>1.6)arc(.181,.175,-.019,-.042,.028,-.107)
      break
  }
}

export function talwar(actor,player,body){
  if(!body){
    const lookup=new Map()
    actor.model.traverse(o=>lookup.set(o.name,o))
    body=anatomy(actor.root,n=>lookup.get(n))
  }
  const {angle,at,right,left}=body
  const take=performanceBank(body,ryseHero)
  const handle=fittedFrame(tip.clone().sub(guard),edge).invert().multiply(player.blade.quaternion.clone().invert())
  const mount=player.shield.quaternion.clone().invert()

  // Brake only a descending point that would go under the soil.
  // Pivot about the fitted grip and preserve both arm and blade length.
  function clearSand(){
    const p=player.tip()
    const lift=player.soil(p.x,p.z)+.04-p.y
    if(lift<=0)return
    const d=body.local(p).sub(at(right.c)),length=d.length()
    const y=min(d.y+lift,length-.001)
    const aim=vec(d.x,0,d.z).setLength(sqrt(max(0,length*length-y*y)))
    aim.y=y
    body.orient(right.c,angle(right.c).premultiply(quat().setFromUnitVectors(d.normalize(),aim.normalize())))
  }
  function pose(arm){
    return {p:at(arm.c),q:angle(arm.c),pole:at(arm.b).sub(at(arm.a))}
  }
  const hands=[right,left].map(arm=>({arm}))
  let entering=null
  const bridge={
    start(){
      body.frame()
      for(const h of hands){h.from=pose(h.arm);h.start=null}
    },
    end(){
      for(const h of hands){
        h.to=pose(h.arm)
        h.start??=h.to.q.clone()
      }
    },
    fit(k){
      const {from,to}=hands[0]
      const mix=4*k*(1-k)
      const space=mix*ease(max(from.p.x,to.p.x),-.255,.119)
      const cross=mix*ease(-min(hands[1].from.p.x,hands[1].to.p.x),.02,.28)
      for(const {arm,from,to,start} of hands){
        const wrist=to.p.lerp(from.p,k)
        // Choose a single arc at entry. Blending directly to each
        // new key can flip the sword 180 degrees during an evade.
        const rot=from.q.clone().slerp(start,1-k)
        rot.multiply(quat().slerp(start.clone().invert().multiply(to.q),1-k))
        if(arm===right){
          clearance(entering||bridge.role,from,wrist,rot,mix)
          wrist.x-=.162*space+.157*cross
          wrist.z+=.419*space+.164*cross
          wrist.y+=.016*space+.106*cross
        }else{
          wrist.x+=.239*space+.253*cross
          wrist.y-=.089*cross
          wrist.z-=.14*space
        }
        arm.to(wrist,to.pole.lerp(from.pole,k),1,rot)
      }
      clearSand()
    },
  }
  function direct(pt,direction,leading){
    const q=fittedFrame(direction,leading).multiply(handle)
    right.to(pt.clone().sub(palm.clone().applyQuaternion(q)),vec(-1,-.91,-.28),1,q)
  }
  // Match the paired entry and exit keys of the two recorded sword
  // chains. Overlap the complete body for four frames (two in close
  // guard). Cancelled strikes blend from the current pose instead.
  function perform(a,age,blend,clock){
    const {form,from}=a,frame=sourceFrame(a,age)
    const key='form-'+a.serial
    if(form.shield){
      player.apply(form.clip,frame,key,clock,blend ? .133 : 0)
    }else{
      const width=form.clip===5766||form.clip===5767?2:4
      player.apply('0569',0,key,clock,blend&&!from ? .127 : 0,()=>{
        body.frame()
        const join=from&&frame<width
        if(join)take(from.clip,from.link+frame,1,null,true)
        take(form.clip,frame,join?ease(frame,0,width):1,null,true)
      })
      Object.assign(player.pose,{id:'sword-'+form.clip,clip:'Talwar / '+a.id,frame})
    }
    Object.assign(player.root.userData,{technique:form.shield?'shield':'talwar',performance:form.clip,frame})
  }
  let lastKey,lag
  function strike(a,age,blend,clock=age){
    if(a.form)return perform(a,age,blend,clock)
    const key='blade-'+a.id+'-'+a.serial
    const [clip,contact]=strokes[a.close?'close':a.id]
    const stopped=a.stopped!=null&&a.id!=='ram'
    // The legs already caught the lunge. On a hard stop leave the
    // landing foot planted, then fold the wrist and draw the elbow
    // back. Reversing the whole take also reversed the footwork.
    const offset=(stopped?a.stopped-a.start:age)-a.stroke.hit,wind=a.stroke.hit-a.run
    const dt=stopped?max(0,clock-a.stopped):0
    const settle=stopped?ease(dt,.081,max(.171,a.span-(a.stopped-a.start))):0
    let frame=contact+30*offset
    // The first two cuts share one take. End on the low turn if no
    // second press arrives. A queued return continues from the exact
    // frame on screen and converges before the active part of the cut.
    if(a.id==='cut')frame=min(turnaround,frame)
    if(lastKey!==key||!player.pose){
      lastKey=key
      const prev=player.pose
      lag=a.id==='return'&&prev?.id==='sword-'+clip&&prev.frame<=turnaround?prev.frame-frame:0
    }
    if(lag)frame+=lag*(1-ease(age-a.run,0,wind*.76))
    const rest=ease(offset,.159,a.stroke.end-a.stroke.hit)
    const fade=blend>0&&!lag?min(.158,wind*.65):0
    entering=a.id
    player.apply('0569',0,key,clock,fade,()=>{
      body.frame()
      take(clip,frame,(1-rest)*(1-settle),null,true)
      if(stopped&&dt>0&&settle<1){
        const side=a.id==='return'||a.id==='rise'?1:-1
        const load=(1-settle)*(a.heavy?1.12:.91)
        const kick=load*(1-(1-ease(dt,0,.071))**2)
        const slip=load*ease(dt,.021,.151)
        const angle=body.angle(right.c)
        const wrist=at(right.c)
        body.turn(body.mid,-.052*kick,side*.12*slip,0)
        wrist.x+=side*(.056*kick+.053*slip)
        wrist.y+=.042*kick-.083*slip
        wrist.z-=.138*kick
        right.to(wrist,vec(-1,-.69,-.318),1,angle)
        body.turn(right.c,-.19*kick+.217*slip,side*.295*kick,side*.17*slip)
      }
      clearSand()
    },bridge)
    entering=null
    Object.assign(player.root.userData,{technique:a.id==='ram'?'shield':'talwar',performance:clip,frame})
    Object.assign(player.pose,{id:'sword-'+clip,clip:'Talwar / '+a.id,frame})
  }
  return {strike,body,carry:readySword(body,player,direct,mount,bridge,take)}
}
