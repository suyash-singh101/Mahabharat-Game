import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,UP,FORWARD,rotate} from './hold.mjs'
import {basis,framePoint} from './fragments.mjs'
import {clamp,mix,smooth,random,tau} from './math.mjs'

const {abs,max,min,sin,cos,PI,floor,atan2,sqrt}=Math
const localMatrix=(parent,o)=>parent.matrixWorld.clone().invert().multiply(o.matrixWorld)
const projections=Array.from({length:26},(_,i)=>{
 const h=2*i/25-1,r=sqrt(1-h*h)
 return vec(r*cos(i*2.4),h,r*sin(i*2.4))
})

// Reuse the vertex attributes of the real gear, including inlay and
// stitching. Triangles belong to one fragment only. The cut is ragged,
// with a separate boss or axle through the centre of the break.
export function fracture(parent,source,kind,soil){
 const root=new T.Group()
 root.name='Fragments • '+kind;parent.add(root)
 const blade=kind==='sword',rim=kind==='wheel'
 const count=blade?2:rim?10:7
 const parts=Array.from({length:count},(_,i)=>{
   const mesh=new T.Group()
   mesh.name=kind+' • '+(i+1)
   root.add(mesh)
   return {mesh,centre:vec(),maxima:projections.map(()=>vec()),scores:projections.map(()=>-Infinity),samples:0}
 })
 function choose(x,y){
   const r=x*x+y*y
   if(r<(rim?.151:.082)**2)return count-1
   const angle=atan2(y,x)+.117+(rim?.051:.117)*sin(12*r+4*y)
   return floor(((angle/tau+1)%1)*(count-1))
 }
 source.updateWorldMatrix(true,true)
 const v=vec()
 source.traverse(o=>{
   if(!o.isMesh||!o.visible)return
   const rel=localMatrix(source,o)
   const {geometry:g}=o,a=g.index,p=g.attributes.position
   const vertices=Array.from({length:p.count},(_,i)=>vec().fromBufferAttribute(p,i).applyMatrix4(rel))
   const indices=parts.map(()=>[])
   const bladeSection=blade&&vertices.some(p=>p.y>.48)
   const id=k=>a?a.getX(k):k
   for(let j=0;j<(a?.count??p.count);j+=3){
     const i=id(j),b=id(j+1),c=id(j+2)
     v.copy(vertices[i]).add(vertices[b]).add(vertices[c]).multiplyScalar(1/3)
     const dest=blade?Number(bladeSection):choose(v.x,v.y)
     indices[dest].push(i,b,c)
   }
   for(const [k,list]of indices.entries()){
     if(!list.length)continue
     const item=parts[k]
     const shell=new T.BufferGeometry()
     for(const name in g.attributes)shell.setAttribute(name,g.attributes[name])
     shell.setIndex(list)
     const piece=new T.Mesh(shell,o.material)
     piece.name=o.name;piece.castShadow=piece.receiveShadow=true
     piece.renderOrder=o.renderOrder
     rel.decompose(piece.position,piece.quaternion,piece.scale)
     item.mesh.add(piece)
     for(const index of new Set(list)){
       const p=vertices[index]
       item.centre.add(p);item.samples++
       for(let j=0;j<projections.length;j++){
         const value=p.dot(projections[j])
         if(value>item.scores[j]){item.scores[j]=value;item.maxima[j].copy(p)}
       }
     }
   }
 })
 for(const part of parts){
   if(!part.samples)continue
   const {mesh,centre,samples,maxima}=part
   centre.divideScalar(samples)
   for(const o of mesh.children)o.position.sub(centre)
   for(const p of maxima)p.sub(centre)
 }
 let cut=-1
 function reset(){cut=-1;root.visible=false}
 function launch(time,impulse,origin=basis(source)){
   if(cut>=0)return
   cut=time;root.visible=true
   const rng=random(rim?1113:blade?183:731)
   for(const [i,item] of parts.entries()){
     const {centre,mesh}=item
     if(!item.samples)continue
     const pos=framePoint(origin,centre)
     const q=origin.q.clone()
     mesh.scale.copy(origin.scale)
     const sign=i%2?-1:1
     const radial=pos.clone().sub(origin.p).normalize()
     const v=radial.multiplyScalar((.781+1.821*rng())*(rim?1.21:1))
     v.addScaledVector(impulse,.74+.886*rng())
     v.y+=1.328+rng()*2.357
     if(blade&&i===1){v.multiplyScalar(1.14);v.y+=.613}
     const axis=vec(.641-rng(),.423-rng(),sign*(.344+.963*rng())).normalize()
     const spin=(7.22+10.21*rng())*(rim?.72:1)
     let t=.57
     for(let j=0;j<4;j++){
       const h=pos.y-soil(pos.x+t*v.x,pos.z+t*v.z)-.041
       t=(v.y+sqrt(max(0,v.y*v.y+19.62*h)))/9.81
     }
     const bounce=.061+.112*rng()
     const decay=t+bounce
     const stop=q.clone().premultiply(quat().setFromAxisAngle(axis,spin*decay))
     const normal=rotate(FORWARD,stop)
     const upright=UP.clone().multiplyScalar(normal.y<0?-1:1)
     stop.premultiply(quat().setFromUnitVectors(normal,upright))
     item.release={pos,q,v,axis,spin,stop,t,bounce,delay:blade&&!i?.36:0}
   }
 }
 const floorDir=vec(),inv=quat()
 function draw(time){
   if(cut<0)return
   root.visible=true
   for(const part of parts){
     if(!part.release)continue
     const {mesh,maxima,centre}=part
     const {pos,q,v,axis,spin,stop,t,bounce,delay}=part.release
     const age=time-cut-delay
     if(age<=0&&delay){
       const init=basis(source)
       pos.copy(framePoint(init,centre));q.copy(init.q)
       mesh.position.copy(pos);mesh.quaternion.copy(q)
       continue
     }
     const u=max(0,age)
     const slide=min(1,max(0,(u-t)/(.181+2*bounce)))
     const dx=min(u,t)+(.058+.742*bounce)*(2-slide)*slide
     const k=smooth(u,t,t+2*bounce)
     mesh.position.copy(pos).addScaledVector(v,dx)
     mesh.quaternion.setFromAxisAngle(axis,spin*(min(t,u)+bounce*(2*k-k*k))).multiply(q).slerp(stop,k)
     const height=soil(mesh.position.x,mesh.position.z)
     // The lowest point of each spinning section, rather than its centre,
     // contacts the terrain. The remaining horizontal speed skids away.
     floorDir.copy(UP).applyQuaternion(inv.copy(mesh.quaternion).invert()).multiply(mesh.scale)
     let low=.004
     for(const corner of maxima)low=max(low,-floorDir.dot(corner))
     const y=pos.y+v.y*u-4.905*u*u
     const hop=clamp((u-t)/(2*bounce))
     mesh.position.y=max(height+low+.004+4*hop*(1-hop)*bounce*.793,y)
   }
 }
 reset()
 return {launch,draw,reset,parts,root,get active(){return cut>=0}}
}
