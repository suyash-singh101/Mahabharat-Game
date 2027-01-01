// Broken stalks, seed husks and a few fallen petals conform to the static
// scan. Only the wheel/hoof response is evaluated when the scene moves.
import * as T from 'three'
import {sliceBudget,yieldTask} from './loading.mjs'
const {sin,cos,PI,abs}=Math
const tau=2*PI
export async function chaff(field,noise,corners,random){
 const budget=sliceBudget()
 const p=[],c=[],cells=[],idx=[]
 const R=(a,b)=>a+(b-a)*random()
 function shred(x,z,a,kind,tint,s=1){
  const leaf=kind===1,husk=kind===2,petal=kind===3
  const width=s*(petal?R(.0049,.011):husk?R(.0016,.0036):leaf?R(.001,.0054):R(.00072,.00183))
  const length=s*(petal?R(.017,.031):husk?R(.004,.012):R(.027,.169))
  const bow=R(-.13,.13),twist=R(-1,1),rim=R(.25,.71)
  const count=petal?11:husk?4:Math.ceil(length*68)+1,steps=petal?6:husk?3:leaf?2:4
  const X=sin(a),Z=cos(a)
  const rise=R(.211,1.85)*width,crease=random()
  const cx=field.height(x,z),dx=field.height(x+X*length,z+Z*length)
  for(let j=0;j<=count;j++){
   const t=j/count
   const f=R(.71,1.09)
   const r=(petal||husk)?(.03+.97*sin(PI*t)**.65)*(petal?.53+.91*t:1):leaf?1.-t*t*.78:1.
   const offset=bow*length*t*(1.-t)
   for(let k=0;k<=steps;k++){
    const u=k/steps*2-1
    const d=(petal?.061*sin(9*u+t*3.487):.14*sin(PI*t+u))*width
    const w=(leaf||petal?u:sin(u*1.57))*width*r
    const longitudinal=t*length+d+((!j||j===count)?width*(u*twist+R(-.39,.39)):0)
    const along=offset+w
    const px=x+X*longitudinal+Z*along,pz=z+Z*longitudinal-X*along
    const ground=field.height(px,pz)
    const lift=width*(petal?(.061+.37*u*u+.199*t*t+.081*sin(u*6)*t):leaf?.178*abs(u)+.16:cos(u*1.57)*.904+.04)
    const h=ground+(cx*(1.-t)+dx*t-ground)*(petal||husk?.075:.214)
    const y=h+lift+.00017+sin(t*PI)*rise+width*(t-.5)*u*twist*.49
    const v=p.length/3
    p.push(px,y,pz)
    const wet=T.MathUtils.clamp(.64+(ground+.0021)*27,.13,1)
    const brightness=wet*f*(.93+.126*abs(u))*(.67+.35*t)*(.73+.38*crease)
    c.push(tint[0]*brightness,tint[1]*brightness,tint[2]*brightness)
    cells.push(...corners(px,pz))
    if(j&&k)idx.push(v-steps-2,v-1,v-steps-1,v-steps-1,v-1,v)
   }
   if(!(j%2))field.plant(x+X*length*t,z+Z*length*t,width*2.42,petal?.27:.093)
  }
 }
 const palettes=[[.202,.116,.037],[.169,.079,.023],[.099,.073,.038],[.051,.036,.013],[.293,.201,.081],[.191,.166,.099],[.116,.069,.031]]
 for(let j=0;j<487;j++){
  if((j&15)===0&&budget())await yieldTask()
  const x=R(-6.24,6.21),z=R(-9.37,4.21)
  const flow=noise(x,z)
  const a=R(-1.62,-.068)+flow[2]*1.64
  const n=Math.floor(R(1,10)+flow[1]*4)
  const hue=palettes[Math.floor(random()*palettes.length)]
  for(let k=0;k<n;k++){
   const r=.26*random()**2,rot=random()*tau
   const b=k<=3?a+R(-.42,.42):a+rot
   const piece=random()
   shred(x+sin(rot)*r,z+cos(rot)*r,b,piece<.49?0:piece<.68?1:2,hue)
  }
 }
 // Petals gather in the shallows between ridges. Individual scraps have
 // been carried farther downwind, past the nearer ranks.
 for(let i=0;i<18;i++){
   let x=R(-4.8,4.8),z=R(-7.9,3.1)
   if(i===0){x=.14;z=.389}
   if(i===1){x=-1.79;z=.217}
   const n=1+Math.floor(R(0,6))
   for(let j=0;j<n;j++){
    const k=R(.415,1.19)
    shred(x-R(-.16,.74)*random(),z+R(-.17,.17),R(0,tau),3,[.8*k,.331*k*k,.031*k],R(.69,1.32))
   }
 }
 const g=new T.BufferGeometry()
 g.setIndex(idx)
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setAttribute('aGroundCell',new T.Float32BufferAttribute(cells,4))
 g.computeVertexNormals()
 return g
}

