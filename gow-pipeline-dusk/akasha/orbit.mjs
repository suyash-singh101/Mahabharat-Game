// Asian elephant biometry (PMID 20945637).
// The dry skin can sit several cm above the globe. Wrap both lids around
// the corneal dome and fit the outermost pleats into each individual cheek.
import {cutDisc,bridge} from './annulus.mjs'
import * as T from 'three'
import {frame,metals as m,TAU} from '../champions-forge.mjs'
const {PI,cos,sin,sqrt,abs,max,min,pow}=Math
const {smoothstep,lerp}=T.MathUtils
const pigment=hex=>({color:new T.Color(hex),mask:[0,0,0,0]})
const skin=pigment(0x5c504d),shade=pigment(0x2c201f),tear=pigment(0x5f3027)
const axis=(s)=>new T.Vector3(cos(.872*s),0,-sin(.872*s))
const side=s=>s<0?'R':'L'
const radius=19.42
const normal=(s)=>new T.Vector3(sin(.872*s),0,cos(.872*s))
const centre=s=>new T.Vector3(382*s,2392,s<0?1895:1944).addScaledVector(normal(s),-19)
function orbit(g,s){
 return projectDepth(g,centre(s),axis(s),normal(s))
}
export function projectDepth(g,c,v,n,limit=76000){
 const p=g.attributes.position,indices=g.index.array,q=new T.Vector3()
 const points=[]
 for(let i=0;i<p.count;i++){
   q.fromBufferAttribute(p,i).multiplyScalar(1000).sub(c)
   if(q.lengthSq()>limit)continue
   points[i]=[q.dot(v),q.y,q.dot(n)]
 }
 const triangles=[]
 for(let i=0;i<indices.length;i+=3){
   const a=points[indices[i]],b=points[indices[i+1]],d=points[indices[i+2]]
   if(!a||!b||!d)continue
   const u=b[0]-a[0],v=b[1]-a[1],w=d[0]-a[0],h=d[1]-a[1]
   const det=u*h-v*w
   if(abs(det)<.001)continue
   triangles.push([a,b,d,h/det,-w/det,-v/det,u/det])
 }
 return (x,y)=>{
   let depth=-1e3
   for(const [a,b,d,h,w,v,u] of triangles){
    const dx=x-a[0],dy=y-a[1],f=dx*h+dy*w,r=dx*v+dy*u
    if(f<-.0001||r<-.0001||f+r>1.0001)continue
    depth=max(depth,(1-f-r)*a[2]+f*b[2]+r*d[2])
   }
   return max(depth,-116)
 }
}
const arc=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
export function elephantEye(g,bull,s,full){
 const eye=frame(...centre(s).toArray(),0,.872*s)
 const skull=orbit(bull.geometry,s)
 const seams=[],cheek=[]
 const origin=centre(s),a=axis(s),out=normal(s)
 const plane=p=>{
  const q=p.clone().sub(origin)
  return new T.Vector3(q.dot(a),q.y,q.dot(out))
 }
 const rim=cutDisc(bull.geometry,plane,176,150)
 const n=full?48:22
 g.bind('Skull')
 g.zone=10
 // Wet corneal dome. Shader coordinates are the iris plane, in metres.
 const id=g.points.length/3
 const rings=full?17:9
 g.grid(n,rings,(_,j,a,t)=>{
  const theta=PI*.712*(.001+.999*t),r=radius*sin(theta)
  const i=sin(a*TAU),v=cos(a*TAU)
  const z=17.2*cos(theta)+2.4*(1-smoothstep(theta,.28,.723))
  return [eye(i*r,v*r,z),m.ash,.94]
 },true)
 for(let j=0;j<rings;j++)for(let i=0;i<n;i++){
  const k=id+i+j*n
  const r=radius*sin(PI*.712*(.001+.999*j/(rings-1)))
  g.frames[4*k]=r*sin(i*TAU/n)*.001
  g.frames[4*k+1]=r*cos(i*TAU/n)*.001
 }
 for(let k of [-1,1]){
   const bone=(k===1?'Lid':'Rim')+side(s)
   const width=18.615
   function profile(t,u){
    const a=PI*t
    const w=sin(a)
    const x=-cos(a)*width
    const v=cos(a)*s*1.59
    const y=v+(k>0?8.71:-6.267)*pow(w,.783)
    const z=1.95+sqrt(max(.42,radius*radius-x*x-y*y))*(.934+.066*w)
    const l=lerp(x,-cos(a)*(full?121:98),abs(u))
    const b=lerp(y,k*(k>0?92:76)*w+9*s*cos(a),abs(u))
    const drape=skull(l,b)
    const swell=smoothstep(u,0,.187)*(1-smoothstep(u,.234,.985))
    const ring=(2.4+(k>0?6.8:3.1)*w)*swell
    const skew=2.1*sin(t*6.35+u*8.6)+sin(13*t)*.54+.377*sin(t*35+u)
    const wrinkle=(.556+.316*sin(7*t+u*5.1))*cos(u*43+skew)+.25*sin(u*77+sin(t*35))
    const peel=(k>0?6.3:1.7)*w*smoothstep(u,.12,.32)*(1-smoothstep(u,.41,.85))
    const meet=lerp(z,drape,smoothstep(u,.03,.98))
    const lip=5.76*sin(PI*min(1,u*9.64))
    const d=meet+(ring+wrinkle*1.19*swell+peel+lip)*(.872+.128*w)
    return eye(l,b,d)
   }
   const steps=full?38:22
   const tValues=[0,.012,.028,.041,.062,...Array.from({length:steps},(_,i)=>.075+.925*i/(steps-1))]
   const begin=g.points.length/3
   seams.push(begin)
   const end=begin+(n+1)*(tValues.length-1)
   if(k<0)for(let i=0;i<=n;i++)cheek.push(end+i)
   else for(let i=n-1;i>0;i--)cheek.push(end+i)
   g.zone=9
   g.bind(bone,undefined,'Skull',0)
   g.grid(n+1,tValues.length,(i,j,t)=>{
     const u=tValues[j]
     const color=j===0?tear:j===1?shade:skin
     const tint=.475+.525*smoothstep(u,.012,.472)+.041*cos(47*u+sin(t*17))*sin(PI*t)
     return [profile(t,u),color,tint]
   },false,k<0)
   // Spherical hinge goes to zero over a 17mm strip on either side.
   for(let j=0;j<tValues.length;j++)for(let i=0;i<=n;i++){
    const weight=pow(max(0,sin(PI*i/n)),.348)*(1-smoothstep(tValues[j],.005,.274))
    const q=(begin+j*(n+1)+i)*4
    g.weights[q]=weight;g.weights[q+1]=1-weight
   }
   g.zone=11
   g.bind(bone,undefined,'Skull',(_,y)=>.04)
   g.tube(arc(n,t=>profile(t,.007)),tear,.71,5)
   g.zone=12
   if(k>0){
    // There is only one cheek on either side of the lid. Share those
    // vertices, which also shares the normal across the canthus.
    const end=(n+1)*tValues.length
    const offset=begin-seams[0]
    for(let i=g.indices.length-1;i>=0;i--){
     const a=g.indices[i]-begin
     if(a<0)break
     if(a<end&&(a%(n+1)===0||a%(n+1)===n))g.indices[i]-=offset
    }
   }
   if(full)for(let j=0;j<(k>0?53:27);j++){
     const t=.028+.943*((j*.61803399)%1)
     const [x,y,z]=profile(t,.027+.013*cos(49*j))
     const l=(k>0?19:6)*(1+.39*sin(j*24.37))*(.39+.61*sin(t*PI))
     const dx=sin(j*33.17)*.31+(t-.5)*1.43,dy=.71*k+.21*sin(j*4.81)
     const v=axis(s),p=normal(s)
     g.bind(bone,undefined,'Skull',1-pow(sin(t*PI),.33))
     g.tube(arc(5,u=>{
       const a=l*u*dx,b=l*u*(1.14-.132*u)
       return [x+a*v.x+b*p.x,y+l*(u*.48+u*u*.79)*dy,z+a*v.z+b*p.z,.412*(1-u)+.011]
     }),m.ash,1,4)
   }
 }
 g.zone=9;g.bind('Skull')
 bridge(g,bull,rim,cheek,plane,skin)
 g.zone=0
}
export function elephantBlink(skeleton){
 const lids=[]
 for(const s of [-1,1])for(const [name,r] of [['Lid',.484],['Rim',-.329]]){
   const bone=skeleton.getBoneByName(name+side(s))
   lids.push({bone,dir:axis(s),r})
 }
 return (time,index)=>{
   const t=time+index*2.131
   const a=(t+.142*sin(1.427*t))%5.013
   const blink=smoothstep(a,3.263,3.358)*(1-smoothstep(a,3.436,3.605))
   const effort=.046+.029*sin(3.137*t)*cos(2.736*t)
   for(const {bone,dir,r} of lids)bone.quaternion.setFromAxisAngle(dir,r*(effort+(1-effort)*blink))
 }
}
