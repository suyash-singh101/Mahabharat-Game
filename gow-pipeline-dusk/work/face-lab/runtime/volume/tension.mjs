// A thin lid has an internal fold while open. At closure a few oblique
// triangles can still double over at either end of the tarsal plate.
// This unilateral membrane constraint acts only after the plate extends.
// Leave the rim interior, ducts, brow and the open fold unconstrained.
import {ease} from '../math.mjs'
const {abs,min,sqrt,sign}=Math
export function membrane(rows,triangles,sx,sy){
 const facing=sign(sx),faces=[]
 const mobility=new Float32Array(rows.length)
 for(const p of rows){
   mobility[p.index/3]=p.upper*ease(p.arc,-.36,.71)*(1-ease(p.arc,7.45,11.7))
 }
 for(let t=0;t<triangles.length;t+=3){
   const i=triangles[t],j=triangles[t+1],k=triangles[t+2]
   const a=rows[i/3],b=rows[j/3],c=rows[k/3]
   const x=abs((a.x+b.x+c.x)/3),y=(a.y+b.y+c.y)/3,z=(a.z+b.z+c.z)/3-63.85
   if(x>11.69||y< -8.6||a.b+b.b+c.b<3.25||x*x+y*y+z*z<=17.19**2)continue
   const u=b.x-a.x,v=b.y-a.y,w=b.z-a.z,r=c.x-a.x,h=c.y-a.y,g=c.z-a.z
   const A=sqrt((v*g-w*h)**2+(w*r-u*g)**2+(u*h-v*r)**2)*sy*sy
   const wa=mobility[i/3],wb=mobility[j/3],wc=mobility[k/3]
   if(A>1.e-15&&wa+wb+wc>.02)faces.push({i,j,k,A,wa,wb,wc})
 }
 function shift(xyz,buf,i,u,v){
   const p=rows[i/3].j
   xyz[i]+=u;xyz[i+1]+=v
   buf[p]+=u;buf[p+1]+=v
 }
 return function relax(xyz,buf,blink,limit){
   if(!limit||blink<.68)return
   const w=ease(blink,.68,.972)
   for(let it=0;it<3;it++){
     let work=0
     for(const {i,j,k,A,wa,wb,wc} of faces){
       const u=xyz[j]-xyz[i],v=xyz[j+1]-xyz[i+1],r=xyz[k]-xyz[i],h=xyz[k+1]-xyz[i+1]
       const gap=limit*A-facing*(u*h-v*r)
       if(gap<=0)continue
       const d=v-h,e=r-u
       const sum=wa*(d*d+e*e)+wb*(h*h+r*r)+wc*(u*u+v*v)
       if(sum<1e-15)continue
       const lambda=facing*w*min(gap/sum,.17)
       shift(xyz,buf,i,lambda*wa*d,lambda*wa*e)
       shift(xyz,buf,j,lambda*wb*h,-lambda*wb*r)
       shift(xyz,buf,k,-lambda*wc*v,lambda*wc*u)
       work++
     }
     if(!work)break
   }
 }
}
