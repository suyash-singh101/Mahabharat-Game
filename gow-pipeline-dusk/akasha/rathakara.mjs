// Open fighting platform. Preserve the stance, hub, break and boarding
// volumes of the supplied rig. The front rail is bent over an elliptical
// form. All decoration on the stern stays below the original hand rest.
import * as T from 'three'
import {Carving,finish as m,part,joinery} from './woodwork.mjs'
import {TAU} from '../champions-forge.mjs'
import {groveDevice} from './tree-of-gold.mjs'
const {sin,cos,min,max,PI,abs,sqrt,exp,pow}=Math
const stops=2.137,span=stops/4
const along=[1,0,0],up=[0,1,0]
function timber(g,x,y,a,b,w,d,coat,k){
 const r=w*.5,h=d*.5
 const corner=[[-r,h-5],[-r+2,h-2],[-r+6,h],[r-6,h],[r-2,h-2],[r,h-5],
    [r,-h+4],[r-5,-h],[-r+5,-h],[-r,-h+4],[-r,h-5]]
 const near=q=>typeof a==='function'?a(q):a
 function surface(i,t){
   const [X,Y]=corner[i],start=near(X+x)
   return [x+X,y+Y,start+(b-start)*t]
 }
 g.log=(x,y,z)=>[x-.42*w+97*k+.137*y,y-607+61*k,z+88*k]
 g.grid(corner.length,24,(i,j,u,t)=>{
    let p=surface(i,t)
    const f=sin(t*PI)
    p[1]+=f*(.94*cos(5*t+k)+.52*sin(16*t-k))-.047*p[0]*f*.011
    return [p,coat,.93+.043*cos(k+u*1.652+t*7)]
 },false,true)
 for(const t of [0,1]){
   // Cross-grain bevel over the two exposed ends.
   g.grid(corner.length,4,(i,j,u,v)=>{
     const [X,Y,Z]=surface(i,t),h=[0,.036,.114,1][j]
     return [[x+(X-x)*(1-h),y+(Y-y)*(1-h),Z+(2*t-1)*min(4,j*2)],coat,j?.989:.81]
   },false,!!t)
 }
 g.log=null
}
function deck(g,prince){
 const end=x=>-1168*sqrt(max(.13,1-(x/813)**2))
 for(let i=-4;i<=4;i++){
   const x=164*i
   timber(g,x,747,end,677,161,84,[m.heart,m.teak,m.padauk,m.heart,m.teak][abs(i)],i+6)
   for(const z of [-413,282,607])for(const s of [-1,1]){
      const X=x+51*s
      if(z<end(X)+43||abs(X)>663)continue
      g.stud([X,788,z],up,6.7,m.rim,8)
   }
 }
 for(const s of [-1,1]){
    timber(g,517*s,697,-924,754,103,91,m.heart,s+11)
    for(const z of [-807,-53,43,550]){
       g.tube(part(16,t=>{
         const v=TAU*t
         return [517*s+54*sqrt(abs(cos(v)))*Math.sign(cos(v)),
            697+49*sqrt(abs(sin(v)))*Math.sign(sin(v)),z]
       }),m.rim,6,5)
    }
 }
 // Recessed through-axle and a metal shoe under the open edge.
 g.turn([0,745,0],along,[[-943,45,m.steel],[-752,64,m.rim],[752,64,m.rim],[943,45,m.steel]],16)
 g.turn([0,695,631],along,[[-726,2,m.dark],[-715,23,m.brown],[-647,27,m.teak],
   [647,27,m.teak],[715,23,m.brown],[726,2,m.dark]],12)
 // Tread grips at the back leave a clear entry and just enough visible
 // exposed end grain to show these are individual planks.
 g.tube(part(84,t=>[1401*(t-.5),768,681]),m.bronze,9,9)
 g.tube(part(84,t=>[1401*(t-.5),722,681]),m.brown,9,9)
 for(let i=-4;i<=4;i++){
   const x=i*164
   g.stud([x,745,681],[0,0,1],15,prince?m.gold:m.brass,11)
   for(const s of [-1,1])g.stud([x+s*48,745,681],[0,0,1],5.56,m.rim,8)
 }
}
function wall(a,y,p=0){
 const t=(y-770)/470
 const f=24*t*t
 return [(813+f+p)*sin(a),y,-(1173+f+p)*cos(a)]
}
function out(a){
 const x=sin(a)/824,z=-cos(a)/1184,k=1/Math.hypot(x,z)
 return [x*k,0,z*k]
}
function tube(g,y,r,p,c){
 const n=144
 g.tube(part(n,t=>wall((2*t-1)*stops,y,p)),c,r,r>15?12:7)
}
function rail(g,royal){
 // Outer and inner skins, cap at the sill and beneath the handrail.
 const skin=royal?m.midnight:m.lac
 g.log=(x,y,z)=>[Math.hypot(x*.794,z*.551)-572,y-713,Math.atan2(x,-.706*z)*1.03]
 for(const [p,c] of [[0,skin],[-44,m.heart]]){
   g.grid(175,19,(i,j,u,t)=>{
     const a=(u*2-1)*stops,y=770+t*472
     return [wall(a,y,p),c,.767+.186*pow(sin(t*PI),.349)+.059*cos(11*a+t*5)]
   },false,p===0)
 }
 for(const y of [773,1239])g.grid(175,2,(i,j,u,t)=>[wall((2*u-1)*stops,y,-44*t),m.bronze],false,y<900)
 g.log=null
 for(const [h,d,r,c] of [[779,-21,28,m.brown],[811,-7,14,m.brass],[841,0,7,m.gold],
    [868,0,3.78,m.brass],[1157,0,4,m.gold],[1186,0,8,m.brass],
    [1211,-7,14,m.bronze],[1239,-24,26,m.dark],[1253,-22,31.4,m.teak],
    [1248,7,4.4,m.gold],[1267,4,5.4,m.brass],
    [810,-43,6,m.brass],[1188,-43,6,m.brass],[1246,-52,6.1,m.brass]])tube(g,h,r,d,c)
 for(let i=-4;i<=4;i++){
   if(!i)continue
   const a=i*span
   const f=abs(i)===4
   const post=(t,w=0)=>wall(a,762+t*543,-22+w)
   const p=post(1)
   g.tube(part(18,t=>post(t)),m.brown,f?31.7:26,13)
   for(const s of [-1,1]){
     const thin=abs(i)===3?3.4:5.9
     g.tube(part(21,t=>wall(a+s*.023,778+451*t,f?3.4:-.5)),m.brass,thin,6)
   }
   for(const h of [853,1013,1174]){
      g.stud(wall(a,h,f?6:4),out(a),f?14.1:11,m.gold,9)
      const v=out(a)
      g.stud(wall(a,h,f?-51:-48),v.map(x=>-x),9,m.brass,8)
   }
   const axis=[.084*sin(a),1,-.084*cos(a)]
   g.turn(p,axis,[[-36,26,m.bronze],[-23,31,m.gold],[-11,30,m.brass],
     [-7,23,m.dark],[0,24,m.brass],[6,28,m.gold],[18,32,m.brass],
     [25,29,m.bronze],[39,22,m.gold],[46,16,m.gold],[53,1,m.light]],16)
   // Top-grip whipping straddles both faces of the rail.
   for(const dir of [-1,1]){
     if(abs(i+dir*.5)>4)continue
     const seed=i*3.2+dir
     const path=t=>{
       const v=TAU*t*8+seed
       return wall(a+dir*(.048+.063*t),1253+32.8*sin(v),-22+32.8*cos(v)-2.42*sin(v))
     }
     g.tube(part(97,path),i%2?m.thread:m.brass,3.24,5)
   }
 }
 // A chased leaf band along both edges. Make the two sides opposite
 // handed, with slightly different intervals on the inner moulding.
 for(const [y,n] of [[854,96],[1171,84]]){
   g.tube(part(7*n,t=>wall((2*t-1)*stops,y+7.69*cos(TAU*t*n/2),5)),m.gold,2.68,5)
   for(let i=0;i<n;i++){
     const a=stops*(2*(i+.5)/n-1)
     g.turn(wall(a,y,3),out(a),[[0,6,m.brown],[4,5.67,m.brass],[8,1,m.light]],7)
   }
 }
 for(const y of [857,1142])g.tube(part(143,t=>wall((2*t-1)*stops,y,-44)),m.dark,4.73,7)
}
const cache=new Map()
export function bodyStock(royal){
 if(cache.has(royal))return cache.get(royal)
 const g=new Carving()
 g.zone=2
 deck(g,royal)
 rail(g,royal)
 groveDevice(g,royal,wall,out,span)
 const body=g.build()
 cache.set(royal,body)
 return body
}
export function dressCar(vehicle,prince,gi){
 const hub=vehicle.root.getObjectByName('Hull')
 const mat=joinery()
 gi?.injectGI(mat,{bounceBoost:1.07,rimSpec:.094})
 const o=new T.Mesh(bodyStock(prince),mat)
 o.name=prince?'Karnikara • Pandava ratha':'Crest • Kaurava ratha'
 o.frustumCulled=false
 o.castShadow=o.receiveShadow=true
 hub.clear()
 hub.add(o)
}
