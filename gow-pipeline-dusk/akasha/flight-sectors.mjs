import {Box3} from 'three'

// Bound the full flight of each archer, including the wind. The two time
// integrals in the vertex shader are monotone. Along x and z the sum of
// their independent intervals encloses even an arrow that turns around.
// Height has just one maximum, where the vertical velocity reaches zero.
function include(box,r,v,k){
  const x=r[k],y=r[k+1],z=r[k+2],vy=Math.max(0,v[k+1])
  const t=vy/5.56,drag=.112,gravity=9.80665
  const travel=-Math.expm1(-drag*t)/drag,wind=t-travel
  const dx=v[k]*travel,dz=v[k+2]*travel
  const dy=vy*travel-gravity*wind/drag
  const peak=(vy-gravity*Math.log1p(vy*drag/gravity)/drag)/drag
  const {min,max}=box
  min.x=Math.min(min.x,x+Math.min(0,dx)-2.87*wind)
  max.x=Math.max(max.x,x+Math.max(0,dx))
  min.y=Math.min(min.y,y+Math.min(0,dy))
  max.y=Math.max(max.y,y+peak)
  min.z=Math.min(min.z,z+Math.min(0,dz))
  max.z=Math.max(max.z,z+Math.max(0,dz)+.36*wind)
}

export function flightSectors(g){
  const {aRelease,aShot}=g.attributes
  const count=aRelease.count,ids=new Uint16Array(count)
  const start=aRelease.clone(),velocity=aShot.clone()
  const r=start.array,v=velocity.array
  const groups=[],lookup=[],expanded=new Box3()
  const keep=new Uint8Array(65*8)
  let dirty=true,reach=0,filtered=false,from=0,until=0,timed=false
  function rebuild(){
    for(const group of groups)group.box.makeEmpty()
    for(let i=0,k=0;i<count;i++,k+=4){
      const x=r[k],z=r[k+2],radius=Math.sqrt(x*x+z*z)
      const sector=Math.floor(32+Math.atan2(x,z)*32/Math.PI)
      const id=sector*8+Math.min(7,Math.floor(radius/32))
      ids[i]=id
      if(!lookup[id]){
        lookup[id]={box:new Box3(),id}
        groups.push(lookup[id])
      }
      include(lookup[id].box,r,v,k)
    }
    reach=0
    for(const {box} of groups){
      if(box.isEmpty())continue
      const {min,max}=box
      const x=Math.max(-min.x,max.x),y=Math.max(-min.y,max.y),z=Math.max(-min.z,max.z)
      reach=Math.max(reach,Math.sqrt(x*x+y*y+z*z))
    }
    dirty=true
  }
  function select(frustum,eye=0,pixel=0,time){
    // The shader drops shots between flights. Reject those same instances
    // before vertex processing. A short look-ahead keeps the upload valid
    // across several draws, independent of slow motion and display rate.
    const live=!!frustum&&Number.isFinite(time)
    const expired=live!==timed||live&&(time<from||time>=until)
    // Shaft length < .79 m. Allow for float arithmetic, the metal point
    // and the shader's minimum projected width even at the farthest tip.
    const pad=1+.59*(eye+reach+1)*pixel
    // Keep a little extra coverage on both sides of the frame. As long
    // as every newly visible group is already on the GPU, a small pan
    // or a jittered projection needs no buffer update at all.
    if(!dirty&&!expired&&filtered===!!frustum){
      if(!frustum)return
      let covered=true,extra=0
      for(const {id,box} of groups){
        if(frustum.intersectsBox(expanded.copy(box).expandByScalar(pad))){
          if(!keep[id]){covered=false;break}
        }else if(keep[id])extra++
      }
      if(covered&&extra<=groups.length*.22)return
    }
    const margin=pad+reach*.04
    let changed=dirty||expired
    for(const {id,box} of groups){
      const visible=(!frustum||frustum.intersectsBox(expanded.copy(box).expandByScalar(margin)))?1:0
      if(keep[id]!==visible){keep[id]=visible;changed=true}
    }
    filtered=!!frustum
    if(!changed)return
    dirty=false
    timed=live
    if(live){
      from=time
      until=time+.16
    }
    // Blend in the original order. Each file is one draw. Camera movement
    // inside a sector reuses the previous upload, including all launch times.
    const p=aRelease.array,q=aShot.array
    let j=0
    for(let i=0,k=0;i<count;i++,k+=4){
      if(!keep[ids[i]])continue
      if(live){
        if(r[k+1]<-20)continue
        const period=v[k+3],launch=r[k+3],dt=from-launch
        // Use positive modulo for pre-release times. Pad both ends for
        // the float32 clock, subtraction and fract in the vertex shader.
        const slack=(Math.abs(from)+Math.abs(launch)+period+1)*1e-6
        const age=dt-Math.floor(dt/period)*period
        if(age>v[k+1]/5.56+slack&&age+until-from+slack<period)continue
      }
      p[j]=r[k];p[j+1]=r[k+1];p[j+2]=r[k+2];p[j+3]=r[k+3]
      q[j]=v[k];q[j+1]=v[k+1];q[j+2]=v[k+2];q[j+3]=v[k+3]
      j+=4
    }
    g.instanceCount=j/4
    if(j)for(const a of [aRelease,aShot]){
      a.clearUpdateRanges()
      a.addUpdateRange(0,j)
      a.needsUpdate=true
    }
  }
  return {start,velocity,rebuild,select}
}
