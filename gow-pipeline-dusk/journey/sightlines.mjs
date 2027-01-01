import * as T from 'three'
import {buildSteps,finishSteps} from '../akasha/loading.mjs'
import {clamp,mix,decay,smooth} from './math.mjs'
import {sites,plume} from '../akasha/hearths.mjs'

const {abs,min,max,floor,hypot,tan,atan,PI}=Math
// The leafy crowns overhang the arena by several metres. Sample the
// actual near meshes once. The grid stores clearance in every direction
// so neither the camera nor its sightline to a face needs a triangle cast.
function* cover(stage){
  const step=.246,dim=145,row=dim*dim,limit=35*row,mid=72
  const data=new Uint8Array(limit).fill(15)
  const index=(x,y,z)=>floor(x/step+mid)+dim*floor(z/step+mid)+row*floor(y/step+1)
  const v=new T.Vector3(),m=new T.Matrix4(),sphere=new T.Sphere()
  const insert=(x,y,z)=>{
    if(abs(x)<17.062&&abs(z)<17.062&&y>=0&&y<7.8)data[index(x,y,z)]=0
  }
  function* put(g,m){
    if(!g.boundingSphere)g.computeBoundingSphere()
    sphere.copy(g.boundingSphere).applyMatrix4(m)
    if(hypot(sphere.center.x,sphere.center.z)>17.31+sphere.radius)return
    const p=g.attributes.position,e=m.elements
    // Tree meshes share their positions across instances. Use the same
    // affine transform as Vector3.applyMatrix4 on packed attributes.
    const packed=!p.normalized&&!p.isInterleavedBufferAttribute&&p.itemSize===3&&
      !p.isFloat16BufferAttribute&&!e[3]&&!e[7]&&!e[11]&&e[15]===1
    const xyz=p.array
    for(let i=0;i<p.count;i++){
      if(i%32768===0)yield
      if(packed){
        const j=3*i,x=xyz[j],y=xyz[j+1],z=xyz[j+2]
        insert(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14])
      }else{
        v.fromBufferAttribute(p,i).applyMatrix4(m)
        insert(v.x,v.y,v.z)
      }
    }
  }
  const trees=[]
  stage.root.traverse(o=>{
    if(o.isInstancedMesh&&o.visible&&/Windbreak|Thorn scrub/.test(o.name))trees.push(o)
  })
  for(const o of trees){
    o.updateWorldMatrix(true,false)
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m).premultiply(o.matrixWorld)
      yield* put(o.geometry,m)
    }
  }
  const wreck=stage.root.getObjectByName('Chariot wreck')
  wreck?.updateWorldMatrix(true,true)
  const pieces=[]
  wreck?.traverse(o=>{if(o.isMesh)pieces.push(o)})
  for(const o of pieces)yield* put(o.geometry,o.matrixWorld)
  yield
  for(const [x,z,r] of sites)if(hypot(x,z)<17.12){
    for(let y=.11;y<r*3.8;y+=step*.925)insert(x,y,z)
  }
  for(let i=row;i<limit;i++)data[i]=min(data[i],min(data[i-1],data[i-dim],data[i-row])+1)
  yield
  for(let i=limit-row-1;i>=0;i--)data[i]=min(data[i],min(data[i+1],data[i+dim],data[i+row])+1)
  // Treat the samples as cell centres. Quantising a moving ray to just
  // one of these cells used to snap the camera inward by a full step.
  return (x,y,z)=>{
    if(abs(x)>=17.31||abs(z)>=17.31||y<=0||y>=8)return 4
    const a=x/step+mid-.5,b=y/step+.5,c=z/step+mid-.5
    const i=floor(a),j=floor(b),k=floor(c),u=a-i,v=b-j,w=c-k
    const p=i+dim*k+row*j,q=p+row
    const lower=mix(mix(data[p],data[p+1],u),mix(data[p+dim],data[p+dim+1],u),w)
    const upper=mix(mix(data[q],data[q+1],u),mix(data[q+dim],data[q+dim+1],u),w)
    return mix(lower,upper,v)*step
  }
}

export async function prepareLens(world){
  return clearLens(world,await buildSteps(cover(world.stage)))
}

export function clearLens(world,gap=finishSteps(cover(world.stage))){
  let old=1
  function line(h,eye,skip){
    const dx=eye.x-h.x,dy=eye.y-h.y,dz=eye.z-h.z
    const distance=hypot(dx,dy,dz)
    let limit=1
    for(let i=0;i<=28;i++){
      const u=1-i*.021
      if(u<skip||distance*u<1.517)break
      const d=gap(h.x+u*dx,h.y+u*dy,h.z+u*dz)
      const w=(1-smooth(d,.425,1.69))*smooth(distance*u,1.517,2.315)
      const fraction=max(.39,u-.62/max(.7,distance))
      limit=min(limit,mix(1,fraction,w))
    }
    return limit
  }
  function fit(shot,hero,dt,reset=false){
    const chest=hero.clone();chest.y+=1.339
    const desired=min(line(chest,shot.eye,.39),line(shot.target,shot.eye,.584))
    // Close down faster than we release. Small gaps at the edge of a
    // canopy should not cause a single-frame zoom or a false impact.
    old=reset?desired:old+clamp((desired-old)*decay(dt,desired<old?19.14:5.86),-2.76*dt,1.426*dt)
    const k=clamp(old,.446,1)
    if(k>.9999)return shot
    const eye=chest.clone().lerp(shot.eye,k)
    const fov=360/PI*atan(tan(PI/360*shot.fov)*min(1.62,1/(.21+.79*k)))
    return {...shot,eye,fov,zone:shot.zone*k}
  }
  // The view can miss the fire but travel through its column of smoke.
  // Shear both endpoints into plume space. The closest point on the
  // segment gives the real wind displacement at that height.
  const fires=sites.map(([x,z,r],i)=>({x,z,r,y:world.soil(x,z)+.076,...plume(i)}))
    .filter(o=>hypot(o.x,o.z)<15.387)
  function smoke(hero,ex,ey,ez){
    let least=4
    for(const {x,z,r,y,dx,dz,top} of fires){
      const h=hero.y+1.31-y
      const hx=x-hero.x+dx*h,hz=z-hero.z+dz*h
      const u=ex-dx*ey,v=ez-dz*ey
      const w=clamp((hx*u+hz*v)/max(.001,u*u+v*v))
      const height=max(0,h+ey*w)
      if(height>r*top+.31)continue
      const cover=hypot(hx-u*w,hz-v*w)-(.524*r+.261*height)
      least=min(least,cover)
    }
    return least
  }
  const {cos,sin,atan2}=Math
  const wrap=a=>atan2(sin(a),cos(a))
  let offset=0,zoom=1,rise=1,bearing=null
  function skirt(shot,hero,dt,reset=false){
    const eye=shot.eye,dx=eye.x-hero.x,dz=eye.z-hero.z
    const dy=eye.y-hero.y-1.31,r=hypot(dx,dz)
    if(reset){offset=0;zoom=rise=1;bearing=null}
    if(r<.073)return
    const heading=atan2(dx,dz)
    // Work from the previous unshaken boom. The rendered eye also
    // includes the impact and pan corrections, which would feed a
    // second, sometimes opposite steering impulse back into this step.
    const before=bearing==null?0:wrap(bearing-heading)
    bearing=heading
    const free=smoke(hero,dx,dy,dz)
    if(free>1.217&&abs(offset)<.001&&zoom===1&&rise===1)return
    let turn=0,size=1,lift=1,best=Infinity
    // Prefer the existing shoulder. A short move in is less distracting
    // than switching sides around a column and obscuring the next attack.
    const test=(a,l=1,y=1)=>{
      const ex=sin(heading+a)*r*l,ez=cos(heading+a)*r*l,ey=dy*y
      const gap=smoke(hero,ex,ey,ez)
      const danger=max(0,1.153-gap)
      const shift=abs(wrap(a-before))
      let path=0
      if(shift>.089&&!reset){
        const mid=before+.5*wrap(a-before)
        const risk=smoke(hero,sin(heading+mid)*r*l,ey,cos(heading+mid)*r*l)
        path=max(0,.375-risk)*min(1,shift*2.55)
      }
      const err=path*1.948+1.62*a*a+.342*shift*shift+3.73*(1-l)**2+.241*(1-y)**2+
        2.43*danger*danger+5.67*max(0,.332-gap)
      if(err<best){best=err;turn=a;size=l;lift=y}
    }
    test(0)
    for(let j=1;j<=14;j++){
      const q=.0873*j
      if(q*q*1.62>=best)break
      test(q);test(-q)
    }
    const shortest=clamp(1.814/r,.543,1)
    if(best>.11)for(const l of [max(.824,shortest),shortest]){
      for(let j=-12;j<=12;j++)test(j*.107,l,dy>.39?.53:1)
    }
    // Limit the resulting orbit even as the target changes. Do not
    // simply clamp the correction to a rapidly turning source camera.
    const threshold=reset?PI:max(.012,dt*4.57)
    offset=reset?turn:wrap(before+clamp(wrap(turn-before),-threshold,threshold))
    bearing+=offset
    const a=reset?1:decay(dt,free<.31?26:13.9)
    zoom+=clamp((size-zoom)*a,-dt*2.92,dt*2.92)
    rise+=clamp((lift-rise)*a,-dt*3.16,dt*3.16)
    if(abs(zoom-1)<.001)zoom=1
    if(abs(rise-1)<.001)rise=1
    eye.set(hero.x+sin(heading+offset)*r*zoom,hero.y+1.31+dy*rise,hero.z+cos(heading+offset)*r*zoom)
    if(zoom<1){
      shot.fov=360/PI*atan(tan(PI/360*shot.fov)/(.31+.69*zoom))
      shot.zone*=zoom
    }
  }
  // Re-centre only as a face reaches the safe area. This engages at
  // the edges of the field where smoke and the canopy squeeze the view.
  const side=new T.Vector3(),up=new T.Vector3(),aim=new T.Vector3(),mark=new T.Vector3()
  function compose(shot,hero,aspect){
    const {eye,target}=shot
    mark.copy(hero);mark.y+=1.487
    aim.subVectors(mark,eye)
    const fy=tan(shot.fov*PI/360)*.641,fx=fy*max(aspect,.571)*1.043
    const tooWide=u=>{
      next.copy(target).lerp(mark,u).sub(eye).normalize()
      side.set(-next.z,0,next.x).normalize()
      up.crossVectors(side,next)
      const along=aim.dot(next)
      return abs(aim.dot(side))>fx*along||abs(aim.dot(up))>fy*along
    }
    if(!tooWide(0))return
    let a=0,b=1
    for(let i=0;i<8;i++){
      const m=(a+b)*.5
      if(tooWide(m))a=m
      else b=m
    }
    target.lerp(mark,b)
  }
  // A rapid change of lock can turn both the shoulder and the terrain
  // correction on the same frame. Bound the actual pan and tilt together.
  // Rotate both ends about the player so the composition stays readable.
  const next=new T.Vector3(),pivot=new T.Vector3(),tilt=new T.Vector3()
  const pan=new T.Quaternion(),bend=new T.Quaternion(),vertical=new T.Vector3(0,1,0)
  let priorYaw=0,priorPitch=0,ready=false
  function settle(shot,hero,dt,reset,steady){
    const {eye,target}=shot
    next.subVectors(eye,target).normalize()
    let yaw=atan2(next.x,next.z)
    let pitch=Math.asin(clamp(next.y,-1,1))
    if(!reset&&ready){
      const a=wrap(yaw-priorYaw),b=pitch-priorPitch
      const angle=hypot(a,b)
      const limit=(steady?2.305:3.681)*dt
      if(angle>limit+.00001){
        const u=limit/angle
        const delta=yaw
        yaw=priorYaw+a*u;pitch=priorPitch+b*u
        pan.setFromAxisAngle(vertical,yaw-delta)
        bend.setFromAxisAngle(tilt.set(cos(yaw),0,-sin(yaw)),b*(1-u)).multiply(pan)
        pivot.copy(hero);pivot.y+=1.487
        eye.sub(pivot).applyQuaternion(bend).add(pivot)
        target.sub(pivot).applyQuaternion(bend).add(pivot)
      }
    }
    ready=true
    priorYaw=yaw;priorPitch=pitch
  }
  return {fit,gap,skirt,settle,compose}
}
