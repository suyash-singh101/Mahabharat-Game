// Loose end of Abhimanyu's uttariya. Simulate the coarse silk in metres,
// then evaluate a smooth surface over it, keeping the woven edge continuous
// through fast turns. The pin seam samples the original *deformed* brocade.
import * as T from 'three'
import {bowl} from './bowl.mjs'
import {clothNormals} from './cloth-grid.mjs'
import {girth} from './physique.mjs'

const {sin,cos,exp,ceil,min,max,sqrt}=Math
const col=6, row=24, stride=col+1, length=.856, warp=length/row, weft=.133*girth/col
const v=()=>new T.Vector3()
const at=(i,j)=>i+stride*j
const grid=n=>Array.from({length:n},v)

function weave(){
 const m=new T.MeshStandardMaterial({name:'MAT_Cloth_Kesari',roughness:.64,side:T.DoubleSide})
 m.customProgramCacheKey=()=> 'uttariya.zari.1'
 m.onBeforeCompile=s=>{
  const vars='varying vec2 vSilk;\n'
  s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vSilk=uv;
  `)
  s.fragmentShader=vars+s.fragmentShader.replace('#include <lights_physical_fragment>',`
   float hem=min(vSilk.x,1.-vSilk.x);
   float run=vSilk.y;
   float grain=sin(hem*890.)*.08+cos(run*4130.)*.06;
   float band=smoothstep(.038,.048,hem)-smoothstep(.108,.116,hem);
   float gilt=band*step(.04,sin(run*190.+hem*94.)-cos(hem*118.-run*190.));
   gilt=max(gilt,1.-smoothstep(.003,.014,min(abs(hem-.022),abs(hem-.146))));
   float fold=1.-smoothstep(.0015,.004,min(abs(run-.955),abs(run-.966)));
   vec2 p=vec2((vSilk.x-.5)*1.48,fract((run-.003)*8.)*2.-1.);
   float petals=cos(8.*atan(p.y,p.x+.00001));
   float d=abs(length(p)-.228-.068*petals);
   float sprig=max(1.-smoothstep(.009,.024,d),1.-smoothstep(.051,.094,length(p)));
   float gold=max(max(gilt,fold),sprig*.58);
   float detail=1.-smoothstep(.001,.009,fwidth(run));
   gold=mix(.63*band+fold*.5+.06,gold,detail);
   vec3 dye=mix(vec3(.183,.017,.006),vec3(.515,.094,.017),.57+.32*sin(hem*34.)+.106*cos(run*58.));
   diffuseColor.rgb=mix(dye,vec3(.84,.468,.139),gold);
   diffuseColor.rgb*=(.6+.40*smoothstep(0.,.25,run))*(1.+detail*grain);
   metalnessFactor=.038+gold*.66;
   roughnessFactor=.668-gold*.28+detail*.574*grain;
   #include <lights_physical_fragment>
  `).replace('#include <opaque_fragment>',`
   // Forward-scattered sunlight through a thin silk weave.
   vec3 ray=vec3(.294,.149,-.944);
   float forward=max(dot(ray,-normalize(vViewPosition)*mat3(viewMatrix)),0.);
   float back=max(dot(normal,-mat3(viewMatrix)*ray),0.);
   outgoingLight+=diffuseColor.rgb*(1.-gold)*back*(.135+.598*pow(forward,3.));
   #include <opaque_fragment>
  `)
 }
 return m
}

function surface(root){
 const U=col*6, V=row*3, uv=[], indices=[],sample=[]
 const geo=new T.BufferGeometry(), mat=weave()
 const basis=(x,n)=>{
  const i=x|0, a=x-i, b=a*a, c=b*a
  return [[max(0,i-1),.5*(2*b-a-c)],[i,1-2.5*b+1.5*c],
    [min(n,i+1),.5*(a+4*b-3*c)],[min(n,i+2),.5*(c-b)]]
 }
 for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
  const u=i/U,t=j/V,k=uv.length/2
  uv.push(u,t)
  const weights=[]
  for(const [x,dx] of basis(col*u,col))for(const [y,dy] of basis(row*t,row)){
   if(dx*dy)weights.push(at(x,y),dx*dy)
  }
  sample.push(weights)
  if(i&&j)indices.push(k-U-2,k-1,k,k-U-2,k,k-U-1)
 }
 const xyz=new T.BufferAttribute(new Float32Array(3*sample.length),3).setUsage(T.DynamicDrawUsage)
 const nrm=new T.BufferAttribute(new Float32Array(3*sample.length),3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',xyz)
 geo.setAttribute('normal',nrm)
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices)
 const mesh=new T.Mesh(geo,mat)
 mesh.name='Uttariya • loose silk'
 mesh.castShadow=mesh.receiveShadow=true
 mesh.frustumCulled=false
 mesh.renderOrder=-3
 // World-space surface, like the trajectories of the quiver and weapon.
 root.add(mesh)
 const p=v(),tmp=v(),across=v(),along=v(),normal=v()
 // Frayed return, narrow twisted gold knots at the hem.
 const fringe=new T.BufferGeometry(),ties=new T.MeshStandardMaterial({
  color:0xb96619,roughness:.53,metalness:.37,side:T.DoubleSide
 })
 const edge=new T.BufferAttribute(new Float32Array(6*U*3*3),3).setUsage(T.DynamicDrawUsage)
 const edgeNorm=new T.BufferAttribute(new Float32Array(6*U*3*3),3).setUsage(T.DynamicDrawUsage)
 fringe.setAttribute('position',edge)
 fringe.setAttribute('normal',edgeNorm)
 const knot=new T.Mesh(fringe,ties)
 knot.name='Gilt fringe';knot.castShadow=knot.receiveShadow=true;knot.frustumCulled=false
 mesh.add(knot)
 return {mesh,update(points,t){
  const posArr=xyz.array,edgeArr=edge.array
  for(let k=0;k<sample.length;k++){
   const w=sample[k]
   let px=0,py=0,pz=0
   for(let i=0;i<w.length;i+=2){
    const pt=points[w[i]],wt=w[i+1]
    px+=pt.x*wt;py+=pt.y*wt;pz+=pt.z*wt
   }
   const i=k%(U+1),j=(k/(U+1))|0,u=i/U,s=j/V
   const a=Math.round(col*u),b=Math.round(row*s)
   const pa=points[at(min(col,a+1),b)],pb=points[at(max(0,a-1),b)]
   const pc=points[at(a,min(b+1,row))],pd=points[at(a,max(b-1,0))]
   const acx=pa.x-pb.x,acy=pa.y-pb.y,acz=pa.z-pb.z
   const alx=pc.x-pd.x,aly=pc.y-pd.y,alz=pc.z-pd.z
   let nx=acy*alz-acz*aly,ny=acz*alx-acx*alz,nz=acx*aly-acy*alx
   const nl=1/(sqrt(nx*nx+ny*ny+nz*nz)||1)
   nx*=nl;ny*=nl;nz*=nl
   // The fine plissé folds soften in extension. Fade into the pinned seam.
   const crest=sin(u*12.1+s*3.53+.739*sin(s*6.05-t*2.4))
   const fold=cos(u*19.2-s*6.45+.414*sin(s*15.83-t*3.5))
   const amp=min(1,s*16)*(.0091*crest+.0042*fold+.0017*sin(41*u+s*12))
   px+=nx*amp;py+=ny*amp;pz+=nz*amp
   const k3=k*3
   posArr[k3]=px;posArr[k3+1]=py;posArr[k3+2]=pz
   if(j===V&&i<U){
    const alL=1/(sqrt(alx*alx+aly*aly+alz*alz)||1)
    const acL=1/(sqrt(acx*acx+acy*acy+acz*acz)||1)
    const uAlx=alx*alL,uAly=aly*alL,uAlz=alz*alL
    const uAcx=acx*acL,uAcy=acy*acL,uAcz=acz*acL
    const L=.018+.018*(.5+.5*cos(i*1.7))+.015*(i%4===0)
    const spread=sin(t*4.3+i*.72)*.0037
    const baseE=54*i
    for(let seg=0;seg<3;seg++){
     const n3=baseE+seg*18,l=seg/3,r=(seg+1)/3
     const lx=px+uAlx*(L*l)+nx*(l*spread),ly=py+uAly*(L*l)+ny*(l*spread),lz=pz+uAlz*(L*l)+nz*(l*spread)
     const rx=px+uAlx*(L*r)+nx*(r*spread),ry=py+uAly*(L*r)+ny*(r*spread),rz=pz+uAlz*(L*r)+nz*(r*spread)
     const lm=-.00151*(1-l*.33)+spread*l*.86,lp=.00151*(1-l*.33)+spread*l*.86
     const rm=-.00151*(1-r*.33)+spread*r*.86,rp=.00151*(1-r*.33)+spread*r*.86
     const l0x=lx+uAcx*lm,l0y=ly+uAcy*lm,l0z=lz+uAcz*lm
     const l1x=lx+uAcx*lp,l1y=ly+uAcy*lp,l1z=lz+uAcz*lp
     const r0x=rx+uAcx*rm,r0y=ry+uAcy*rm,r0z=rz+uAcz*rm
     const r1x=rx+uAcx*rp,r1y=ry+uAcy*rp,r1z=rz+uAcz*rp
     edgeArr[n3]=l0x;edgeArr[n3+1]=l0y;edgeArr[n3+2]=l0z
     edgeArr[n3+3]=r0x;edgeArr[n3+4]=r0y;edgeArr[n3+5]=r0z
     edgeArr[n3+6]=r1x;edgeArr[n3+7]=r1y;edgeArr[n3+8]=r1z
     edgeArr[n3+9]=l0x;edgeArr[n3+10]=l0y;edgeArr[n3+11]=l0z
     edgeArr[n3+12]=r1x;edgeArr[n3+13]=r1y;edgeArr[n3+14]=r1z
     edgeArr[n3+15]=l1x;edgeArr[n3+16]=l1y;edgeArr[n3+17]=l1z
    }
   }
  }
  edge.needsUpdate=true
  const en=edgeNorm.array
  for(let i=0;i<edgeArr.length;i+=9){
   const ax=edgeArr[i],ay=edgeArr[i+1],az=edgeArr[i+2]
   const bx=edgeArr[i+3]-ax,by=edgeArr[i+4]-ay,bz=edgeArr[i+5]-az
   const cx=edgeArr[i+6]-ax,cy=edgeArr[i+7]-ay,cz=edgeArr[i+8]-az
   let nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx
   const l=1/(sqrt(nx*nx+ny*ny+nz*nz)||1)
   nx*=l;ny*=l;nz*=l
   en[i]=en[i+3]=en[i+6]=nx;en[i+1]=en[i+4]=en[i+7]=ny;en[i+2]=en[i+5]=en[i+8]=nz
  }
  edgeNorm.needsUpdate=true
  xyz.needsUpdate=true
  clothNormals(geo)
 }}
}

export function uttariya(root,{model,root:player}){
 const silk=model.getObjectByName('Kavacha_•_kesari_silk')
 if(!silk)return {tick(){}}
 const {mesh,update}=surface(root)
 const body=['joPelvis1','JOBack2','JORightUpperLeg1','JORightLowerLeg1','JOLeftUpperLeg1','JOLeftLowerLeg1'].map(k=>model.getObjectByName(k))
 const points=grid((row+1)*stride),last=grid(points.length)
 const guard=bowl(model.getObjectByName('Abhimanyu_LotusShield'))
 let priorStep=1/120
 const pin=grid(stride),previous=grid(stride)
 const bones=grid(body.length), old=grid(body.length), posed=grid(body.length)
 const delta=v(),vel=v(),tmp=v(),axis=v(),center=v(),shore=v(),travel=v(),shift=v()
 const links=[]
 const link=(a,b,l,k)=>links.push({a,b,l,k})
 for(let j=1;j<=row;j++)for(let i=0;i<stride;i++){
  const n=at(i,j)
  link(n,n-stride,warp,.986)
  if(i)link(n,n-1,weft,.955)
  for(const s of [-1,1])if(i+s>=0&&i+s<=col)link(n,n-stride+s,Math.hypot(warp,weft),.722)
  if(j>1)link(n,n-2*stride,warp*2,.252)
  if(i>1)link(n,n-2,weft*2,.372)
  if(j>2)link(n,n-3*stride,warp*3,.142)
 }
 function collide(a,b,r1,r2){
  axis.subVectors(b,a)
  const il=1/max(.00001,axis.lengthSq())
  for(let i=stride;i<points.length;i++){
   const p=points[i]
   const f=max(0,min(1,delta.subVectors(p,a).dot(axis)*il))
   delta.addScaledVector(axis,-f)
   const r=r1+(r2-r1)*f, ds=delta.lengthSq()
   if(ds<r*r&&ds>1e-8)p.addScaledVector(delta,r/sqrt(ds)-1)
  }
 }
 function step(h,t,f){
  guard.pose(f)
  for(let i=0;i<stride;i++)points[i].lerpVectors(previous[i],pin[i],f)
  for(let i=0;i<posed.length;i++)posed[i].lerpVectors(old[i],bones[i],f)
  const gust=sin(.96*t)+.54*cos(3.3*t)
  for(let j=1;j<=row;j++){
   const s=j/row
   for(let i=0;i<stride;i++){
    const k=at(i,j),p=points[k],q=last[k]
    const pulse=sin(9.07*t-8.7*s+1.65*p.x+i*.126+gust)
    const curl=cos(13.61*t-14.7*s+1.31*p.z-i*.177)
    vel.subVectors(p,q).multiplyScalar(h/priorStep*exp(-h*(3.31+2.07*s)))
    vel.clampLength(0,h*14.72)
    p.add(shift)
    q.copy(p)
    p.add(vel)
    p.x-=h*h*(4.71+gust*2.35+4.29*pulse)
    p.y-=h*h*(9.1+(11.82*pulse+6.28*curl-gust*3.06)*s)
    p.z+=h*h*(1.63+s*(10.12*curl-5.24*pulse))
   }
  }
  priorStep=h
  for(let it=0;it<4;it++){
   for(let n=0;n<links.length;n++){
    const {a,b,l,k}=links[it%2?links.length-n-1:n]
    delta.subVectors(points[a],points[b])
    const len=delta.length()
    if(len<1e-6)continue
    const fix=(l/len-1)*k*(b<stride?1:.5)
    points[a].addScaledVector(delta,fix)
    if(b>=stride)points[b].addScaledVector(delta,-fix)
   }
   if(it%2){
    collide(posed[0],posed[1],.221*girth,.192*girth)
    collide(posed[2],posed[3],.182*girth,.104*girth)
    collide(posed[4],posed[5],.181*girth,.101*girth)
    for(let i=stride;i<points.length;i++){
     points[i].y=max(.018,points[i].y)
     guard.project(points[i],.026,-1)
    }
   }
  }
 }
 let initialized=false,time=-1000,bout=null
 function tick(dt,t,next){
  mesh.visible=player.visible
  if(!mesh.visible){initialized=false;return}
  player.updateMatrixWorld(true)
  body.forEach((b,i)=>bones[i].setFromMatrixPosition(b.matrixWorld))
  for(let i=0;i<stride;i++){
   const key=8+217*Math.round(56*i/col)
   silk.applyBoneTransform(key,pin[i].fromBufferAttribute(silk.geometry.attributes.position,key)).applyMatrix4(silk.matrixWorld)
   // Fold over the selvage so the first row sits above the belt.
   pin[i].addScaledVector(delta.subVectors(pin[i],bones[1]).normalize(),.004)
  }
  // In the moving cart frame a long stride is steady travel. Preserve
  // relative velocities during that motion, even across a slow frame.
  shift.setScalar(0)
  travel.subVectors(bones[0],old[0])
  const road=next?.mounted
  const snap=!initialized||next!==bout||pin[3].distanceTo(previous[3])>.693+(road?16.*dt:0)||t<time-.001||t-time>.212
  guard.read(snap)
  if(snap){
   for(let i=0;i<stride;i++)previous[i].copy(pin[i])
   for(let i=0;i<old.length;i++)old[i].copy(bones[i])
   center.copy(pin[3])
   shore.subVectors(pin[0],pin[col]).normalize()
   for(let j=0;j<=row;j++)for(let i=0;i<stride;i++){
    const k=at(i,j),s=j/row
    tmp.set(-.69*length*s,-.66*length*s,.128*s+.028*sin(s*9))
    points[k].copy(center).add(tmp).addScaledVector(shore,(col*.5-i)*weft)
    last[k].copy(points[k])
   }
   for(let i=79;i>=0;i--)step(1/120,t-i/120,1)
  }else if(dt>0||pin[3].distanceToSquared(previous[3])>1e-8){
   const n=min(14,max(1,ceil(dt*60-.0001),ceil(guard.sweep()/.065)))
   const h=max(1/1440,min(.204,dt)/n)
   if(road)shift.copy(travel).multiplyScalar(.935/n)
   for(let i=1;i<=n;i++)step(h,t-(n-i)*h,i/n)
  }else return
  for(let i=0;i<stride;i++)previous[i].copy(pin[i])
  for(let i=0;i<old.length;i++)old[i].copy(bones[i])
  update(points,t)
  time=t;initialized=true;bout=next
 }
 return {mesh,tick}
}
