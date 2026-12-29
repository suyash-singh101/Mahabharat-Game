// The two canthi blend the shallow tarsal surface into the much steeper
// nasal bridge and temple. Diffuse their curvature across adjacent skin
// triangles, pinning the wet edge, scleral side, eyebrows and rest pose.
import {ease,bell} from '../math.mjs'
const {min,max,abs,sqrt}=Math
export function corners(rows,I,sy,py){
 const links=new Map(),use=[]
 for(const v of rows){
   const temporal=bell(v.x-12.1,3.1),nasal=bell(v.x+11.8,3.36)
   const force=(.78*temporal+nasal)*ease(v.arc,.04,1.05)*ease(v.y,-10.8,-5.1)*ease(v.b,.001,.22)
   if(force>.012&&v.y<1.5){
     const link={j:v.j,index:v.index,force,near:[],mix:0,weight:0,z:0}
     links.set(v.index,link);use.push(link)
   }
 }
 for(let t=0;t<I.length;t+=3){
   for(let h=0;h<3;h++){
     const e=links.get(I[t+h])
     if(e)e.near.push(I[t+(h+1)%3])
   }
 }
 return (xyz,buf,gain,passes)=>{
   if(gain<.0005||passes===0)return
   for(const e of use){
     const i=e.index,X=xyz[i],Y=xyz[i+1]
     const y=1570.71-(Y-py)/sy
     e.mix=gain*e.force*ease(y,-9.,-3.78)*(1-ease(y,.08,1.52))
     e.z=xyz[i+2]
     if(e.mix<.002||e.near.length<3){e.mix=0;continue}
     // Inverse-length weights in posed socket projection. Include a
     // little depth to avoid coupling the two sides of the fold.
     const a=e.near
     if(!e.weights)e.weights=new Float64Array(a.length)
     const w=e.weights
     w.fill(0)
     let total=0
     for(let j=0;j<a.length;j++){
       const q=a[j],dx=1e3*(xyz[q]-X),dy=1e3*(xyz[q+1]-Y)
       const dz=1e3*(xyz[q+2]-e.z)
       const k=1/sqrt(.048+dx*dx+dy*dy+.18*dz*dz)
       w[j]=k;total+=k
     }
     e.weight=min(.81,e.mix)/total
   }
   for(let it=0;it<passes;it++){
     for(const e of use){
       if(!e.mix)continue
       const z=xyz[e.index+2],a=e.near,w=e.weights
       let delta=0
       for(let k=0;k<a.length;k++)delta+=w[k]*(xyz[a[k]+2]-z)
       const z1=z+delta*e.weight
       xyz[e.index+2]=e.z+max(-.00137,min(.00137,z1-e.z))
     }
   }
   for(const e of use)buf[e.j+2]+=xyz[e.index+2]-e.z
 }
}
