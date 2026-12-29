// Only for the CPU side of the lab. Newer casts keep the 11 deltas per
// lash centreline in an RGBA texture rather than vertex morph attributes.
// The GPU must continue to apply exactly one copy, on either cast.
import {BufferAttribute} from 'three'
const cache=new WeakMap()
export function positions(mesh){
 const {geometry:g,material:m}=mesh
 const attr=g.morphAttributes.position
 if(attr?.length||mesh.userData.portraitPiece!=='cilia')return attr
 const tex=m.uniforms?.follicles?.value
 const n=m.defines?.EXPRESSIONS
 if(!tex||!n)throw Error('Unrecognised eyelash binding on '+mesh.name)
 if(cache.has(tex))return cache.get(tex)
 const count=g.attributes.position.count,station=g.attributes.follicle
 const {data}=tex.image
 const out=Array.from({length:n},()=>new BufferAttribute(new Float32Array(count*3),3))
 for(let i=0;i<count;i++){
   const p=station?station.getX(i):i>>1
   const first=p*n
   if(first<0||4*(first+n)>data.length)throw Error('Invalid eyelash station')
   for(let k=0;k<n;k++){
     const a=4*(first+k)
     out[k].setXYZ(i,data[a],data[a+1],data[a+2])
   }
 }
 cache.set(tex,out)
 return out
}

// Brows already ride one skin anchor per strand. Cancel the second,
// station-by-station delta in packed grooms, including shade-only views.
// Work in socket space, without changing the host material or its weights.
export function counterGroom(mesh){
 const {geometry:g,material:m}=mesh
 const data=m.uniforms?.follicles?.value?.image?.data,n=m.defines?.EXPRESSIONS
 if(!data||!n||g.morphAttributes.position?.length)return null
 const {follicle:f,position:p}=g.attributes
 const count=Math.floor(data.length/(4*n)),table=new Float32Array(count*3)
 return a=>{
   const W=mesh.morphTargetInfluences
   for(let i=0;i<count;i++){
     let x=0,y=0,z=0
     for(let l=0;l<n;l++){
       const w=W[l]
       if(!w)continue
       const k=4*(i*n+l)
       x+=w*data[k];y+=w*data[k+1];z+=w*data[k+2]
     }
     table[i*3]=x;table[i*3+1]=y;table[i*3+2]=z
   }
   for(let i=0;i<p.count;i++){
     const k=(f?f.getX(i):i>>1)*3
     a[i*3]-=table[k];a[i*3+1]-=table[k+1];a[i*3+2]-=table[k+2]
   }
 }
}
