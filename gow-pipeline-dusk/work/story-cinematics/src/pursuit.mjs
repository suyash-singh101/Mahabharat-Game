// Bhima closing the distance. The axle, traces and the horses use separate
// spaces. A horse's suspended stride never moves the camera or the cart.
import {panel,cel,piece,joint,glow,ease,mix,cos,sin,curve,PI} from '../engine/cinema/tools.js'
const cycle=x=>x-Math.floor(x)
const legs=[
 [1267,1272,'M1203 481 Q1260 470 1320 541 L1313 606 L1299 658 Q1310 684 1297 713 L1290 793 Q1309 830 1298 853 L1314 932 L1224 932 L1238 868 L1248 844 Q1237 824 1252 795 L1251 733 Q1234 693 1248 660 L1206 570Z'],
 [1400,1397,'M1351 525 Q1421 460 1467 480 L1467 562 L1425 666 Q1440 705 1420 733 L1419 797 Q1435 827 1424 848 L1449 929 L1354 936 L1367 854 Q1361 839 1376 795 L1376 730 Q1350 701 1371 657 L1352 593Z']
]
function leg(root,img,side,behind){
 const [x,knee,d]=legs[side]
 const {points}=cel(root,behind?5:6,[x-82,460,164,480],c=>{
  c.clip(new Path2D(d));c.drawImage(img,0,0)
  if(behind){c.globalCompositeOperation='source-atop';c.fillStyle='#45201c82';c.fillRect(x-82,460,164,480)}
 },{segments:[6,32],density:.82})
 const bind=points.array.slice(),sign=side?1:-1
 return (p,heave)=>{
  // Four successive footfalls, followed by suspension. In profile the
  // cannon bone folds back, here its projected length shortens under the knee.
  const phase=cycle(p-(behind?.46:0)-side*.152)
  const reach=curve(phase,0,.25,.21,-.32,.42,-.48,.7,.72,.87,.53,1,.25)
  const flex=curve(phase,0,0,.16,.1,.36,1.21,.6,1.29,.78,.41,.9,.13,1,0)
  const plant=1-ease(phase,.17,.31)+ease(phase,.9,1)
  const dy=(behind?-30:0)-heave
  for(let i=0;i<points.count;i++){
   const j=i*3,a=bind[j],b=bind[j+1]
   const thigh=Math.min(161,Math.max(0,b-524)),shin=Math.max(0,b-685)
   const lower=ease(b,627,867)
   const advance=thigh*sin(reach)+shin*sin(.48*reach-flex)
   const lift=thigh*(1-cos(reach))+Math.min(191,shin)*(1-cos(.48*reach-flex))
   const ratio=behind?.89:1
   points.setXYZ(i,x+(a-x)*ratio+sign*((behind?23:0)+lower*(13*sin(2*PI*phase)+.109*advance))+
    (knee-x)*(1-ratio),b-lift*(1-plant)+dy*lower*plant+(behind?-27*lower*(1-plant):0),advance)
  }
  points.needsUpdate=true
  return phase
 }
}
function horse(parent,img,sign){
 const mount=joint(parent,1335,924)
 const body=joint(mount.content,1335,924)
 const action=[true,false].flatMap(back=>[0,1].map(i=>leg(body.content,img,i,back)))
 const {points}=piece(body.content,7,[1149,0,375,620],img,
  'M1149 0 H1524 V514 L1461 572 Q1438 548 1407 547 Q1378 545 1353 607 H1314 Q1286 545 1256 547 Q1227 547 1208 565 L1149 528Z',
  {segments:[23,40]})
 const neutral=points.array.slice()
 const shade=glow(mount.content,3.5,1335,922,260,'#2c1824b5')
 shade.mesh.scale.y=.16
 const trail=[0,1].map(()=>glow(mount.content,7.4,0,0,175,'#ffcd888e'))
 return (t,s,x,y)=>{
  const p=t*(sign===1?1.79:1.84)+(sign===1?.37:0)
  const phi=PI*2*p,heave=10*cos(phi-.42)
  mount.pivot.position.set(x+sign*270*s,y+43*s,0)
  mount.pivot.scale.setScalar(s*(sign===1?.82:.80))
  body.pivot.position.y=924+heave
  for(let i=0;i<points.count;i++){
   const j=3*i,a=neutral[j],b=neutral[j+1]
   const neck=1-ease(b,252,493)
   points.setXYZ(i,a+neck*(6*sin(phi*.5)+ease(1276-a,20,115)*12*sin(7*t+.02*b+sign)),
    b+neck*12*cos(phi-.98),neck*23*sin(phi))
  }
  points.needsUpdate=true
  action.forEach((leg,k)=>{
   const phase=leg(p,heave)
   if(k<2)return
   const cloud=trail[k-2]
   cloud.mesh.position.set(legs[k-2][0]+sign*98*phase,934-phase*102,0)
   cloud.mesh.scale.set(.8+phase*1.38,.56+phase*.7,1)
   cloud.material.opacity=ease(phase,0,.16)*(1-ease(phase,.2,.96))*.9
  })
 }
}
export function pursuit(world,img,action){
 const root=panel(world,80),cart=joint(root,577,928)
 piece(cart.content,4,[132,0,886,940],img)
 const shadow=glow(cart.content,3.4,577,936,599,'#371e1f98')
 shadow.mesh.scale.y=.15
 const horses=[-1,1].map(dir=>horse(root,img,dir))
 const dust=[-1,1].map(dir=>glow(cart.content,4.4,577+dir*421,821,439,'#f9ba73ac'))
 // Keep a shallow veil of airborne sand in front of both wheel rims.
 const veil=[-1,0,1].map(dir=>glow(cart.content,7.65,577+dir*347,922,436,'#ffca85af'))
 const haze=glow(cart.content,7.6,577,581,850,'#ffca8896')
 const [start,end]=({answer:[.155,.231],shut:[.186,.222]})[action]||[.103,.158]
 return (t,u)=>{
  const scale=1/mix(1/start,1/end,u)
  const x=416+48*(scale-.1),ground=222+485*scale
  cart.pivot.position.set(x,ground,0);cart.pivot.scale.setScalar(scale)
  for(const move of horses)move(t,scale,x,ground)
  haze.material.opacity=.71-1.92*scale
  veil.forEach(({mesh,material},i)=>{
   mesh.scale.set(1.32+.17*cos(3*t+i),.39+.043*cos(6*t+i),1)
   material.opacity=.78+.11*sin(t*4+i*2)
  })
  dust.forEach(({mesh,material},i)=>{
   mesh.scale.set(1.12+.14*cos(t*3+i),.49+.05*sin(t*4+i),1)
   material.opacity=.82-.21*u
  })
 }
}
