import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,rotate,UP} from './hold.mjs'
import {clamp,smooth,mix,random} from './math.mjs'

const {sin,cos,min,max,floor,PI,exp}=Math
export const at=o=>o.getWorldPosition(vec())
export const rotation=o=>o.getWorldQuaternion(quat())
export const basis=o=>({p:at(o),q:rotation(o),scale:o.getWorldScale(vec())})
export const framePoint=(frame,point)=>point.clone().multiply(frame.scale??vec(1,1,1)).applyQuaternion(frame.q).add(frame.p)
export const axis=yaw=>vec(sin(yaw),0,cos(yaw))
export const turnAround=p=>axis(p.yaw)
export const place=(o,p,q)=>{o.position.copy(p);o.quaternion.copy(q);return o}
export const terrain=(soil,p,height=0)=>vec(p.x,soil(p.x,p.z)+height,p.z)
export function landing(o,init,u,landing,angle,spin=0,up=1.41,when=.88){
 const k=clamp(u/when),slice=smooth(k,.012,1)
 const arc=4*k*(1-k)*up
 const point=init.p.clone().lerp(landing,k)
 point.y+=arc
 const q=init.q.clone().slerp(angle,slice)
 q.multiply(turn(0,2*PI*spin*(2*k-k*k),0))
 place(o,point,q)
 if(init.scale)o.scale.copy(init.scale)
}
export function tumble(o,init,u,velocity,spin,gravity=9.81,pivot=vec()){
 const p=framePoint(init,pivot).addScaledVector(velocity,u)
 p.y-=.5*gravity*u*u
 const q=init.q.clone().premultiply(turn(spin.x*u,spin.y*u,spin.z*u))
 if(init.scale)o.scale.copy(init.scale)
 p.sub(rotate(pivot.clone().multiply(o.scale),q))
 place(o,p,q)
}

// Instanced wedges form a spray of splintered teak, pale horn or iron.
// The same seeded velocities are evaluated in a freeze, seek or replay.
export function fragments(cast){
 const {stage,soil}=cast.world
 const group=new T.Group()
 group.name='Shattered arms'
 stage.root.add(group)
 const stream=new Map(),flights=new Map()
 const m=new T.MeshStandardMaterial({roughness:.547,metalness:.163,side:T.DoubleSide})
 const g=new T.BufferGeometry()
 const raw=[-.48,-.32,-.5, .54,-.25,-.5, 0,.47,-.41, .13,.11,.698,
  -.48,-.32,-.5, .54,-.25,-.5, .13,.11,.698, 0,.47,-.41]
 g.setAttribute('position',new T.Float32BufferAttribute(raw,3))
 g.setIndex([0,2,1,0,1,3,1,2,3,4,6,7])
 g.computeVertexNormals()
 const chips=new T.InstancedMesh(g,m,480)
 chips.name='Ivory and wood'
 chips.frustumCulled=false
 chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
 chips.castShadow=chips.receiveShadow=true
 const palettes={
   horn:[0x792515,0xb56425,0xffca70,0x542410,0xffe7a5],
   teak:[0x733516,0x9e5223,0xac7137,0x41210e,0xe3a452],
   steel:[0xf9dc86,0x928776,0xe4d4b9,0x5d5251,0xe29e4f]
 }
 group.add(chips)
 const tmp=new T.Object3D(),rgb=new T.Color()
 function burst(key,t,point,dir,palette='teak',power=1,n=46){
   if(stream.has(key))return
   const rng=random(41+key.length*49+Math.floor(43*t))
   const colors=palettes[palette]
   const burst=[]
   for(let i=0;i<n;i++){
     const a=2*PI*rng(),k=power*(.53+.98*rng())
     const v=vec(sin(a)*3.27,1.49+rng()*3.54,cos(a)*3.36).multiplyScalar(k)
     v.addScaledVector(dir,(.26+1.19*rng())*power)
     const spin=vec(8+23*rng(),-14+28*rng(),8*rng())
     const w=.0025+k*.009*rng()
     const scale=vec(w*2.61,.953*w,(.014+.173*(rng()**2))*k)
     const shade=colors[floor(rng()*colors.length)]
     burst.push({v,spin,phase:a,scale,shade})
   }
   stream.set(key,{t,point:point.clone(),burst})
 }
 function shards(t){
   chips.count=0
   for(const cloud of stream.values()){
     const dt=t-cloud.t
     if(dt<0||dt>3.7)continue
     for(const item of cloud.burst){
       if(chips.count===chips.instanceMatrix.count)break
       const {v,phase,scale,spin,shade}=item
       tmp.position.copy(cloud.point).addScaledVector(v,dt)
       const bottom=soil(tmp.position.x,tmp.position.z)+scale.x*.51
       const y=tmp.position.y-4.918*dt*dt
       if(y<bottom-.33)continue
       tmp.position.y=max(bottom,y)
       tmp.rotation.set(spin.x*dt,spin.y*dt+phase,spin.z*dt)
       tmp.scale.copy(scale)
       tmp.updateMatrix()
       chips.setMatrixAt(chips.count,tmp.matrix)
       chips.setColorAt(chips.count++,rgb.setHex(shade))
     }
   }
   chips.visible=chips.count>0
   if(chips.visible){chips.instanceMatrix.needsUpdate=true;chips.instanceColor.needsUpdate=true}
 }
 // Store the point of release once. Lead the arrow to a live target,
 // finish there and keep its direction at impact if it lodges.
 function arrow(id,now,start,end,from,goal,{arc=.134,weight=1.34,linger=0,color=1,pierce=0}={}){
   const k=now-start
   if(k<0)return
   if(!flights.has(id)){
     const p=typeof from==='function'?from():from
     flights.set(id,{source:p.clone(),hit:null})
   }
   const bolt=flights.get(id)
   if(now>end+linger)return
   const u=clamp(k/(end-start))
   const axis=goal.clone().sub(bolt.source)
   const p=bolt.source.clone().lerp(goal,u)
   p.y+=4*u*(1-u)*arc
   axis.y+=4*(1-2*u)*arc
   axis.normalize()
   if(u===1){
     if(!bolt.hit)bolt.hit=axis.clone()
     axis.copy(bolt.hit)
     p.addScaledVector(axis,pierce)
   }
   cast.fx.shots.send(p,axis,u<1?color:0,weight)
   return p
 }
 function reset(){flights.clear();stream.clear();chips.visible=false;chips.count=0}
 reset()
 return {burst,shards,arrow,reset,group,stream,flights}
}
