// Bake appearance onto the reduced body surface, independent of the number
// of vertices. Store normals in the reference stance so they transform by
// exactly the same palette as the shape. Metal, dyed fibre and skin remain
// separable in the running shader. The two atlases share texture coordinates.
import * as T from 'three'
import {spawnSync} from 'node:child_process'
import {projection} from './projection.mjs'
import assert from 'node:assert/strict'
const {floor,ceil,min,max,round,sqrt}=Math
const clamp=x=>min(1,max(0,x))
const V=()=>new T.Vector3()
function unwrap(levels,sizes){
 const input=[]
 function send(a){input.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength))}
 send(Uint32Array.of(levels.length))
 for(const [i,level] of levels.entries()){
   send(Uint32Array.of(level.points.length/3,level.tris.length,sizes[i],i<3?3:2))
   send(level.points);send(Uint32Array.from(level.tris))
 }
 const {status,stdout,stderr,error}=spawnSync(process.env.PYTHON||'../.render/akash-unwrap/bin/python',['akasha/layout.py'],{
   maxBuffer:32e6,input:Buffer.concat(input)
 })
 if(status!==0)throw error||Error(stderr.toString())
 let at=0
 const take=(n,kind=Uint32Array)=>{
   const data=new kind(stdout.buffer,stdout.byteOffset+at,n)
   at+=data.byteLength;return data
 }
 return levels.map((level,i)=>{
   const [n,w,h,charts]=take(4),map=take(n),ix=take(level.tris.length),uv=take(n*2,Float32Array)
   if(process.env.VERBOSE)console.log('UV',i,n+' verts',w+'x'+h,charts,'charts')
   assert(uv.every(Number.isFinite))
   const v=level.points.length/3
   function copy(a){
     const result=new a.constructor(n*a.length/v)
     for(let k=0;k<n;k++)
       for(let j=0;j<a.length/v;j++)result[k*(a.length/v)+j]=a[map[k]*(a.length/v)+j]
     return result
   }
   for(let k=0;k<ix.length;k++)assert.equal(map[ix[k]],level.tris[k])
   return {points:copy(level.points),link:copy(level.link),uv:Uint16Array.from(uv,x=>round(65535*clamp(x))),
     unit:copy(level.unit),tris:n<65535?Uint16Array.from(ix):ix.slice(),size:sizes[i],original:map,chart:uv}
 })
}

function pad(data,coverage,size){
 const offsets=[-size,-1,size,1]
 const queue=new Int32Array(coverage.length)
 let n=0,k=0
 for(let i=0;i<coverage.length;i++)if(coverage[i])queue[n++]=i
 while(k<n){
   const src=queue[k++]
   for(let j=0;j<4;j++){
    const dst=src+offsets[j]
    if(dst<0||dst>=coverage.length||coverage[dst])continue
    if(j===1&&src%size===0||j===3&&(src+1)%size===0)continue
    coverage[dst]=1
    for(let a=0;a<8;a++)data[dst*8+a]=data[src*8+a]
    queue[n++]=dst
   }
 }
 assert(n===coverage.length)
}

function stamp(level,project,bow,span=2.41){
 const {size,chart:uv,points:p,unit,original,link,tris}=level
 const scale=project.length>1?1:size<480?3:2,S=size*scale
 const image=new Uint8Array(S*S*8),coverage=new Uint8Array(S*S)
 const point=V(),normal=V(),x=V(),y=V(),z=V()
 const a=V(),b=V(),c=V(),q=V(),v=V(),w=V(),texel=new Float64Array(11)
 let filled=0,empty=0
 const radius=span/size
 for(let i=0;i<tris.length;i+=3){
   const j=tris[i],k=tris[i+1],l=tris[i+2]
   const type=link[j*4],key=project.length===1?0:kind(type,bow)
   const sample=project[key]
   const s0=uv[2*j]*S,t0=uv[2*j+1]*S,s1=uv[2*k]*S,t1=uv[2*k+1]*S,s2=uv[2*l]*S,t2=uv[2*l+1]*S
   const x0=max(0,floor(min(s0,s1,s2))),x1=min(S-1,ceil(max(s0,s1,s2)))
   const y0=max(0,floor(min(t0,t1,t2))),y1=min(S-1,ceil(max(t0,t1,t2)))
   const area=(s1-s0)*(t2-t0)-(s2-s0)*(t1-t0)
   if(Math.abs(area)<1e-8)continue
   x.fromArray(p,j*3);y.fromArray(p,k*3);z.fromArray(p,l*3)
   a.fromArray(unit,j*3);b.fromArray(unit,k*3);c.fromArray(unit,l*3)
   q.crossVectors(v.subVectors(y,x),w.subVectors(z,x)).normalize()
   const thickness=project.length===1?min(.038,.0045+radius*.98):key===1?.0031:min(.012,.0034+radius*.49)
   for(let t=y0;t<=y1;t++)for(let s=x0;s<=x1;s++){
     const d=((s+.5-s0)*(t2-t0)-(t+.5-t0)*(s2-s0))/area
     const e=((t+.5-t0)*(s1-s0)-(s+.5-s0)*(t1-t0))/area
     const f=1-d-e
     if(min(d,e,f)<-1e-6)continue
     normal.copy(a).multiplyScalar(f).addScaledVector(b,d).addScaledVector(c,e).normalize()
     if(normal.dot(q)>0)normal.lerp(q,.23).normalize()
     const pixel=s+t*S,o=pixel*8
     point.copy(x).multiplyScalar(f).addScaledVector(y,d).addScaledVector(z,e).addScaledVector(normal,thickness)
     sample(point,normal,min(.018,radius),null,texel)
     // The narrowest levels must still contain the body colour rather than
     // just the colour of some distant endpoint of a collapsed triangle.
     const ao=sqrt(.207+.793*texel[3])
     for(let h=0;h<3;h++){
       image[o+h]=round(255*clamp(ao*texel[h]))
       image[o+4+h]=round(255*clamp(.5+.5*texel[8+h]))
     }
     image[o+3]=round(255*clamp(texel[4]+.95*texel[5]))
     image[o+7]=round(255*clamp(.5+.5*texel[6]-.5*texel[7]))
     coverage[pixel]=1
     filled++
   }
 }
 if(process.env.VERBOSE)console.log(S,filled,round(100*filled/S/S)+'%')
 let fine=image
 if(scale>1){
    // Blend subpixels within covered texels before pulling the nearest
    // colour into the gutters. Avoid losing a post thinner than a texel.
    const sum=new Uint32Array(8),low=new Uint8Array(size*size)
    fine=new Uint8Array(size*size*8)
    for(let i=0;i<low.length;i++){
      const base=(floor(i/size)*S+i%size)*scale
      sum.fill(0)
      let count=0
      for(let y=0;y<scale;y++)for(let x=0;x<scale;x++){
         const k=base+S*y+x
         if(!coverage[k])continue
         for(let j=0;j<8;j++)sum[j]+=image[8*k+j]
         count++
      }
      if(count){
       low[i]=1
       for(let j=0;j<8;j++)fine[i*8+j]=round(sum[j]/count)
      }
    }
    pad(fine,low,size)
 }else pad(image,coverage,S)
 const maps=new Uint8Array(size*size*8)
 for(let i=0;i<size*size;i++)for(let c=0;c<4;c++){
   maps[i*4+c]=fine[i*8+c]
   maps[(i+size*size)*4+c]=fine[i*8+c+4]
 }
 delete level.original
 delete level.chart
 level.maps=maps
}
function kind(j,bow){
 return bow?(j===14||j===16?1:j===17?2:0):(j===1?1:j===47?2:0)
}
export function printCohort(e,levels){
 const g=e.geometry[0]
 const tris=g.index.array,sets=[[],[],[]]
 for(let i=0;i<tris.length;i+=3){
   const joint=g.attributes.aLink.getX(tris[i])
   sets[kind(joint,e.launch)].push(tris[i],tris[i+1],tris[i+2])
 }
 const project=sets.map(f=>projection(g,f))
 const detail=unwrap(levels,[640,432,304,224,160])
 for(const level of detail)stamp(level,project,e.launch)
 return detail
}

// One source, many reductions. The elephants' blankets and riders are
// already in a common stance. Sample from just outside the simplified hull.
export function printShell(base,levels,sizes){
 const a=new T.BufferGeometry()
 const field=(name,key,n,scaled=true)=>a.setAttribute(name,new T.BufferAttribute(base[key],n,scaled))
 field('position','points',3,false);field('normal','unit',3)
 field('aDye','color',4);field('aAlloy','paint',4)
 const project=[projection(a,base.tris)]
 const detail=unwrap(levels,sizes)
 for(const level of detail)stamp(level,project,false,8.42)
 return detail
}
