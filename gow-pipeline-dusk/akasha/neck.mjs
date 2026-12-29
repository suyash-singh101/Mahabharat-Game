// The head scan stops at an open ring a few mm above the gorget.
// Continue that ring through the moving collar directly on the skin mesh.
// No interpenetrating cap, separate rig, second material or duplicate seam.
import * as T from 'three'
const {smoothstep,lerp}=T.MathUtils
const {round,cos,sin,atan2,abs,exp}=Math

// Inverse of the portrait placement in native-rig/build.py. This is a
// calibration of the bind frame, independent of vertex order and morphs.
export const portraitBind='((vec3(-position.x,position.y,-position.z)-vec3(0.,.111765703,.010651681))/1.085)'
export function nativeFace(o){
 return o?.isSkinnedMesh&&o.skeleton.bones.some(b=>b.name==='JoHead1')
}

function rim(geo,limit=1.705){
 const p=geo.attributes.position,I=geo.index
 const shared=new Map(),paired=new Map()
 function id(i){
  const key=round(p.getX(i)*1e4)+','+round(p.getY(i)*1e4)+','+round(p.getZ(i)*1e4)
  if(!shared.has(key))shared.set(key,i)
  return shared.get(key)
 }
 for(let i=0;i<I.count;i+=3){
  for(let j=0;j<3;j++){
   const a=I.getX(i+j),b=I.getX(i+(j+1)%3)
   if(p.getY(a)>limit||p.getY(b)>limit)continue
   const u=id(a),v=id(b)
   const key=u<v?u*p.count+v:v*p.count+u
   if(paired.has(key))paired.delete(key)
   else paired.set(key,[a,b])
  }
 }
 const ring=Array.from(paired.values())
 const next=new Map(ring.map(([a,b])=>[id(a),id(b)]))
 let index=id(ring[0][0])
 const first=index
 for(let i=0;i<ring.length;i++){
  const old=index
  index=next.get(index);next.delete(old)
 }
 if(index!==first||next.size||ring.length<16)throw Error('Portrait neck boundary changed')
 return ring
}

export function throat(model,plain){
 if(plain)return extendThroat({geometry:plain},true)

 let face
 model.traverse(o=>{if(o.userData.portraitPiece==='face'&&nativeFace(o))face=o})
 if(!face||face.geometry.userData.extended)return
 extendThroat(face,false)
}
function extendThroat(face,plain){
 const geo=face.geometry
 const edges=rim(geo,plain?1.466:1.705),top=[...new Set(edges.flat())],p=geo.attributes.position
 const slots=new Map(top.map((id,k)=>[id,k]))
 const count=top.length,n=12,start=p.count
 function idx(i,k){return k===0?i:start+count*(k-1)+slots.get(i)}
 const indices=Array.from(geo.index.array)
 for(let k=1;k<=n;k++)for(const [a,b] of edges){
  indices.push(idx(b,k-1),idx(a,k-1),idx(a,k),idx(a,k),idx(b,k),idx(b,k-1))
 }
 function extend(attr,morph=false){
  const size=attr.itemSize,length=(start+count*n)*size
  const array=new attr.array.constructor(length)
  array.set(attr.array)
  for(let k=1;k<=n;k++)for(const i of top){
   const w=morph?1-smoothstep(k/n,0,.4):1,d=idx(i,k)*size
   for(let j=0;j<size;j++)array[d+j]=attr.array[i*size+j]*w
  }
  return new T.BufferAttribute(array,size,attr.normalized)
 }
 for(const [key,a] of Object.entries(geo.attributes))geo.setAttribute(key,extend(a))
 for(const [key,attrs] of Object.entries(geo.morphAttributes))geo.morphAttributes[key]=attrs.map(a=>extend(a,true))
 geo.setIndex(indices)
 const {position,skinWeight,skinIndex}=geo.attributes
 const neck=face.skeleton?.bones.findIndex(b=>b.name==='JONeck1')
 const spine=face.skeleton?.bones.findIndex(b=>b.name==='JOBack3')
 for(let k=1;k<=n;k++)for(const i of top){
  const t=k/n,id=idx(i,k),s=smoothstep(t,0,.91)
  const x=p.getX(i),z=p.getZ(i)
  const a=plain?atan2(x-.002,z+.008):atan2(x,.003-z)
  const band=abs(a)-(.97-.57*t)
  const muscle=exp(-band*band*36)*.007*sin(t*3.46)
  const throat=.004*exp(-a*a*13-(t-.23)**2*54)
  if(plain){
   const r=.055+.024*t*t+muscle
   position.setXYZ(id,lerp(x,.002+r*sin(a),s),lerp(p.getY(i),1.324,t),lerp(z,-.009+r*cos(a)+throat,s))
   continue
  }
  const radius=.061+.047*t*t+muscle
  position.setXYZ(id,lerp(x,radius*sin(a),s),lerp(p.getY(i),1.569,t),
    lerp(z,.009+t*.013-radius*cos(a)-throat,s))
  const blend=smoothstep(t,.01,.99)
  let weight=0
  for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===neck)weight+=skinWeight.getComponent(i,j)
  skinIndex.setXYZW(id,neck,spine,0,0)
  skinWeight.setXYZW(id,weight*(1-blend),1-weight*(1-blend),0,0)
 }
 const old=geo.attributes.normal.array.slice(0,start*3)
 geo.computeVertexNormals()
 geo.attributes.normal.array.set(old)
 geo.computeBoundingBox()
 geo.computeBoundingSphere()
 geo.userData.extended={seam:edges.length,vertices:n*count}
}

