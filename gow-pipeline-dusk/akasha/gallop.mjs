import {articulate,articulations} from './canter.mjs'
import {retarget} from './arabian.mjs'
import * as T from 'three'
// The source rig assigned its entire tail to the left and right hocks.
// Flood the connected hair below the dock, welding coincident UV splits
// only in the adjacency graph. Preserve the exported topology and textures.
export function fitHorse(mesh){
 const g=mesh.geometry,{position:p,skinIndex:idx,skinWeight:w}=g.attributes
 const bones=Object.fromEntries(mesh.skeleton.bones.map((b,i)=>[b.name,i]))
 const parent=Int32Array.from({length:p.count},(_,i)=>i)
 function root(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 const join=(a,b)=>parent[root(a)]=root(b)
 const split=new Map()
 const dock=1.274
 let tip=0,tipZ=-Infinity
 for(let i=0;i<p.count;i++){
  if(p.getY(i)>=dock)continue
  if(p.getZ(i)>tipZ){tip=i;tipZ=p.getZ(i)}
  const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*10000)).join('_')
  if(split.has(key))join(i,split.get(key))
  else split.set(key,i)
 }
 for(let i=0;i<g.index.count;i+=3)for(let k=0;k<3;k++){
  const a=g.index.getX(i+k),b=g.index.getX(i+(k+1)%3)
  if(p.getY(a)<dock&&p.getY(b)<dock)join(a,b)
 }
 const smooth=T.MathUtils.smoothstep
 const caudal=root(tip)
 const triangles=[]
 for(let j=0;j<g.index.count;j+=3){
  const a=g.index.getX(j),b=g.index.getX(j+1),c=g.index.getX(j+2)
  if([a,b,c].every(i=>root(i)===caudal))continue
  triangles.push(a,b,c)
 }
 g.setIndex(triangles)
 let hairs=0
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(x)
  if(root(i)===caudal||y>=dock&&a<.177&&z>1.013){
   const tail=(1-smooth(y,1.196,1.58))*smooth(z,.94,1.071)*.142
   w.setXYZW(i,1-tail,tail,0,0)
   idx.setXYZW(i,bones.Barrel,bones.Tail,0,0)
   hairs++
   continue
  }
  const rear=z>.33
  const shoulder=rear?smooth(z,.352,.781):1-smooth(z,-.248,.139)
  const upper=(1-smooth(y,rear?.76:.72,1.406))*shoulder*smooth(a,0,.176)
  const leg=upper+(1-upper)*(1-smooth(y,.657,rear?1.037:.899))
  const code=(rear?'B':'F')+(x<0?'L':'R')
  const shin=1-smooth(y,.507,.811)
  const neck=smooth(y,1.33,1.74-.326*smooth(-z,.595,.92))*(1-smooth(z,-.457,-.09))
  const head=smooth(-z,.655,.884)
  if(y>1.36&&z<-.09){
   w.setXYZW(i,1-neck,neck*(1-head),neck*head,0)
   idx.setXYZW(i,bones.Barrel,bones.Neck,bones.Head,0)
  }else{
   w.setXYZW(i,1-leg,leg*(1-shin),leg*shin,0)
   idx.setXYZW(i,bones.Barrel,bones['Leg_'+code],bones['Shin_'+code],0)
  }
 }
 idx.needsUpdate=true;w.needsUpdate=true
 return hairs
}

export function gallop(horse,offset,travel){
 const mount=horse.root.getObjectByName('WarhorseMesh')
 if(!mount.geometry.userData.equine){fitHorse(mount);articulate(mount)}
 return retarget(horse,offset,travel,articulations)
}
