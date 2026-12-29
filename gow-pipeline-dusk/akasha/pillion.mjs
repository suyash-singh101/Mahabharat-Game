// Cotton saddle pad across the neck. Both selvages turn down over the
// shoulders. The rear roll tucks under the litter and the leading edge
// takes up the pitch of the forehead as the bull lifts its trunk.
import {metals as m,TAU} from '../champions-forge.mjs'
import * as T from 'three'
const {sin,cos,abs,pow,PI,max}=Math
const {smoothstep,lerp}=T.MathUtils
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))

function pad(u,v,drop=0){
 const x=2*u-1,t=abs(x),s=t*t,a=v*TAU*5.6+.61*sin(9*x)
 const hem=sin(17*x+8*v)*2+cos(31*x-v*7)*4
 const z=lerp(659+36*s,1540-116*s,v)+hem
 const tuck=smoothstep(v,.081,.357)*(1-smoothstep(v,.616,.96))
 const gather=5.3*sin(a)+3.5*cos(2.41*a)+3.1*sin(22*x-14*v)+2.7*cos(31*x+v*27)
 const folded=29*(1-tuck)+8*cos(25*x)*s*s
 const fall=57*s+56*s*s+211*s*s*s
 const height=3372+folded-fall+(gather-42*tuck)*s+hem*.54
 const tilt=t**4*1.29
 return [x*(617+37*cos(PI*v)+s*hem)-Math.sign(x)*sin(tilt)*drop,height-cos(tilt)*drop,z]
}
export function pillion(g,variant,full){
 const color=variant?m.wine:m.indigo,border=variant?m.indigo:m.wine
 const nx=full?92:52,ny=full?54:32
 // Most of the pad is fixed to the rider. The two short sides wrap around
 // moving parts of the animal. Keep these gradients the same on the piping.
 function attach(v){
  if(v<.51)g.bind('Mahout',undefined,'Thorax',(_,y,z)=>1-smoothstep(z,729,988))
  else g.bind('Mahout',undefined,'Skull',(_,y,z)=>smoothstep(z,1346,1537))
 }
 const k=g.points.length/3
 g.zone=19
 g.grid(nx+1,ny+1,(_,j,u,v)=>{
  attach(v)
  const w=Math.min(u,1-u,v*.71,(1-v)*.71)
  return [pad(u,v),w<.031?border:color,.788+.18*cos(u*TAU*5.32+v*9.41)]
 },false,true)
 for(let i=k;i<g.points.length/3;i++){
   g.frames[4*i]=(i-k)%(nx+1)/nx
   g.frames[4*i+1]=Math.floor((i-k)/(nx+1))/ny
 }
 g.zone=0
 // Close the underside against the neck with a lip of layered leather.
 const steps=[[0,-24,m.leather],[0,0,m.shadow],[.085,9,m.bronze],[.217,17,border],[.34,23,m.leather],
    [.49,17,m.leather],[.55,9,m.cord],[.61,21,m.leather],[.69,17,m.leather],[1,-56,m.ash]]
 for(let side=0;side<4;side++){
  const at=(t,u,d)=>{
    const x=side<2?side?1-u:u:t
    const z=side<2?t:side===2?u*1.27:1-u*1.27
    return pad(x,z,d)
  }
  g.grid(nx+1,steps.length,(_,j,t)=>{
    const [d,w,mat]=steps[j]
    attach(side<2?t:side-2)
    return [at(t,-w*.001,132*d),mat,.61+.31*cos(d*2.1)]
  },false,side===1||side===2)
  for(const [u,d,r,c] of [[0,0,9,m.cord],[.014,-2,3,m.gold],[.047,-1,5,m.cord],[.055,-2,2,m.gold]]){
   // Split long welts at the saddle centre so the back follows the litter.
   for(let q=0;q<2;q++){
     attach(side<2?q:side-2)
     g.tube(row(nx/2,t=>at((q+t)*.5,u,d)),c,r,6)
   }
  }
  if(side>1||!full)continue
  const s=side?1:-1
  for(let j=1;j<10;j++){
    const t=j/10
    attach(t)
    const [x,y,z]=at(t,.004,11)
    const twist=9*cos(t*23.1)
    const bottom=-103-13*sin(t*29)
    g.tube([[x,y,z,5],[x+s*22,y-30,z,8],[x+s*25,y-41,z,11,10,m.bronze],
      [x+s*27,y-54,z,12,14,m.gold],[x+s*32,y-68,z+twist*.24,9,12,border],
      [x+s*34,y+bottom,z+twist,16,17,color],[x+s*34,y+bottom-2,z+twist,2,2,m.cord]],m.gold,5,8)
  }
 }
 g.bind('Skull')
}
