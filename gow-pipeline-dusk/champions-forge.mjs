// Armour is authored in the original rig's millimetre bind space. Every
// accessory on a fighter shares one indexed draw and the fighter's material.
import {indexedNormals} from './akasha/cloth-grid.mjs'
import * as T from 'three'

const {cos,sin,PI}=Math
export const TAU=2*PI
const identity=(x,y,z)=>[x,y,z]
export function frame(x,y,z,rx=0,ry=0,rz=0){
 const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).elements
 return (i,j,k)=>[x+i*m[0]+j*m[4]+k*m[8],y+i*m[1]+j*m[5]+k*m[9],z+i*m[2]+j*m[6]+k*m[10]]
}

// finishPaint channels are steel, brass, fabric and skin. Leather has none.
const paint=(hex,steel=0,brass=0,cloth=0)=>({
 color:new T.Color(hex), mask:[steel,brass,cloth,0].map(x=>Math.round(255*x))
})
export const metals={
 gold:paint(0xe5ac50,0,1), light:paint(0xffda87,0,1), bronze:paint(0xa06333,0,.87),
 shadow:paint(0x5e3726,0,.5), iron:paint(0x333446,1), steel:paint(0x7a8693,1),
 silver:paint(0xdbe2db,1), blue:paint(0x194461,.83), teal:paint(0x16757b,.56),
 enamel:paint(0x142e4e,.67), black:paint(0x222430,.86), garnet:paint(0x9d211b,.48),
 leather:paint(0x4d2819), wood:paint(0xaf6c34), ash:paint(0x231715), ivory:paint(0xe1c698,.21),
 silk:paint(0x9c2624,0,0,1), saffron:paint(0xf78223,0,0,1), wine:paint(0x581726,0,0,1),
 indigo:paint(0x193357,0,0,1), azure:paint(0x126077,0,0,1), cord:paint(0xdead67,0,0,.63)
}

// Keep the authoring positions in double precision until all projections
// and fittings are done. The other streams have the GPU attribute's exact
// storage type. No boxed arrays or spread-copy of a million indices.
function grow(array,Type,length){
 if(!array)return new Type(length)
 if(array.buffer.transfer)return new Type(array.buffer.transfer(Type.BYTES_PER_ELEMENT*length))
 const next=new Type(length)
 next.set(array)
 return next
}

export class Forge {
 constructor(body,capacity=1024){
  this.joints=body?new Map(body.skeleton.bones.map((joint,i)=>[joint.name,i])):new Map([['Chest',0]])
  this.count=0
  this.reserve(capacity)
  this.wind=[]
  this.groups={common:[],boss:[],broken:[],intact:[]}
  this.indices=this.groups.common
  this.bind(this.joints.has('Chest')?'Chest':this.joints.keys().next().value)
 }
 reserve(size){
  this.capacity=size
  this.coords=grow(this.coords,Float64Array,3*size)
  this.surface=grow(this.surface,Float32Array,4*size)
  this.colors=grow(this.colors,Float32Array,3*size)
  this.masks=grow(this.masks,Uint8Array,4*size)
  this.ids=grow(this.ids,Uint16Array,4*size)
  this.weights=grow(this.weights,Float32Array,4*size)
 }
 get points(){return this.pointView??=this.coords.subarray(0,this.count*3)}
 get frames(){return this.frameView??=this.surface.subarray(0,this.count*4)}
 bind(name,transform=identity,blendName=name,weight=0){
  const a=this.joints.get(name),b=this.joints.get(blendName)
  if(a==null||b==null)throw Error('Missing equipment joint '+name+' / '+blendName)
  this.bones=[a,b,0,0];this.frame=transform;this.blend=weight
 }
 vertex(p,material,shade=1,wave=0){
  const [x,y,z]=this.frame(...p),i=this.count
  if(i===this.capacity)this.reserve(2*i)
  this.pointView=this.frameView=null
  this.count++
  const {color,mask}=this.palette?.get(material)??material
  const gain=shade*(.985+.04*sin(x*.089+y*.113+z*.043))
  const a=3*i,b=4*i,q=this.coords,c=this.colors,f=this.surface
  q[a]=x*.001;q[a+1]=y*.001;q[a+2]=z*.001
  c[a]=color.r*gain;c[a+1]=color.g*gain;c[a+2]=color.b*gain
  // Plain finish zone still gets the existing brushed metal/cloth treatment.
  if(this.zone){f[b]=.001*p[0];f[b+1]=.001*p[1];f[b+2]=.001*p[2];f[b+3]=this.zone}
  else{f[b]=.001*x;f[b+1]=.001*y;f[b+2]=.001*z}
  this.masks.set(mask,b)
  const t=typeof this.blend==='function'?this.blend(x,y,z):this.blend
  this.ids.set(this.bones,b)
  this.weights[b]=1-t;this.weights[b+1]=t
  if(wave)this.wind.push([i,x*.001,y*.001,z*.001,wave*.001,y*.007-z*.006])
 }
 // The callback supplies one point, material, vertex occlusion and optional
 // flutter amplitude. Joined rings share the seam for continuous normals.
 grid(cols,rows,sample,loop=false,flip=false){
  const start=this.count,edges=loop?cols:cols-1
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   this.vertex(...sample(x,y,x/edges,y/(rows-1)))
   if(!y||x===edges)continue
   const a=start+(y-1)*cols+x,b=start+(y-1)*cols+(x+1)%cols
   if(flip)this.indices.push(a,b+cols,b,a,a+cols,b+cols)
   else this.indices.push(a,b,b+cols,a,b+cols,a+cols)
  }
 }
 // [height, radius, depth, surface, shade, centreX, centreZ]
 loft(rows,n=16,warp){
  this.grid(n,rows.length,(i,j,u)=>{
   const [y,w,d,c,s=1,x=0,z=0]=rows[j],a=TAU*u
   const point=[x+w*sin(a),y,z+d*cos(a)]
   return [point,c,s*(warp?.(point,a,j)??1)]
  },true)
 }
 bead([x,y,z],w,h,d,coat,n=8){
  this.loft([[-.99,.09,.70],[-.42,.93,.8],[.42,.93,1],[.99,.09,1.15]]
   .map(([v,r,l])=>[y+h*v,w*r,d*r,coat,l,x,z]),n)
 }
 // Carry a local cross section along a curved path. Each path knot can
 // specify its own radius, depth and material for chased ridges and hems.
 tube(path,coat,r=4,n=6){
  const points=path.map(p=>new T.Vector3(...p))
  let axis=new T.Vector3(1,0,0)
  const last=points.length-1,loop=last>3&&points[0].distanceToSquared(points[last])<1e-8
  const frames=points.map((p,i)=>{
   const along=(points[i+1]??(loop?points[1]:p)).clone().sub(points[i-1]??(loop?points[last-1]:p)).normalize()
   if(Math.abs(axis.dot(along))>.99)axis.set(0,0,1)
   if(Math.abs(axis.dot(along))>.99)axis.set(0,1,0)
   const depth=axis.clone().cross(along).normalize()
   axis=along.clone().cross(depth).normalize()
   return [axis,depth]
  })
  if(loop){
   // Spread the residual twist of a transported section around the loop.
   // The first and last rings must coincide even on a nonplanar curve.
   const start=frames[0][0],end=frames[last][0],along=frames[last][1].clone().cross(end)
   const angle=Math.atan2(end.clone().cross(start).dot(along),end.dot(start))
   for(let i=1;i<=last;i++){
    const [x,z]=frames[i]
    along.crossVectors(z,x)
    x.applyAxisAngle(along,angle*i/last)
    z.applyAxisAngle(along,angle*i/last)
   }
  }
  this.grid(n,points.length,(i,j,u)=>{
   const [x,z]=frames[j],[,,,w=r,d=w,c=coat,s=1,wave=0]=path[j]
   const q=points[j].clone().addScaledVector(x,w*sin(u*TAU)).addScaledVector(z,d*cos(u*TAU))
   return [q.toArray(),c,s,wave]
  },true)
 }
 attach(parent,body,name,skinned=true){
  const geo=new T.BufferGeometry()
  const {broken,common,boss,intact}=this.groups
  // These contiguous ranges swap an intact or splintered dhal with no
  // material switch, new GPU allocations, or changes to the hand rig.
  const Index=this.count>65535?Uint32Array:Uint16Array
  const index=new Index(broken.length+common.length+boss.length+intact.length)
  let start=0
  for(const list of [broken,common,boss,intact]){
    index.set(list,start)
    start+=list.length
  }
  geo.setIndex(new T.BufferAttribute(index,1))
  // Distance levels must retain the exact four contiguous equipment ranges.
  geo.userData.sections=[broken,common,boss,intact].map(part=>part.length)
  // Keep only the counts in the live draw-range callback. The geometry
  // already owns a packed copy of every index.
  const [nBroken,nCommon,nBoss,nIntact]=geo.userData.sections
  const position=new T.Float32BufferAttribute(this.points,3)
  geo.setAttribute('position',position)
  geo.setAttribute('color',new T.Float32BufferAttribute(this.colors.subarray(0,this.count*3),3))
  geo.setAttribute('finishPaint',new T.Uint8BufferAttribute(this.masks.subarray(0,this.count*4),4,true))
  geo.setAttribute('finishFrame',new T.Float32BufferAttribute(this.frames,4))
  if(skinned){
   geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.ids.subarray(0,this.count*4),4))
   geo.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights.subarray(0,this.count*4),4))
  }
  indexedNormals(geo)
  const mesh=skinned?new T.SkinnedMesh(geo,body.material):new T.Mesh(geo,body.material)
  if(skinned)mesh.bind(body.skeleton,body.bindMatrix)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.name=name
  parent.add(mesh)
  const wind=this.wind
  const wCount=wind.length
  const wIdx=new Int32Array(wCount)
  const wX=new Float32Array(wCount),wY=new Float32Array(wCount),wZ=new Float32Array(wCount)
  const wGain=new Float32Array(wCount),wPhase=new Float32Array(wCount)
  for(let k=0;k<wCount;k++){
   const [i,x,y,z,gain,phase]=wind[k]
   wIdx[k]=i*3;wX[k]=x;wY[k]=y;wZ[k]=z;wGain[k]=gain;wPhase[k]=phase
  }
  const begin=wind[0]?.[0]??0,end=wind.at(-1)?.[0]??0
  if(wCount){
   position.setUsage(T.DynamicDrawUsage)
   geo.userData.dynamicRange=[begin*3,(end-begin+1)*3]
  }
  const posArr=position.array
  let previousTime
  return {
   set(elite,damaged){
    const start=damaged?0:nBroken
    const count=nCommon+(elite?nBoss+(damaged?nBroken:nIntact):0)
    geo.setDrawRange(start,count)
    mesh.visible=count>0
   },
   update(time){
    if(!wCount||!mesh.visible||time===previousTime)return
    if(previousTime!==undefined&&time>previousTime&&time-previousTime<.031)return
    previousTime=time
    const t4=time*4.4,t9=time*9.8
    for(let k=0;k<wCount;k++){
     const i3=wIdx[k],gain=wGain[k],phase=wPhase[k]
     const a=t4+phase
     const wave=sin(a)+.24*sin(t9+phase*2)
     posArr[i3]=wX[k]+gain*wave*.53
     posArr[i3+1]=wY[k]+gain*cos(a)*.28
     posArr[i3+2]=wZ[k]+gain*wave
    }
    position.clearUpdateRanges()
    position.addUpdateRange(begin*3,(end-begin+1)*3)
    position.needsUpdate=true
   }
  }
 }
}
