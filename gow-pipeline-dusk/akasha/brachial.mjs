// Remove the grooves from the old cast mane and collar. A local plane
// gives the flank offset at the original height and longitudinal station.
// Do this before subdivision and measurements for the new tack.
const {abs,exp,max,sign}=Math
function step(x,a,b){
 const v=Math.min(1,max(0,(x-a)/(b-a)))
 return v*v*(3-2*v)
}
export function neckline(points){
 const neck=points.filter(p=>p.y>1.289&&p.y<2.188&&p.z>-.924&&p.z<.031&&abs(p.x)>.02)
 const d=neck.map(p=>{
   const {x,y,z}=p
   const high=step(y,1.391,1.567)*step(y,2.106,2.016)
   const longitudinal=step(z,-.796,-.679)*step(z,-.101,-.209)
   const blend=longitudinal*high*step(abs(x),.049,.101)
   if(blend===0)return 0
   const width=.046+.009*step(z,-.61,-.452)
   const factor=.5/(width*width)
   let Y=0,Z=0,X=0,total=0,yy=0,yz=0,zz=0,yx=0,zx=0
   for(const q of neck){
     const a=q.y-y,b=q.z-z,h=q.x-x
     const l=a*a+b*b+.51*h*h
     if(l>.024||abs(h)>.088)continue
     const w=exp(-factor*l)
     total+=w
     Y+=a*w;Z+=b*w;X+=h*w
     yy+=a*a*w;zz+=b*b*w;yz+=a*b*w
     yx+=a*h*w;zx+=b*h*w
   }
   if(total<2)return 0
   Y/=total;Z/=total;X/=total
   yy-=Y*Y*total;zz-=Z*Z*total;yz-=Y*Z*total
   yx-=Y*X*total;zx-=Z*X*total
   const inv=1/max(1.e-9,yy*zz-yz*yz)
   const A=(zz*yx-yz*zx)*inv,B=(yy*zx-yz*yx)*inv
   const height=X-A*Y-B*Z
   // Preserve the sweep along the muscle into the point of the shoulder
   // and a shallow jugular furrow below it. Kill the old rings normal to it.
   const a=y-1.848+1.32*(z+.748)
   const b=y-1.938+.617*(z+.512)
   const slip=.0089*exp(-((a-.134)**2)/.007)-.0049*exp(-((a-.044)**2)/.0022)
      +.00476*exp(-((b+.106)**2)/.0127)
   const ridge=y-1.55-.99*(z+.439)
   const cuff=.0072*exp(-ridge*ridge/.0026)*step(z,-.543,-.421)*step(z,-.129,-.25)
   return blend*(height+sign(x)*(slip-cuff))
 })
 neck.forEach((p,i)=>{p.x+=d[i]})
}
