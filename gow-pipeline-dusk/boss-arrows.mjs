import * as T from 'three'
import {arrow} from './effects.mjs'

const {min,max,sin,cos,PI}=Math
const v=(...p)=>new T.Vector3(...p)
const up=v(0,1,0)

// The flight starts on the skinned arrowhead. Once released a projectile keeps
// its marked destination even if the archer retreats, staggers or falls.
export function createArrows(root,archer,soil){
  const model=arrow()
  const arrows=new T.InstancedMesh(model.geometry,model.material,28)
  arrows.name='Kritavarma arrows'
  arrows.castShadow=arrows.receiveShadow=true
  arrows.visible=false
  arrows.frustumCulled=false
  arrows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(arrows)
  const transform=new T.Object3D(),trail=[]
  const bolt=archer.node('Arrow'),tip=archer.node('ArrowTip')
  let active=[],previous=null
  function reset(){
    active=[];previous=null;arrows.visible=false;arrows.count=0;trail.length=0
  }
  function loose(s,a){
    // The AnimationMixer collapses the nocked shaft just after frame 36.
    // Evaluate the original tip without the shrinking scale on that joint.
    const origin=bolt.parent.localToWorld(tip.position.clone().applyQuaternion(bolt.quaternion).add(bolt.position))
    const rain=a.id==='volley',fan=a.id==='fan'
    const count=rain?(s.phase===2?13:8):fan?5:1
    const right=v(cos(a.angle),0,-sin(a.angle)),forward=v(sin(a.angle),0,cos(a.angle))
    for(let i=0;i<count;i++){
      const goal=v(a.mark.x,0,a.mark.z)
      const spin=i*2.39996,r=.24+.88*Math.sqrt(i/count)
      if(rain&&i){
        goal.x+=r*sin(spin)
        goal.z+=r*cos(spin)
      }else if(fan&&i)goal.addScaledVector(right,.53*Math.ceil(i/2)*(i%2?1:-1))
      const ground=soil(goal.x,goal.z)
      goal.y=ground+(rain?.02:1.18+.078*sin(i*3.3))
      const delay=rain&&i?.021+(i*29%11)*.011:0
      active.push({attack:a,origin,goal,forward,right,index:i,rain,
        at:a.at+delay,flight:a.spec.flight+delay,point:v(),axis:v(),done:false})
    }
  }
  function draw(s,rig,add){
    const a=s.intent??s.finalAttack
    if(a?.released&&a!==previous){loose(s,a);previous=a}
    arrows.count=0
    trail.length=0
    active=active.filter(p=>s.time-p.at<1.48)
    for(const p of active){
      const {attack,origin,goal,index,flight,rain,point,axis,forward,right}=p
      const age=s.time-(index?p.at:attack.impact??p.at)
      const t=T.MathUtils.clamp(age+flight,0,flight)
      const shield=attack.outcome==='parry'||attack.outcome==='guard'
      if(!rain&&!attack.spec.red&&!p.done&&
         (shield||!attack.resolved&&s.action?.id==='guard'))goal.copy(rig.shield)
      if(!rain&&!p.done&&attack.outcome==='hurt'&&!index)goal.copy(rig.body)
      axis.subVectors(goal,origin).divideScalar(flight)
      point.copy(origin).addScaledVector(axis,t)
      point.y+=4.905*t*(flight-t)
      axis.y+=4.905*(flight-2*t)
      if(age>=-1e-7&&(index||attack.resolved)){
        const dt=max(0,age)
        if(!p.done){
          if(rain)add('arrowSoil',goal,forward,index?.58:1.34)
          p.done=true
        }
        if(!rain){
          // A successful deflect sends the shaft out toward the camera.
          // An unopposed miss carries on through the marked lane.
          if(shield||attack.outcome==='hurt'&&!index){
            const parry=attack.outcome==='parry'
            axis.copy(right).multiplyScalar(parry?-3.1:-1.08)
              .addScaledVector(forward,parry?-2.2:-.77).setY(parry?2.24:.66)
            point.copy(goal).addScaledVector(axis,dt)
            point.y-=4.905*dt*dt
            axis.y-=9.81*dt
          }else{
            point.addScaledVector(axis,dt)
            point.y-=4.905*dt*dt
            axis.y-=9.81*dt
          }
          if(point.y<soil(point.x,point.z))continue
        }
      }
      if(!index&&attack===a)rig.spear.copy(point)
      if(arrows.count>=arrows.instanceMatrix.count)break
      const size=1-T.MathUtils.smoothstep(age,1.06,1.46)
      transform.position.copy(point)
      transform.quaternion.setFromUnitVectors(up,axis.normalize())
      transform.scale.set(size*1.42,size*1.06,size*1.42)
      transform.updateMatrix()
      arrows.setMatrixAt(arrows.count++,transform.matrix)
      if(!p.done||!rain&&age<.11)trail.push(p)
    }
    arrows.visible=arrows.count>0
    if(arrows.visible)arrows.instanceMatrix.needsUpdate=true
    return trail
  }
  return {draw,reset,get count(){return arrows.count}}
}
