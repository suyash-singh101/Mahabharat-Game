// Second line of the Vanguard. The call is a fight event, the time of
// each step is motion time, and the back faces, depths and the velocity
// pass all follow the same posed, moving mesh.
import * as T from 'three'
import {stampede} from './stampede.mjs'
import {bind} from './retinue.mjs'
import {closeLine,progress} from './shield-line.mjs'
import {footholds} from './bank.mjs'

const {min,max,floor}=Math
const {smoothstep,lerp}=T.MathUtils
const attr=(n,size)=>new T.InstancedBufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage)
function sequence(idle,run){
 if(run.joints.join()!==idle.joints.join())throw Error('The two Kuru pose banks do not match')
 const width=idle.bones*12,rows=idle.frameCount+1+run.frameCount,data=new Uint16Array(width*rows)
 data.set(idle.poses.image.data)
 data.copyWithin(width*idle.frameCount,0,width)
 data.set(run.poses.image.data,width*(idle.frameCount+1))
 const t=new T.DataTexture(data,width/4,rows,T.RGBAFormat,T.HalfFloatType)
 t.name='Kaurava • advance '+idle.id
 t.magFilter=t.minFilter=T.LinearFilter
 t.needsUpdate=true
 return t
}
function road(p,soil,d){
 const {dx,dz,size}=p,x=p.x+dx*d,z=p.z+dz*d
 const span=.287*size
 const a=dz*span,b=dx*span
 return [soil(x,z)-.002,(soil(x+a,z-b)-soil(x-a,z+b))/(2*span),
  (soil(x+b,z+a)-soil(x-b,z-a))/(2*span),0]
}
function settle(files,g,soil,plant){
 const end=files.map(p=>({...p,x:p.x+p.length*p.dx,z:p.z+p.length*p.dz}))
 for(const p of end)p.y=soil(p.x,p.z)-.005
 const entry=footholds(g,files,0,soil,plant),stop=footholds(g,end,0,soil,plant)
 for(let i=0;i<files.length;i++){
  const p=files[i]
  p.bank=p.take.arc.map(r=>road(p,soil,r*p.size))
  for(const [n,stats,ground] of [[0,entry,p],[p.take.end,stop,end[i]]]){
   const offset=[ground.y,...stats.subarray(3*i,3*i+3)]
   for(let j=0;j<=5;j++){
    const slope=p.bank[n===0?j:n-j]
    for(let k=0;k<4;k++)slope[k]=lerp(offset[k],slope[k],smoothstep(j,1,5))
   }
  }
 }
}

export function signals(){
 const drops=[Infinity,Infinity,Infinity]
 let owner=null,mark=0
 return function order(s){
  if(s!==owner||s.time<mark||s.state==='ready'){
   owner=s;drops.fill(Infinity)
  }
  mark=s.time
  for(let i=0;i<3-s.guard;i++)if(drops[i]===Infinity)drops[i]=s.time
  return drops
 }
}
export function reserve(root,stock,stride,resources,hammer,soil,plant,staff,banner,silk,formation,terrain,fog){
 const {flags,files}=closeLine(stride)
 const wake=stampede(files,terrain,resources,fog.illumination)
 const group=new T.Group()
 group.name='The closing ring'
 root.add(group)
 for(const p of files)p.y=soil(p.x,p.z)-.005
 for(const f of flags)f.y=soil(f.x,f.z)-.055
 formation(group,'Reserve • pikes',staff,banner.poles,flags.map(({x,y,z,size,yaw})=>({x,y,z,size,yaw})),true)
 for(let j=0;j<silk.length;j++){
  const pennons=flags.filter(p=>j===p.type).map(p=>({...p,y:p.y+p.size*4.27}))
  formation(group,'Reserve • colours',silk[j],banner.silk,pennons,true)
 }
 const time={value:0,issue:{value:1}},queues=[],order=signals()
 for(const take of stride){
  const id=take.id,e=stock[id],motions=sequence(e,take)
  const list=files.filter(q=>q.id===id),n=list.length
  resources.textures.add(motions)
  const ref={id,poses:motions}
  const surface=bind(new T.MeshStandardMaterial({name:'Hastinapura • line',side:T.DoubleSide}),ref,time,false,hammer)
  const shadow=bind(new T.MeshDepthMaterial(),ref,time,true)
  for(const m of [surface,shadow])m.defines={...m.defines,ADVANCE:1}
  const source=e.geometry[1],g=new T.BufferGeometry()
  for(const [k,a] of Object.entries(source.attributes))g.setAttribute(k,a)
  g.setIndex(source.index)
  const bank=attr(n,3),company=attr(n,4),signal=attr(n,2),advance=attr(n,4),was=attr(n,2)
  for(const [key,a] of Object.entries({aBank:bank,aCompany:company,aSignal:signal,aAdvance:advance,aWas:was}))g.setAttribute(key,a)
  settle(list,g,soil,plant)
  formation(group,'Reserve • '+id,g,surface,list,true)
  const o=group.children.at(-1)
  o.customDepthMaterial=shadow
  o.userData.regiment=motions
  o.userData.envelope=5.59
  o.boundingSphere.radius+=5.59
  const matrix=o.instanceMatrix
  o.userData.storeAdvance=()=>{
   for(let i=0,k=12;i<n;i++,k+=16){
    const a=matrix.array
    advance.setXYZW(i,a[k],a[k+1],a[k+2],company.getY(i))
   }
   was.array.set(signal.array)
   advance.needsUpdate=was.needsUpdate=true
  }
  const count=e.frameCount
  queues.push((t,elapsed,drops)=>{
   for(let i=0,k=12;i<n;i++,k+=16){
    const p=list[i],{start,end}=p.take,d=t-drops[p.call]
    const f=(d-p.delay)*p.rate,r=min(end,max(0,f))
    const idle=f>end?(f-end)*.96:(p.phase*count+p.rate*elapsed*.916)
    const weight=smoothstep(f,-8,-1)*(1-smoothstep(f,end+1,end+6))
    company.setXYZW(i,0,idle%count,p.hue,p.seed)
    signal.setXY(i,count+1+start+r,weight)
    const at=min(end-1,floor(r)),u=r-at,a=p.bank[at],b=p.bank[at+1]
    bank.setXYZ(i,lerp(a[1],b[1],u),lerp(a[2],b[2],u),lerp(a[3],b[3],u))
    const s=progress(p,d)
    matrix.array[k]=p.x+p.dx*s
    matrix.array[k+1]=lerp(a[0],b[0],u)
    matrix.array[k+2]=p.z+p.dz*s
   }
   company.needsUpdate=signal.needsUpdate=bank.needsUpdate=matrix.needsUpdate=true
  })
 }
 group.visible=false
 return function update(s,t,options){
  group.visible=s?.index===3&&options?.reserves!==false
  if(!group.visible){wake();return}
  time.value=t
  time.issue.value=options?.worn??1
  const drops=order(s)
  wake(s.time,drops,options?.fileDust??1.914)
  for(const tick of queues)tick(s.time,s.elapsed,drops)
 }
}
