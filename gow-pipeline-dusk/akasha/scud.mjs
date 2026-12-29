// Part of a film rides round the rim. At the release angle its origin
// follows the cycloid of a rolling wheel, and its velocity is tangent to
// that curve. Material squeezed sideways at impact is ejected at t=0.
import {MathUtils} from 'three'
const {sin,cos,min,max,exp,PI,abs,sqrt}=Math
const {smoothstep}=MathUtils
const radius=.748
function shed(e,soil){
 const list=[]
 let r=(e.id*48593+931)>>>0
 const rand=()=>((r=Math.imul(r,1664525)+1013904223|0)>>>0)/4294967296
 const waterline=smoothstep(e.damp,.352,.871)
 const speed=min(16,e.speed)
 const energy=smoothstep(speed,.92,11.03)
 const count=(.641+.715*rand())*(e.foot?21:6.7)*energy*(.773+2.436*waterline)
 const patch=.042
 const fan=(rand()-.5)*.37
 for(let i=0;i<count;i++){
   const water=rand()<waterline*.815+.085
   const side=rand()>.5?1:-1
   const angle=e.foot||rand()<(water?.33:.73)?0:.041+rand()**1.8*(water?.284:.177)
   const offset=radius*(angle-sin(angle))+(rand()-.5)*.111
   const width=side*(.584+.627*rand())*patch
   const delay=angle*radius/max(.5,speed)
   const x=e.x+offset*e.u+width*e.v,z=e.z+offset*e.v-width*e.u
   const y=e.y+radius*(1-cos(angle))+.007
   const forward=angle?speed*(1-cos(angle)+fan*.49+(rand()-.5)*.115):
       e.foot?-speed*(.076+.318*rand()):speed*.153*(rand()-.39)
   const v=angle?speed*sin(angle)*(.671+.398*rand()):
        (.61+rand()**1.7*(e.foot?2.68:1.79))*energy
   const across=side*(angle?.264+.738*rand():(.713+rand()**1.33*(water?3.82:2.48)))*energy
   const dx=forward*e.u+across*e.v,dz=forward*e.v-across*e.u
   const size=water?.00097+rand()**3.1*.00326:.00162+rand()**3.34*(e.foot?.0137:.0092)
   const c=water?.89+.0028/size:.49
   const elapsed=.20387*v,drift=(1-exp(-elapsed*c))/c
   const dest=soil(x+dx*drift,z+dz*drift)
   const hint=water?.416+.526*rand():.671+.786*rand()
   list.push({water,x,y,z,dx,dy:v,dz,delay,r:size,dest,hint,turn:rand()*PI*2,rate:rand()*51-25.5})
 }
 return list
}
export function wheelSpray(wake,soil){
  const bursts=[]
  let serial=0
  return function update(camera){
    bursts.length=0
    for(const h of wake.teams){
      if(!h.pulses.length||camera.position.distanceToSquared(h.location)>39*39)continue
      for(const e of h.pulses){
        const age=wake.time-e.start
        if(age<0||age>.851||e.power<.016)continue
        e.beads??=shed(e,soil)
        bursts.push(e)
      }
    }
    return {time:wake.time,bursts,serial:serial++}
  }
}
