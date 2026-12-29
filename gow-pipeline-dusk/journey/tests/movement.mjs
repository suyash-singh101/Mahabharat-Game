import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {campaign,tick} from '../game.mjs'
import {bearing,wrap} from '../math.mjs'
import {cameraHeading} from '../../movement.mjs'

const camera=new PerspectiveCamera()
function view(x,z){
  camera.lookAt(x,-.72,z)
  camera.rotateZ(.04)
  return cameraHeading(camera)
}
function start(){
  const g=campaign({study:true})
  g.start(null,'vanguard')
  g.target(g.s.foe.i)
  return g
}

// Looking along -Z, screen-right is +X. Check the actual travelled distance
// and the locked facing separately, including diagonal and guarded movement.
for(const mode of ['walk','guard','dodge']){
  let distance
  for(const x of [-1,0,1])for(const f of [-1,0,1]){
    if(!x&&!f)continue
    const g=start(),{hero:h,foe}=g.s,from={...h}
    if(x)g.press(x>0?'right':'left')
    if(f)g.press(f>0?'forward':'back')
    if(mode!=='walk')g.press(mode)
    g.advance(tick,view(0,-1))
    // A dodge commits at launch. Later camera motion must not bend it.
    // The directional clips have different plants. Compare completed dodges.
    if(mode==='dodge')g.advance(50*tick,view(1,0))
    else g.advance(14*tick,view(0,-1))
    const dx=h.x-from.x,dz=h.z-from.z,length=Math.hypot(dx,dz)
    assert((x*dx-f*dz)/(Math.hypot(x,f)*length)>.9999,[mode,x,f])
    distance??=length
    assert(Math.abs(length-distance)<1e-6,'Unequal travel for '+mode)
    assert.equal(g.s.foe,foe)
    if(mode!=='dodge')assert(Math.abs(wrap(h.yaw-bearing(h,foe)))<.05)
  }
}
const g=start(),{hero:h}=g.s
g.press('forward')
g.advance(.1,view(0,-1))
assert(h.vz<-3&&Math.abs(h.vx)<.001)
g.advance(.25,view(1,0))
assert(h.vx>4&&Math.abs(h.vz)<.03,'Held W did not follow the view')
g.s.clearAt=g.s.time+1
g.s.foe.hp=0
g.advance(.34,view(0,1))
assert(Math.abs(wrap(h.yaw))<.01,'Free movement did not turn toward travel')
console.log('Camera-relative movement, locked facing, dodges and held turns passed.')
