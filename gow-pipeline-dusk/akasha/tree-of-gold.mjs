// The flowering tree on Abhimanyu's standard (Drona Parva XXXIV).
// Use the same device on the low rail. Branches in relief catch the
// grazing light along the ellipses of the car, including the inner rail.
import {finish as m,part} from './woodwork.mjs'
import {TAU} from '../champions-forge.mjs'
const {sin,cos,PI,sqrt,max,hypot,abs,pow}=Math
function panel(g,centre,inside,wall,out){
 const dx=1/hypot(821*cos(centre),1183*sin(centre))
 const p=inside?-44:0,s=inside?-1:1
 const pos=(x,y,d=6)=>wall(centre+s*x*dx,y+1012,p+d*s)
 const axis=x=>out(centre+s*x*dx).map(v=>v*s)
 function boss(x,y,r,c){
    g.turn(pos(x,y,5),axis(x),[[-4,r,m.brown],[1,r*1.1,m.brass],[3,r*.89,c],[7,.27*r,m.light]],7)
 }
 function stroke(points,c,width,n=15){
    const [[x,y],[u,v],[z,w],[i,j]]=points
    g.tube(part(n,t=>{
      const a=(1-t),b=a*a*a,l=3*t*a*a,q=3*t*t*a,f=t*t*t
      const X=x*b+u*l+z*q+i*f,Y=y*b+v*l+w*q+j*f
      const r=width*(.16+.91*sqrt(1-t))
      return [...pos(X,Y,4),r,Math.min(5,r),c,.922+.093*cos(TAU*t)]
    }),c,width,6)
 }
 function leaf(x,y,u,v,w,c,level=4){
   const L=Math.max(.01,hypot(u-x,v-y))
   g.grid(5,8,(i,j,q,t)=>{
     const z=2*q-1,r=w*(.013+sin(PI*t)**.83)*(z+.29*(1-t))
     const X=x+t*(u-x)+r*(v-y)/L,Y=y+t*(v-y)-r*(u-x)/L
     const d=level+(1-abs(z))*sin(PI*t)*4.4
     return [pos(X,Y,d),i===2?m.light:c,.814+.19*(1-abs(z))]
   },false,true)
 }
 function bloom(x,y,r,phase=0){
   for(let i=0;i<5;i++){
      const a=i*TAU/5+phase
      leaf(x,y,x+sin(a)*r,y+cos(a)*r,.307*r,i%2?m.gold:m.brass,5.3)
   }
   boss(x,y,3.94,m.tin)
 }
 function wreath(rad,c,depth=4){
   g.tube(part(61,t=>pos(rad*sin(TAU*t),rad*cos(TAU*t),depth)),c,3.21,6)
 }
 return {pos,axis,boss,stroke,leaf,bloom,wreath}
}
function tree(f){
 const {stroke,boss,leaf,bloom}=f
 // Roots gather from the lower corners. A short split in the bark
 // carries through into the two highest branches.
 stroke([[1,-109],[-33,-63],[16,-39],[0,106]],m.gold,13.2,28)
 stroke([[-7,-97],[16,-31],[-12,37],[-6,97]],m.brass,6.1)
 stroke([[-9,-78],[-1,-53],[-5,5],[3,52]],m.light,2.37)
 for(let s of [-1,1]){
   const vine=(x,y,u,v,a,b,l,h,r,c=m.gold)=>stroke([[x*s,y],[u*s,v],[a*s,b],[l*s,h]],c,r)
   vine(0,-78,20,-119,69,-84,109,-104,9.73,m.brass)
   vine(1,-64,33,-103,55,-82,72,-73,5.81)
   vine(1,-24,61,-69,132,16,138,22,8.77)
   vine(0,-5,28,31,88,11,102,65,7.12)
   vine(0,36,47,66,34,69,52,92,5.41)
   vine(55,-28,81,-36,95,-33,115,-47,4.82,m.brass)
   vine(26,14,55,51,70,58,66,73,3.61,m.brass)
   for(const [x,y,u,v,w] of [[14,-96,59,-119,7],[28,-91,74,-102,7],[29,-32,47,-4,8.7],
     [35,-32,73,-53,9],[58,-27,75,0,9.1],[71,-21,111,-15,6.1],[94,-4,130,-5,7.7],
     [35,19,71,14,7],[23,13,25,46,7],[58,28,75,53,6],[11,50,9,79,7],
     [29,63,29,96,6],[105,2,145,1,6],[95,40,126,62,8]]){
      leaf(s*x,y,u*s,v,w,s<0?m.gold:m.brass)
   }
   for(const [x,y,r] of [[54,101,16],[139,25,17],[113,-43,17],[108,78,19],[68,75,15],[78,-72,12]]){
     bloom(s*x,y,r,s*x)
   }
   for(const [x,y] of [[18,-44],[40,53],[93,-54],[138,-14],[119,53],[46,-61],[81,89]])boss(s*x,y,3.6,m.gold)
 }
 bloom(0,105,21)
}
function sun(g,f,royal,large){
 const {pos,axis,boss,leaf,wreath}=f
 const r=large?1:.68
 for(const k of [98,114])wreath(r*k,k===98?m.brass:m.gold)
 g.turn(pos(0,0,2),axis(0),[[0,48*r,m.brown],[3,46*r,m.gold],[7,28*r,m.brass],
    [8,19*r,m.light],[11,.001,m.gold]],22)
 for(let i=0;i<12;i++){
   const a=TAU*i/12,b=a+.101,x=cos(a),y=sin(a)
   leaf(x*37*r,y*37*r,r*96*cos(b),r*96*sin(b),r*11.7,royal?m.gold:m.brass,5)
   boss(x*106*r,y*106*r,5.1*r,m.tin)
 }
}
export function groveDevice(g,royal,wall,out,span){
 const medallion=panel(g,0,false,wall,out)
 if(royal)tree(medallion)
 else sun(g,medallion,false,true)
 for(const sign of [-1,1]){
   for(const k of [1.5,2.5,3.5]){
     const f=panel(g,sign*k*span,false,wall,out)
     if(royal&&k===1.5)tree(f)
     else sun(g,f,royal,true)
   }
   for(const k of [1.5,3.5]){
     const f=panel(g,sign*k*span,true,wall,out)
     if(royal&&k===3.5)tree(f)
     else sun(g,f,royal,false)
   }
   for(const pass of [-1,1]){
     const f=medallion
     for(let i=0;i<3;i++){
       const x=sign*(174+72*i),y=pass*93
       f.stroke([[x,y],[x+sign*31,y+pass*36],[x+sign*31,y-pass*58],[x+sign*84,y-pass*38]],m.gold,5.37)
       f.leaf(x,y,x+sign*46,y-pass*53,10,m.brass)
       f.leaf(x+sign*43,y-pass*15,x+sign*78,y+pass*22,9,m.gold)
     }
   }
 }
}
