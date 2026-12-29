// Exercise the two camera paths against the posed scene. Test the size of
// the gap to the shoulder, since the point may be visible in the viewport
// and still hidden behind Abhimanyu during the last driving thrust.
import * as T from 'three'
import assert from 'node:assert/strict'
import {rehearsal} from './rehearsal.mjs'
const {N,step,f,fight,root,camera}=await rehearsal()
const marks=root.children.filter(o=>o.name==='Vanguard • spear glint')
assert.equal(marks.length,3)
const head=N('JoHead1'),chest=N('JOBack3')
const heads=fight.unit.map(u=>u.node('JoHead1'))
const p=()=>new T.Vector3()
const {min,max,hypot}=Math
function at(o){return o.getWorldPosition(p())}
for(const [aspect,span,steady] of [[16/9,2,false],[16/9,8,true],[9/16,4,false],[21/9,4,false]]){
 f.enter(3)
 camera.aspect=aspect
 camera.updateProjectionMatrix()
 let gap=Infinity,margin=Infinity,wind=Infinity,minGap=Infinity,red=0,concealed=0,ticks=0,tall=0
 for(let i=0;i<1518;i+=span){
  step(i,span,steady)
  const h=f.status(),a=at(head).project(camera),b=at(heads[h.enemy]).project(camera)
  assert(Number.isFinite(a.x+b.y+camera.fov))
  if(i<110||h.state!=='fighting')continue
  for(const q of [a,b])margin=min(margin,1-Math.abs(q.x),1-Math.abs(q.y))
  tall+=at(N('JOLeftAnkle1')).project(camera).y-a.y
  ticks++
  const glint=marks.find(o=>o.visible)
  const x=at(chest)
  if(glint&&glint.material.uniforms.red.value){
   red++
   const offset=at(glint).project(camera)
   const aim=x.clone().project(camera)
   const angular=hypot(offset.x-aim.x,(offset.y-aim.y)/aspect)*.5
   const r=.305/(2*x.distanceTo(camera.position)*Math.tan(camera.fov*Math.PI/360)*aspect)
   gap=min(gap,angular-r)
   if(r>angular)concealed++
   if(h.until>.238)wind=min(wind,at(fight.unit[h.enemy].node('SpearTip')).distanceTo(x))
  }
  minGap=min(minGap,(b.x-a.x)*.5)
 }
 assert.equal(f.status().state,'won')
 assert(red>0&&margin>0&&wind>.69&&concealed===0&&minGap>0)
 console.log({aspect,span,steady,margin,wind,red,concealed,gap,minGap,height:-tall/(2*ticks)})
}
