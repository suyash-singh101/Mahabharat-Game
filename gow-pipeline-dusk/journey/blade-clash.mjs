// Four chords per curved talwar, sampled at equal instants. Testing one
// swept volume against another would also report edges that crossed the
// same patch of air at different times. Reuse scratch for this short test.
import {vec} from '../native-rig/anatomy.mjs'
import {clamp} from './math.mjs'
const a=Array.from({length:5},()=>vec()),b=a.map(()=>vec())
const u=vec(),v=vec(),w=vec(),d=vec()
const tolerance=.048
export function crossBlades(steel,other){
  const travel=steel.now[12].distanceTo(steel.prior[12])+other.now[12].distanceTo(other.prior[12])
  const steps=clamp(Math.ceil(travel/.041),1,8)
  for(let step=1;step<=steps;step++){
    for(let i=0;i<=4;i++){
      const k=i*3
      a[i].lerpVectors(steel.prior[k],steel.now[k],step/steps)
      b[i].lerpVectors(other.prior[k],other.now[k],step/steps)
    }
    let best=tolerance*tolerance,arm,foe,point
    for(let i=0;i<4;i++){
      u.subVectors(a[i+1],a[i])
      const U=u.lengthSq()
      for(let j=0;j<4;j++){
        w.subVectors(a[i],b[j])
        if(w.lengthSq()>.31)continue
        v.subVectors(b[j+1],b[j])
        const V=v.lengthSq(),uv=u.dot(v),x=u.dot(w),y=v.dot(w)
        const det=U*V-uv*uv
        if(det<.000001)continue
        let t=clamp((uv*y-V*x)/det)
        const r=clamp((uv*t+y)/V)
        t=clamp((uv*r-x)/U)
        d.copy(w).addScaledVector(u,t).addScaledVector(v,-r)
        const gap=d.lengthSq()
        if(gap>=best)continue
        best=gap
        arm=(i+t)*.25;foe=(j+r)*.25
        point=(point??vec()).copy(a[i]).addScaledVector(u,t).addScaledVector(d,-.5)
      }
    }
    if(point)return {blades:true,point,arm,foe,gap:Math.sqrt(best)}
  }
}
