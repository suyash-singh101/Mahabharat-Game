// The game draws a ribbon per eyelash. A linear blend between two curls
// changes the length of the shaft and can point a flat ribbon at the lens.
// Embed the roots as material points and parallel-transport inextensible
// segments with the lid. Subtract the native morph once on the private
// vertex buffer. Refresh the ribbon axis so the width follows the new curl.
import {positions} from '../filament-data.mjs'
import {locate} from './lashline.mjs'
import {ease,bell,clamp,mix} from '../math.mjs'
const {sin,cos,max,abs,sign,sqrt,hypot}=Math
const value=(a,p,k)=>p.q*a[p.a+k]+p.w*a[p.b+k]+p.t*a[p.c+k]
function write(data,morph,W,j,x,y,z){
 for(let i=0;i<W.length;i++){
   const w=W[i]
   if(w===0)continue
   const d=morph[i].array
   x-=w*d[j];y-=w*d[j+1];z-=w*d[j+2]
 }
 data[j]=x;data[j+1]=y;data[j+2]=z
}
function tangent(a,j,x,y,z){
 const f=1/(hypot(x,y,z)||1)
 a[j]=a[j+3]=x*f;a[j+1]=a[j+4]=y*f;a[j+2]=a[j+5]=z*f
}

function filaments(o,attach){
 const g=o.geometry,{fibre,position:p}=g.attributes
 const shapes=positions(o)
 const shut=shapes[o.morphTargetDictionary.Blink]
 const live=[]
 const uvw=new Float64Array(3)
 for(let i=0,end;i<p.count;i=end){
   end=i+2
   while(end<p.count&&fibre.getW(end)>.00001)end+=2
   const n=(end-i)/2-1
   if(n<2)continue
   const v=fibre.getZ(i),top=shut.getY(i)<-.00024
   const px=p.getX(i)*1e3,x=abs(px)-31.62,s=sign(px)
   const d=top?.752+.364*v+.113*sin(4.4*x):.734+.432*v
   const anchor=attach(x,d,s,top)
   if(!anchor)continue
   const t=clamp(.5+x/23.86),fan=sin(6.11*x+.617*s+sin(x*2.93))
   const lobe=sin(x*1.899-.91*s)
   const comb=(p.getX(end-1)-p.getX(i))*1e3
   const lengths=[]
   let total=0
   for(let k=1;k<=n;k++){
     const j=i+2*k
     const a=p.getX(j)-p.getX(j-2),b=p.getY(j)-p.getY(j-2),c=p.getZ(j)-p.getZ(j-2)
     const length=hypot(a,b,c)
     total+=length;lengths.push(length)
   }
   // Vary the insertion and curvature of adjacent fibres. The central
   // fan rolls over the rim. Shorter nasal fibres stay close to the skin.
   const curve=[]
   for(let k=0;k<n;k++){
     const u=(k+.5)/n
     const group=top?.093*fan+.052*lobe:.139*fan+.083*lobe+(v-.5)*.246
     const az=clamp(.72*comb/(total*1e3)+s*((.43*t-.116)+group+.123*u*(v-.5)),-.73,.76)
     const tilt=top?-.269+.127*(v-.5)+.042*fan+(.432+.203*t+.144*v+.09*lobe)*u:
       -.407-.16*t-.29*v-.097*fan+.122*u-.134*lobe
     const len=lengths[k],r=len*sqrt(1-az*az)
     curve.push({x:len*az,y:r*sin(tilt),z:r*cos(tilt)})
   }
   live.push({anchor,top,i:i*3,end:end*3,curve,v,x,total,turn:(top?.761+.07*fan+.066*lobe:-.046+.023*fan)*(.76+.24*bell(x,9.2))})
 }
 return (read,blink,amount,settings,report)=>{
   const {position,fibreAxis}=o.geometry.attributes,W=o.morphTargetInfluences
   const out=position.array,dir=fibreAxis.array
   const {bendLash=.087,swing=.856,buryRoot=.063}=settings
   let upper=0,lower=0,worst=0
   for(const h of live){
     read(uvw,h.anchor)
     let x=uvw[0],y=uvw[1],z=uvw[2]-buryRoot*.001
     const angle=(h.top?bendLash:0)-swing*h.turn*(blink*.41+.59*ease(blink,.06,.99))
     const c=cos(angle),s=sin(angle)
     let j=h.i,a=0,b=0,d=0,length=0
     for(const t of h.curve){
       const dx=t.x,dy=t.y*c+t.z*s,dz=t.z*c-t.y*s
       write(out,shapes,W,j,x,y,z)
       out[j+3]=out[j];out[j+4]=out[j+1];out[j+5]=out[j+2]
       tangent(dir,j,a+dx,b+dy,d+dz)
       x+=dx;y+=dy;z+=dz
       j+=6;a=dx;b=dy;d=dz
       if(settings.inspect)length+=hypot(dx,dy,dz)
     }
     write(out,shapes,W,j,x,y,z)
     out[j+3]=out[j];out[j+4]=out[j+1];out[j+5]=out[j+2]
     tangent(dir,j,a,b,d)
     if(h.top)upper++;else lower++
     if(settings.inspect)worst=max(worst,abs(length/h.total-1))
   }
   position.needsUpdate=fibreAxis.needsUpdate=true
   if(report&&settings.inspect)Object.assign(report,{lashes:upper,lowerLashes:lower,lashLengthError:worst})
 }
}

function liquid(o,attach){
 const g=o.geometry,{uv,position:p}=g.attributes
 const shapes=positions(o)
 const knots=[]
 const at=new Float64Array(3)
 for(let i=0,end;i<p.count;i=end){
   end=i+1
   while(end<p.count&&uv.getY(end)>0)end++
   const X=p.getX(i)*1000,s=sign(X),x=abs(X)-31.62
   const z=.029+.284*bell(x-2.11,7.53)
   const point=attach(x,z,s,false)||attach(x,.57,s,false)||attach(x*.948,.47,s,false)
   knots.push({i,end,point,x,s,S:0,X:0,Y:0,Z:0})
 }
 return (read,blink,wet,settings,report)=>{
   const {position,normal}=o.geometry.attributes,out=position.array,W=o.morphTargetInfluences
   const {filmDepth=.186,filmRise=.219,filmWidth=.726}=settings
   let used=0
   for(const k of knots){
     if(!k.point)continue
     read(at,k.point)
     k.X=at[0];k.Y=at[1];k.Z=at[2]
     used++
   }
   for(let q=0;q<knots.length;q++){
     const k=knots[q]
     if(!k.point)continue
     const {x,s}=k
     const prev=knots[q-1],next=knots[q+1]
     const a=prev?.point&&prev.s===s?prev:k,b=next?.point&&next.s===s?next:k
     const edge=1-ease(abs(x),8.36,12.14)
     const height=.001*filmWidth*(.78+.71*wet)*(.55+.45*edge)
     const rise=.001*filmRise*(.61+wet*.94)
     const X=.646*k.X+.177*(a.X+b.X)
     const Y=.646*k.Y+.177*(a.Y+b.Y)
     const Z=.646*k.Z+.177*(a.Z+b.Z)
     for(let i=k.i;i<k.end;i++){
       const t=uv.getY(i)
       const y=Y+rise+(t-.667)*height
       const z=Z+.001*filmDepth+height*(.43-.712*t+.174*t*t)
       write(out,shapes,W,3*i,X,y,z)
       const nx=clamp((x*s)*.052,-.656,.656),angle=.87-1.09*t
       const r=sqrt(1-nx*nx)
       normal.setXYZ(i,nx,sin(angle)*r,cos(angle)*r)
     }
   }
   position.needsUpdate=normal.needsUpdate=true
   if(report&&settings.inspect)report.film=[used,knots.length]
 }
}

export function fringe(actor,rows,I,unpack){
 const refs=new Set()
 function attach(x,d,s,top){
   const link=locate(rows,I,x,d,s,top)
   if(link){refs.add(link.a);refs.add(link.b);refs.add(link.c)}
   return link
 }
 const strokes=[]
 for(const mesh of actor.parts){
   const tag=mesh.userData.portraitPiece
   if(tag==='cilia'&&mesh.geometry.attributes.fibreAxis)strokes.push(filaments(mesh,attach))
   if(tag==='contact'&&mesh.geometry.attributes.uv)strokes.push(liquid(mesh,attach))
 }
 const sparse=Array.from(refs,i=>rows[i/3])
 const xyz=new Float32Array(rows.length*3)
 const read=(out,link)=>unpack(out,value(xyz,link,0),value(xyz,link,1),value(xyz,link,2))
 return (p,settings)=>{
   if(!strokes.length)return
   const g=actor.face.geometry,pos=g.attributes.position.array
   const morph=g.morphAttributes.position,W=actor.face.morphTargetInfluences
   for(const v of sparse){
     const j=v.j,t=v.index
     let x=pos[j],y=pos[j+1],z=pos[j+2]
     for(let k=0;k<W.length;k++)if(W[k]){
       const a=morph[k].array,w=W[k]
       x+=w*a[j];y+=w*a[j+1];z+=w*a[j+2]
     }
     xyz[t]=x;xyz[t+1]=y;xyz[t+2]=z
   }
   if(settings.inspect)p.lidReport??={unfold:0}
   for(const apply of strokes)apply(read,p.blink,p.wet,settings,p.lidReport)
 }
}
