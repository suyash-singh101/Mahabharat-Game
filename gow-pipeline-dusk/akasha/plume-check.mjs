import assert from 'node:assert/strict'
import * as T from 'three'
import {wheelwind} from './wheelwind.mjs'
import {winnow} from './winnow.mjs'
const {sin,cos,abs,hypot,round}=Math
const R=32,speed=12.6
function track(hz){
  const path=new T.Group(),wheels=[new T.Group(),new T.Group()]
  wheels.forEach((w,i)=>{path.add(w);w.position.set(.907*(2*i-1),.746,0)})
  const vehicle={cart:path,horses:[],vehicle:{wheels}}
  const terrain={height:(x,z)=>.02*cos(x*z*.01),release:()=>({d:0,damp:.28,loose:.726})}
  const advance=wheelwind(terrain)
  function frame(t,mounted=true){
    const phase=t*speed/R
    path.position.set(R*sin(phase),0,R*cos(phase))
    path.rotation.y=-Math.PI*.5+phase
    advance({time:t,elapsed:t,mounted},vehicle,[])
  }
  for(let i=0;i<=5*hz;i++)frame(i/hz)
  const cloud=winnow(),track=advance.teams[0]
  const n=track.pulses.length
  for(const {x,z} of track.pulses)assert(abs(abs(hypot(x,z)-R)-.907)<.004)
  cloud.draw(track,advance)
  const {peak,parcels,dropped,mass,occupied}=track.stats
  const shape=cloud.density.image.data.slice()
  assert(occupied>10000&&occupied<=shape.length)
  assert(parcels>1000&&dropped/parcels<.06)
  const revision=advance.revision,version=cloud.density.version
  frame(5)
  cloud.draw(track,advance)
  assert.equal(revision,advance.revision)
  assert.equal(cloud.density.version,version)
  assert.deepEqual(shape,cloud.density.image.data)
  for(let i=1;i<=2*hz;i++)frame(5+i/hz,false)
  assert.equal(track.pulses.length,0)
  for(let i=1;i<=hz;i++)frame(7+i/hz)
  assert(track.pulses.length>100)
  frame(.1)
  assert.equal(track.pulses.length,0)
  frame(.18)
  path.visible=false
  assert(track.pulses.length>6)
  for(let i=1;i<3*hz;i++)frame(.18+i/hz)
  assert.equal(track.pulses.length,0)
  cloud.density.dispose()
  console.log(hz,n,parcels,dropped,(100*dropped/parcels).toFixed(2)+'%',mass.toFixed(3),peak.toFixed(2))
  return {n,mass}
}
const results=[15,24,30,60,90,120,144].map(track)
const base=results.at(-1)
for(const r of results){
 assert(abs(r.n-base.n)<3)
 assert(abs(r.mass/base.mass-1)<.021)
}
