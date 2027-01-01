import {gameBytes} from '../delivery/client.mjs'
// Screen-space error measured separately for the eye, the planar reflection,
// the contact shadow and the field shadow. Store only index buffers. Every
// level uses the same vertices including live skin, poses and material data.
import * as T from 'three'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {yieldTask,sliceBudget} from './loading.mjs'
import {rangeKey} from './range-key.mjs'
const {max,min,sqrt,abs}=Math

// LOD indices are immutable. Retain their meshopt stream instead of a
// second decoded copy after upload. Normal draws only need .count. A CPU
// reader or a restored context gets the same array back on first use.
function levelIndex(encoded,count,wide){
 let values
 function read(){
   if(!values){
     const index=wide?new Uint32Array(count):new Uint16Array(count)
     MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),count,index.BYTES_PER_ELEMENT,encoded)
     values=index
   }
   return values
 }
 const attr=new T.BufferAttribute(read(),1)
 if(values.byteLength>=16384){
   const version=attr.version
   attr.onUpload(()=>{
     if(attr.version===version)values=null
   })
   Object.defineProperty(attr,'array',{
     get:read,
     set(array){
       attr.onUpload(()=>{})
       Object.defineProperty(attr,'array',{value:array,writable:true})
     },
   })
 }
 return attr
}

function materialize(data,offset,entry,rec){
 if(rec.built)return rec.built
 const wide=entry.n>=65535
 const sizes=rec.sizes
 let count=0
 for(let i=0;i<sizes.length;i++)count+=sizes[i]
 const index=levelIndex(new Uint8Array(data,offset+rec.start,rec.bytes),count,wide)
 const ends=new Map([[0,0]])
 const counts=entry.counts
 let a=0,b=0
 for(let i=0;i<counts.length;i++)ends.set(a+=counts[i],b+=sizes[i])
 rec.built={error:rec.error,index,ends}
 return rec.built
}

function maxScaleSq(e){
 const sx=e[0]*e[0]+e[1]*e[1]+e[2]*e[2]
 const sy=e[4]*e[4]+e[5]*e[5]+e[6]*e[6]
 const sz=e[8]*e[8]+e[9]*e[9]+e[10]*e[10]
 return sx>sy?(sx>sz?sx:sz):(sy>sz?sy:sz)
}

function isIdentityMatrix(e){
 return e[0]===1&&e[5]===1&&e[10]===1&&e[15]===1&&
  e[1]===0&&e[2]===0&&e[3]===0&&e[4]===0&&e[6]===0&&e[7]===0&&
  e[8]===0&&e[9]===0&&e[11]===0&&e[12]===0&&e[13]===0&&e[14]===0
}

export async function loadRanges(input){
 const url='/gow-pipeline-dusk/assets/Akasha/Indices.bin'
 const data=await gameBytes(T.DefaultLoadingManager.resolveURL(url),true,input)
 await MeshoptDecoder.ready
 const offset=new DataView(data).getUint32(0,true)
 const entries=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,offset-4)))
 const table=new Map()
 for(const [name,e] of Object.entries(entries))table.set(name,e)
 return detail(table,data,offset)
}

function fidelity(o){
 const name=o.name
 if(/•[_ ]face$|^Prince_•_|Arms_and_hands|^heroa00/.test(name))return .17
 if(/•_Loose|^Hair_|^Regalia|Kavacha|Hastinapura|GoWShield|^Kuru • field shoes/.test(name))return .36
 if(name.endsWith(' • bole'))return .57
 if(/Vanguard|Kaurava regalia|Ashva|Driver • bracers/.test(name))return .47
 return 1
}

function isPortraitMesh(o){
 return /•[_ ]face$|^Prince_•_|Arms_and_hands|^heroa00/.test(o.name)
}
function isFiligreeMesh(o){
 return /•_Loose|^Hair_|^Regalia|Kavacha|Hastinapura|GoWShield/.test(o.name)
}

function detail(table,data,offset){
 let factor=.676,reflection=1.43,cascade=1.18,bodyScale=1
 const installed=new Map()
 function mount(o){
  const {geometry:g}=o
  if(!o.isMesh||installed.has(o))return
  const entry=table.get(rangeKey(o))
  if(!entry)return
  const levels=entry.records
  const numLevels=levels.length
  const clarity=fidelity(o)
  const portrait=isPortraitMesh(o)
  const filigree=isFiligreeMesh(o)
  const instanced=o.isInstancedMesh
  if(!g.boundingSphere)g.computeBoundingSphere()
  const centre=g.boundingSphere.center
  const rank=!!o.userData.regiment
  const cx=rank?0:centre.x,cy=rank?1:centre.y,cz=rank?.06:centre.z
  const before=o.onBeforeRender,after=o.onAfterRender,cast=o.onBeforeShadow,finish=o.onAfterShadow
  let old=null,first=0,extent=0,last=-1
  function begin(renderer,camera,geo){
    if(!factor||geo!==g||g.index===null)return
    const target=renderer.getRenderTarget()
    const height=target?.height??renderer.domElement.height
    const vertical=abs(camera.projectionMatrix.elements[5])
    const shadow=camera.isOrthographicCamera
    const targetName=target?.texture.name
    const pool=targetName==='Rain • reflected field'
    // The motion pass compares each fragment to the depth of the main
    // surface. Reuse its exact triangles at every quality level. Picking
    // a second mesh here both repeats the distance search and drops the
    // motion of embossed armour wherever the two surfaces disagree.
    if(targetName==='TAA.Velocity')return select(last)
    let tolerance=2*factor/(vertical*height)
    const me=o.matrixWorld.elements
    if(shadow){
     tolerance*=cascade/sqrt(maxScaleSq(me))
    }else{
     const ce=camera.matrixWorld.elements
     const ox=ce[12],oy=ce[13],oz=ce[14]
     let distance=Infinity
     if(instanced){
      const arr=o.instanceMatrix.array
      const count=o.count
      let nearest=Infinity
      if(isIdentityMatrix(me)){
       for(let i=0,k=0;i<count;i++,k+=16){
        const a0=arr[k],a1=arr[k+1],a2=arr[k+2]
        const a4=arr[k+4],a5=arr[k+5],a6=arr[k+6]
        const a8=arr[k+8],a9=arr[k+9],a10=arr[k+10]
        const dx=a0*cx+a4*cy+a8*cz+arr[k+12]-ox
        const dy=a1*cx+a5*cy+a9*cz+arr[k+13]-oy
        const dz=a2*cx+a6*cy+a10*cz+arr[k+14]-oz
        const sx=a0*a0+a1*a1+a2*a2
        const sy=a4*a4+a5*a5+a6*a6
        const sz=a8*a8+a9*a9+a10*a10
        const s2=sx>sy?(sx>sz?sx:sz):(sy>sz?sy:sz)
        const d2=(dx*dx+dy*dy+dz*dz)/s2
        if(d2<nearest)nearest=d2
       }
      }else{
       const m0=me[0],m1=me[1],m2=me[2],m4=me[4],m5=me[5],m6=me[6],m8=me[8],m9=me[9],m10=me[10],m12=me[12],m13=me[13],m14=me[14]
       for(let i=0,k=0;i<count;i++,k+=16){
        const a0=arr[k],a1=arr[k+1],a2=arr[k+2]
        const a4=arr[k+4],a5=arr[k+5],a6=arr[k+6]
        const a8=arr[k+8],a9=arr[k+9],a10=arr[k+10]
        const lx=a0*cx+a4*cy+a8*cz+arr[k+12]
        const ly=a1*cx+a5*cy+a9*cz+arr[k+13]
        const lz=a2*cx+a6*cy+a10*cz+arr[k+14]
        const dx=m0*lx+m4*ly+m8*lz+m12-ox
        const dy=m1*lx+m5*ly+m9*lz+m13-oy
        const dz=m2*lx+m6*ly+m10*lz+m14-oz
        const c0x=m0*a0+m4*a1+m8*a2,c0y=m1*a0+m5*a1+m9*a2,c0z=m2*a0+m6*a1+m10*a2
        const c1x=m0*a4+m4*a5+m8*a6,c1y=m1*a4+m5*a5+m9*a6,c1z=m2*a4+m6*a5+m10*a6
        const c2x=m0*a8+m4*a9+m8*a10,c2y=m1*a8+m5*a9+m9*a10,c2z=m2*a8+m6*a9+m10*a10
        const sx=c0x*c0x+c0y*c0y+c0z*c0z
        const sy=c1x*c1x+c1y*c1y+c1z*c1z
        const sz=c2x*c2x+c2y*c2y+c2z*c2z
        const s2=sx>sy?(sx>sz?sx:sz):(sy>sz?sy:sz)
        const d2=(dx*dx+dy*dy+dz*dz)/s2
        if(d2<nearest)nearest=d2
       }
      }
      distance=sqrt(nearest)
     }else{
      const dx=me[0]*cx+me[4]*cy+me[8]*cz+me[12]-ox
      const dy=me[1]*cx+me[5]*cy+me[9]*cz+me[13]-oy
      const dz=me[2]*cx+me[6]*cy+me[10]*cz+me[14]-oz
      distance=sqrt((dx*dx+dy*dy+dz*dz)/maxScaleSq(me))
     }
     const stopped=camera.userData.aperture!=null
     const effClarity=portrait?clarity:clarity*bodyScale
     tolerance*=max(.001,distance)*(pool?reflection:stopped?.19:effClarity)
    }
    let next=-1
    const primary=!shadow&&!pool
    const hyst=primary?tolerance*1.069:tolerance
    const cap=primary&&filigree&&bodyScale>1?1:numLevels
    for(let i=0;i<cap;i++){
      if(levels[i].error>(i<=last?hyst:tolerance))break
      next=i
    }
    if(primary)last=next
    select(next)
  }
  function select(next){
    if(next<0)return
    const {index,ends}=materialize(data,offset,entry,levels[next])
    first=g.drawRange.start;extent=g.drawRange.count
    const a=ends.get(first),b=ends.get(min(g.index.count,first+extent))
    // Unknown partial draws keep their full-resolution topology.
    if(a==null||b==null)return
    old=g.index
    g.index=index
    g.setDrawRange(a,b-a)
  }
  function end(){
   if(!old)return
   g.index=old
   g.setDrawRange(first,extent)
   old=null
  }
  o.onBeforeRender=function(r,s,c,g,m,l){
    before.call(this,r,s,c,g,m,l)
    begin(r,c,g)
  }
  o.onAfterRender=function(r,s,c,g,m,l){
    end()
    after.call(this,r,s,c,g,m,l)
  }
  o.onBeforeShadow=function(r,o,c,d,g,m,l){
    cast.call(this,r,o,c,d,g,m,l)
    begin(r,d,g)
  }
  o.onAfterShadow=function(r,o,c,d,g,m,l){
    end()
    finish.call(this,r,o,c,d,g,m,l)
  }
  installed.set(o,entry)
 }
 return {
  mount(scene){scene.traverse(mount)},
  // Geometry bounds and index lookups for the whole army can span several
  // paints. Only yield between meshes, before any render can observe them.
  async prepare(scene){
    const meshes=[],budget=sliceBudget()
    scene.traverse(o=>{if(o.isMesh)meshes.push(o)})
    for(const o of meshes){
      mount(o)
      if(budget())await yieldTask()
    }
  },
  // A settled actor can borrow the coarsest topology without changing a
  // live mesh. The GPU index and offsets are shared. Callers should keep
  // local draw ranges and retain full detail on uncharted partial ranges.
  snapshot(o,ceiling=Infinity){
    if(!o?.isMesh)return null
    const entry=installed.get(o)??table.get(rangeKey(o))
    if(!entry)return null
    // ceiling is absolute geometric deviation in model units (metres).
    const coarsest=entry.records.findLast(e=>e.error<=ceiling)
    if(!coarsest)return null
    const {index,ends}=materialize(data,offset,entry,coarsest)
    return {index,ends}
  },
  start(opts){
    factor=opts?.pixelError??.676
    reflection=opts?.mirrorError??1.43
    cascade=opts?.shadowError??1.18
    bodyScale=opts?.bodyError??1
  },
  async prewarm(maxLevels=3){
    const budget=sliceBudget()
    const seen=new Set(),indices=new Set()
    for(const entry of installed.values()){
      if(seen.has(entry))continue
      seen.add(entry)
      const count=min(maxLevels,entry.records.length)
      for(let i=0;i<count;i++){
        if(budget())await yieldTask()
        const {index}=materialize(data,offset,entry,entry.records[i])
        // These levels change often as the camera moves. Avoid pinning
        // every multi-megabyte close-up variant in GPU memory.
        if(index.array.byteLength<=320*1024)indices.add(index)
      }
    }
    return indices
  },
  get size(){return installed.size}
 }
}
