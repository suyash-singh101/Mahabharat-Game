// The combat sweep decides if an attack connects. Refine that result on
// both pieces of actual, posed equipment. Keep the two anchors in material
// space, so the mark follows a plate as the defender turns or falls.
import * as T from 'three'
import {crossing,locate,prepareCrossing,skinBlocks,outside} from './crossing.mjs'
const {max,min,floor,abs,sqrt}=Math
const V=(...p)=>new T.Vector3(...p)
const frame=()=>new T.Matrix4()
const lookup=new WeakMap(),weapons=new WeakMap()

// The talwar and dhal are rigid assemblies. A median tree is shared by
// every cut, including those made from the reverse side of the blade.
function tool(prop,ram){
 const a=V(),b=V(),p=V(),all=[],unique=new Set()
 const inv=prop.matrixWorld.clone().invert()
 function include(pt){
   const key=(Math.round(pt.x*505)*2048+Math.round(pt.y*505))*2048+Math.round(pt.z*505)
   if(unique.has(key))return
   unique.add(key)
   all.push(pt.clone())
 }
 prop.traverseVisible(o=>{
   if(!o.isMesh||!o.geometry.index)return
   if(!ram&&o.name!=='GoWTalwarMesh_2')return
   const m=frame().multiplyMatrices(inv,o.matrixWorld)
   const {position:P}=o.geometry.attributes,I=o.geometry.index.array
   for(let i=0;i<P.count;i++)include(p.fromBufferAttribute(P,i).applyMatrix4(m))
   if(ram)return
   for(let i=0;i<I.length;i+=3)for(let k=0;k<3;k++){
     const x=I[i+k],y=I[i+(k+1)%3]
     if(x>=y)continue
     a.fromBufferAttribute(P,x).applyMatrix4(m)
     b.fromBufferAttribute(P,y).applyMatrix4(m)
     const n=min(52,Math.ceil(a.distanceTo(b)/.0037))
     for(let j=1;j<n;j++)include(p.lerpVectors(a,b,j/n))
   }
 })
 function build(items){
   const node={min:V(Infinity,Infinity,Infinity),max:V(-Infinity,-Infinity,-Infinity)}
   for(const q of items){node.min.min(q);node.max.max(q)}
   if(items.length<12){node.items=items;return node}
   const {x,y,z}=V().subVectors(node.max,node.min)
   const axis=x>y&&x>z?'x':y>z?'y':'z'
   const middle=.5*(node.min[axis]+node.max[axis])
   const l=[],r=[]
   for(const q of items)(q[axis]<middle?l:r).push(q)
   node.axis=axis;node.split=middle;node.left=build(l);node.right=build(r)
   return node
 }
 const root=build(all)
 let radius,nearest
 function search(node){
   const a=node.min,b=node.max
   const x=max(a.x-p.x,0,p.x-b.x)
   const y=max(a.y-p.y,0,p.y-b.y)
   const z=max(a.z-p.z,0,p.z-b.z)
   if(x*x+y*y+z*z>=radius)return
   if(node.items){
     for(const q of node.items){
       const d=q.distanceToSquared(p)
       if(d<radius){radius=d;nearest=q}
     }
     return
   }
   const delta=p[node.axis]-node.split
   search(delta<0?node.left:node.right)
   if(delta*delta<radius)search(delta<0?node.right:node.left)
 }
 return (pt,bound)=>{
   p.copy(pt);radius=bound;nearest=null
   search(root)
   return nearest
 }
}
function catalog(o){
 const {geometry:g}=o
 const {position:p,skinIndex:j,skinWeight:w}=g.attributes
 const unique=new Set(),raw=[],index=g.index
 const lo=g.drawRange.start,hi=min(index.count,lo+g.drawRange.count)
 const key=(x,y,z,id)=>((id*4096+floor(x*285))*4096+floor(y*285))*4096+floor(z*285)
 for(let k=lo;k<hi;k++){
   const i=index.getX(k)
   const hash=key(p.getX(i),p.getY(i),p.getZ(i),j.getX(i))
   if(unique.has(hash))continue
   unique.add(hash);raw.push(i)
 }
 const ids=Uint32Array.from(raw)
 const blocks=skinBlocks(g,ids,96),slots=[],active=[]
 for(const i of ids)for(let l=0;l<4;l++){
   if(!w.getComponent(i,l))continue
   const bone=j.getComponent(i,l)
   if(!slots[bone]){slots[bone]=frame();active.push(bone)}
 }
 const local=V(),region=new T.Box3()
 return {lo,hi,each(visit,start,radius){
   const bones=o.skeleton.bones,inverses=o.skeleton.boneInverses
   for(const i of active)slots[i].multiplyMatrices(bones[i].matrixWorld,inverses[i]).multiply(o.bindMatrix)
   const bounded=o.bindMode===T.AttachedBindMode&&!g.morphAttributes.position?.length
   for(const block of blocks){
     // A point outside this radius already loses on distance bias
     // alone. Keep evaluating candidates in their original order.
     if(bounded){
       const d=radius()
       region.min.copy(start).addScalar(-d);region.max.copy(start).addScalar(d)
       if(outside(block,region,slots))continue
     }
     for(let k=block.start;k<block.end;k++){
       const i=ids[k],bone=j.getX(i)
       if(w.getX(i)<.99999){
         o.getVertexPosition(i,local).applyMatrix4(o.matrixWorld)
       }else{
         local.fromBufferAttribute(p,i).applyMatrix4(slots[bone])
       }
       visit(local,i,o)
     }
   }
 }}
}
const support=['Kaurava regalia','Vanguard • fitted armour','Einherjar Vanguard_Arms_and_hands','Einherjar Vanguard_Legs_and_boots']
function card(o){
 const g=o.geometry,hi=min(g.index.count,g.drawRange.start+g.drawRange.count)
 let all=lookup.get(o)
 if(!all){all=new Map();lookup.set(o,all)}
 const key=g.drawRange.start*1e7+hi
 if(!all.has(key))all.set(key,catalog(o))
 return all.get(key)
}
export function fitSurfaces(rig,unit){
 for(const [prop,ram] of [[rig.sword,false],[rig.shield,true]]){
   prop.updateWorldMatrix(true,true)
   if(!weapons.has(prop))weapons.set(prop,tool(prop,ram))
 }
 for(const soldier of unit)for(const name of support){
   const o=soldier.group.getObjectByName(name)
   if(o?.geometry){card(o);prepareCrossing(o.geometry)}
 }
}
export function pair(prop,soldier,start,ram,pivot,previous){
 prop.updateWorldMatrix(true,true)
 soldier.group.updateMatrixWorld(true)
 soldier.cloth?.plates?.()
 soldier.group.updateMatrixWorld(true)
 if(!weapons.has(prop))weapons.set(prop,tool(prop,ram))
 const closest=weapons.get(prop)
 const inv=prop.matrixWorld.clone().invert()
 const scale=prop.getWorldScale(V()).x
 const S=V(),q=V()
 let best=.427*.427,target
 function consider(p,i,o){
  const separation=start.distanceToSquared(p)
  const bias=.0144*separation
  if(separation>.57**2||bias>best)return
  const local=closest(q.copy(p).applyMatrix4(inv),(best-bias)/(scale*scale))
  if(!local)return
  S.copy(local).applyMatrix4(prop.matrixWorld)
  const deviation=S.distanceToSquared(p)
  const reach=p.distanceTo(pivot)-S.distanceTo(pivot)
  const weight=deviation+bias+.47*reach*reach
  if(weight>=best)return
  best=weight
  target={prop,soldier,local,point:p.clone(),source:S.clone(),i,o,start,ram,
    at:V().fromBufferAttribute(o.geometry.attributes.position,i)}
 }
 const surfaces=support.map(name=>soldier.group.getObjectByName(name)).filter(o=>o?.visible)
 const edge=!ram&&crossing(prop,surfaces,previous,start)
 if(edge){
   target={...edge,prop,soldier,start,ram,at:locate(edge,V(),false)}
 }else{
   const radius=()=>min(.57,sqrt(best/.0144))
   for(const o of surfaces)card(o).each(consider,start,radius)
 }
 if(target){
   const {local,source,point,o,i}=target
   const normalMatrix=new T.Matrix3().getNormalMatrix(o.matrixWorld)
   const {skinIndex:j,normal:n,finishPaint:dye}=o.geometry.attributes
   const joint=o.skeleton.bones[j.getX(i)]
   const bind=frame().multiplyMatrices(joint.matrixWorld,o.skeleton.boneInverses[j.getX(i)]).multiply(o.bindMatrix)
   target.bone=joint.name
   target.plane=V().fromBufferAttribute(n,i).applyMatrix3(normalMatrix.getNormalMatrix(bind)).normalize()
   target.steel=dye?dye.getX(i)+dye.getY(i):0
   target.reach=source.distanceTo(point)
   target.negative=prop.worldToLocal(point.clone()).sub(local)
 }
 return target
}
