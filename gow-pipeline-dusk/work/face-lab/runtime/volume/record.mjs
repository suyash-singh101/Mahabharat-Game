// Portable, offline, timestamped surface samples of the dense solve.
// No rendered pixels, tracked animation, morph replacements or camera data
// are played back. Channels & gaze are stored only to reject an incompatible
// take. Every frame still starts with the live, authored face performance.
const columns=['Blink','BrowFurrow','Guard','Flinch','Cry','Breath','Brace','Vigil','Squint','Release','Settle']
const metrics=['volume','minJ','maxJ','absJ','volumeRms','inversions','peak','mean','vmax','acceleration','compute','steps']
const MAGIC=0x43564635
const header=16,meta=2+columns.length+8+metrics.length
const {abs,min,max,round}=Math
const stride=n=>meta+n*2
const linear=(a,b,t)=>a+(b-a)*t
const factor=2048,stressScale=32768
// A fitting revision requires a new bake. The local identity samples are
// just for compatibility and are never used to generate the face.
function fitting(face){
 const g=face.geometry,p=g.userData.bindPosition||g.attributes.faceRest||g.attributes.position
 const code=[p.count,g.index.count]
 for(let j=1;j<64;j++){
   const i=Math.floor(p.count*j/64)*3
   for(let a=i;a<i+3;a++)code.push(round(p.array[a]*1e5))
 }
 return code.join(',')
}
export function record(actor,s){
 const {model,signature}=actor.rig.solver
 const stats=model.stats()
 if(stats.inversions||!Number.isFinite(stats.volume)||stats.minJ<=0)throw Error('Invalid volume at '+s.elapsed)
 const {n,delta,stress}=model
 const raw=new ArrayBuffer(stride(n)*4)
 const f=new Float32Array(raw),v=new Int16Array(raw,meta*4)
 let at=0
 f[at++]=s.elapsed;f[at++]=s.age??s.time
 for(const k of columns)f[at++]=actor.current.source[k]||0
 for(const eye of actor.eyes){eye.quaternion.toArray(f,at);at+=4}
 for(const k of metrics)f[at++]=stats[k]||0
 let error=0
 for(let i=0;i<n;i++){
   for(let j=0;j<3;j++){
     const d=delta[i*3+j]
     if(!Number.isFinite(d)||abs(d)>=15.999)throw Error('Tissue sample outside range at '+s.elapsed)
     v[i*4+j]=round(d*factor)
     error=max(error,abs(v[i*4+j]/factor-d))
   }
   v[i*4+3]=round(stressScale*min(.42,max(-.4,1-stress[i*4]+.13*stress[i*4+1])))
 }
 return {raw:new Uint8Array(raw),stats,error,info:{signature,id:s.id,key:actor.key,shape:fitting(actor.face)}}
}
export function encode(info,frames,hz){
 if(!frames.length)throw Error('No volume frames')
 const json=new TextEncoder().encode(JSON.stringify({...info,hz,frames:frames.length}))
 const offset=header+Math.ceil(json.byteLength/4)*4
 const size=stride(info.signature.n)*4
 const bytes=new Uint8Array(offset+frames.length*size)
 new Uint32Array(bytes.buffer,0,4).set([MAGIC,json.byteLength,offset,size])
 bytes.set(json,header)
 for(let i=0;i<frames.length;i++){
   if(frames[i].byteLength!==size)throw Error('Bad sample length')
   bytes.set(frames[i],offset+size*i)
 }
 return bytes
}
export function decode(buffer){
 const [type,len,start,bytes]=new Uint32Array(buffer,0,4)
 if(type!==MAGIC||start<header+len)throw Error('Unknown volume take')
 const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,header,len)))
 const {n}=info.signature,count=info.frames
 const pitch=stride(n)
 if(!count||bytes!==pitch*4||buffer.byteLength!==start+bytes*count)throw Error('Truncated volume take')
 const f=new Float32Array(buffer,start),v=new Int16Array(buffer,start)
 const compatible=new WeakMap()
 const ageKeyed=Boolean(info.ageKeyed)
 const timeCol=ageKeyed?1:0
 function match(actor,p,s){
   if(info.signature.revision!=='tissue-2'||actor.key!==info.key||s.id!==info.id)return
   if(!compatible.has(actor.face))compatible.set(actor.face,fitting(actor.face)===info.shape)
   if(!compatible.get(actor.face))return
   const t=ageKeyed?(s.age??s.time):(s.elapsed??s.time)
   if(t<f[timeCol]-.00025||t>f[(count-1)*pitch+timeCol]+.00025)return
   let lo=0,hi=count-1
   while(hi>lo+1){
     const mid=(lo+hi)>>>1
     if(f[mid*pitch+timeCol]<=t)lo=mid
     else hi=mid
   }
   const a=lo*pitch,b=hi*pitch
   const k=max(0,min(1,(t-f[a+timeCol])/max(1e-8,f[b+timeCol]-f[a+timeCol])))
   let j=1,error=0
   const read=()=>{const x=linear(f[a+j],f[b+j],k);j++;return x}
   if(abs(read()-(s.age??s.time))>.025)return
   for(const key of columns)error=max(error,abs(read()-(p.source[key]||0)))
   // Fast closures can move a long way in a single tick. Check distance
   // from the interpolation of the actual two source samples.
   // A game tick can land exactly on a discontinuous contact. Hold the
   // corresponding sample if all authored controls and age match its
   // endpoint. Without this, the first frozen tick at the gate would
   // throw away the dense solve for one frame and reset the live one.
   let blend=k
   if(error>.018){
     for(const c of [a,b]){
       if(abs(f[c+1]-(s.age??s.time))>.025)continue
       let d=0
       for(let i=0;i<columns.length;i++)d=max(d,abs(f[c+2+i]-(p.source[columns[i]]||0)))
       if(d<min(.006,error)){blend=c===a?0:1;error=d}
     }
   }
   if(error>.085)return
   if(!ageKeyed){
     for(const eye of actor.eyes){
       const q=eye.quaternion
       const dot=q.x*read()+q.y*read()+q.z*read()+q.w*read()
       if(abs(dot)<.99936)return
     }
   }
   return {a,b,k:blend,error}
 }
 function unpack({a,b,k,error},model){
   const begin=performance.now()
   const {delta,stress,chrono}=model
   let u=(a+meta)*2,w=(b+meta)*2
   for(let i=0;i<n;i++){
     delta[3*i]=linear(v[u],v[w],k)/factor
     delta[3*i+1]=linear(v[u+1],v[w+1],k)/factor
     delta[3*i+2]=linear(v[u+2],v[w+2],k)/factor
     stress[i*4]=1-linear(v[u+3],v[w+3],k)/stressScale
     u+=4;w+=4
   }
   const row={}
   for(let i=0;i<metrics.length;i++){
     const j=meta-metrics.length+i
     row[metrics[i]]=linear(f[a+j],f[b+j],k)
   }
   Object.assign(chrono,{sample:true,compute:performance.now()-begin,steps:0,driverError:error,bakedMs:row.compute})
   model.stats=()=>({...row,...chrono})
 }
 return {info,match,unpack}
}
export const takeKey=(id,key)=>id+'-'+key
export async function fetchTake(url){
 const response=await fetch(url)
 if(!response.ok)throw Error('Missing tissue recording '+response.status)
 return decode(await response.arrayBuffer())
}
