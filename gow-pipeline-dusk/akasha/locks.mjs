import {yieldTask,sliceBudget} from './loading.mjs'
import * as T from 'three'
import {filaments} from './filaments.mjs'
const {abs,sin,cos,min,max}=Math
const V=()=>new T.Vector3()

// The groom has two kinds of strips, ordered guides and individually
// unwrapped fragments at the temples. Keep the latter's UV islands intact.
export function paths(g){
 const {position,uv}=g.attributes
 const groups=[]
 for(let i=0;i<position.count;){
  let end=i+1,width=1
  while(end<position.count&&uv.getY(end)>=uv.getY(end-1)-1e-6)end++
  while(i+width<end&&abs(uv.getY(i+width)-uv.getY(i))<1.e-6)width++
  const count=(end-i)/width
  if(!Number.isInteger(count)||count<7||width<2)return
  groups.push({i,width,count})
  i=end
 }
 return groups
}

// Piecewise cubic through the original knots. Interpolate motion, normals,
// colour and the atlas together. Preserve the width and pin at the scalp.
export async function condition(g){
 const locks=paths(g)
 if(!locks)return
 const rate=3
 const count=locks.reduce((n,a)=>n+((a.count-1)*rate+1)*a.width,0)
 const src=[...Object.values(g.attributes),...g.morphAttributes.position]
 const arrays=src.map(a=>new a.array.constructor(a.itemSize*count))
 const tri=new Uint32Array(g.index.count*rate)
 let point=0,k=0
 const budget=sliceBudget()
 for(const lock of locks){
  if(budget())await yieldTask()
  const {i,width,count}=lock
  const size=(count-1)*rate+1
  for(let j=0;j<size;j++){
   const step=Math.min(count-2,Math.floor(j/rate)),t=j/rate-step
   const middle=i+step*width
   const q=t*t,v=q*t
   const a=-.5*v+q-.5*t,b=1.5*v-2.5*q+1,c=-1.5*v+2.*q+.5*t,d=.5*v-.5*q
   const left=max(i,middle-width),right=min(i+(count-1)*width,middle+width*2)
   const span=width
   for(let s=0;s<src.length;s++){
     const original=src[s].array,target=arrays[s],length=src[s].itemSize
     for(let h=0;h<span*length;h++){
      const u=middle*length+h
      let val=a*original[left*length+h]+b*original[u]+c*original[u+span*length]+d*original[right*length+h]
      if(src[s].normalized)val=max(0,min(255,val))
      target[point*length+h]=val
     }
   }
   if(j)for(let w=0;w<width-1;w++){
     const x=point+w-width
     tri[k++]=x;tri[k++]=x+1;tri[k++]=x+width
     tri[k++]=x+1;tri[k++]=x+width+1;tri[k++]=x+width
   }
   point+=width
  }
 }
 if(k!==tri.length||point!==count)throw Error('Hair guide topology changed')
 src.forEach((a,j)=>{
   a.array=arrays[j]
   a.count=count
 })
 g.setIndex(new T.BufferAttribute(tri,1))
 g.normalizeNormals()
 g.computeBoundingSphere()
}

// The thread guides define the airflow. Derive smaller neighbours with
// slightly different phases and diameters without displacing the roots.
export function separateHair(o,resources){
 const g=o.geometry,p=g.attributes.position
 const groups=paths(g)
 if(!groups?.every(a=>a.width===2))return
 const {strand,finish}=filaments('Combed ends',[.014,.008,.006],[.127,.092,.061],o)
 const copy=(a,i)=>V().fromBufferAttribute(a,i)
 for(const {i,width,count} of groups){
  const k=i+width*Math.floor(count*.5)
  const span=copy(p,k).distanceTo(copy(p,k+1))
  const frequency=span>.000156?2:1
  const bend=sin(i*1.712)
  for(let j=0;j<frequency;j++){
    const q=frequency===1?.5:.12+.76*j
    const curve=[],shapes=g.morphAttributes.position.map(()=>[])
    for(let r=0;r<count;r++){
     const id=i+width*r,t=r/(count-1)
     const v=copy(p,id)
     const arc=copy(p,id+1).sub(v)
     v.addScaledVector(arc,q)
     if(j>0){
       const wind=.00114*t*(1.41+bend)
       v.x+=wind*cos(t*10.+i)
       v.z+=wind*sin(t*7.+i)
       v.y+=wind*.47*cos(t*7.7-i)
     }
     curve.push(v)
     g.morphAttributes.position.forEach((a,z)=>shapes[z].push(copy(a,id).lerp(copy(a,id+1),q)))
    }
    const w=(frequency>1?.000114:.000074)*(.91+.25*cos(i*.451+j*17.))
    strand(curve,w,.86+.11*bend,.52+.39*cos(i*7.2+j),(s,k)=>shapes[k][s])
  }
 }
 const hair=finish()
 hair.userData.portraitPiece='silhouette'
 hair.renderOrder=1
 resources.remember(hair.material)
 o.parent.add(hair)
 o.visible=false
}

