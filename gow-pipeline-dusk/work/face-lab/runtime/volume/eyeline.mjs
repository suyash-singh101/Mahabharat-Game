// Both lids are curved shells. Compare them in matching coronal sections
// at the same depth over the sclera. A front projection confuses the
// visible overhang of the upper lashes with actual penetration.
// Stations are in mm and cover the part of the eye away from the ducts.
import {clamp,ease,mix,bell} from '../math.mjs'
const {abs,min,max,sqrt,ceil,floor}=Math
const count=25,half=12,width=3
const offset=[.54,1.29,2.02]
export function eyeline(rows,I,{sx,sy,py,pz}){
 const index=[]
 for(let i=0;i<I.length;i+=3){
   const a=rows[I[i]/3],b=rows[I[i+1]/3],c=rows[I[i+2]/3]
   if(abs(a.x)>16.8||abs(a.y)>10.77||a.z<67)continue
   if(min(a.b,b.b,c.b)>.12||max(a.b,b.b,c.b)<-.064)index.push(a,b,c)
 }
 const top=new Float64Array(count*width*2),low=top.slice()
 const gaps=top.slice(),line=top.slice(),move=top.slice()
 const targets=Float64Array.from({length:count},(_,i)=>63.85+sqrt(15.4**2-(i-half)**2))
 function sample(){
   top.fill(-90);low.fill(90)
   for(let i=0;i<index.length;i+=3){
     const a=index[i],b=index[i+1],c=index[i+2]
     const first=max(0,ceil(min(a.X,b.X,c.X)+half)),last=min(count-1,floor(max(a.X,b.X,c.X)+half))
     if(last<first)continue
     const x=b.X-a.X,y=b.Y-a.Y,z=b.Z-a.Z
     const u=c.X-a.X,v=c.Y-a.Y,w=c.Z-a.Z
     const det=x*w-u*z
     if(abs(det)<1e-10)continue
     const start=a.s<0?0:count*width
     for(let j=first;j<=last;j++){
       const du=j-half-a.X
       for(let k=0;k<width;k++){
         const dw=targets[j]+offset[k]-a.Z
         const r=(w*du-u*dw)/det,f=(x*dw-z*du)/det
         if(min(r,f,1-r-f)<-1e-6)continue
         const t=start+j*width+k,Y=a.Y+y*r+v*f
         if(a.b>0)top[t]=max(top[t],Y)
         else low[t]=min(low[t],Y)
       }
     }
   }
   let neg=0,pos=0,average=0,n=0,closed=0
   for(let i=0;i<top.length;i++){
     const gap=low[i]-top[i]
     gaps[i]=gap
     const x=((i/width)|0)%count-half
     if(abs(x)>10||abs(top[i])>20||abs(low[i])>20)continue
     if(i%width===1){
       ++n;neg=min(neg,gap);pos=max(pos,gap);average+=abs(gap)
       if(abs(gap)<.15)++closed
     }
   }
   return {neg,pos,average:average/max(n,1),n,closed}
 }
 const read=(f,i,k,u,t)=>mix(mix(f[i+k],f[i+k+1],t),mix(f[i+k+width],f[i+k+width+1],t),u)
 return function resolve(xyz,skin,blink,amount,report,inspect=false,second=.81){
   if(blink<.58)return
   for(const v of rows){
     const j=v.index
     v.X=v.s*(xyz[j]/sx-2)-31.62
     v.Y=1570.71-(xyz[j+1]-py)/sy
     v.Z=(xyz[j+2]-pz)/sx-9
   }
   const before=sample()
   const seal=ease(blink,.845,.992),touch=ease(blink,.585,.915)
   for(let loop=0;loop<2;loop++){
     if(loop){
       if(blink<.93||second<=0)break
       sample()
       amount*=second*ease(blink,.93,.998)
     }
     for(let i=0;i<gaps.length;i++){
       let d=gaps[i],m=i
       if(abs(d)>3.14){
         m=i-i%width+1;d=gaps[m]
         if(abs(d)>3.14){move[i]=0;line[i]=2;continue}
       }
       line[i]=mix(top[m],low[m],.38)
       // Suppress compression beyond 66 microns. A small negative gap on
       // the closed margin accounts for local skin and tear film thickness.
       move[i]=amount*clamp(d+.042,-1.24,1.13)*(d<-.066?touch:seal*(1-ease(d,1.1,2.71)))
     }
     for(const v of rows){
       if(abs(v.X)>=12||abs(v.Y)>9||(v.upper+v.lower)<.001)continue
       const u=v.X+half,j=floor(u),r=u-j
       const i=(j+(v.s<0?0:count))*width
       const h=v.Z-mix(targets[j],targets[j+1],r)
       const k=h<offset[1]?0:1
       const t=ease(h,offset[k],offset[k+1])
       const s=v.Y-read(line,i,k,r,t)
       const pad=bell(s,2.41)*(1-ease(h,2.43,3.86))*ease(h,-1.3,.39)
       const weight=(v.b>0?.38:-.62)*pad*(1-ease(abs(v.X),10.,12.))
       const displacement=weight*read(move,i,k,r,t)
       if(abs(displacement)<.000005)continue
       skin.position.array[v.j+1]-=sy*displacement
       xyz[v.index+1]-=sy*displacement
       v.Y+=displacement
       if(skin.faceStress)skin.faceStress.array[4*(v.j/3)]+=min(.123,abs(displacement)*.24)
     }
   }
   report.seam={before,after:inspect?sample():null}
 }
}
