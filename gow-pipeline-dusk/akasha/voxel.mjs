import {yieldTask} from './loading.mjs'
// Local light transport for skinned combatants. The broad sky and metallic
// reflection cones also see objects outside the eye frustum. We splat the
// posed surface into a world-aligned clip volume, then build a small radiance
// pyramid in the unused half of the irradiance atlas.
import * as T from 'three'
import {lightWriter,lightLevels as levels} from './light-upload.mjs'
import {bakeCanopy} from './bake-light.mjs'

const {min,max,floor,round,exp}=Math
const V=(...p)=>new T.Vector3(...p)
const span=66,row=span*4,slab=34*row,m=1/.104
const offset=(x,y,z)=>4*x+y*row+z*slab
const cache=new WeakMap()
const dyes={
 skin:[.212,.091,.053],plate:[.119,.095,.063],gold:[.282,.149,.049],
 madder:[.466,.064,.009],cloth:[.036,.049,.084],
 steel:[.145,.144,.153],earth:[.043,.032,.024]
}

// IEEE-754 float32 -> float16 LUT matching THREE.DataUtils.toHalfFloat.
const f32View=new Float32Array(1)
const u32View=new Uint32Array(f32View.buffer)
const baseTable=new Uint16Array(512)
const shiftTable=new Uint8Array(512)
for(let i=0;i<256;i++){
 const e=i-127
 if(e<-24){baseTable[i]=0;baseTable[i|256]=0x8000;shiftTable[i]=shiftTable[i|256]=24}
 else if(e<-14){baseTable[i]=0x0400>>(-e-14);baseTable[i|256]=(0x0400>>(-e-14))|0x8000;shiftTable[i]=shiftTable[i|256]=-e-1}
 else if(e<=15){baseTable[i]=(e+15)<<10;baseTable[i|256]=((e+15)<<10)|0x8000;shiftTable[i]=shiftTable[i|256]=13}
 else if(e<128){baseTable[i]=0x7bff;baseTable[i|256]=0xfbff;shiftTable[i]=shiftTable[i|256]=24}
 else{baseTable[i]=0x7c00;baseTable[i|256]=0xfc00;shiftTable[i]=shiftTable[i|256]=13}
}
function toHalf(val){
 if(val===0)return 0
 f32View[0]=val
 const f=u32View[0],e=(f>>>23)&0x1ff
 return baseTable[e]+((f&0x007fffff)>>shiftTable[e])
}

// A low-frequency albedo suffices for the return. The original material
// still supplies the direct and fine specular response at the receiver.
function finish(o){
 const n=o.name
 if(/fitted armour|Kaurava regalia|chasing and plates|Shattered sun dhal/.test(n))return dyes.plate
 if(/face$|^Prince_•_|Arms_and_hands|^heroa00_0_part230_2/.test(n))return dyes.skin
 if(/Legs_and_boots|^heroa00_0_part267$|field shoes|leather uppers|^Elephant-[AB]$/.test(n))return dyes.earth
 if(/Madder|Uttariya/.test(n))return dyes.madder
 if(/Indigo|^Abhimanyu_GoWBody|Undercoat|Brocade • front/.test(n))return dyes.cloth
 if(/^(Archer|Spearman)_[AB]_1|^Regalia_riveted|Forged pike|^GoWTalwarMesh_2|articulated shoulders/.test(n))return dyes.steel
 if(/GoWShield • quilted hide|^GoWShieldMesh_1/.test(n))return dyes.gold
 return null
}

function patches(o,tint){
 const g=o.geometry,{position:p,skinIndex:ids,skinWeight:weights,color:c}=g.attributes
 const {start,count}=g.drawRange,key=start+':'+count
 let table=cache.get(g)
 if(!table)cache.set(g,table=new Map())
 if(table.has(key))return table.get(key)
 const point=V(),visited=new Set(),indices=g.index?.array
 const changes=!weights&&p.usage!==T.StaticDrawUsage
 const stream=[],unique=new Map(),bones=[]
 const stop=min(start+count,indices?.length??p.count)
 // One representative per rest-space microcell. Keep attached parts that
 // overlap in bind pose separate by including the first joint in the key.
 const density=/^Elephant-/.test(o.name)?13:24
 const stride=indices&&stop>420000?5:1
 for(let t=start;t<stop;t+=stride){
   const i=indices?indices[t]:t
   if(visited.has(i))continue
   visited.add(i)
   point.fromBufferAttribute(p,i)
   const cell=floor(density*point.x)+256*(floor(density*point.y)+256*(floor(density*point.z)+256*(ids?ids.getX(i):0)))
   if(unique.has(cell)&&!changes)continue
   unique.set(cell,i)
   if(changes&&i%6)continue
   const useColour=c&&tint===dyes.plate
   const rgb=useColour?[.027+.73*c.getX(i),.022+.65*c.getY(i),.019+.59*c.getZ(i)]:tint
   if(weights)point.applyMatrix4(o.bindMatrix)
   stream.push(...rgb,changes?i*3:-1,point.x,point.y,point.z)
   if(weights)for(let k=0;k<4;k++){
    const w=weights.getComponent(i,k)
    if(w<.001)continue
    const joint=ids.getComponent(i,k)
    if(!bones[joint])bones[joint]=new T.Matrix4()
    stream.push(joint,w)
   }
   stream.push(-1)
 }
 const frames=[],jointSlot=new Map()
 for(let i=0;i<bones.length;i++)if(bones[i]){
   jointSlot.set(i,frames.length)
   frames.push(i)
 }
 // Remap joint IDs in stream to contiguous flat 16-float matrix offsets.
 for(let i=0;i<stream.length;){
   i+=7
   if(stream[i]<0){i++;continue}
   while(stream[i]>=0){
     stream[i]=jointSlot.get(stream[i])*16
     i+=2
   }
   i++
 }
 const data=Float32Array.from(stream)
 const dataLen=data.length
 const flatBones=new Float32Array(frames.length*16)
 const tmpMat=new T.Matrix4()
 const basis=new T.Matrix4()
 const mass=changes?.066:.183*(24/density)**2
 function inject(mesh,densityArr,ox,oy,oz,bounds){
   const pa=mesh.geometry.attributes.position.array
   const M=mesh.matrixWorld.elements
   if(mesh.isSkinnedMesh){
    basis.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse)
    const rig=mesh.skeleton,rBones=rig.bones,rInv=rig.boneInverses
    for(let fi=0;fi<frames.length;fi++){
     const j=frames[fi]
     tmpMat.multiplyMatrices(basis,rBones[j].matrixWorld).multiply(rInv[j])
     flatBones.set(tmpMat.elements,fi*16)
    }
   }
   let minZ=bounds[0],maxZ=bounds[1],minX=bounds[2],maxX=bounds[3],minY=bounds[4],maxY=bounds[5]
   for(let i=0;i<dataLen;){
     const r=data[i++],gCol=data[i++],hCol=data[i++],idx3=data[i++]
     let x=data[i++],y=data[i++],z=data[i++]
     if(idx3>=0){x=pa[idx3];y=pa[idx3+1];z=pa[idx3+2]}
     let a=0,b=0,c=0
     let jm=data[i++]
     if(jm<0){
      a=x*M[0]+y*M[4]+z*M[8]+M[12]
      b=x*M[1]+y*M[5]+z*M[9]+M[13]
      c=x*M[2]+y*M[6]+z*M[10]+M[14]
     }else{
      for(;jm>=0;jm=data[i++]){
       const w=data[i++]
       a+=w*(x*flatBones[jm]+y*flatBones[jm+4]+z*flatBones[jm+8]+flatBones[jm+12])
       b+=w*(x*flatBones[jm+1]+y*flatBones[jm+5]+z*flatBones[jm+9]+flatBones[jm+13])
       c+=w*(x*flatBones[jm+2]+y*flatBones[jm+6]+z*flatBones[jm+10]+flatBones[jm+14])
      }
     }
     const vx=(a-ox)*m+.5,vy=(b-oy)*m+.5,vz=(c-oz)*m+.5
     if(vx<1||vy<1||vz<1||vx>=64||vy>=32||vz>=64)continue
     const ix=vx|0,iy=vy|0,iz=vz|0
     if(ix<minX)minX=ix
     if(ix+1>maxX)maxX=ix+1
     if(iy<minY)minY=iy
     if(iy+1>maxY)maxY=iy+1
     if(iz<minZ)minZ=iz
     if(iz+1>maxZ)maxZ=iz+1
     const k=4*ix+iy*row+iz*slab
     const l=vx-ix,j=vy-iy,t=vz-iz
     const lo=(1-j)*mass,hi=j*mass,omt=1-t,oml=1-l
     let q=omt*lo*oml
     densityArr[k]+=r*q;densityArr[k+1]+=gCol*q;densityArr[k+2]+=hCol*q;densityArr[k+3]+=q
     q=omt*lo*l
     densityArr[k+4]+=r*q;densityArr[k+5]+=gCol*q;densityArr[k+6]+=hCol*q;densityArr[k+7]+=q
     const kr=k+row
     q=omt*hi*oml
     densityArr[kr]+=r*q;densityArr[kr+1]+=gCol*q;densityArr[kr+2]+=hCol*q;densityArr[kr+3]+=q
     q=omt*hi*l
     densityArr[kr+4]+=r*q;densityArr[kr+5]+=gCol*q;densityArr[kr+6]+=hCol*q;densityArr[kr+7]+=q
     const ks=k+slab
     q=t*lo*oml
     densityArr[ks]+=r*q;densityArr[ks+1]+=gCol*q;densityArr[ks+2]+=hCol*q;densityArr[ks+3]+=q
     q=t*lo*l
     densityArr[ks+4]+=r*q;densityArr[ks+5]+=gCol*q;densityArr[ks+6]+=hCol*q;densityArr[ks+7]+=q
     const ksr=ks+row
     q=t*hi*oml
     densityArr[ksr]+=r*q;densityArr[ksr+1]+=gCol*q;densityArr[ksr+2]+=hCol*q;densityArr[ksr+3]+=q
     q=t*hi*l
     densityArr[ksr+4]+=r*q;densityArr[ksr+5]+=gCol*q;densityArr[ksr+6]+=hCol*q;densityArr[ksr+7]+=q
   }
   bounds[0]=minZ;bounds[1]=maxZ
   bounds[2]=minX;bounds[3]=maxX;bounds[4]=minY;bounds[5]=maxY
 }
 table.set(key,inject)
 return inject
}

// Opacity is path-length dependent. Filter in premultiplied linear
// radiance and account for the doubled path in the parent. One shell in
// the eight children should cover part of the parent's projected face.
function gather(field,half,level){
 const [n,x,z]=levels[level],y=n>>1
 const [,px,pz]=levels[level-1]
 for(let k=1;k<=n;k++)for(let j=1;j<=y;j++){
   let from=offset(px+1,2*j-1,pz+2*k-1)
   let to=offset(x+1,j,z+k)
   for(let i=0;i<n;i++,from+=8,to+=4){
    const q0=from+slab
    const a=.125*(field[from+3]+field[from+7]+field[from+row+3]+field[from+row+7]+
                  field[q0+3]+field[q0+7]+field[q0+row+3]+field[q0+row+7])
    if(a===0){
     field[to]=0;field[to+1]=0;field[to+2]=0;field[to+3]=0
     half[to]=0;half[to+1]=0;half[to+2]=0;half[to+3]=0
     continue
    }
    const r=.125*(field[from]+field[from+4]+field[from+row]+field[from+row+4]+
                  field[q0]+field[q0+4]+field[q0+row]+field[q0+row+4])
    const g=.125*(field[from+1]+field[from+5]+field[from+row+1]+field[from+row+5]+
                  field[q0+1]+field[q0+5]+field[q0+row+1]+field[q0+row+5])
    const b=.125*(field[from+2]+field[from+6]+field[from+row+2]+field[from+row+6]+
                  field[q0+2]+field[q0+6]+field[q0+row+2]+field[q0+row+6])
    const weight=1+.625*(1-a)
    const wr=r*weight,wg=g*weight,wb=b*weight,wa=a*weight
    field[to]=wr;field[to+1]=wg;field[to+2]=wb;field[to+3]=wa
    half[to]=toHalf(wr);half[to+1]=toHalf(wg);half[to+2]=toHalf(wb);half[to+3]=toHalf(wa)
   }
 }
}

export async function voxelLight(renderer,stage,gi){
 const u=gi.sharedUniforms,atlasA=u.uProbeVolume.value
 await bakeCanopy(stage.root,atlasA)
 // Ping-pong the 3D irradiance atlas so texSubImage3D never stalls on an
 // in-flight frame reading the previous frame's voxel slab.
 const atlasB=new T.Data3DTexture(atlasA.image.data.slice(),atlasA.image.width,atlasA.image.height,atlasA.image.depth)
 atlasB.type=atlasA.type
 atlasB.format=atlasA.format
 atlasB.minFilter=atlasA.minFilter
 atlasB.magFilter=atlasA.magFilter
 atlasB.wrapS=atlasA.wrapS;atlasB.wrapT=atlasA.wrapT;atlasB.wrapR=atlasA.wrapR
 atlasB.generateMipmaps=false
 atlasB.needsUpdate=true
 renderer.initTexture(atlasA)
 renderer.initTexture(atlasB)
 u.uProbeVolume.atlases=[atlasA,atlasB]
 let flip=0,phase=0,primed=false
 const origin=u.uGridOrigin.value
 const nextOrigin=V()
 const half=new Uint16Array(slab*100)
 const density=new Float32Array(half.length)
 const source=new T.Data3DTexture(half,span,34,100)
 source.type=T.HalfFloatType
 const writeLight=lightWriter(renderer,source)
 const hero=stage.nativeHero.root
 const cast=new Set([hero,stage.hero?.root,stage.silk.mesh,...stage.hem.meshes,
   ...stage.fight.unit.map(a=>a.group),...stage.fight.foes.map(a=>a.group)])
 for(const o of stage.root.children)if(o.name==='Shattered sun dhal')cast.add(o)
 const focus=V(),actorPos=V()
 const bounds=new Int32Array(6)
 let prevMinZ=0,prevMaxZ=65
 let ox=0,oy=0,oz=0
 let batchActors=[],batchMid=0
 function feed(o,prepare=false){
  if(!o.isMesh||o.isInstancedMesh||o.material?.transparent||!o.layers.isEnabled(0))return
  const tint=finish(o)
  if(!tint)return
  const inject=patches(o,tint)
  if(!prepare)inject(o,density,ox,oy,oz,bounds)
 }
 // The first contact with a new guard should only update joint positions.
 // Build the rest-space cells for every weapon and actor under the loader.
 async function prewarm(){
  for(const actor of cast){
    actor?.traverse(o=>feed(o,true))
    await yieldTask()
  }
 }
 function beginSplat(limitRange){
  const player=!stage.hero||hero.visible?hero:stage.hero.root
  if(!stage.poses?.active)player.updateWorldMatrix(true,false)
  focus.setFromMatrixPosition(player.matrixWorld)
  nextOrigin.set(round(focus.x*m)-32,round(focus.y*m)-4,round(focus.z*m)-32).multiplyScalar(1/m)
  ox=nextOrigin.x;oy=nextOrigin.y;oz=nextOrigin.z
  if(prevMinZ<=prevMaxZ){
   const clearStart=prevMinZ*slab,clearEnd=(prevMaxZ+1)*slab
   density.fill(0,clearStart,clearEnd)
   half.fill(0,clearStart,clearEnd)
  }
  bounds[0]=bounds[2]=bounds[4]=66
  bounds[1]=bounds[3]=bounds[5]=-1
  batchActors.length=0
  for(const actor of cast){
   if(!actor?.visible||actor.userData?.sleeping)continue
   if(limitRange&&actor!==player){
    actorPos.setFromMatrixPosition(actor.matrixWorld)
    const dx=actorPos.x-focus.x,dz=actorPos.z-focus.z
    if(dx*dx+dz*dz>64)continue
   }
   batchActors.push(actor)
  }
  batchMid=(batchActors.length+1)>>1
 }
 function splatSlice(startIdx,endIdx){
  for(let i=startIdx;i<endIdx;i++){
   const actor=batchActors[i]
   if(!stage.poses?.active)actor.updateMatrixWorld(true)
   actor.traverseVisible(feed)
  }
 }
 function convertHalf(){
  const minZ=bounds[0],maxZ=bounds[1]
  prevMinZ=minZ;prevMaxZ=maxZ
  if(minZ<=maxZ){
   const start=minZ*slab,end=(maxZ+1)*slab
   for(let i=start;i<end;i+=4){
    const d=density[i+3]
    if(d===0)continue
    const a=1-exp(-d),w=a/d
    const r=density[i]*w,g=density[i+1]*w,b=density[i+2]*w
    density[i]=r;density[i+1]=g;density[i+2]=b;density[i+3]=a
    half[i]=toHalf(r);half[i+1]=toHalf(g);half[i+2]=toHalf(b);half[i+3]=toHalf(a)
   }
  }
 }
 function upload(){
  origin.copy(nextOrigin)
  flip^=1
  const targetAtlas=flip?atlasB:atlasA
  u.uProbeVolume.value=targetAtlas
  writeLight(targetAtlas,bounds)
 }
 function update(toggles){
  const control=u.uGridControl.value
  control.set(toggles.canopy??1,toggles.voxels??1,toggles.returnFlux??1.14,toggles.gridStudy??0)
  if(!control.y)return
  if(!toggles.halfRateVoxel||!primed){
   primed=true;phase=0
   beginSplat(false)
   splatSlice(0,batchActors.length)
   convertHalf()
   for(let level=1;level<4;level++)gather(density,half,level)
   upload()
   return
  }
  // Spread voxel GI work evenly across 4 frames (eliminating alternating 4 ms spikes).
  if(phase===0){
   beginSplat(true)
   splatSlice(0,batchMid)
   phase=1
  }else if(phase===1){
   splatSlice(batchMid,batchActors.length)
   convertHalf()
   phase=2
  }else if(phase===2){
   for(let level=1;level<4;level++)gather(density,half,level)
   phase=3
  }else{
   upload()
   phase=0
  }
 }
 return {update,prewarm,dispose(){
  source.dispose()
  u.uProbeVolume.value=atlasA
  delete u.uProbeVolume.atlases
  atlasB.dispose()
 }}
}
