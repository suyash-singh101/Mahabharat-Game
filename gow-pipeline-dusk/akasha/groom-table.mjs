import {yieldTask} from './loading.mjs'
import * as T from 'three'
import {paths} from './locks.mjs'

const {max,min,floor,exp,abs}=Math
const V=()=>new T.Vector3()
const {toHalfFloat}=T.DataUtils
export const steps=44
const pitch=(steps+1)*6
const centre=new T.Vector3(0,1.676,-.012)
const cache=new Map()
const clamp=x=>max(0,min(x,1))

// Accumulate the density of each lock, then sweep optical depth along
// the six axes. The groom has two small wind expressions. Evaluate this
// broad self-shadow in its moving rest frame, before any view-dependent
// thinning of individual fibres. Coverage survives all distance levels.
async function fibreDensity(samples){
 const width=68,layer=width*width,n=layer*width
 const air=new Float32Array(n)
 const direction=new Float32Array(n*6)
 const cells=181,mid=width*.5
 function index(x,y,z){
   return min(width-2,max(1,floor(mid+x*cells)))+
    min(width-2,max(1,floor(mid+y*cells)))*width+
    min(width-2,max(1,floor(mid+z*cells)))*layer
 }
 for(let i=0;i<samples.length;i+=pitch*4){
   for(let j=i;j<i+pitch*4;j+=24){
     const count=1+2*Math.ceil(samples[j+3]*cells)
     const mass=.098*min(1.,samples[j+3]*cells*2.)
     for(let k=0;k<count;k++){
       const t=(k+.5)*2/count-1.
       const q=index(samples[j]+samples[j+4]*t,samples[j+1]+samples[j+5]*t,samples[j+2]+samples[j+6]*t)
       air[q]+=mass
     }
   }
 }
 for(let z=0,q=0;z<width;z++)for(let y=0;y<width;y++)for(let x=0;x<width;x++,q++){
   const a=(x-mid+.5)/(cells*.082),b=(y-mid+.5)/(cells*.093),c=(z-mid+.5)/(cells*.091)
   if(a*a+b*b+c*c<1)air[q]+=3.
 }
 await yieldTask()
 for(const [axis,step]of [1,width,layer].entries()){
   for(const sign of [-1,1]){
     await yieldTask()
     const offset=axis+(sign>0?0:3)
     // The padded border contains no hair. Start a new ray there.
     let depth=0
     for(let k=0;k<width;k++)for(let j=0;j<width;j++){
       depth=0
       let q=axis===0?j*width+k*layer:axis===1?j+k*layer:j+k*width
       if(sign>0)q+=(width-1)*step
       for(let i=0;i<width;i++,q-=step*sign){
         direction[q*6+offset]=exp(-depth-.36*air[q])
         depth+=air[q]
       }
     }
   }
 }
 for(let i=0;i<samples.length;i+=24){
   const q=index(samples[i],samples[i+1],samples[i+2])
   let total=0
   for(let axis=0;axis<3;axis++){
     const j=6*q+axis
     // Dilate one voxel to capture edge transmission on a curved lock.
     const around=k=>(4*direction[k]+direction[k+6]+direction[k-6]+direction[k+6*width]+direction[k-6*width]+direction[k+6*layer]+direction[k-6*layer])*.1
     const up=around(j),down=around(j+3)
     samples[i+20+axis]=up-down
     total+=up+down
   }
   samples[i+23]=total/6
 }
}

// One half-float row for each ordered guide. Preserve the actual parting,
// crown, curl and two animated shapes of the source. Work relative to the
// head centre, so quantization near the top of the skull stays submillimetre.
export async function groomTable(locks){
 const ordered=locks.map(o=>[o.geometry,paths(o.geometry)]).filter(([,p])=>p)
 const sig=ordered.map(([g,rows])=>g.attributes.position.count+'_'+rows.length+'_'+g.attributes.position.getX(0)).join('/')
 if(cache.has(sig))return cache.get(sig)
 const count=ordered.reduce((s,[,a])=>s+a.length,0)
 const samples=new Float32Array(pitch*4*count)
 const pos=V(),edge=V(),normal=V(),tangent=V(),prior=V(),a=V(),b=V(),c=V(),d=V(),m=V()
 const bands=[]
 let next=0
 for(const [g,guides] of ordered){
   const {position:p}=g.attributes
   const [breeze,lift]=g.morphAttributes.position
   for(const {i,width,count:n}of guides){
     const j=next*pitch*4
     const left=floor((width-1)*.5),right=width-1-left
     function row(dst,attr,k){
       const start=i+k*width
       return dst.fromBufferAttribute(attr,start+left).lerp(b.fromBufferAttribute(attr,start+right),.5)
     }
     function sample(dst,attr,k,t){
       return row(dst,attr,k).lerp(row(c,attr,k+1),t)
     }
     const distance=new Float32Array(n)
     row(a,p,0)
     for(let r=1;r<n;r++){
       row(d,p,r)
       distance[r]=distance[r-1]+a.distanceTo(d)
       a.copy(d)
     }
     const length=distance[n-1]
     let peak=0,cover=0
     for(let r=0,k=0;r<=steps;r++){
       const at=length*r/steps
       while(k+2<n&&at>distance[k+1])k++
       const t=clamp((at-distance[k])/max(1.e-7,distance[k+1]-distance[k]))
       sample(pos,p,k,t).sub(centre)
       const l=i+k*width
       const v=l+width-1
       edge.fromBufferAttribute(p,v).lerp(b.fromBufferAttribute(p,v+width),t)
         .sub(a.fromBufferAttribute(p,l).lerp(b.fromBufferAttribute(p,l+width),t)).multiplyScalar(.5)
       const radius=max(.000013,edge.length()),address=j+r*24
       peak=max(peak,radius)
       pos.toArray(samples,address);samples[address+3]=radius
       edge.toArray(samples,address+4)
       sample(m,breeze,k,t).toArray(samples,address+12)
       sample(m,lift,k,t).toArray(samples,address+16)
       cover+=radius
     }
     for(let r=0;r<=steps;r++){
       const q=j+24*r
       tangent.fromArray(samples,min(j+24*steps,q+24)).sub(pos.fromArray(samples,max(j,q-24))).normalize()
       pos.fromArray(samples,q)
       edge.fromArray(samples,q+4)
       normal.crossVectors(edge,tangent).normalize()
       const s=normal.dot(pos)
       // A turning curl can cross the tangent plane of the head.
       // Preserve its frame across that crossing.
       if((r===0?s:normal.dot(prior))<0)normal.negate()
       prior.copy(normal)
       normal.toArray(samples,q+8)
       samples[q+7]=tangent.x;samples[q+11]=tangent.y;samples[q+15]=tangent.z
       samples[q+19]=clamp(1-abs(s)*7.5)
     }
     bands.push({id:next++,length,peak,cover:cover/(steps+1)})
   }
 }
 await yieldTask()
 await fibreDensity(samples)
 await yieldTask()
 const data=new Uint16Array(samples.length)
 for(let i=0;i<data.length;i++)data[i]=toHalfFloat(samples[i])
 const result={data,width:pitch,count,bands}
 cache.set(sig,result)
 return result
}
