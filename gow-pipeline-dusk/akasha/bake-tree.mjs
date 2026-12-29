// Branch curves and the leaves remain procedural. Fuse the thick
// branches once offline so all cameras see the same external surface.
import {grow} from './grove.mjs'
import * as T from 'three'
import {MeshoptSimplifier,MeshoptEncoder} from 'meshoptimizer'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const temp='work/akash/'
mkdirSync(temp,{recursive:true})
const buf=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
const u32=(...a)=>buf(Uint32Array.from(a))
const f32=(...a)=>buf(Float32Array.from(a))
const parts=[]
for(const tool of ['wood','visibility']){
 execFileSync(process.env.CXX||'clang++',['-O3','-ffast-math','-std=c++17','-Wall','akasha/'+tool+'.cpp','-o',temp+tool])
}
await MeshoptSimplifier.ready
await MeshoptEncoder.ready
for(const id of [3615,2864,3121,3378]){
 const pipes=[],large=id===3615
 const [mesh]=grow(id,large,false,false,row=>pipes.push(row))
 const step=(large?.024:.022)*Number(process.env.SCALE||1)
 const input=Buffer.concat([u32(pipes.length),f32(step),...pipes.flatMap(p=>[u32(p.length),buf(Float32Array.from(p.flat()))])])
 const path=temp+id+'-net.raw'
 const raw=process.env.REUSE?readFileSync(path):
   execFileSync(temp+'wood',[],{input,stdio:['pipe','pipe','inherit'],maxBuffer:128<<20})
 if(!process.env.REUSE)writeFileSync(path,raw)
 const p=new Float32Array(raw.buffer,raw.byteOffset+8,raw.readUint32LE(0)*3)
 const idx=new Uint32Array(raw.buffer,p.byteOffset+p.byteLength,raw.readUint32LE(4))
 if(!p.every(Number.isFinite)||!idx.every(k=>k<p.length/3))throw Error('Invalid surface net')
 console.log(id,'•',p.length/3,'•',idx.length/3,mesh.userData.sockets.length)
 // Gentle shrinkage removes voxel corners without rounding all the
 // narrow creases out of the lower trunk.
 const sums=new Float32Array(p.length),degree=new Uint16Array(p.length/3)
 for(const factor of [.45,-.22,.42,-.216]){
  sums.fill(0);degree.fill(0)
  for(let t=0;t<idx.length;t+=3)for(let k=0;k<3;k++){
    const a=idx[t+k],b=3*idx[t+(1+k)%3]
    degree[a]++
    for(let c=0;c<3;c++)sums[a*3+c]+=p[b+c]
  }
  for(let i=0;i<p.length;i++)p[i]+=factor*(sums[i]/degree[(i/3)|0]-p[i])
 }
 const [tri,error]=MeshoptSimplifier.simplify(idx,p,3,Math.floor(idx.length*.273/3)*3,.00142,['ErrorAbsolute','RegularizeLight','PreserveFolds'])
 const [move,n]=MeshoptEncoder.reorderMesh(tri,true,true)
 const points=new Float32Array(n*3)
 for(let i=0;i<move.length;i++)if(move[i]<n){
   for(let j=0;j<3;j++){
    const v=Math.round(p[i*3+j]*4096)
    if(Math.abs(v)>=32767)throw Error('Overflow in branch '+id)
    points[move[i]*3+j]=v/4096
   }
 }
 // Relax nearly collinear faces by moving toward the one-ring mean
 // before rounding to quarter-millimetre units. This remains bounded
 // even on the large triangles created under the soil.
 sums.fill(0);degree.fill(0)
 for(let t=0;t<tri.length;t+=3)for(let k=0;k<3;k++){
  const a=tri[t+k],b=3*tri[t+(k+1)%3]
  degree[a]++
  for(let c=0;c<3;c++)sums[a*3+c]+=points[b+c]
 }
 for(let i=0;i<points.length;i++){
  const delta=.24*(sums[i]/degree[(i/3)|0]-points[i])
  points[i]+=Math.max(-4,Math.min(4,Math.round(delta*4096)))/4096
 }
 const edge=new Map()
 for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){
   const a=tri[i+k],b=tri[i+(1+k)%3],key=Math.min(a,b)*n+Math.max(a,b)
   edge.set(key,(edge.get(key)||0)+16+(a<b?1:-1))
 }
 for(const count of edge.values())if(count!==32)throw Error('Unpaired edge after simplification')
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(points,3));g.setIndex(new T.BufferAttribute(tri,1));g.computeVertexNormals()
 const normals=g.attributes.normal.array
 if(!normals.every(Number.isFinite))throw Error('Invalid normal')
 const np=new T.Vector3(),u=new T.Vector3(),v=u.clone(),w=u.clone()
 let volume=0
 for(let k=0;k<tri.length;k+=3){
  u.fromArray(points,tri[k]*3);v.fromArray(points,tri[k+1]*3).sub(u);w.fromArray(points,tri[k+2]*3).sub(u)
  np.crossVectors(v,w)
  if(np.lengthSq()<=1e-20){console.error('lost',tri.slice(k,k+3),u,v,w);throw Error('Collapsed triangle')}
  volume+=np.dot(u)/6
 }
 if(volume<=0)throw Error('Inverted wood')
 console.log('closed',n,'points •',tri.length/3,'triangles •',volume.toFixed(3),'m³ •',(error*1000).toFixed(3),'mm')
 const samples=Number(process.env.RAYS??96)
 const job=Buffer.concat([u32(n,tri.length/3),f32(.634),u32(samples),buf(points),buf(normals),buf(tri)])
 const ao=execFileSync(temp+'visibility',[],{input:job,maxBuffer:16<<20})
 if(ao.byteLength!==n*3)throw Error('Visibility pass failed')
 const data=new Uint8Array(n*16),words=new Int16Array(data.buffer)
 for(let i=0;i<n;i++)for(let j=0;j<3;j++){
  words[8*i+j]=Math.round(points[3*i+j]*4096)
  words[8*i+3+j]=Math.round(normals[3*i+j]*32767)
  data[16*i+12+j]=ao[i*3+j]
 }
 const packed=MeshoptEncoder.encodeVertexBuffer(data,n,16)
 const topology=MeshoptEncoder.encodeIndexBuffer(tri,tri.length,4)
 parts.push(u32(id,n,tri.length,packed.length,topology.length),buf(packed),buf(topology))
}
const result=gzipSync(Buffer.concat(parts),{level:9})
writeFileSync('assets/Akasha/Banyan.bin',result)
console.log(result.length,'bytes')
