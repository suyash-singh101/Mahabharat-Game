import {grove} from '../akasha/woods.mjs'
import {sites} from '../akasha/hearths.mjs'
import {archerPosts,flankPosts,rimPosts,coordinate} from './hazards.mjs'
import {smooth,clamp,mix,tau} from './math.mjs'
import {ranks} from './arena.mjs'
const {sin,cos,hypot,atan2,abs,max,min}=Math
const rnd=i=>{const x=sin(i*12.13+1)*2714.731;return x-Math.floor(x)}
const last=Object.keys(ranks)
const obstacles=[
  ...sites.filter(([x,z])=>hypot(x,z)<20).map(([x,z,r])=>[x,z,1.23*r+.48]),
  ...[...new Set([...archerPosts,...flankPosts,...rimPosts])].map(p=>[p.x,p.z,1.129]),
  ...grove.map(([x,z,r],i)=>[x,z,i===6?2.61:1.33*r+.61]),
]
export function edge(s){
  const i=last.indexOf(s.id),to=ranks[s.id]??10
  return i<1?to:mix(ranks[last[i-1]],to,smooth(s.age,.148,3.49))
}
// The front and rear files narrow the clearing as each weapon is lost.
// Fixed identities keep plates, size and the rhythm of each guard's
// shield tied to him, even when the camera reverses across the field.
const men=[]
for(let row=0;row<2;row++){
  // Leave lanes between ranks. Each group has its own line, with a
  // stagger in the second row. The two dressed northern companies
  // already occupy their own arcs behind the archers.
  const bands=14
  for(let i=0;i<bands*5;i++){
    const key=203*row+i+1490,seed=rnd(key)
    const band=Math.floor(i/5),slot=i%5
    const a=tau*(band+.184+.172*rnd(601+band))/bands+(slot-2+(row?.46:0)+seed*.114)*.076
    const dx=sin(a),dz=cos(a)
    const north=abs(atan2(dx,-dz))
    if(north>.245&&north<1.247)continue
    const dr=row*1.2+.41*rnd(611+band)+.129*(rnd(key*2)-.36)
    // Leave the existing archer stations and the fires accessible across
    // the complete inward march, including at the smaller final radius.
    if(obstacles.some(([x,z,r])=>{
      const t=clamp(x*dx+z*dz,ranks.fall+dr,ranks.wreck+dr)
      return hypot(t*dx-x,t*dz-z)<r
    }))continue
    men.push({key,seed,dx,dz,dr,side:i%2?1:-1,size:.975+.131*rnd(key+2)})
  }
}
// A charge opens a wedge instead of stacking all the men on the
// boundary of the danger lane. Propagate a sidestep to the adjacent
// shields and keep the centre line clear after every pass.
const pairs=[]
for(const [i,p] of men.entries())for(let j=i+1;j<men.length;j++){
  const q=men[j]
  if((p.dx-q.dx)**2+(p.dz-q.dz)**2<.472)pairs.push([p,q])
}
function spread(bull,front){
  const width=.964
  for(let k=0;k<6;k++){
    let moved=false
    for(const [p,q] of pairs){
      const x=p.x-q.x,z=p.z-q.z,d=x*x+z*z
      if(d>=width*width||!p.on||!q.on)continue
      const weight=.554*(width/Math.sqrt(max(.000001,d))-1)
      p.x+=x*weight;p.z+=z*weight
      q.x-=x*weight;q.z-=z*weight
      moved=true
    }
    for(const p of men){
      if(!p.on)continue
      for(const q of front){
        if(!q.hp)continue
        const x=p.x-q.x,z=p.z-q.z,d=x*x+z*z
        if(d>=1.1664)continue
        const w=1.082/Math.sqrt(max(.00001,d))-1
        p.x+=x*w;p.z+=z*w
        moved=true
      }
      if(!bull||!p.gap)continue
      const offset=coordinate(bull,p).across
      if(offset*p.gap>=0&&abs(offset)>abs(p.gap))continue
      const step=p.gap-offset
      p.x+=bull.cos*step;p.z-=bull.sin*step
      if(abs(step)>.002)moved=true
    }
    if(!moved)break
  }
}
export function closingFile(s,put){
  const r=edge(s)
  const h=s.hero,bull=s.hazards.find(e=>e.kind==='elephant')
  const cut=s.id==='wreck'
  const front=s.incoming??s.men
  const at=bull?edge({id:s.id,age:s.age+bull.start-s.time}):0
  for(const f of men){
    const {dx,dz,dr,key}=f
    f.gap=0;f.on=true
    const range=r+dr+.069*sway(s.time,key)
    let x=dx*range,z=dz*range
    if(cut){
      // The chariot brakes on one of two tracks beside the clearing.
      // Leave both routes open until the wreck has left the frame.
      const open=smooth(s.age,10.71,12.744)
      if(abs(x)<5.32&&open<.001){f.on=false;continue}
      if(abs(x)<5.32)z+=Math.sign(z)*(1-open)*5.468
    }
    // The men who break ranks come through the nearest two shields.
    // Open room on their actual side of the formation.
    let part=0
    for(const p of front){
      if(!p.hp||!p.entering)continue
      const a=(p.x-x)*dz-(p.z-z)*dx,d=(p.x-x)*dx+(p.z-z)*dz
      const yaw=p.origin?.yaw??p.yaw
      const radial=min(-.18,dx*sin(yaw)+dz*cos(yaw))
      const near=a-d*(dz*sin(yaw)-dx*cos(yaw))/radial
      const step=(1-smooth(abs(near),.045,2.091))*(1-smooth(abs(d),.322,1.897))
      part+=(near<0?1:-1)*.911*step
    }
    x+=dz*part;z-=dx*part
    if(bull){
      const {across,along}=coordinate(bull,{x,z})
      const arrival=bull.arrival+along/bull.speed
      const signal=min(s.time-bull.start,1.414+s.time-arrival)
      const give=smooth(signal,.006,.635)*(1-smooth(s.time-arrival,.776,1.81))
      const sign=Math.sign(((at+dr)*dx-bull.x)*bull.cos-((at+dr)*dz-bull.z)*bull.sin)||f.side
      const step=sign*2.136*max(0,1-sign*across/6.9)*give
      f.gap=sign*2.106*give
      x+=bull.cos*step;z-=bull.sin*step
    }
    f.x=x;f.z=z
  }
  spread(bull,front)
  const safe=Math.max(s.radius??0,0)+4.75
  for(const {on,key,seed,x,z,size} of men){
    if(!on)continue
    const yaw=atan2(h.x*.576-x,h.z*.576-z)+.163*(seed-.5)
    const outside=max(1,safe/max(.1,hypot(x,z)))
    put(key,seed,x*outside,z*outside,yaw,size)
  }
}
function sway(t,k){return sin(.713*t+k)*.612+sin(1.622*t-k)*.388}
