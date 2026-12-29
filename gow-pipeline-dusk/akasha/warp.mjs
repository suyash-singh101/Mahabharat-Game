// Small XPBD sheets. One warp thread runs down from each pin on the belt.
// Threads can go slack in compression. Long unilateral limits keep a fast
// change of pose from drawing a knot through the rim of the shield.
import * as T from 'three'
const {PI,sin,cos,hypot,exp,sqrt,max,min}=Math
export const points=n=>Array.from({length:n},()=>new T.Vector3())
export function sheet(src,W,H,closed,girth=1){
 const stride=closed?W:W+1,count=stride*(H+1)
 const p=points(count),q=points(count),goal=points(count)
 const pin=points(stride),last=points(stride)
 const links=[],tethers=[]
 const ref=new T.Vector3()
 const mass=new Float32Array(count),hem=new Float64Array(stride)
 const width=closed?197:43,top=closed?28:29
 function read(init){
  const xyz=src.geometry.attributes.position
  for(let i=0;i<stride;i++){
    const x=i*(width-1)/W,j=Math.floor(x),a=width*top+j
    const b=min(width*(top+1)-1,a+1)
    last[i].copy(pin[i])
    src.applyBoneTransform(a,pin[i].fromBufferAttribute(xyz,a))
    if(b!==a&&x>j){
      src.applyBoneTransform(b,ref.fromBufferAttribute(xyz,b))
      pin[i].lerp(ref,x-j)
    }
    pin[i].applyMatrix4(src.matrixWorld)
    if(init)last[i].copy(pin[i])
  }
 }
 for(let i=0;i<stride;i++){
   const u=i/W,theta=u*PI*2
   hem[i]=closed?.426+.037*sin(theta)**2-.012*cos(theta):.502+.034*sin(PI*u)
 }
 function link(a,b,d,c,s){
   links.push({a,b,d,c,s,k:0})
 }
 function weft(v){
   // Narrow the belt while retaining room at the hem for the full stride.
   return closed?(1.329*girth+.735*v+.142*v*v)/W:(.171+.081*v)*girth/W
 }
 for(let j=1;j<=H;j++)for(let i=0;i<stride;i++){
   const k=j*stride+i,t=j/H
   const a=hem[i]/H,b=weft(t)
   mass[k]=j===H?.761:1
   // Compliance in seconds squared for unit inverse mass.
   link(k,k-stride,a,.00000017,.000003)
   if(i||closed)link(k,k-(i?1:1-stride),b,.00000041,.0000155)
   for(const dir of [-1,1]){
     const v=i+dir
     if(!closed&&(v<0||v>=stride))continue
     const u=(v+stride)%stride
     const shear=hypot((a+hem[u]/H)*.5,weft((j-.5)/H))
     link(k,(j-1)*stride+u,shear,.0000041,.000017)
   }
   if(j>1)link(k,k-2*stride,2*a,.000047,.000054)
   if(i>1||closed)link(k,k-(i>1?2:2-stride),b*2,.000049,.000163)
   if(j>2)tethers.push({a:k,b:i,d:a*j*1.019})
 }
 // Flat parallel buffers for hot XPBD constraint & stretch-limit loops.
 const pf=new Float64Array(count*3)
 const nLinks=links.length
 const lA=new Int32Array(nLinks),lB=new Int32Array(nLinks)
 const lD=new Float64Array(nLinks),lC=new Float64Array(nLinks),lS=new Float64Array(nLinks),lK=new Float64Array(nLinks)
 const lWa=new Float64Array(nLinks),lWb=new Float64Array(nLinks),lWsum=new Float64Array(nLinks)
 for(let i=0;i<nLinks;i++){
   const e=links[i],wa=mass[e.a],wb=mass[e.b]
   lA[i]=e.a*3;lB[i]=e.b*3
   lD[i]=e.d;lC[i]=e.c;lS[i]=e.s
   lWa[i]=wa;lWb[i]=wb;lWsum[i]=wa+wb
 }
 const nTethers=tethers.length
 const tA=new Int32Array(nTethers),tB=new Int32Array(nTethers)
 const tD=new Float64Array(nTethers),tDSq=new Float64Array(nTethers)
 for(let i=0;i<nTethers;i++){
   const e=tethers[i]
   tA[i]=e.a*3;tB[i]=e.b*3;tD[i]=e.d;tDSq[i]=e.d*e.d
 }
 const fabric=links.filter(e=>e.c<1.e-6)
 const nFab=fabric.length
 const fA=new Int32Array(nFab),fB=new Int32Array(nFab)
 const fLim=new Float64Array(nFab),fLimSq=new Float64Array(nFab)
 const fWaInv=new Float64Array(nFab),fWbInv=new Float64Array(nFab)
 for(let i=0;i<nFab;i++){
   const e=fabric[i],lim=e.d*1.037,invSum=1/(mass[e.a]+mass[e.b])
   fA[i]=e.a*3;fB[i]=e.b*3
   fLim[i]=lim;fLimSq[i]=lim*lim
   fWaInv[i]=mass[e.a]*invSum;fWbInv[i]=mass[e.b]*invSum
 }
 function packP(){
   for(let i=0,i3=0;i<count;i++,i3+=3){
     const v=p[i];pf[i3]=v.x;pf[i3+1]=v.y;pf[i3+2]=v.z
   }
 }
 function unpackP(){
   for(let i=0,i3=0;i<count;i++,i3+=3){
     const v=p[i];v.x=pf[i3];v.y=pf[i3+1];v.z=pf[i3+2]
   }
 }
 let prev=1/120
 function step(h,t,f,init,slide){
   for(let i=0;i<stride;i++)p[i].lerpVectors(last[i],pin[i],f)
   const h2=h*h,maxV=12.1*h,maxVSq=maxV*maxV
   const slx=slide.x,sly=slide.y,slz=slide.z
   const drag=h/prev*exp(-h*(closed?11.49:8.04))
   const baseEl=closed?29.4:21.8
   for(let j=1;j<=H;j++){
     const v=j/H
     const elastic=baseEl+(1.-v)*(1.-v)*72.
     const strength=h2*elastic*elastic
     const follow=strength/(1.+strength)
     const tFlow1=4.6*t-3.61*v,tFlow2=13.3*t+3.06*v
     const rowOff=j*stride
     if(init){
       for(let i=0;i<stride;i++){
         const k=rowOff+i,g=goal[k],r=p[k],a=q[k]
         r.x=a.x=g.x;r.y=a.y=g.y;r.z=a.z=g.z
       }
     }else{
       for(let i=0;i<stride;i++){
         const k=rowOff+i,r=p[k],a=q[k],g=goal[k]
         let rx=r.x,ry=r.y,rz=r.z
         const flow=sin(tFlow1-1.66*rz)+.57*sin(tFlow2+4.751*rx)
         let vx=(rx-a.x)*drag,vy=(ry-a.y)*drag,vz=(rz-a.z)*drag
         const vSq=vx*vx+vy*vy+vz*vz
         if(vSq>maxVSq){
           const inv=maxV/sqrt(vSq)
           vx*=inv;vy*=inv;vz*=inv
         }
         rx+=slx;ry+=sly;rz+=slz
         a.x=rx;a.y=ry;a.z=rz
         rx+=vx-h2*(2.19+flow*4.91)*v
         ry+=vy-h2*(9.81-.73*flow)
         rz+=vz+h2*(.67+flow*2.37)*v
         r.x=rx+(g.x-rx)*follow
         r.y=ry+(g.y-ry)*follow
         r.z=rz+(g.z-rz)*follow
       }
     }
   }
   prev=h
   lK.fill(0)
 }
 function constrainFlat(h,pass){
   const ih=1/(h*h)
   const rev=(pass&1)!==0
   for(let i=0;i<nLinks;i++){
     const idx=rev?nLinks-1-i:i
     const a=lA[idx],b=lB[idx]
     const dx=pf[a]-pf[b],dy=pf[a+1]-pf[b+1],dz=pf[a+2]-pf[b+2]
     const l=sqrt(dx*dx+dy*dy+dz*dz)
     if(l<1.e-8)continue
     const d=lD[idx],kVal=lK[idx],wsum=lWsum[idx]
     const compliance=(l>d+kVal*wsum?lC[idx]:lS[idx])*ih
     const change=(d-l-kVal*compliance)/(wsum+compliance)
     lK[idx]=kVal+change
     const s=change/l,r=s*lWa[idx],u=s*lWb[idx]
     pf[a]+=dx*r;pf[a+1]+=dy*r;pf[a+2]+=dz*r
     pf[b]-=dx*u;pf[b+1]-=dy*u;pf[b+2]-=dz*u
   }
   for(let i=0;i<nTethers;i++){
     const a=tA[i],b=tB[i]
     const dx=pf[a]-pf[b],dy=pf[a+1]-pf[b+1],dz=pf[a+2]-pf[b+2]
     const ds=dx*dx+dy*dy+dz*dz
     if(ds>tDSq[i]){
       const t=1.-tD[i]/sqrt(ds)
       pf[a]+=(pf[b]-pf[a])*t
       pf[a+1]+=(pf[b+1]-pf[a+1])*t
       pf[a+2]+=(pf[b+2]-pf[a+2])*t
     }
   }
 }
 function constrain(h,pass){
   packP()
   constrainFlat(h,pass)
   unpackP()
 }
 const limPasses=closed?7:8
 const midGain=closed?1.49:1.28
 function limitFlat(){
   for(let k=0;k<limPasses;k++){
     let active=false
     const rev=(k&1)!==0
     const gain=k===0||k===2?1.67:midGain
     for(let i=0;i<nFab;i++){
       const idx=rev?nFab-1-i:i
       const a=fA[idx],b=fB[idx]
       const dx=pf[a]-pf[b],dy=pf[a+1]-pf[b+1],dz=pf[a+2]-pf[b+2]
       const ds=dx*dx+dy*dy+dz*dz
       if(ds<=fLimSq[idx])continue
       active=true
       const fix=gain*(fLim[idx]/sqrt(ds)-1)
       const fa=fix*fWaInv[idx],fb=fix*fWbInv[idx]
       pf[a]+=dx*fa;pf[a+1]+=dy*fa;pf[a+2]+=dz*fa
       pf[b]-=dx*fb;pf[b+1]-=dy*fb;pf[b+2]-=dz*fb
     }
     if(!active)break
   }
 }
 function limit(){
   packP()
   limitFlat()
   unpackP()
 }
 return {p,q,goal,pf,packP,unpackP,constrainFlat,limitFlat,stride,W,H,step,constrain,limit,read,hem,pin,last,links}
}
