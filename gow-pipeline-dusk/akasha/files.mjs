// The clear road between two turns changes the space a file is allowed
// to stand in. Re-fit the original occupants once after that choice, before
// taking the light-space silhouette or caching the poses for a second route.
// The stream addresses also identify the corresponding arrow releases.
import {flank} from './deployment.mjs'
import {sites} from './hearths.mjs'
const {abs,atan2,cos,floor,hypot,max,min,PI,round,sin,sqrt}=Math
const tau=2*PI
function positions(o,f){
 const m=o.instanceMatrix.array
 for(let i=0,j=0;i<o.count;i++,j+=16){
   f(m[j+12],m[j+14],m[j+5],m[j+8],m[j+10],j,m,i)
 }
}
export function* settle(host,soil,road,angle,pitch,r0){
 const grid=new Map(),men=[],posts=[],bulls=[]
 // At most one surrounding cell on each side. The widest pair is
 // the elephant's shoulder plus a man in his outer clothes.
 const cell=(x,z)=>floor(x*.5)+512*floor(z*.5)
 function mark(x,z,r){
   const n=cell(x,z)
   let group=grid.get(n)
   if(!group){group=[];grid.set(n,group)}
   group.push(x,z,r)
 }
 function room(x,z,r){
   const n=cell(x,z)
   for(let i=-512;i<=512;i+=512){
     for(let k=n+i-1;k<=n+i+1;k++){
       const group=grid.get(k)
       if(!group)continue
       for(let j=0;j<group.length;j+=3){
          const a=x-group[j],b=z-group[j+1],q=r+group[j+2]
          if(a*a+b*b<q*q)return false
       }
     }
   }
   return true
 }
 function elephant(x,z,s,u,v){
   for(const [d,r] of [[-2.33,.58],[-1.73,1.03],[-1.09,1.235],[-.316,1.28],[.426,1.26],[1.14,1.24],[1.72,1.11],[2.36,.93],[3.05,.78],[3.72,.63]]){
     mark(x+d*u,z+d*v,s*(r+.073))
   }
 }
 for(const o of host.children)if(o.count){
   if(o.name.startsWith('Lances'))men.push(o)
   if(o.name==='Guidons • shafts')posts.push(o)
   if(o.name.startsWith('Elephant company'))bulls.push(o)
 }
 for(const o of posts)positions(o,(x,z,s)=>mark(x,z,.205+.048*s))
 for(const o of bulls){
   o.userData.plant?.()
   positions(o,elephant)
 }
 for(const sign of [-1,1])for(const band of [0,1]){
   const first=flank(band,sign)
   for(const {x,z,yaw} of first.elephants)elephant(x,z,1,sin(yaw),cos(yaw))
   for(const {x,z} of first.wall)mark(x,z,.544)
   for(const {x,z} of first.standards)mark(x,z,.282)
 }
 for(const [x,z,r] of sites)mark(x,z,1.36*r)
 // Group order deliberately interleaves the two sides of the works.
 const moved=[],log={road,displaced:0,tight:0,unresolved:0,furthest:0}
 for(const o of men){
   positions(o,(x,z,s,u,v,j,m)=>{
     const r=.318*s
     if(room(x,z,r))mark(x,z,r)
     else moved.push({x,z,r,j,m})
   })
   yield
 }
 const steps=[]
 for(let l=0;l<8192;l++){
   const a=l*2.39996322973,d=.19*sqrt(l+1)
   steps.push([cos(a)*d,sin(a)*d,d])
 }
 function seat({x,z,r,j,m}){
    const d=hypot(x,z),a=atan2(x,-z)
    const start=(a-angle)/tau
    const t=start+round((d-3-r0)/pitch-start)
    const lane=road&&d>32.6&&d<141.5
    const roadRadius=(phi,u)=>r0+12.35+pitch*u+1.06*sin(3*phi+1.041*u)+.35*sin(7*phi-.58*u)
    const minD=max(d-3.19,23.98)
    const mid=sin(a-.301)*d
    // First keep elbow clearance, then permit the tighter spacing of
    // a packed line. The elephant and guidon keep their full footprint.
    for(let b=0;b<4;b++){
      const extent=b===0?256:b===1?578:b===2?1198:steps.length
      const width=r*(b===0?1:b===1?.923:b===2?.857:.79)
      for(let k=0;k<extent;k++){
        const [u,v,q]=steps[k],h=x+u,g=z+v
        if(!room(h,g,width))continue
        const dist=sqrt(h*h+g*g)
        if(dist<minD||dist>d+3.91||dist>167.7)continue
        const side=cos(.301)*h+sin(.301)*g
        if(abs(side)<min(2.58,abs(mid)-.02)&&z<0)continue
        if(lane){
          let phi=atan2(h,-g)
          const diff=phi-a
          phi-=tau*round(diff/tau)
          const p=t+(phi-a)/tau
          if(dist<roadRadius(phi,p-1)+6.56||dist>roadRadius(phi,p)-6.68)continue
        }
        m[j+12]=h;m[j+14]=g;m[j+13]=soil(h,g)
        mark(h,g,width)
        log.displaced++
        log.furthest=max(log.furthest,q)
        if(b>0)log.tight++
        return
      }
    }
    mark(x,z,r)
    log.unresolved++
 }
 moved.sort((a,b)=>b.r-a.r)
 for(let i=0;i<moved.length;i++){
   seat(moved[i])
   if((i&31)===31)yield
 }
 for(const o of men){
   const bank=o.geometry.attributes.aBank
   if(bank){
     const bound=v=>max(-.31,min(.31,v))
     positions(o,(x,z,s,u,v,j,m,i)=>{
       const c=.252*v,d=.252*u
       const ax=(soil(x+c,z-d)-soil(x-c,z+d))/(s*.504)
       const az=(soil(x+d,z+c)-soil(x-d,z-c))/(s*.504)
       bank.setXYZ(i,bound(ax),bound(az),-.008)
     })
     bank.needsUpdate=true
   }
   o.instanceMatrix.needsUpdate=true
   o.computeBoundingSphere()
   yield
 }
 return log
}
