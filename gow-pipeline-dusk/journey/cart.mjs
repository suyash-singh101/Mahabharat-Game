import {distance,clamp} from './math.mjs'

// A side-on Kaurava chariot. Its local X axis is the axle. These are the
// model's deck, hub and tyre dimensions in metres.
export const axle={x:2.485,z:2.017,yaw:-.724,hub:.907,height:.745,tyre:.748,deck:.758}
const {sin,cos,hypot,abs,max,min}=Math
const xAxis=cos(axle.yaw),zAxis=-sin(axle.yaw)
export function warCart(){
  return {...axle,i:3,hp:208,max:208,style:'cart',name:'Ashwatthama’s chariot',
    cart:true,guard:0,retreat:null,damaged:-100,fallen:null,face:-1}
}
export function chassis(p,x,z){
  return {x:(x-p.x)*xAxis+(z-p.z)*zAxis,z:(z-p.z)*xAxis-(x-p.x)*zAxis}
}
export function surface(p,x,y,z,r){
  const point=chassis(p,x,z)
  const dx=max(0,abs(point.x)-.824)
  const dy=max(0,.681-y,y-1.29)
  const dz=max(0,-.982-point.z,point.z-.683)
  const nearDeck=hypot(dx,dy,dz)
  const radial=hypot(y-p.height,point.z)
  const wheel=abs(abs(point.x)-p.hub)
  const hub=hypot(max(0,wheel-.218),max(0,radial-.169))
  const tyre=hypot(max(0,wheel-.078),max(0,radial-p.tyre))
  const gap=min(nearDeck,hub,tyre)
  if(gap>r)return
  return {part:hub===gap?'hub':tyre===gap?'wheel':'hull',side:point.x<0?-1:1}
}
export function standoff(p,h){
  const local=chassis(p,h.x,h.z)
  const d=max(.0001,hypot(local.x,local.z))
  return clamp(min(.966*d/max(.01,abs(local.x)),(local.z>0?.674:.984)*d/max(.01,abs(local.z))),.674,1.26)
}
export function clearAxle(p,o,pad=.358){
  const q=chassis(p,o.x,o.z)
  const ax=1.047+pad,az=1.018+pad
  const x=abs(q.x),z=abs(q.z+.107)
  if(x>ax||z>az)return
  if(ax-x<az-z){
    const d=(q.x<0?-1:1)*(ax-x)
    o.x+=d*xAxis;o.z+=d*zAxis
  }else{
    const d=(q.z<-.107?-1:1)*(az-z)
    o.x-=d*zAxis;o.z+=d*xAxis
  }
}
// Ashwatthama can release an arrow until he springs. An arrow already
// in the air remains live, even after a mace has knocked the axle free.
export function dismount(s){
  const p=s.cart
  if(!p||p.retreat!=null)return
  const h=s.hero,a=s.action,d=distance(p,h)
  const aimed=a?.stroke&&a.target===p&&d<5.1
  if(p.damaged!==s.time&&d>2.716&&!(aimed&&a.start+a.hit-s.time<.589))return
  p.retreat=s.time
  for(const e of s.hazards)if(!e.fired)e.done=true
  s.hazards=s.hazards.filter(e=>e.fired)
}
