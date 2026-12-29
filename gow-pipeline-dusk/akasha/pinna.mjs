// Lyre-shaped ears with a mobile shell and an inset concha. Both attach
// to a closed loop of coat. The two ear rotations are relative to the
// head, even while the animal flexes the poll in the source clip.
import * as T from 'three'
import {TAU,metals} from '../champions-forge.mjs'
import {bridge} from './annulus.mjs'
const {smoothstep,lerp}=T.MathUtils
const {sin,cos,max,min,PI,abs,pow}=Math
const V=(...p)=>new T.Vector3(...p)
export function auricles(f,body,areas){
 const g=body.geometry,p=g.attributes.position,I=g.index.array
 // Keep the base index count and bind attributes for the leg solver.
 // Restrict the drawable part to the connected skin below the ear bases.
 const below=[],covered=[]
 const loops=areas.map(()=>new Map())
 const tags=new Int8Array(p.count).fill(-1)
 for(let i=0;i<p.count;i++){
   const x=abs(p.getX(i))*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000
   if(y>2186&&x>28||y>2107&&x>37&&z< -795&&z> -935)tags[i]=p.getX(i)<0?0:1
 }
 for(let i=0;i<I.length;i+=3){
   const j=tags[I[i]]
   if(j>=0&&tags[I[i+1]]===j&&tags[I[i+2]]===j){
     const edges=loops[j]
     for(let h=0;h<3;h++){
       const a=I[i+h],b=I[i+(h+1)%3]
       if(!edges.delete(b*p.count+a))edges.set(a*p.count+b,[a,b])
     }
     covered.push(I[i],I[i+1],I[i+2])
   }else below.push(I[i],I[i+1],I[i+2])
 }
 g.setIndex([...below,...covered])
 g.userData.sections=[below.length,covered.length]
 g.setDrawRange(0,below.length)
 for(let i=0;i<loops.length;i++){
   const edge=new Map(loops[i].values()),rim=[]
   let v=edge.keys().next().value
   while(edge.has(v)){
     rim.push(v)
     const k=edge.get(v)
     edge.delete(v);v=k
   }
   if(v!==rim[0]||edge.size||rim.length<20)throw Error('Incomplete ear border')
   pinna(f,body,rim,areas[i])
 }
}

function pinna(f,body,rim,{s,ear}){
 const count=68,rows=58,base=f.points.length/3
 const area=metals.ash
 const roll=t=>.54-.31*smoothstep(t,.05,.74)+.143*smoothstep(t,.76,1.)
 const nape=u=>.933*smoothstep(u,.018,.314)+.067*smoothstep(u,.314,.681)
 function cup(a,t){
   const h=sin(a),c=cos(a),yaw=roll(t)
   const x=81+16*sin(t*PI)-51*smoothstep(t,.631,1.)
   const z=-865-37*t-15*sin(PI*t)
   const height=2148+177*t-16*t**4
   const k=1.-smoothstep(t,.384,1.008)**2
   const wide=(23.5+17.2*smoothstep(t,0,.202)+7.8*sin(PI*t))*k**.45
   const thick=(21.3+19.8*smoothstep(t,.014,.283)-21.8*smoothstep(t,.286,.843))*k**.46
   const sink=smoothstep(t,.048,.32)*(1.-smoothstep(t,.782,.966))
   const bowl=pow(max(c,0),3.28)
   const edge=smoothstep(c,.005,.524)*(1-smoothstep(c,.521,.821))
   const w=h*wide*(1.+.071*sin(t*PI)*h)-.047*c*wide
   const l=thick*(c-1.585*sink*bowl+.237*sink*edge+.092*h*sink)
   const dx=w*cos(yaw)+l*sin(yaw),dz=w*sin(yaw)-l*cos(yaw)
   const y=height-.734*dx*(1.-smoothstep(t,.022,.373))+.194*dx*smoothstep(t,.676,.97)
   const recess=sink*smoothstep(c,.073,.922)
   return {at:[(x+dx)*s,y,z+dz],recess,lip:sink*edge,t}
 }
 f.bind(ear.name,undefined,'Head');f.zone=8
 const mark=(i,h)=>{
    f.frames[4*i]=h.recess;f.frames[4*i+1]=h.lip;f.frames[4*i+2]=h.t
    const w=nape(h.t)
    f.weights[4*i]=w;f.weights[4*i+1]=1.-w
 }
 const records=[]
 f.grid(count,rows,(i,j,u,v)=>{
   const h=cup(TAU*u,v)
   records.push(h)
   return [h.at,area]
 },true,s>0)
 records.forEach((h,i)=>mark(base+i,h))
 const top=base+(rows-1)*count
 for(let i=1;i<count-1;i++){
   const a=top+i
   if(s>0)f.indices.push(top,a,a+1)
   else f.indices.push(top,a+1,a)
 }
 f.bind('Head')
 const outer=f.points.length/3
 bridge(f,body,rim,Array.from({length:count},(_,i)=>base+i),p=>V(p.x,-p.z,p.y),area)
 for(let i=outer;i<f.points.length/3;i++){
   f.frames[4*i]=0;f.frames[4*i+1]=0;f.frames[4*i+2]=0
 }
 // The long guard hairs point into the opening, leaving the top exposed.
 f.bind(ear.name,undefined,'Head')
 f.zone=9
 for(let i=0;i<228;i++){
   const side=i%2?1:-1
   const t=.131+.695*((.6180339*i)%1),a=side*(.732+.287*sin(1.817*i))
   const h=cup(a,t),yaw=roll(t),start=f.points.length/3
   const L=(9.17+6.84*cos(4.77*i))*(1.-.54*t)
   f.tube(Array.from({length:5},(_,j)=>{
     const v=j*.25
     const l=7.55*v*(1.76-.88*v)
     const u=-side*L*v*.78
     return [h.at[0]+s*(l*sin(yaw)+u*cos(yaw)),h.at[1]+v*L*.914,
       h.at[2]+u*sin(yaw)-l*cos(yaw),.32-.294*v**1.3]
   }),area,1,4)
   for(let k=start;k<f.points.length/3;k++)mark(k,h)
 }
}

export function listen(){
 const e=new T.Euler(),aim=new T.Quaternion(),q=new T.Quaternion()
 return ({s,ear,rest},pose,time,seed)=>{
   if(!pose)return
   const k=s<0?12:15
   const t=(time+5.65+seed*.729+.67*s)%3.74
   const flick=smoothstep(t,.21,.443)*(1.-smoothstep(t,.513,.842))
   const turn=-s*(.201*flick+.067*sin(4.2*time+seed*2.+s))
   aim.setFromEuler(e.set(pose[9],pose[10],pose[11])).invert()
   q.setFromEuler(e.set(pose[k],pose[k+1],pose[k+2]))
   ear.quaternion.copy(rest).multiply(aim).multiply(q)
     .multiply(q.setFromEuler(e.set(.119*flick,turn,s*(.027+.067*flick))))
 }
}
