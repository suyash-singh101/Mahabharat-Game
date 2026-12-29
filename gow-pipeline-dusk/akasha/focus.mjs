// The clip supplies the pose. Layer the small visual change in gaze after
// sampling and contacts, never write it into the stored animation tracks.
import * as T from 'three'
const {clamp,smoothstep}=T.MathUtils
const V=()=>new T.Vector3(),Q=()=>new T.Quaternion()
export function attention(head,eyes,morph){
 const parent=eyes[0].o.parent,ray=V(),turn=Q(),local=Q(),world=Q(),base=Q(),last=Q()
 const angles=new T.Euler(0,0,0,'YXZ'),focus=V()
 let stamp=-1,applied=false
 return function gaze(t,{aim,impact=0,effort=0,heavy=false,pain=0,victory=0},look){
  if(applied&&head.quaternion.equals(last))head.quaternion.copy(base)
  applied=false
  if(!aim){stamp=-1;return}
  base.copy(head.quaternion)
  const target=V().copy(aim)
  if(t<stamp||stamp===-1||t-stamp>.16)focus.copy(target)
  else focus.lerp(target,1-Math.exp(-14*(t-stamp)))
  stamp=t
  parent.updateWorldMatrix(true,false)
  const pupil=eyes[0].o.position.clone().lerp(eyes[1].o.position,.5)
  ray.copy(focus).applyMatrix4(new T.Matrix4().copy(parent.matrixWorld).invert()).sub(pupil).normalize()
  const tracked=smoothstep(ray.z,-.36,.42)
  const yaw=clamp(Math.atan2(ray.x,ray.z),-.54,.54)*tracked
  const pitch=clamp(-Math.asin(clamp(ray.y,-1,1)),-.44,.38)*tracked
  // On the reverse close-up, check the leading hand, draw breath, then
  // meet his gaze. The eyes settle ahead of the slower turn of the skull.
  // Outside the passage the performance is driven by the live opponent.
  const watching=Number.isFinite(look)&&look>-.67&&look<4.93
  const pulse=(a,b,c,d)=>watching?smoothstep(look,a,b)-smoothstep(look,c,d):0
  const scan=pulse(-.44,-.36,1.16,1.223)
  const follow=pulse(-.311,.44,1.256,1.834)
  const brace=pulse(1.15,1.97,3.81,4.76)
  const inhale=pulse(-.39,.85,1.04,1.88)
  const hx=pitch*.58+.073*follow-.028*brace,hy=yaw*.57-.058*follow
  // The native bind pose and the portrait socket have different axes.
  local.copy(head.getWorldQuaternion(world)).invert().multiply(parent.getWorldQuaternion(Q()))
  turn.setFromEuler(angles.set(hx,hy,0,'YXZ'))
  head.quaternion.multiply(local).multiply(turn).multiply(local.invert())
  last.copy(head.quaternion)
  applied=true
  head.updateWorldMatrix(true,true)
  for(const e of eyes){
   const skew=Math.sign(e.o.position.x)*clamp(.029/Math.max(.31,focus.distanceTo(e.o.getWorldPosition(V()))),.003,.054)
   turn.setFromEuler(angles.set((pitch+.164*scan-hx)*.86+.004*Math.sin(t*13.),yaw-.137*scan-hy-skew+.005*Math.sin(9.2*t),0,'YXZ'))
   e.o.quaternion.copy(turn).multiply(e.base)
  }
  // Narrow the lids and tense the jaw just through the contact. Let the
  // lip and cheek shapes release on their own time after the hit.
  const tense=Math.min(1,.75*effort+.56*impact)
  const release=.5-.5*Math.cos(4.12*t)
  if(watching){
   const lid=pulse(.951,1.028,1.045,1.174)
   morph('Blink',.966*lid)
  }
  morph('Vigil',(.45-.361*brace+.21*inhale)*(1.-tense)*(1.-victory))
  morph('Guard',.12+.1*tense-.07*victory-.076*brace)
  morph('Brace',.04+.26*effort+.158*impact+.237*brace)
  morph('Squint',.095+.152*brace+.183*impact+.068*effort+.08*pain)
  morph('BrowFurrow',.46+.174*brace-.099*inhale+.18*effort+.09*impact-.31*victory)
  morph('Cry',effort*(heavy?.447:.108)+.113*impact)
  morph('Breath',.053+.37*inhale+.14*release+.04*effort+.213*release*victory)
  morph('Flinch',.074*impact+.496*pain)
  morph('Release',victory*(.15+.076*release))
  morph('Settle',victory*.19)
 }
}
