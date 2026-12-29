// Reconstruct the 120 Hz marker tracks once. A moving point needs a
// position and one signed velocity increment for continuous playback.
import * as T from 'three'
export async function waterCache(){
 const url='/gow-pipeline-dusk/assets/Akasha/Rain.bin'
 const res=await fetch(T.DefaultLoadingManager.resolveURL(url))
 if(!res.ok)throw Error('Could not load water tracks '+res.status)
 const body=new Response(res.body.pipeThrough(new DecompressionStream('gzip')))
 const file=new DataView(await body.arrayBuffer())
 let at=0
 function word(){at+=4;return file.getUint32(at-4,true)}
 function decode(){
   const n=word(),count=word(),start=[],length=[],write=[]
   let sum=0
   for(let j=0;j<n;j++){
     start.push(sum);write.push(sum)
     const total=word()
     sum+=total;length.push(total)
   }
   const pos=new Int16Array(3*sum),vel=new Int8Array(3*sum),tag=new Uint8Array(sum)
   const q=[0,0,0]
   for(let j=0;j<count;j++){
     const a=file.getUint8(at++),b=file.getUint8(at++)
     for(let k=0;k<3;k++){q[k]=file.getInt16(at,true);at+=2}
     for(let t=a;t<b;t++){
       const atMarker=write[t]++
       const offset=3*atMarker
       tag[atMarker]=((j*2654435761)>>>24)
       for(let k=0;k<3;k++){
         pos[offset+k]=q[k]
         const d=file.getInt8(at++)
         vel[offset+k]=d;q[k]+=d*12
       }
     }
   }
   if(!write.every((v,j)=>v===start[j]+length[j]))throw Error('Damaged water tracks')
   const position=new T.BufferAttribute(pos,3),velocity=new T.BufferAttribute(vel,3)
   return {n,start,length,position,velocity,tag:new T.BufferAttribute(tag,1,true)}
 }
 const clips=[decode(),decode(),decode()]
 if(at!==file.byteLength)throw Error('Unexpected marker count')
 return clips
}
