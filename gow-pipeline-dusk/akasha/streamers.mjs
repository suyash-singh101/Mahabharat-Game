// Independent guide curves for the two sides of the mane, the crest,
// forelock and tail. Each curve carries a rotation-minimising frame.
// Their matrices form a detached palette in horse space. No camera-
// dependent deformation, so the saddle shadow and reflections agree.
import * as T from 'three'
const {sin,cos,min,max,floor,abs,PI}=Math
const {lerp,smoothstep,clamp}=T.MathUtils
const V=(...a)=>new T.Vector3(...a)
const TAU=PI*2
// Midline measured every 32 mm on the welded horse, from -984 to -152.
const crest=[2147,2167,2182,2182,2188,2189,2186,2175,2158,2147,2134,2122,2105,2092,
 2077,2063,2044,2021,1998,1974,1949,1923,1894,1861,1827,1805,1788]
function midline(z){
 const u=(z+.984)/.032
 const j=clamp(floor(u),0,crest.length-2)
 return lerp(crest[j],crest[j+1],u-j)*.001
}
const x=V(),y=V(),z=V(),q=new T.Quaternion()
function orient(g){
 const {path,bones}=g
 for(let k=0;k<bones.length;k++){
   const tangent=path[min(k+1,bones.length-1)]
   const a=path[max(k-1,0)]
   if(k===0)x.set(1,0,0)
   if(k>0)x.applyQuaternion(q.setFromUnitVectors(z,g.unit.subVectors(tangent,a).normalize()))
   z.subVectors(tangent,a).normalize()
   y.crossVectors(z,x).normalize();x.crossVectors(y,z)
   bones[k].matrixWorld.makeBasis(x,y,z).setPosition(path[k])
 }
}
function skin(mount){
 const mats={}
 const {bones,boneInverses}=mount.skeleton
 for(const id of ['Barrel','Neck','Head','Tail']){
   const bone=mount.skeleton.getBoneByName(id)
   mats[id]={bone,inverse:boneInverses[bones.indexOf(bone)],bind:new T.Matrix4(),map:new T.Matrix4()}
 }
 const chain=Object.values(mats)
 const change=()=>{
   for(const {bone,bind,inverse,map} of chain){
     bone.updateMatrix()
     const p=mats[bone.parent.name]
     if(p)bind.multiplyMatrices(p.bind,bone.matrix)
     else bind.copy(bone.matrix)
     map.multiplyMatrices(bind,inverse)
   }
 }
 const b=V(),c=V(),a=V()
 const sample=(out,l,h,d,weight=d)=>{
    a.set(l,h,d)
    const n=1-smoothstep(weight,-.457,-.09)
    const f=smoothstep(-weight,.655,.884)
    return out.copy(a).applyMatrix4(mats.Barrel.map).multiplyScalar(1-n)
      .addScaledVector(b.copy(a).applyMatrix4(mats.Neck.map),n*(1-f))
      .addScaledVector(c.copy(a).applyMatrix4(mats.Head.map),n*f)
 }
 return {mats,sample,change}
}

function tail(g,state,t,turn,side,phase){
 const {pose:p,cycle,fast}=state
 const {path,N,l,azimuth,distance}=g
 const jerk=TAU*cycle
 const lift=sin(phase+4.46*t)
 const wind=state.vehicle?smoothstep(state.speed,.231,12.12):.86
 const dx=cos(azimuth),dy=sin(azimuth)
 for(let j=1;j<=N;j++){
   const r=(j-.5)/N,d=l*r
   const k=d<.121?d/.121:d<.272?1+(d-.121)/.151:d<.541?2+(d-.272)/.269:
     d<.842?3+(d-.541)/.301:4
   const a=min(3,floor(k)),u=k-a,i=18+3*a
   const sample=c=>lerp(p[i+c],p[i+c+3],u)
   const arc=-.173+.281*smoothstep(d,0,.215)+.989*smoothstep(d,.138,.51)+.409*smoothstep(d,.39,.76)
   const swish=.165*sin(3.471*t+phase-5.613*r)+.112*fast*cos(2.*jerk-r*11.3+.12)
   const bounce=.102*fast*sin(jerk-r*7.42)+.043*sin(5.57*t+phase-r*10.53)
   const pitch=arc+sample(0)*(.28+.624*smoothstep(d,.153,.628))
      +(.085*lift+swish)*r+.094*bounce+.137*dy*distance*sin(6.*r+.67)
   // A turn places the team at a slight angle to the pole. Stream the
   // free lengths along the cart without crossing the shaft or reins.
   const across=side*(.009+.039*wind)+sample(1)+swish*r*.64
   const bank=sample(2)+.11*wind*dx*cos(7.13*r)
   const prev=path[j-1]
   const yaw=across-turn*(1.+.347*smoothstep(d,.06,.881))
   const s=sin(pitch),c=cos(pitch)
   const dir=g.unit.set(sin(yaw)*c*cos(bank)+s*sin(bank),
       sin(yaw)*c*sin(bank)-s*cos(bank),cos(yaw)*c)
   dir.x+=.089*dx*distance*sin(7.63*r+.53*azimuth)
   dir.z-=.072*bounce
   const xCart=.504+side*(prev.x*cos(turn)+prev.z*sin(turn))
   if(xCart<.314)dir.x+=side*max(0,(.314-xCart)*9.)
   path[j].copy(prev).addScaledVector(dir.normalize(),l/N)
 }
}

export function streamers(mount,seed,group){
 const surface=skin(mount)
 const {Head,Tail,Barrel}=surface.mats
 const phase=seed*3.536+.719,side=seed?1:-1
 const palette=[],rows=[],horsetail=[],forelocks=[]
 function guide(N,l,azimuth,distance){
   const path=Array.from({length:N+1},()=>V())
   const bones=path.map(()=>new T.Bone())
   const g={base:palette.length,bones,path,N,l,unit:V(),azimuth,distance}
   palette.push(...bones)
   return g
 }
 for(let layer=0;layer<3;layer++){
   const row=[],bank=layer===0?-1:layer===1?1:0
   for(let i=0;i<=17;i++){
     const r=i/17,d=lerp(-.857,-.256,r)
     const length=(.309+.091*sin(r*PI))*(1.-.539*smoothstep(r,.58,1.))*(1.+.142*bank*side+.143*sin(18.*r+phase+layer))
     const g=guide(9,length,0,1)
     Object.assign(g,{d,r,bank,layer,root:V(bank*.022,midline(d)-.026,d)})
     row.push(g)
   }
   rows.push(row)
 }
 for(let i=0;i<=6;i++)forelocks.push(guide(9,.207+.023*cos(22.1*i+phase),0,1))
 for(let i=0;i<=10;i++){
   const r=i===0?0:1,theta=(i-1)*TAU/10
   horsetail.push(guide(16,1.209+.093*cos(theta*2+phase),theta,r))
 }
 const pt=V(),ax=V(),root=V()
 const pitch=new T.Quaternion()
 function update(state,t){
   surface.change()
   const {cycle,fast}=state
   // Smoothly hand the outer layer to the airstream on acceleration.
   const wind=state.vehicle?smoothstep(state.speed,.51,11.368):.904
   const lift=.49*wind+.51*fast
   const read=TAU*cycle
   for(const row of rows)for(const g of row){
     const {path,layer,d,r,bank,N,l,unit}=g
     surface.sample(path[0],g.root.x,g.root.y,d)
     const spread=bank||(.42*sin(15.47*r+phase)-.184*side)
     const dart=sin(5.76*t-14.23*r+3.22*layer+phase)
     const rock=sin(12.1*r+phase+layer)
     // The shoulder and poll lead, the tips lag behind them. Keep each
     // span inextensible as it spills over the side of the neck.
     for(let j=1;j<=N;j++){
       const u=(j-.5)/N
       const open=smoothstep(u,0,.39)
       const fall=smoothstep(u,.037,.58)
       const sweep=sin(3.*t+phase+5.26*r-4.8*u+.62*layer)
       const rush=sin(read-5.21*u-3.83*r+layer*.76)
       const gust=(.145*sweep+.087*dart+.21*fast*rush)*u
       const edge=sin(15.14*r+u*6.17+phase+layer*4.12)
       const down=bank?1:0
       const spreadOut=spread*(.81-.646*fall+.369*open-.31*lift*fall)
       unit.x=spreadOut+.113*edge+gust*.72
       unit.y=.935-.421*lift-.989*fall-.517*fall*(1.-lift)-.409*fall*down+
         .247*edge+.23*rock+.11*dart+gust+.287*(1.-down)
       unit.z=.199+.384*open+.538*lift+.14*rock-.13*edge+gust*.41
       // Redirect hair over the outside of the neck as it falls.
       const prev=path[j-1]
       if(bank&&j>2&&prev.x*bank<.168){
         unit.x+=bank*.28*(1.-lift)*fall
       }
       path[j].copy(prev).addScaledVector(unit.normalize(),l/N)
     }
     orient(g)
   }
   for(let i=0;i<forelocks.length;i++){
     const g=forelocks[i],r=(i-3)/3
     const {path,N,l,unit}=g
     const wave=t*7.5+phase+2.1*r
     root.set(r*.019,2.157,-.927+.018*r)
     path[0].copy(root).applyMatrix4(Head.map)
     pitch.setFromRotationMatrix(Head.map)
     for(let j=1;j<=N;j++){
       const u=(j-.5)/N
       const a=.31-1.846*smoothstep(u,.065,.758)+.081*sin(wave-6.*u)*u+.061*lift*u
       unit.set(.377*r+.22*sin(6.173*u+phase+1.62*r)-.232*side,sin(a),-cos(a)).normalize().applyQuaternion(pitch)
       path[j].copy(path[j-1]).addScaledVector(unit,l/N)
     }
     orient(g)
   }
   for(const g of horsetail){
     const {azimuth:a,distance:r}=g
     pt.set(r*.053*cos(a),1.503+.078*r*sin(a),1.046)
     g.path[0].copy(pt).applyMatrix4(Barrel.map).lerp(ax.copy(pt).applyMatrix4(Tail.map),.039)
     tail(g,state,t,group.rotation.y,side,phase)
     orient(g)
   }
 }
 return {rows,palette,horsetail,forelocks,update}
}
