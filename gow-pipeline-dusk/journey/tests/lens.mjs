import * as T from 'three'
import assert from 'node:assert/strict'
import {cinematography} from '../camera.mjs'
import {escapeSide,tuskerAt} from '../hazards.mjs'
import {exchange,impulse} from '../../akasha/combat-framing.mjs'
import {smooth} from '../math.mjs'

// Stress the production lens on both shoulders, including lock reversals,
// a late cross-lane dodge, and a kill while an arrow warning is still up.
// No impact shake is applied in this fixture.
const {sin,cos,abs,max,PI}=Math
// At the same range, the shield moves into profile and the sword
// descends closer to the ground. Hold the lens steady on small screens.
const phase=(id,t,steady=false,aspect=16/9)=>exchange({
 time:t,action:{id,start:0,stroke:id==='guard'?null:{hit:.53}}
},1.96,aspect,steady)
const guard=phase('guard',.14),cut=phase('cut',.39),back=phase('return',.39)
assert(guard.depth<cut.depth&&guard.fov<cut.fov&&guard.orbit>cut.orbit)
assert(cut.height<back.height&&back.orbit>cut.orbit)
assert.equal(phase('cut',.39,true).weight,0)
assert.equal(phase('guard',.14,false,9/16).weight,0)
assert.equal(impulse(0,1),0)
assert.equal(impulse(.42,1),0)
assert(impulse(.036,1)>.02&&impulse(.11,1)<0)
const camera=new T.PerspectiveCamera(43,16/9,.1,150)
const world={stage:{root:new T.Group()},soil:()=>0,reset(){},camera}
const hero=new T.Group()
const cast={hero,raid:{field:{bull:{}}}}
const lens=cinematography(world,cast,{})
const head=new T.Vector3(),prior=new T.Vector3(),angle=new T.Quaternion()
let samples=0,fastest=0
for(const [x,z,hz,aspect,kind] of [
 [0,0,15,16/9,'elephant'],[3.12,.89,60,16/9,'elephant'],
 [-2.8,-3,30,.592,'elephant'],[1.82,-2,30,16/9,'rain']
]){
 for(const side of [1,-1])for(const yaw of [0,1.8,3.6,5.4]){
  for(const turn of [-1.5,-.74,.64,1.45])for(const travel of [-2.06,2.06])for(const spin of [-3,3]){
   lens.reset()
   const dt=1/hz
   camera.aspect=aspect
   const p={hp:3}
   const s={id:kind==='rain'?'rain':'chargeLane',hero:hero.position,men:[p],foe:p,weapon:'sword',scene:{kind:'fight'}}
   const a=yaw+PI+turn
   const e={kind,x,z,yaw:a,side,cos:cos(a),sin:sin(a),radius:1.26,speed:9.54,start:1,at:3.124,arrival:3.124}
   for(let i=0;i<hz*6.033;i++){
    const t=s.time=s.age=s.elapsed=i/hz
    const d=travel*side*smooth(t,2.926,3.347)
    hero.position.set(x+d*e.cos,0,z-d*e.sin)
    const face=s.cameraYaw=yaw+spin*smooth(t,3.431,5.13)
    p.x=hero.position.x+sin(face)*1.765;p.z=hero.position.z+cos(face)*1.765
    const gone=kind==='rain'?3.069:e.arrival+2.29
    s.hazards=t>=1&&t<gone?[e]:[]
    if(t>=gone&&kind==='rain'){s.clearAt=4.6;s.cleared=gone}
    cast.raid.field.bull.loc=tuskerAt(e,t)
    lens.update(s,dt,!i)
    head.copy(hero.position);head.y+=1.59;head.project(camera)
    assert(abs(head.x)<.8&&abs(head.y)<.81&&head.z<1,'lost the player during a hazard')
    if(i){
      const speed=angle.angleTo(camera.quaternion)*hz*180/PI
      fastest=max(fastest,speed)
      assert(speed<216,'camera turn '+speed)
      assert(prior.distanceTo(camera.position)*hz<49,'camera skipped a frame')
    }
    prior.copy(camera.position);angle.copy(camera.quaternion)
    samples++
   }
  }
 }
}
// After a cut moves the hero to the far edge of the warning, a neutral
// dodge should clear that edge instead of crossing the lane a second time.
const e={x:2.99,z:-1.57,sin:-.57,cos:.82164,side:1,radius:1.26}
const escape=escapeSide({hero:{x:2.87,z:-3.33},radius:5.26},e)
assert.equal(escape,-1)
console.log(samples,'camera samples passed. Fastest unshaken turn',fastest.toFixed(1),'degrees per second.')
