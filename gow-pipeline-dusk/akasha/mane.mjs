import * as T from 'three'
import {streamers} from './streamers.mjs'
import {horsehair} from './horsehair.mjs'
const {sin,cos,PI,max,min,floor}=Math
const {lerp,smoothstep}=T.MathUtils
const TAU=2*PI
const skins=new Map()

// The guide curves carry the long waves. Bundle curls, parted ends and
// flyaway hairs are smaller variations in the transported normal plane.
// Guide lengths and curls depend only on the horse's seed. Both teams
// use the same strands and joints, with independent colours and poses.
export function comb(guides,seed){
 let state=137181+(seed?21377:0)
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const sym=()=>rnd()*2-1
 // A tuft contains at most six strips. Allocate once, write directly
 // into the final formats and trim the unused tail after combing.
 const {rows,horsetail,forelocks}=guides
 const short=rows.length*182+68,long=(horsetail.length-1)*36
 const capacity=12*(short*15+long*28)
 const P=new Float32Array(3*capacity),N=new Float32Array(3*capacity)
 const C=new Float32Array(3*capacity),silver=new Float32Array(3*capacity),J=new Uint16Array(4*capacity)
 const W=new Float32Array(4*capacity),gauge=new Float32Array(4*capacity)
 const pull=new Float32Array(2*capacity),I=new Uint32Array(36*(short*14+long*27))
 let count=0,indices=0
 function tuft(A,B,mix,amount,region,R){
   const tail=region==='tail',front=region==='forelock',steps=tail?27:14
   const n=A.N
   const angle=TAU*rnd(),freq=(tail?14.9:8.2)*(1.+.49*sym()),phase=TAU*rnd()
   const radius=R*(.16+.84*rnd()**.53)
   const arcX=cos(angle)*radius,arcY=sin(angle)*radius
   const twist=TAU*rnd(),light=.647+.687*rnd()
   const len=.526+.464*rnd()**.621
   const bark=rnd()
   const clumped=.09+.761*rnd()
   const spiral=(.06+.153*rnd())*freq*sym()
   const base=new T.Color(bark<.21?0x201716:bark<.44?0x32221b:0x251d1b).multiplyScalar(light)
   const pale=new T.Color(bark<.17?0x796957:bark<.43?0xb6a389:0xdacbb1).multiplyScalar(light)
   for(let l=0;l<amount;l++){
     const fine=l>1
     const w=(front?.774:1)*(l===0?.00168+.00137*rnd():l===1?.00089+.00113*rnd():.00026+.00051*rnd())
     const f=min(.998,len+sym()*(fine?.156:.076))
     const wide=(front?.69:1)*(fine?.0047+.015*rnd():.0042*rnd())
     const v=Math.min(1,max(0,mix+sym()*.154))
     const roll=twist+2.26*l+sym()*.34
     const split=fine?.12+.75*rnd():.08*rnd()
     const spread=rnd()*TAU
     const tint=.87+.39*rnd()
     const dye=base.clone().multiplyScalar(tint),white=pale.clone().multiplyScalar(tint)
     const seed=rnd()
     const first=count
     let px=0,py=0
     const escape=.227+.277*(radius/R)+.336*(fine?1:.38)
     for(let j=0;j<=steps;j++){
       const t=j/steps,u=t*f
       const a=phase+u*freq
       const k=smoothstep(t,.195,.931)
       const frizz=.61*sin(u*freq*1.74+phase)+.29*cos(u*freq*1.41+roll)
       const bend=angle+spiral*u+.219*sin(a)
       const sweep=spread+u*freq*.57+.11*frizz
       const wind=.0041*(tail?2.1:1)*frizz*k
       const focus=1.-.326*sin(PI*.96*t)*clumped
       const curl=radius*(.47+focus*.63)*(tail?.89+.421*u:.668+.357*u)
       const amount=(.35+clumped*.52)*wide*(1+split*(k*k*3-1))
       const x=curl*cos(bend)+wind+amount*cos(sweep)+.164*arcX
       const y=curl*sin(bend)+.31*wind+amount*sin(sweep)+.164*arcY
       const radial=roll+u*(.981*spiral+.41*freq)+.289*sin(a)
       const width=w*(.975+.19*sin(t*PI)+.122*sin(2.06*a))*(1-.816*t**3-.158*t**6)
       const d=Math.min(n-.00001,u*n),m=floor(d),e=d-m
       const A0=A.base+m,B0=B.base+m
       const distance=lerp(A.l,B.l,v)
       const dx=j?(x-px)*steps/(distance*f):0,dy=j?(y-py)*steps/(distance*f):0
       const brightness=.49+.536*smoothstep(t,0,.27)+.416*smoothstep(t,.692,1.)
       const ambient=min(1,escape*(.63+.404*smoothstep(t,0,.37))+.246*t)
       for(const s of [-1,1]){
         const k=3*count,b=4*count++
         P[k]=x+s*width*cos(radial);P[k+1]=y+s*width*sin(radial)
         N[k]=-sin(radial);N[k+1]=cos(radial);N[k+2]=dx*sin(radial)-dy*cos(radial)
         C[k]=dye.r*brightness;C[k+1]=dye.g*brightness;C[k+2]=dye.b*brightness
         silver[k]=white.r*brightness;silver[k+1]=white.g*brightness;silver[k+2]=white.b*brightness
         J[b]=A0;J[b+1]=A0+1;J[b+2]=B0;J[b+3]=B0+1
         W[b]=(1-e)*(1-v);W[b+1]=e*(1-v);W[b+2]=(1-e)*v;W[b+3]=e*v
         gauge[b]=s*width+.017*seed;gauge[b+1]=distance*u;gauge[b+2]=seed;gauge[b+3]=ambient
         pull[2*count-2]=dx;pull[2*count-1]=dy
       }
       px=x;py=y
       const h=first+2*j
       if(j){
         I[indices++]=h-2;I[indices++]=h;I[indices++]=h-1
         I[indices++]=h;I[indices++]=h+1;I[indices++]=h-1
       }
     }
   }
 }
 function fringe(row,n,width,r){
   for(let i=0;i<n;i++){
    const t=(i+rnd())/n*(row.length-1),j=floor(t)
    tuft(row[j],row[j+1],t-j,5+(rnd()<.42?1:0),r,width)
   }
 }
 for(let i=0;i<rows.length;i++)fringe(rows[i],182,i===2?.025:.032,'crest')
 fringe(forelocks,68,.019,'forelock')
 const centre=horsetail[0]
 for(let i=1;i<horsetail.length;i++){
   const a=horsetail[i],b=horsetail[i%10+1]
   for(let j=0;j<36;j++){
     const outer=rnd()<.63
     tuft(outer?a:centre,outer?b:a,rnd(),6,'tail',outer?.053:.038)
   }
 }
 const geometry=new T.BufferGeometry()
 function attribute(a,items,n=count){
   if(n*items>a.length)throw Error('Mane exceeded guide capacity')
   return new T.BufferAttribute(a.subarray(0,n*items),items)
 }
 geometry.setIndex(attribute(I,1,indices))
 geometry.setAttribute('position',attribute(P,3))
 geometry.setAttribute('normal',attribute(N,3))
 geometry.setAttribute('color',attribute(C,3))
 geometry.setAttribute('skinIndex',attribute(J,4))
 geometry.setAttribute('skinWeight',attribute(W,4))
 geometry.setAttribute('pull',attribute(pull,2))
 geometry.setAttribute('yarn',attribute(gauge,4))
 const prince=new T.BufferGeometry()
 prince.setIndex(geometry.index)
 for(const [key,a] of Object.entries(geometry.attributes))
   prince.setAttribute(key,key==='color'?attribute(silver,3):a)
 return [geometry,prince]
}
export function hair(horse,white=false,gi){
 const {root,seed}=horse
 const mount=root.getObjectByName('WarhorseMesh')
 const guides=streamers(mount,seed,root)
 if(!skins.has(seed))skins.set(seed,comb(guides,seed))
 const strands=new T.SkinnedMesh(skins.get(seed)[white?1:0],horsehair(white,gi))
 strands.name='Ashva • mane and tail'
 strands.userData.portraitPiece='horsehair'
 strands.castShadow=strands.receiveShadow=true
 strands.boundingSphere=new T.Sphere(new T.Vector3(0,1.402,.583),2.246)
 strands.bindMode=T.DetachedBindMode
 strands.bind(new T.Skeleton(guides.palette),new T.Matrix4())
 mount.parent.add(strands)
 let lastT=-1e9
 return function updateHair(state,t){
  let top=root
  while(top.parent)top=top.parent
  const cam=top.userData?.cameraPos
  if(cam&&t>lastT){
   const e=root.matrixWorld.elements
   const dx=e[12]-cam.x,dy=e[13]-cam.y,dz=e[14]-cam.z
   if(dx*dx+dy*dy+dz*dz>256&&t-lastT<.06)return
  }
  lastT=t
  guides.update(state,t)
 }
}
