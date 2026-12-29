// Offline transfer. Each surface keeps its own tree so that spatially
// coincident objects, such as a hand and the bar it grasps, cannot share
// skin weights. Work in the stance used to generate the motion atlas.
import * as T from 'three'
const {min,max,sqrt}=Math
const v=()=>new T.Vector3()
export function projection(g,indices){
 const attr=g.attributes,p=attr.position
 const count=indices.length/3
 const facets=Array.from({length:count},(_,k)=>{
   const i=indices[k*3],j=indices[k*3+1],l=indices[k*3+2]
   const tri=new T.Triangle(v().fromBufferAttribute(p,i),v().fromBufferAttribute(p,j),v().fromBufferAttribute(p,l))
   return {tri,normal:tri.getNormal(v()),vertices:[i,j,l],center:tri.getMidpoint(v())}
 })
 function partition(faces){
   const box=new T.Box3()
   for(const {tri} of faces)box.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
   if(faces.length<=9)return {box,faces}
   const d=box.getSize(v()),axis=d.x>d.y&&d.x>d.z?'x':d.y>d.z?'y':'z'
   faces.sort((a,b)=>a.center[axis]-b.center[axis])
   const n=faces.length>>1
   return {box,a:partition(faces.slice(0,n)),b:partition(faces.slice(n))}
 }
 const tree=partition(facets)
 let best,normal,hit,dest,width
 const point=v(),trial=v(),at=v(),weights=v(),unit=v(),search=v()
 function gap(node){
   return node.box.clampPoint(dest,point).distanceToSquared(dest)
 }
 function visit(node){
   if(node.faces){
     for(const f of node.faces){
       f.tri.closestPointToPoint(dest,trial)
       const d=trial.distanceToSquared(dest)
       if(d>best)continue
       const cost=d+width*(1.-f.normal.dot(normal))
       if(cost<best){best=cost;hit=f;at.copy(trial)}
     }
   }else{
     const a=gap(node.a),b=gap(node.b)
     if(a<b){
       if(a<best)visit(node.a)
       if(b<best)visit(node.b)
     }else{
       if(b<best)visit(node.b)
       if(a<best)visit(node.a)
     }
   }
 }
 const channels=['aDye','aAlloy','aRest','aPattern']
 const bones=new Float32Array(256)
 const unique=new Uint8Array(6),u=[0,0,0]
 function sample(pos,n,area,out,texel=null){
   dest=pos;normal=n;best=Infinity;hit=null;width=.059*area*area
   visit(tree)
   if(!hit)throw Error('Missing reference surface')
   const ids=hit.vertices
   if(!hit.tri.getBarycoord(at,weights))weights.set(1,0,0)
   weights.toArray(u)
   if(texel){
     const [i,j,k]=ids
     const [a,b,c]=u
     let t=0
     for(const field of [attr.aDye,attr.aAlloy])for(let h=0;h<4;h++)
        texel[t++]=field.getComponent(i,h)*a+field.getComponent(j,h)*b+field.getComponent(k,h)*c
     unit.setScalar(0)
     for(let i=0;i<3;i++)unit.addScaledVector(search.fromBufferAttribute(attr.normal,ids[i]),u[i])
     unit.normalize()
     const d=n.dot(unit)
     if(d<0.)unit.negate()
     if(Math.abs(d)<.18)unit.lerp(n,.49).normalize()
     unit.toArray(texel,8)
     return Math.sqrt(best)
   }
   let size=0,wind=0,largest=0,major=0
   for(let i=0;i<3;i++){
    const j=ids[i],weight=min(1,max(0,u[i]))
    const h=attr.aLink
    if(weight>largest){largest=weight;major=j}
    wind+=weight*h.getW(j)
    for(let k=0;k<2;k++){
      const a=h.getComponent(j,k)
      if(bones[a]===0)unique[size++]=a
      bones[a]+=weight*(k===0?1-h.getZ(j)/255:h.getZ(j)/255)
    }
   }
   let first=0,second=0,x=0,y=0
   for(let i=0;i<size;i++){
    const j=unique[i],w=bones[j]
    if(w>x){y=x;second=first;x=w;first=j}
    else if(w>y){y=w;second=j}
    bones[j]=0
   }
   out.aLink.push(first,second,y>.046?Math.round(255*y/(x+y)):0,Math.round(wind))
   for(const key of channels){
    const a=attr[key]
    for(let k=0;k<a.itemSize;k++){
      out[key].push(key==='aPattern'&&k===3?a.getW(major):
       a.getComponent(ids[0],k)*u[0]+a.getComponent(ids[1],k)*u[1]+a.getComponent(ids[2],k)*u[2])
    }
   }
   unit.setScalar(0)
   for(let i=0;i<3;i++)unit.addScaledVector(search.fromBufferAttribute(attr.normal,ids[i]),u[i])
   unit.normalize()
   const align=unit.dot(n)
   if(align<0)unit.negate()
   const f=.29+min(.58,Math.abs(align)*.81)
   search.copy(n).lerp(unit,f).normalize()
   search.toArray(out.normal,out.normal.length)
   return dest.distanceTo(at)
 }
 return sample
}

