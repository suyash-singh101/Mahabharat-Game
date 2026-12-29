// Fit a pair of cubic lid splines to each portrait. Each knot is a
// barycentric attachment, so it sees the off-GPU fields AND the original
// morphs. The lookup is in skull space, never on the rotating eyeball.
import {clamp} from './math.mjs'
const count=33,radius=16.74,half=12.24
const {abs,max,min,sqrt}=Math
const at=i=>((i/(count-1))*2-1)*half
export function aperture(face){
 const g=face.geometry,attr=g.attributes.position
 const native=face.isSkinnedMesh&&face.skeleton.bones.some(b=>b.name==='JoHead1')
 const sign=native?-1:1,scale=1000/(native?1.085:1)
 const y0=native?.111765703:0,z0=native?-.010651681:0
 const targets=g.morphAttributes.position
 const blink=targets[face.morphTargetDictionary.Blink]
 const mask=new Array(attr.count)
 for(let i=0;i<attr.count;i++){
   const rawX=attr.getX(i)*sign*scale-2
   const side=rawX>0?1:-1
   const x=rawX-side*31.62
   const y=(attr.getY(i)-y0)*scale-1570.71
   const z=(attr.getZ(i)-z0)*sign*scale-72.85
   if(abs(x)>18||y< -11||y>8.5||z<2.2)continue
   mask[i]={i,x,y,z,side,d:sqrt(x*x+y*y+z*z)-radius,blink:blink.getY(i)*scale}
 }
 function cut(a,b){
   const u=a.d/(a.d-b.d)
   return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,b:a.blink+(b.blink-a.blink)*u,a:a.i,i:b.i,u}
 }
 const ids=g.index.array
 const rows=Array.from({length:4},()=>Array(count))
 for(let i=0;i<ids.length;i+=3){
   const tri=[mask[ids[i]],mask[ids[i+1]],mask[ids[i+2]]]
   if(!tri[0]||!tri[1]||!tri[2])continue
   const cuts=[]
   for(let j=0;j<3;j++){
     const a=tri[j],b=tri[(j+1)%3]
     if((a.d>=0)!==(b.d>=0))cuts.push(cut(a,b))
   }
   if(cuts.length!==2)continue
   const [a,b]=cuts
   for(let j=0;j<count;j++){
     const x=at(j)
     if((a.x>x)===(b.x>x))continue
     const u=(x-a.x)/(b.x-a.x)
     const y=a.y+(b.y-a.y)*u,top=a.b+(b.b-a.b)*u<-.16
     const col=rows[(tri[0].side<0?0:2)+(top?0:1)]
     if(col[j]&&col[j].y<y)continue
     const indices=[a.a,a.i,b.a,b.i]
     const coeff=[(1-u)*(1-a.u),(1-u)*a.u,u*(1-b.u),u*b.u]
     const sample=t=>{
       let sum=0
       for(let k=0;k<4;k++)sum+=coeff[k]*t.getY(indices[k])
       return sum*scale
     }
     col[j]={y,indices,coeff,dy:targets.map(sample)}
   }
 }
 const shelf=rows.map(r=>Array.from(r,(q,j)=>{
   if(q)return q
   for(let d=1;d<count;d++)if(r[j-d]||r[j+d])return r[j-d]||r[j+d]
   return null
 }))
 const values=new Float32Array(4*count)
 const raw=new Float32Array(count)
 function update(){
   const pos=face.geometry.attributes.position.array
   const w=face.morphTargetInfluences
   for(let c=0;c<4;c++){
     const row=shelf[c]
     for(let i=0;i<count;i++){
       const v=row[i]
       if(!v){raw[i]=(c%2?-4.7:3.1)*(1-at(i)**2/170);continue}
       let y=0
       for(let k=0;k<4;k++)y+=v.coeff[k]*(pos[3*v.indices[k]+1]-y0)
       y=y*scale-1570.71
       for(let j=0;j<w.length;j++)y+=w[j]*v.dy[j]
       raw[i]=clamp(y,-9,7)
     }
     for(let i=0;i<count;i++){
       values[4*i+c]=.635*raw[i]+.1825*(raw[max(0,i-1)]+raw[min(count-1,i+1)])
     }
   }
 }
 update()
 return {values,update,coverage:rows.map(r=>r.filter(Boolean).length)}
}

export const margins=/* glsl */`
uniform vec4 flRim[33];
vec2 flLids(float x,float side){
 float u=clamp((x+12.24)*(32./24.48),0.,31.999);
 int k=int(u);float f=fract(u);
 vec4 a=flRim[max(0,k-1)],b=flRim[k],c=flRim[k+1],d=flRim[min(32,k+2)];
 vec4 edge=b+.5*f*((c-a)+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a)));
 return side>0.?edge.zw:edge.xy;
}
`
