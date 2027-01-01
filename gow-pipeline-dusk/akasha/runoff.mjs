// Impacts are measured once, when the displayed pose first meets the soil.
// Sample the water table around the whole footprint. A step across a pool
// edge can lift water on the left and throw dark dry clods on the right.
import * as T from 'three'
import {rainLevel} from './bed.mjs'
import {slots,lifetime} from './rajas.mjs'
const {sin,cos,PI,min,max,sqrt,pow,floor,exp}=Math
const {clamp,smoothstep}=T.MathUtils
export const capacity=10
const columns=128
const TAU=2*PI
export function runoff(soil,deposition,trails){
  const bursts=[],clouds=[]
  let time=0,next=0
  function advance(dt,reset){
    if(reset){clouds.length=0;bursts.length=0;time=0;next=0}
    time+=dt
    while(clouds.length&&time-clouds[0].start>lifetime)clouds.shift()
    while(bursts.length&&time-bursts[0].start>.89)bursts.shift()
  }
  function launch(x,z,yaw,power,kind='step',forward=true){
    let seed=3357+Math.imul(++next,410549)
    const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    const speed=sqrt(clamp(power,.16,2.4))
    const disc=kind==='shield',heavy=kind==='fall'
    const radius=disc?.067:heavy?.184:.074
    const width=disc?.079:heavy?.251:.134
    const u=sin(yaw),v=cos(yaw)
    const amp=.44*speed+.56*power
    const phase=rand()*TAU,spin=rand()*TAU
    const rays=[]
    const count=11+(rand()*9|0)
    let pool=0
    for(let j=0;j<columns;j++){
      const t=j/columns,a=t*TAU
      const k=cos(a),b=sin(a)
      const ax=k*v*radius+b*u*width,az=k*u*radius-b*v*width
      const px=x+ax,pz=z+az
      const len=1/sqrt(ax*ax+az*az)
      const mod=sin(a*3+phase)+.71*cos(a*8+spin)+.43*sin(a*16+spin)
      const tooth=sin(15*a+.67*mod+phase)+cos(41*a+.73*mod+spin)
      const fine=.875+.09*cos(33*a+spin)+.057*cos(71*a+phase)+.032*sin(91*a+spin)
      const q=1+.126*mod
      const point=soil.pore(px,pz,...deposition(px,pz))
      const earth=soil.height(px,pz)
      const floor=trails.foot(px,pz,soil.height)
      const rain=rainLevel*(.84+.16*sin(px*1.17+pz))
      const wet=smoothstep(point[2]+rain+3.43*(earth-floor),.191,.33)
      pool+=wet
      const lobe=pow(.5+.5*sin(count*a+phase+.63*mod+.312*tooth),8)
      const reach=speed*(.773+.145*mod+.129*tooth+.548*lobe)*(.94+.18*b)
      const stretch=.8+.28*wet
      rays.push({x:px,y:max(floor,-.003),z:pz,dx:ax*len,dz:az*len,wet,
       spread:(.54+.307*q)*(.8+.34*reach),vy:(.86+.242*amp)*stretch*reach*fine})
    }
    pool/=columns
    const beads=[]
    const n=floor((heavy?420:disc?279:245)*(.57+.47*speed))
    for(let i=0;i<n;i++){
      const a=rays[(rand()*columns)|0]
      const water=rand()<a.wet
      if(rand()>(water?.206:.114))continue
      const k=pow(rand(),4.23),splash=water?1.52:.81
      const r=(water?.00083+.00186*k:.0017+.0059*k)*(.82+.38*speed)*(water?1.43:1.14)
      const h=a.vy*splash*(.61+rand()*.96)*(water?.84:.68)
      const drift=a.spread*(.65+rand()*1.81)*splash*(water?1.28:1)
      const shift=(rand()-.5)*.39,slide=rand()*.027
      const lag=rand()*.047,delay=water?lag:lag*.24
      const X=a.x+a.dx*slide,Z=a.z+a.dz*slide
      const dx=drift*a.dx-a.dz*shift,dz=drift*a.dz+a.dx*shift
      const dest=trails.foot(X+dx*(h*.204),Z+dz*(h*.204),soil.height)
      const hint=water?.6+.4*rand():.58+.98*rand()
      beads.push({water,x:X,y:a.y,z:Z,dx,dy:h,dz,delay,r,dest,hint,turn:rand()*TAU,rate:19*rand()-9.5})
    }
    if(bursts.length===capacity)bursts.shift()
    const height=max(-.003,trails.foot(x,z,soil.height))
    const burst={start:time,x,z,yaw,rays,pool,kind,power,beads,serial:next,forward,height,radius,width}
    bursts.push(burst)
    if(clouds.length===slots)clouds.shift()
    clouds.push(burst)
    return pool
  }
  return {bursts,clouds,launch,advance,get time(){return time},get serial(){return next}}
}
