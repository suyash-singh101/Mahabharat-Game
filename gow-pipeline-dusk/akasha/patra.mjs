// The outer shoots in the windbreak, in a metre-long local frame, +Z
// along the twig. All three resolutions retain the same growing points.
import * as T from 'three'
const {sin,cos,sqrt,pow,PI,min,max,abs}=Math
const rng=n=>()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
const V=(...a)=>new T.Vector3(...a)
const up=V(0,1,0)
export function shoot(id,peepal){
 const random=rng(1437+id*73+(peepal?780:0))
 const xyz=[],rgb=[],uv=[],pivot=[],rib=[],hi=[],mid=[],lo=[]
 const face=(arr,a,b,c,d)=>arr.push(a,b,c,b,d,c)
 let blades=0,area=0
 function vertex(p,dye,s,t,base,axis,tag,seed){
  xyz.push(p.x,p.y,p.z)
  rgb.push(...dye);uv.push(s,t);pivot.push(base.x,base.y,base.z,seed);rib.push(axis.x,axis.y,axis.z,tag)
 }
 function wood(a,b,r0,r1,petiole){
  const axis=b.clone().sub(a).normalize()
  const x=axis.clone().cross(abs(axis.y)<.91?up:V(0,0,1)).normalize(),y=x.clone().cross(axis)
  const first=xyz.length/3
  const dye=petiole?[.23,.162,.046]:[.116,.069,.035]
  const sides=petiole?3:5
  for(let i=0;i<sides;i++){
   const angle=i*2*PI/sides
   const u=x.clone().multiplyScalar(cos(angle)).addScaledVector(y,sin(angle))
   vertex(a.clone().addScaledVector(u,r0),dye,0,0,a,axis,-1,0)
   vertex(b.clone().addScaledVector(u,r1),dye,1,0,b,axis,-1,0)
   const k=first+i*2,next=first+((i+1)%sides)*2
   face(hi,k,next,k+1,next+1)
   if(!petiole||i<2)face(mid,k,next,k+1,next+1)
   if(!petiole&&i%2===0)face(lo,k,next,k+1,next+1)
  }
 }
 function blade(origin,axis,lateral,old){
  const length=(peepal?.138:.154)*(.68+.52*random())
  const width=length*(peepal?.332:.383)*(.841+.323*random())
  const stalk=(peepal?.052:.033)*(.66+.76*random())
  const b=origin.clone().addScaledVector(axis,stalk)
  wood(origin,b,.00184,.00106,true)
  const x=lateral.clone().cross(axis).normalize().applyAxisAngle(axis,(random()-.5)*1.26)
  const y=axis.clone().cross(x)
  const tag=(peepal?4:0)+(random()*4|0)
  const seed=random(),hue=random(),pale=random(),young=!old&&hue<.067
  const green=.079+pale*.094
  let dye=young?[.162,.087,.039]:[green*(peepal?.51:.57)+.018*hue,green,.015+.039*pale]
  if(old&&hue<.052)dye=[.196,.125,.021]
  const curl=.091+.24*random(),bend=.25*(random()-.5),twist=(random()-.5)*1.15
  const keel=.057+.112*random(),pinch=.07+random()*.123
  const n=xyz.length/3
  const tValues=[0,.071,.181,.32,.471,.62,.75,.86,1]
  for(let i=0;i<9;i++){
   const t=tValues[i],tau=peepal?min(1,t/.81):t
   const span=peepal?(.074*pow(1-t,.27)+.937*pow(sin(PI*min(.99999,tau)),.547)*(1.34-.74*tau)):
     pow(max(0,sin(PI*t)),.463)*(1.07-.18*t)
   const roll=t*twist,bulge=sin(PI*t)
   const w=x.clone().multiplyScalar(cos(roll)).addScaledVector(y,sin(roll))
   const normal=axis.clone().cross(w)
   for(let j=0;j<5;j++){
    const side=(j-2)*.5,edge=abs(side)
    const r=width*(.009+span)*side*(.98+.039*sin(phase(t,seed,side)))
    const p=b.clone().addScaledVector(axis,length*(t-(peepal?pinch:.028)*edge*edge*bulge*(1.-t)))
    p.addScaledVector(w,r+bend*t*t*length)
    p.addScaledVector(normal,width*edge*span*(keel+.081*sin(phase(t,seed,side)))+length*(t*.113-curl*t*t*t))
    vertex(p,dye,j*.25,t,b,axis,tag,seed)
   }
   if(i)area+=width*length*(t-tValues[i-1])*2*span
  }
  function stitch(rows,columns,out){
   for(let j=1;j<rows.length;j++)for(let i=1;i<columns.length;i++){
    const a=n+5*rows[j-1]+columns[i-1],w=columns[i]-columns[i-1],h=5*(rows[j]-rows[j-1])
    face(out,a,a+h,a+w,a+w+h)
   }
  }
  stitch([0,1,2,3,4,5,6,7,8],[0,1,2,3,4],hi)
  stitch([0,2,4,6,8],[0,2,4],mid)
  stitch([0,2,4,7,8],[0,4],lo)
  blades++
 }
 function phase(t,f,u){return t*13.76+f*12.91+u*.815}


 function leaves(path,n){
  let turn=6.28*random()
  for(let j=0;j<n;j++){
   const t=(j+.53)/n
   const d=path.getTangent(t).normalize()
   const a=up.clone().cross(d).normalize().applyAxisAngle(d,turn)
   const x=a.clone().addScaledVector(d,.421+.571*t).normalize()
   const normal=up.clone().addScaledVector(a,.36)
   blade(path.getPoint(t),x,normal,j<n*.43)
   turn+=2.39996+(random()-.5)*.36
  }
 }
 const trunk=new T.CatmullRomCurve3([V(),V(.012,.026,.237),V(-.026,.05,.507),V(.036,.053,.714),V(0,-.037,.91)])
 function branch(path,r0,r1,n){
  for(let i=1;i<=n;i++)wood(path.getPoint((i-1)/n),path.getPoint(i/n),r0+(r1-r0)*(i-1)/n,r0+(r1-r0)*i/n)
 }
 branch(trunk,.009,.0027,8)
 leaves(trunk,9)
 for(let k=0;k<4;k++){
  const t=.277+k*.137
  const origin=trunk.getPoint(t)
  const dir=k%2===0?-1:1
  const reach=(1-t)*(.394+.233*random())
  const tip=origin.clone().add(V(dir*reach,(random()-.5)*.224,.103+.12*random()))
  const mid=origin.clone().lerp(tip,.587).add(V(.033*dir,.052,-.046))
  const lateral=new T.CatmullRomCurve3([origin,mid,tip])
  branch(lateral,.0042,.0016,4)
  leaves(lateral,k<2?5:4)
 }
 const g=new T.BufferGeometry()
 const add=(key,a,size)=>g.setAttribute(key,new T.Float32BufferAttribute(a,size))
 add('position',xyz,3);add('color',rgb,3);add('uv',uv,2);add('aPivot',pivot,4);add('aRib',rib,4)
 g.setIndex(hi);g.computeVertexNormals();g.computeBoundingSphere()
 g.userData={blades,area,canopy:true,grades:[
  {pitch:.00131,index:new T.Uint16BufferAttribute(mid,1)},
  {pitch:.00341,index:new T.Uint16BufferAttribute(lo,1)}]}
 return g
}

// Recover each shoot's actual base and diagonal axis from the crown used
// for road clearance. The large tree has broad banyan blades, the other
// foreground trees have longer petioles and narrow peepal tips.
export function sprigs(group,materials){
 const rows=Array.from({length:8},()=>[])
 const base=V(),axis=V(),right=V(),normal=V(),point=V()
 const matrix=new T.Matrix4(),frame=new T.Matrix4(),colour=new T.Color()
 function append(obj,banyan){
  const {position:p,spray,color}=obj.geometry.attributes
  for(let i=0;i<obj.count;i++){
   obj.getMatrixAt(i,matrix);obj.getColorAt(i,colour)
   const tree=V().setFromMatrixPosition(matrix)
   for(let j=0;j<p.count;j+=9){
    const f=spray.getX(j)
    const id=(banyan?0:4)+Math.floor(f*4)
    base.fromBufferAttribute(p,j)
    axis.fromBufferAttribute(p,j+8).sub(base)
    const len=axis.length()
    axis.normalize()
    right.fromBufferAttribute(p,j+2).sub(point.fromBufferAttribute(p,j+6)).normalize()
    normal.crossVectors(axis,right).normalize()
    if(normal.y<0)normal.negate()
    right.crossVectors(normal,axis)
    frame.makeBasis(right,normal,axis).scale(point.setScalar(len)).setPosition(base)
    frame.premultiply(matrix)
    const sky=.311+.874*spray.getZ(j)
    const dye=new T.Color(
      color.getX(j+4)*(.713+.246*colour.r),
      color.getY(j+4)*(.76+.27*colour.g),
      color.getZ(j+4)*(.81+.29*colour.b)
    ).multiplyScalar(sky)
    rows[id].push([frame.clone(),dye,tree])
   }
  }
 }
 function mount(){
  for(const [id,instances] of rows.entries()){
   if(!instances.length)continue
   const g=shoot(id,id>=4)
   const o=new T.InstancedMesh(g,materials.shader,instances.length)
   o.name='Windbreak • '+(id<4?'banyan':'peepal')+' • foliage'
   o.castShadow=o.receiveShadow=true
   o.userData.envelope=.311
   // Use the same route clearance as the entire trunk, including the forks.
   o.userData.trunkBase=new Float32Array(3*instances.length)
   o.customDepthMaterial=materials.depth
   for(let i=0;i<instances.length;i++){
    const [m,c,tree]=instances[i]
    tree.toArray(o.userData.trunkBase,3*i)
    o.setMatrixAt(i,m);o.setColorAt(i,c)
   }
   o.computeBoundingSphere();o.boundingSphere.radius+=.67
   group.add(o)
  }
 }
 return {append,mount}
}
