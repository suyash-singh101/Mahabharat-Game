import * as T from 'three'
import {streamers} from './streamers.mjs'
import {horsehair} from './horsehair.mjs'
const {sin,cos,PI,max,min,floor}=Math
const {lerp,smoothstep}=T.MathUtils
const TAU=2*PI
const skins=new Map()

// The guide curves carry the long waves. Bundle curls, parted ends and
// flyaway hairs are smaller variations in the transported normal plane.
function comb(guides,seed,white){
 let state=137181+(seed?21377:0)
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const sym=()=>rnd()*2-1
 const P=[],N=[],I=[],C=[],J=[],W=[],gauge=[],pull=[]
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
   const base=new T.Color(white?(bark<.17?0x796957:bark<.43?0xb6a389:0xdacbb1):
     (bark<.21?0x201716:bark<.44?0x32221b:0x251d1b)).multiplyScalar(light)
   for(let l=0;l<amount;l++){
     const fine=l>1
     const w=(front?.774:1)*(l===0?.00168+.00137*rnd():l===1?.00089+.00113*rnd():.00026+.00051*rnd())
     const f=min(.998,len+sym()*(fine?.156:.076))
     const wide=(front?.69:1)*(fine?.0047+.015*rnd():.0042*rnd())
     const v=Math.min(1,max(0,mix+sym()*.154))
     const roll=twist+2.26*l+sym()*.34
     const split=fine?.12+.75*rnd():.08*rnd()
     const spread=rnd()*TAU
     const dye=base.clone().multiplyScalar(.87+.39*rnd())
     const seed=rnd()
     const first=P.length/3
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
         P.push(x+s*width*cos(radial),y+s*width*sin(radial),0)
         N.push(-sin(radial),cos(radial),dx*sin(radial)-dy*cos(radial))
         C.push(dye.r*brightness,dye.g*brightness,dye.b*brightness)
         J.push(A0,A0+1,B0,B0+1)
         W.push((1-e)*(1-v),e*(1-v),(1-e)*v,e*v)
         gauge.push(s*width+.017*seed,distance*u,seed,ambient)
         pull.push(dx,dy,1)
       }
       px=x;py=y
       const h=first+2*j
       if(j)I.push(h-2,h,h-1,h,h+1,h-1)
     }
   }
 }
 const {rows,horsetail,forelocks}=guides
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
 geometry.setIndex(I)
 geometry.setAttribute('position',new T.Float32BufferAttribute(P,3))
 geometry.setAttribute('normal',new T.Float32BufferAttribute(N,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(C,3))
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(J,4))
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(W,4))
 geometry.setAttribute('pull',new T.Float32BufferAttribute(pull,3))
 geometry.setAttribute('yarn',new T.Float32BufferAttribute(gauge,4))
 return geometry
}
export function hair(horse,white=false,gi){
 const {root,seed}=horse
 const mount=root.getObjectByName('WarhorseMesh')
 const guides=streamers(mount,seed,root)
 const key=seed+':'+Number(white)
 if(!skins.has(key))skins.set(key,comb(guides,seed,white))
 const strands=new T.SkinnedMesh(skins.get(key),horsehair(white,gi))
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
