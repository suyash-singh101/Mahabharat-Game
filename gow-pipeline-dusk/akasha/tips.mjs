import * as T from 'three'
import {follicles} from './surface.mjs'
import {filaments} from './filaments.mjs'
const {smoothstep}=T.MathUtils
const {sin,cos}=Math

// Multiple lengths of cards share one atlas. Several stop before reaching
// its feathered end. Close each lock around its centre line, before motion.
export function taper(g){
 const {position,uv}=g.attributes,attrs=[position,...(g.morphAttributes.position||[])]
 if(g.userData.tapered)return
 g.userData.tapered=true
 const center=new T.Vector3(),point=new T.Vector3()
 for(let i=0;i<position.count;){
  let end=i+1,width=1
  while(end<position.count&&uv.getY(end)>=uv.getY(end-1)-1e-6)end++
  while(i+width<end&&Math.abs(uv.getY(i+width)-uv.getY(i))<1.e-6)width++
  const count=(end-i)/width
  if(count>=9&&width>=3&&Number.isInteger(count)){
   const start=.815+.04*sin(i*13)
   for(let r=Math.floor(start*count);r<count;r++){
    const first=i+r*width
    const f=smoothstep(r/(count-1),start,1)
    for(const a of attrs){
     center.setScalar(0)
     for(let k=0;k<width;k++)center.add(point.fromBufferAttribute(a,first+k))
     center.multiplyScalar(1/width)
     for(let k=0;k<width;k++){
      point.fromBufferAttribute(a,first+k).lerp(center,f*.986)
      a.setXYZ(first+k,point.x,point.y,point.z)
     }
    }
   }
  }
  i=end
 }
}

// The authored brows are narrow paired edges with their own expression
// deltas. Treat their centrelines as guides for finer, irregular hairs.
export function browGroom(o,resources,face){
 const {position:p,uv}=o.geometry.attributes
 if(p.count%14||uv.getY(13)!==1)return
 const {strand,finish}=filaments('Abhimanyu • brows',[.016,.0078,.004],[.11,.068,.028],face)
 const tmp=new T.Vector3()
 const at=(a,i)=>new T.Vector3().fromBufferAttribute(a,i).lerp(tmp.fromBufferAttribute(a,i+1),.5)
 const surface=follicles(face)
 if(!face.userData.soldier)rootsAtPart(surface,face,o.parent,resources)
 for(let i=0;i<p.count;i+=14){
  const width=tmp.fromBufferAttribute(p,i+2).distanceTo(new T.Vector3().fromBufferAttribute(p,i+3))
  const line=Array.from({length:7},(_,k)=>at(p,i+k*2))
  for(const q of line)q.y+=.00211
  const roots=line.map(v=>surface(v.x,v.y))
  if(roots.some(a=>!a))continue
  for(let j=0;j<(i%4===0?3:2);j++){
   const hair=[],phase=i*.745+3.71*j
   for(let k=0;k<=6;k++){
    const q=roots[k].p.clone()
    const u=k/6
    q.x+=.00057*j*cos(phase)+.00051*u*sin(phase)
    q.y+=.00041*j*sin(phase)+.00087*u*cos(phase)
    q.z+=-.00016+.0018*sin(u*2.46)+.00019*cos(phase*2.)
    hair.push(q)
   }
   strand(hair,.000027+.51*width,j?.60:.81,.49+.48*cos(phase),(s,k)=>roots[s].morph[k],roots)
  }
 }
 const brows=finish()
 brows.userData.portraitPiece='eyebrows'
 o.visible=false
 o.parent.add(brows)
 resources.remember(brows.material)
}

// Fit the rear edge of the undercoat inside the neck. Only the free
// strands should cross the silhouette below the occipital bone.
export function undercoat(o){
 const g=o.geometry,p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const move=(1.-smoothstep(y,1.548,1.617))*(1.-smoothstep(z,-.048,-.016))
  p.setXYZ(i,x*(1.-.22*move),y+.023*move,z+.042*move)
 }
 p.needsUpdate=true
 g.computeVertexNormals()
 g.computeBoundingSphere()
 o.material.roughness=.93
 o.material.metalness=0
}

// Short tapered groups grow from the animated forehead into the long
// center part. Interpolate the attached root through every expression.
function rootsAtPart(surface,face,parent,resources){
 const {strand,finish}=filaments('Abhimanyu • roots',[.012,.007,.005],[.057,.035,.022],face,true)
 let seed=2473
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const {abs,pow}=Math
 for(let i=0;i<428;i++){
   const x=.119*rand()-.059
   const u=abs(x)/.06
   const flow=x>.009?1:-1
   const arc=1.732-.034*pow(u,3)+.0018*sin(x*221.)+.0014*sin(x*533.)
   const y=arc-.011*pow(rand(),1.72)
   const lean=(.004+.013*rand())*flow
   const wave=.004-.009*rand()
   for(let j=0;j<3;j++){
     const root=surface(x+.00072*rand(),y+.0013*rand())
     if(!root)continue
     const h=.007+.009*rand(),bend=wave+.002*rand(),span=.7+.57*rand()
     const curve=Array.from({length:9},(_,k)=>{
      const t=k*.125
      const v=root.p.clone()
      v.y+=t*(h-.007*u)+bend*sin(t*3.1)
      v.x+=t*lean*span+bend*sin(t*4.2)
      v.z+=.0003+t*.008-.28*t*abs(lean)*u+.0032*sin(t*2.19)
      return v
     })
     strand(curve,.000045+.000059*rand(),.52+.42*rand(),rand(),(_,k)=>root.morph[k])
   }
 }
 const mesh=finish()
 mesh.userData.portraitPiece='roots'
 parent.add(mesh)
 resources.remember(mesh.material)
}
