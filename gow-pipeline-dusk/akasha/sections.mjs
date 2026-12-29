// Plane sections of a closed coat. Sample the first or last crossing in
// each direction to wrap a band around the animal, including the throat
// where a single ray would continue on through the entire neck.
import * as T from 'three'
const {cos,sin,abs,min,max}=Math
const V=(...p)=>new T.Vector3(...p)
export function clothier(geometry){
 const p=geometry.attributes.position,I=geometry.index.array
 const pos=Array.from({length:p.count},(_,i)=>V().fromBufferAttribute(p,i).multiplyScalar(1000))
 const ticks=new Float32Array(p.count)
 return (origin,top,right=V(1,0,0))=>{
  const normal=right.clone().cross(top).normalize()
  const C=origin.dot(normal),segments=[]
  for(let i=0;i<p.count;i++)ticks[i]=pos[i].dot(normal)-C
  const point=V()
  for(let i=0;i<I.length;i+=3){
    const a=ticks[I[i]],b=ticks[I[i+1]],c=ticks[I[i+2]]
    if(min(a,b,c)>0||max(a,b,c)<=0)continue
    const ends=[]
    for(let k=0;k<3;k++){
      const u=I[i+k],v=I[i+(k+1)%3]
      if((ticks[u]>0)===(ticks[v]>0))continue
      point.lerpVectors(pos[u],pos[v],ticks[u]/(ticks[u]-ticks[v])).sub(origin)
      ends.push(point.dot(right),point.dot(top))
    }
    segments.push(ends)
  }
  return (angle,outer=false,offset=0)=>{
    const x=sin(angle),y=cos(angle)
    let best=outer?0:1e5
    for(const [a,b,c,d] of segments){
      const u=a*y-b*x,v=c*y-d*x
      if(u*v>0||abs(v-u)<.000001)continue
      const r=(x*(v*a-u*c)+y*(v*b-u*d))/(v-u)
      if(r>0)best=outer?max(best,r):min(best,r)
    }
    if(best===0||best===1e5)throw Error('No crossing in plane '+[origin.toArray(),angle])
    const n=V().addScaledVector(right,x).addScaledVector(top,y)
    return [origin.clone().addScaledVector(n,best+offset),n,best]
  }
 }
}
