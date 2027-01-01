import {buildSteps,finishSteps} from './loading.mjs'
// Lateral globes, mobile lids and flaring nostrils for the horse. The
// first three axes are in millimetres in the neutral pose. The outermost
// loops are a watertight continuation of the coat on each individual side.
import * as T from 'three'
import {Forge,metals as m,TAU,frame} from '../champions-forge.mjs'
import {cutDisc,stitch,bridge} from './annulus.mjs'
import {auricles,listen} from './pinna.mjs'
import {lips} from './labrum.mjs'
import {projectDepth} from './orbit.mjs'
const {sin,cos,PI,sqrt,max,min,pow,abs}=Math
const {smoothstep,lerp}=T.MathUtils
const V=(...p)=>new T.Vector3(...p)
const arc=(n,fn)=>Array.from({length:n+1},(_,k)=>fn(k/n))
const step=(a,b,x)=>smoothstep(x,a,b)
const name=s=>s<0?'L':'R'
function locus(body,s,nose){
 const centre=nose?V(s*54,1612,-1193):V(s*145,1949,-1031)
 const yaw=(nose?2.376:2.12)*s
 const out=V(sin(yaw),0,cos(yaw)),u=V(out.z,0,-out.x)
 centre.addScaledVector(out,nose?0:-12.5)
 const project=p=>{
   const v=p.clone().sub(centre)
   return V(v.dot(u),v.y,v.dot(out))
 }
 const at=frame(...centre.toArray(),0,yaw)
 const depth=projectDepth(body.geometry,centre,u,out,nose?14500:20500)
 return {at,depth,project,centre,u,out}
}
function carveEye(f,body,s,l){
 const {at,depth,project,out,u}=l
 const g=body.geometry
 const rim=cutDisc(g,project,56,47,71)
 const n=42,R=20.26,irisStart=f.points.length/3
 f.bind('Head')
 f.zone=1
 const rows=17
 f.grid(n,rows,(_,j,t,v)=>{
   const a=.002+1.777*v
   const r=R*sin(a),x=r*sin(TAU*t),y=r*cos(TAU*t)
   const z=R*cos(a)+2.12*(1-step(.25,.866,a))
   return [at(x,y,z),m.ash]
 },true)
 for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
   const k=(irisStart+j*n+i)*4
   const r=R*sin(.002+1.777*j/(rows-1))
   f.frames[k]=r*sin(TAU*i/n)*s
   f.frames[k+1]=r*cos(TAU*i/n)
   f.frames[k+2]=0
 }
 const hollow=[],corners=[]
 const steps=[0,.009,.023,.04,.069,.096,...arc(19,v=>.131+.869*v)]
 const half=19.987
 for(const k of [-1,1]){
   function profile(t,w){
     const a=t*PI,arc=max(0,sin(a)),x=-cos(a)*half
     const height=k===1?10.073:-7.24
     const y=height*pow(arc,.832)+1.956*s*cos(a)
     const z=1.18+sqrt(max(.073,R*R-x*x-y*y))
     const xx=lerp(x,-37.91*cos(a),w)
     const yy=lerp(y,k*29.55*arc+3.159*s*cos(a),w)
     const remote=depth(xx,yy)
     const turn=step(.015,.946,w)
     const brow=(k>0?6.6:2.6)*arc*step(.093,.394,w)*(1-step(.4,.979,w))
     const rim=3.047*sin(PI*min(1,w*8.81))+.47*sin(w*42+t*3.51)*sin(w*PI)
     return at(xx,yy,lerp(z,remote,turn)+brow+rim)
   }
   const bone=(k>0?'Upper':'Lower')+name(s)
   f.bind(bone,undefined,'Head')
   f.zone=2
   const start=f.points.length/3
   corners.push(start)
   f.grid(n+1,steps.length,(i,j,t)=>[profile(t,steps[j]),m.ash],false,k<0)
   for(let j=0;j<steps.length;j++)for(let i=0;i<=n;i++){
     const a=4*(start+j*(n+1)+i),w=steps[j]
     const weight=pow(max(0,sin(PI*i/n)),.332)*(1-step(.025,.66,w))
     f.weights[a]=weight;f.weights[a+1]=1-weight
     f.frames[a]=w
     f.frames[a+1]=k
     f.frames[a+2]=.5-.5*cos(2*PI*i/n)
   }
   const end=start+(steps.length-1)*(n+1)
   if(k<0)for(let i=0;i<=n;i++)hollow.push(end+i)
   else{
    for(let i=n-1;i>0;i--)hollow.push(end+i)
    for(let i=f.indices.length-1;i>=0;i--){
      const a=f.indices[i]-start
      if(a<0)break
      if(a%(n+1)===0||a%(n+1)===n)f.indices[i]-=start-corners[0]
    }
   }
   f.zone=3
   f.bind(bone,undefined,'Head')
   f.tube(arc(n,t=>profile(t,.001)),m.ash,.561,6)
   f.zone=4
   for(let i=0;i<(k>0?79:25);i++){
     const t=.055+.884*((.61803399*i)%1)
     const [x,y,z]=profile(t,.028+.019*sin(39.107*i))
     const d=(k>0?18:6)*(.875+.245*sin(i*6.7))*(.35+.65*sin(t*PI))
     const w=pow(sin(t*PI),.332)
     const a=(t-.5)*1.461+.217*sin(i*12.38+t*13)
     f.bind(bone,undefined,'Head',1-w)
     f.tube(arc(5,v=>{
       const p=v*(1.226-.426*v),h=v*(.42+.894*v+.237*cos(i*43))
       return [x+d*(out.x*p+u.x*a*v),y+k*d*h*.614,z+d*(out.z*p+u.z*a*v),.356*(1-v*v)+.004]
     }),m.ash,1,4)
   }
 }
 f.bind('Head');f.zone=2
 const head=f.points.length/3
 bridge(f,body,rim,hollow,project,m.ash)
 for(let i=head;i<f.points.length/3;i++)f.frames[i*4]=1
}

function nostril(f,body,s,l){
 const {at,depth,project}=l
 const rim=cutDisc(body.geometry,project,39,60,52)
 const n=54,start=f.points.length/3
 const path=[
  // Side and vertical radii, height of the alar rim, blend to the face,
  // pigment, muscular dilation.
  [.08,.12,-41,0,.02,.13],[11,18,-39,0,.039,.61],[16,29,-23,0,.094,.8],
  [17.7,34,-8,0,.21,1],[18.2,34.7,1,0,.418,1],[19.3,35.14,6,0,.66,1],
  [20.55,36.24,10,0,.93,.97],[23.1,37.3,11.161,.09,1.09,.85],
  [24.4,38.5,10.9,.23,.92,.744],[25.9,40,7.513,.44,.86,.564],
  [27.3,41,5.836,.67,.8,.365],[28.65,42.55,2,.841,.87,.18],
  [29.5,43.31,0,1,1,0]
 ]
 const sockets=[]
 const bone='Naris'+name(s)
 f.bind(bone,undefined,'Head')
 f.zone=5
 function wall(i,j){
   const [a,b,h,k]=path[j]
   const v=TAU*i/n,side=sin(v),rise=cos(v)
   const fold=step(.1,.78,rise)*(1-step(.65,.963,rise))
   const line=1-step(6,12,j)
   const wing=step(-.87,.934,s*side)
   const x=side*a*(1-.27*rise*line)+s*line*(rise*4.34-3.-5.1*fold*wing)
   const y=rise*b
   const r=depth(x,y)
   const bulge=(1-.162*rise)*wing*line
   const z=lerp(h+4.161*bulge+4.552*rise-1.457*sin(v*3),r,k)
   return at(x,y,z)
 }
 f.grid(n,path.length,(i,j)=>[wall(i,j),m.ash],true)
 for(let j=0;j<path.length;j++)for(let i=0;i<n;i++){
   const id=start+n*j+i,a=4*id
   f.frames[a]=path[j][4]
   f.frames[a+1]=path[j][3]
   f.frames[a+2]=path[j][5]
   f.weights[a]=path[j][5];f.weights[a+1]=1-path[j][5]
   if(j===path.length-1)sockets.push(id)
 }
 f.bind('Head')
 const base=f.points.length/3
 bridge(f,body,rim,sockets,project,m.ash)
 for(let i=base;i<f.points.length/3;i++){
  f.frames[4*i]=1;f.frames[4*i+1]=1;f.frames[4*i+2]=0
 }
}

// Offline rig tools consume the same steps synchronously.
export const equineFace=body=>finishSteps(faceSteps(body))
export const buildEquineFace=body=>buildSteps(faceSteps(body))
function* faceSteps(body){
 const {skeleton,bindMatrix}=body
 const bones=skeleton.bones.slice(),binds=skeleton.boneInverses.slice()
 const head=skeleton.getBoneByName('Head'),inv=binds[bones.indexOf(head)]
 function joint(n,p){
  const j=new T.Bone()
  j.name=n;j.position.copy(p).multiplyScalar(.001).applyMatrix4(inv)
  const rest=V().copy(p).multiplyScalar(-.001)
  j.quaternion.setFromRotationMatrix(inv)
  head.add(j)
  bones.push(j);binds.push(new T.Matrix4().makeTranslation(...rest.toArray()))
  return j
 }
 const areas=[]
 for(const s of [-1,1]){
  const eye=locus(body,s,false),nose=locus(body,s,true)
  joint('Upper'+name(s),eye.centre);joint('Lower'+name(s),eye.centre)
  joint('Naris'+name(s),nose.centre)
  const ear=joint('Pinna'+name(s),V(s*81,2141,-865))
  areas.push({s,eye,nose,ear})
 }
 body.bind(new T.Skeleton(bones,binds),bindMatrix)
 const f=new Forge(body)
 for(const {eye,nose,s} of areas){
   yield
   carveEye(f,body,s,eye)
   nostril(f,body,s,nose)
 }
 // The jaw bevel adds vertices after the hooves are fitted. Install the
 // tissue field first so the new boundary receives matching values too.
 const gBody=body.geometry
 gBody.setAttribute('equineMark',new T.BufferAttribute(gBody.userData.hoofMark??new Float32Array(gBody.attributes.position.count*4),4))
 delete gBody.userData.hoofMark
 yield
 lips(f,body)
 yield
 auricles(f,body,areas)
 yield
 const group=body.parent
 f.attach(group,body,'Ashva • eyelids and muzzle')
 const mesh=group.children.at(-1),g=mesh.geometry
 stitch(f,body.geometry,g)
 mesh.boundingSphere=new T.Sphere(V(0,1.814,-1.06),1.06)
 mesh.frustumCulled=true
 g.setAttribute('equineMark',g.getAttribute('finishFrame'))
 g.deleteAttribute('finishFrame');g.deleteAttribute('finishPaint');g.deleteAttribute('color')

 return expressions(mesh,areas.map(({s,eye})=>({s,u:eye.u})))
}

// Keep just the two measured axes, not the surface search tables. Each
// horse needs its own lids, ear pose, breath and mutable bone handles.
function expressions(mesh,axes){
 const areas=axes.map(({s,u})=>{
   const joint=part=>mesh.skeleton.getBoneByName(part+name(s))
   const upper=joint('Upper')
   return {s,u,upper,lower:joint('Lower'),ala:joint('Naris'),ear:joint('Pinna'),rest:upper.quaternion.clone()}
 })
 const q=new T.Quaternion()
 const ears=listen()
 return {mesh,bind:other=>expressions(other,axes),animate:(time,cycle,index,pose)=>{
   for(const area of areas)ears(area,pose,time,index)
   const t=(time+index*1.456+.088*sin(2.4*time)+50)%4.67
   const close=step(2.556,2.687,t)*(1-step(2.74,2.92,t))
   const watch=.037+.035*sin(cycle*TAU+.61)
   const blink=lerp(watch,1,close)
   for(const {u,upper,lower,rest,ala} of areas){
     upper.quaternion.copy(rest).multiply(q.setFromAxisAngle(u,.542*blink))
     lower.quaternion.copy(rest).multiply(q.setFromAxisAngle(u,-.38*blink))
     const breath=sin(TAU*cycle+.536)
     ala.scale.set(1+.118*breath,1+.064*breath,1+.141*breath)
   }
 }}
}
