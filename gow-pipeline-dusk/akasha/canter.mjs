// Five pivots on the locally supplied warhorse. The Arabian action is
// evaluated on this skeleton after measuring the neutral body sections.
import * as T from 'three'
const {abs}=Math
const {smoothstep,lerp}=T.MathUtils
const V=(...x)=>new T.Vector3(...x)
const legs=['BL','BR','FL','FR']

// Neutral centres fitted to transverse sections through the scan.
// The last point is the centre of the ground-bearing surface, not a joint.
export function articulations(code){
 const front=code[0]==='F',side=code[1]==='L'?-1:1
 const x=side*(front?.181:.173)+.00182,z=front?-.363:.837
 const joints=front?[[1.234,-.487],[.932,-.222],[.535,-.296],[.199,-.278],[.086,-.335],[0,z]]:
  [[1.368,.859],[.973,.627],[.627,.921],[.202,.925],[.086,.868],[0,z]]
 return joints.map(([y,w])=>V(x,y,w))
}
const keys=['Upper','Lower','Cannon','Pastern','Claw']
const smooth=(a,b,x)=>smoothstep(x,a,b)
function weights(g,lookup){
 const p=g.attributes.position,idx=g.attributes.skinIndex,w=g.attributes.skinWeight
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),a=abs(x),y=p.getY(i),z=p.getZ(i),front=z<.334
  if(y>1.553||front&&z<-.653)continue
  const code=(front?'F':'B')+(x<0?'L':'R'),K=front?.535:.627
  const hoof=1-smooth(.102,.163,y)
  const pastern=1-smooth(.154,.273,y)
  const shank=1-smooth(K-.105,K+.111,y)
  const lower=1-smooth(front?.765:.827,front?1.092:1.143,y)
  // Narrow the transition across the sternum. Keep the inner gluteal
  // crease with the pelvis. The sternum is above both crossing legs.
  const thigh=front?1-smooth(-.281,-.009,z):smooth(.422,.714,z)
  const chest=front?smooth(-.608,-.466,z)*(1-smooth(.914,1.287,y)):(1-smooth(.984,1.446,y))
  const outer=smooth(.019,.162,a)
  const group=(front?1-smooth(-.129,.027,z):smooth(.451,.62,z))*smooth(.005,.095,a)
  const lateral=lerp(group,outer*thigh,smooth(.768,1.089,y))
  const upper=lerp(1,lateral*chest,smooth(.676,front?.898:.926,y))
  if(upper<.000002)continue
  const joints=[['Barrel',1-upper],['Upper'+code,upper*(1-lower)],
   ['Lower'+code,upper*lower*(1-shank)],['Cannon'+code,shank*(1-pastern)],
   ['Pastern'+code,pastern*(1-hoof)],['Claw'+code,hoof]]
  let n=0,total=0
  idx.setXYZW(i,0,0,0,0);w.setXYZW(i,0,0,0,0)
  for(const [name,t] of joints){
    if(t<1e-6)continue
    idx.setComponent(i,n,lookup.get(name))
    w.setComponent(i,n++,t)
    total+=t
  }
  for(let j=0;j<n;j++)w.setComponent(i,j,w.getComponent(i,j)/total)
  if(n>4)throw Error('Excess skin influences')
 }
 idx.needsUpdate=true;w.needsUpdate=true
}
export function articulate(mount){
 const {bones,boneInverses}=mount.skeleton
 const list=bones.slice(),inv=boneInverses.slice()
 for(const code of legs){
  const p=articulations(code)
  for(const [i,key] of keys.entries()){
    const q=p[i],b=new T.Bone()
    b.name=key+code;b.position.copy(q)
    mount.parent.add(b)
    list.push(b);inv.push(new T.Matrix4().makeTranslation(-q.x,-q.y,-q.z))
  }
 }
 mount.bind(new T.Skeleton(list,inv),mount.bindMatrix)
 weights(mount.geometry,new Map(list.map((b,i)=>[b.name,i])))
}
