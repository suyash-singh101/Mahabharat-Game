// Hand sewn uppers and laminated full leather soles. The native toe joint
// is a useful last, with local x across the foot, y forward and z up. Author
// in those axes and in millimetres from the ground, then bind to all three
// foot joints using the falloff measured from the donor skin.
import * as T from 'three'
import {Forge,TAU} from '../champions-forge.mjs'

const {abs,cos,sin,pow,sqrt,min,max,PI,exp,hypot}=Math
const {lerp,smoothstep,clamp}=T.MathUtils
const V=(...v)=>new T.Vector3(...v)
const curve=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const mat=(x,m=0,g=0)=>({color:new T.Color(x),mask:[m,g,0,0]})
const oak=mat(0x683a25),shell=mat(0x522e22),edge=mat(0x361c18),flap=mat(0x58261b)
const hard=mat(0x30231c),brown=mat(0x765036),black=mat(0x1d1413)
const braid=mat(0xbd8053,45),lace=mat(0x854624),brass=mat(0xc19652,221,187),gold=mat(0xffc362,227,208)
const stitch=mat(0xc29356,14)
// Position along last, half width, centre, height of the upper, sole lift.
const profiles=[
 [-239,1,-15,28,2],[-236,22,-15,53,1],[-228,43,-14,87,0],[-211,58,-15,113,-1],
 [-186,66,-14,132,-2],[-158,67,-14,143,-2],[-122,66,-12,140,0],
 [-93,64,-10,129,5],[-65,65,-8,114,6],[-43,70,-7,99,2],[-25,74,-7,92,-1],
 [-3,75,-8,81,-2],[21,73,-9,76,0],[40,68,-10,74,4],[63,57,-12,70,9],
 [81,45,-13,64,16],[96,30,-14,59,24],[105,13,-14,54,34],[108,1,-14,51,40]
]
function last(d){
 let i=1
 while(i<profiles.length-1&&d>profiles[i][0])i++
 const a=profiles[i-1],b=profiles[i],c=profiles[max(0,i-2)],e=profiles[min(profiles.length-1,i+1)]
 const span=b[0]-a[0],u=clamp((d-a[0])/span,0,1)
 const p=k=>lerp(a[k],b[k],u*u*(3-2*u))+u*(1-u)*span*
  ((1-u)*(b[k]-c[k])/(b[0]-c[0])-u*(e[k]-a[k])/(e[0]-a[0]))
 return {width:p(1),center:p(2),height:p(3),floor:p(4)}
}

// Over the instep the hide bunches before the roll of the toes. Anisotropic
// wrinkles bend down the vamp, invisible at the welt.
function vamp(d,q,lift=0){
 const {width:w,center:c,height:h,floor:f}=last(d)
 const a=q*PI*.5,s=sin(a),t=max(.00001,cos(a)),k=t**.86
 const fold=d+8*cos(3.8*q)+q*12
 const arch=(1-smoothstep(abs(d+42),11,75))*(.83+.17*sin(q*4.3))
 const gather=arch*(2.43*sin(.32*fold)+.81*sin(.59*fold+.17)+1.41*sin(.187*fold+.31))
 const y=lerp(f+14.9,h+gather,k)
 const x=c+(w+.67*arch*cos(fold*.28))*s
 return [x+s*lift,d,y+t*lift]
}
function welt(d,sign,y,r=0){
 const {width:w,center:c,floor:f}=last(d)
 return [c+(w+r)*sign,d,y+f]
}
const start=-239,end=108
const section=t=>lerp(start,end,.5-.5*cos(PI*t))

function cut(g){
 const cols=147
 g.grid(52,cols,(i,j,u,t)=>{
   const q=2*u-1,d=section(t)
   const shade=.70+.29*(1-q*q)
   return [vamp(d,q),d>20?flap:shell,shade]
 })
 const strip=[
  [-1,0,black],[.6,2.96,hard],[3,4,hard],[5,3.7,hard],[5.7,2.43,edge],
  [6.7,3.8,brown],[8.5,4,hard],[9.4,2.6,edge],[10.4,3.7,oak],[12.5,4,oak],
  [14.7,3.2,brown],[15.4,.4,edge],[15.2,-6,black]
 ]
 for(const sign of [-1,1]){
  g.grid(cols,strip.length,(i,j,t)=>{
   const [h,r,m]=strip[j]
   const d=section(t)
   return [welt(d,sign,h,r),m,.75+.18*cos(25*t)+.18*(1-j/strip.length)]
  },false,sign<0)
  for(const [z,r,w,m] of [[17,0,1.86,edge],[19,.36,1.03,brown],[9.6,3.14,.71,black]]){
   g.tube(curve(cols,t=>[...welt(section(t),sign,z,r),w]),m,w,6)
  }
  // Saddle stitch visible just inside the rolled edge. One loose end
  // disappears on each return, so the thread casts small contact shadows.
  for(let i=0;i<52;i++){
   const d=-235+i*6.45
   g.tube(curve(6,t=>{
    const p=welt(d+4.81*t,sign,12.37+t*.87,3.15+1.49*sin(t*PI))
    return [...p,.72]
   }),stitch,.72,5)
  }
 }
 g.grid(17,cols,(i,j,u,t)=>{
  const p=welt(section(t),2*u-1,-.7)
  return [p,hard,.57+.32*sin(PI*u)]
 },false,true)
 for(const [f,flip] of [[start,true],[end,false]]){
   g.grid(17,10,(i,j,u,t)=>{
    const [x,d,h]=vamp(f,2*u-1)
    const lo=welt(f,2*u-1,-.7,2.5)
    return [[lerp(lo[0],x,t),d,lerp(lo[2],h,t)],hard]
   },false,flip)
 }
}

function tongue(g){
 // A pair of raised cheek pieces, the mouth of the instep and a line of
 // gilt thread forming leaves. The closing seam crosses the bend of the toe.
 const band=(q,u)=>-27-32*q*q+u*24+3*sin(6*q)*u
 g.grid(53,9,(i,j,t,u)=>{
  const q=(2*t-1)*.972
  return [vamp(band(q,u),q,2+2*sin(u*PI)),j===1||j===7?oak:flap]
 })
 for(const u of [0,1])g.tube(curve(58,t=>{
  const q=(2*t-1)*.972
  return [...vamp(band(q,u),q,2.43),1.6]
 }),edge,1.6,6)
 for(let k=-15;k<16;k++){
  const a=k*.06
  g.tube(curve(8,t=>{
   const q=a+t*.043
   return [...vamp(band(q,.713),q,3.33+1.45*sin(t*PI)),.71]
  }),braid,.71,5)
 }
 // Narrow flanking returns put a line of light on each side of the shoe.
 for(const sign of [-1,1]){
  const line=(u,a=0)=>{
   const q=sign*(.739+.10*sin(u*PI)-.49*u**4+a)
   const d=lerp(-34,93,u)
   return [d,q]
  }
  for(const [v,w,m] of [[0,1.27,edge],[.034,.84,braid],[-.052,.68,brown]]){
   g.tube(curve(55,u=>[...vamp(...line(u,v),.89),w]),m,w,6)
  }
  for(let i=0;i<10;i++){
   const t=i/10
   g.tube(curve(10,u=>[...vamp(...line(t+.094*u,-.11-.051*sin(PI*2*u)),.91),.71]),braid,.71,5)
  }
  for(let k=0;k<3;k++){
   const middle=16.+k*19.
   const at=(t,w)=>vamp(middle+22*t+1.64*w*sin(PI*t),sign*(.026+(1.-.18*k)*(.343*t+w*.126*sin(t*PI))),.17+1.64*(1.-abs(w)))
   g.grid(7,14,(i,j,u,t)=>[at(t,2*u-1),i===1||i===5?braid:oak],false,sign<0)
   g.tube(curve(12,t=>[...at(t,.12),.69]),braid,.69,5)
  }
 }
 g.tube(curve(43,t=>[...vamp(4+t*97,0,.87),1.13]),brown,1.13,7)
}


function ankle(g){
 // The hindquarter is joined below the bones of the ankle. Receiver and
 // rolled tongue decrease in radius under the trouser bands at the top.
 const outline=[
  [45,53,61,black],[52,62,71,edge],[63,68,79,black],[66,70,83,shell],[70,70,82,oak],
  [82,71,81,flap],[91,70,82,flap],[98,66,79,edge],[109,67,81,flap],
  [124,66,84,shell],[136,68,82,shell],[145,63,80,edge],[158,56,73,black],[170,46,68,edge]
 ]
 const at=(a,t,raise=0)=>{
   let i=min(outline.length-2,Math.floor(t)),f=t-i
   const l=k=>lerp(outline[i][k],outline[i+1][k],f)
   const h=l(0),w=l(1),d=l(2)
   const r=raise+.78*cos(7*a)+1.27*sin(4*a+h*.066)
   return [-13+(w+r)*sin(a),-155+(d+r)*cos(a),h+3*sin(2*a-.52)+5*cos(a*3.+.95)]
 }
 g.grid(70,outline.length,(i,j,t)=>[at(TAU*t,j),outline[j][3]],true,true)
 for(const [j,w,col] of [[3,2.5,edge],[4,1.4,braid],[7,1.6,edge],[11,2.44,black]]){
  g.tube(curve(84,t=>[...at(TAU*t,j,1.37),w]),col,w,7)
 }
 for(const sign of [-1,1]){
   const route=(a,t)=>{
    const q=8.18+sign*1.28*cos(a+.77)+2.24*(t-.5)
    return at(a,q,(sign>0?9.86:5.83)+.87*sin(PI*t))
   }
   g.grid(72,10,(i,j,u,t)=>[route(TAU*u,t),j===0||j===9?edge:sign<0?lace:oak],true,true)
   for(const t of [0,1])g.tube(curve(76,u=>[...route(TAU*u,t),1.23]),brown,1.23,6)
 }
 for(const dir of [-1,1]){
   const A=dir*2.27
   const axis=(a,y,x=13)=>at(A+a,8.47+y,x)
   g.grid(13,13,(i,j,u,t)=>[axis((u-.5)*.39,(t-.5)*2.4,12),flap],false,true)
   g.tube(curve(54,t=>{
     const a=sin(TAU*t),b=cos(TAU*t)
     return [...axis(.21*a/(.62+.38*abs(a)),1.32*b/(.69+.31*abs(b)),14),2.51]
   }),brass,2.51,7)
   g.bead(axis(0,0,14),7.1,7.1,7.1,edge,12)
   g.bead(axis(0,0,18.3),5,5,5,brass,12)
   g.bead(axis(0,0,21.8),2.8,2.8,2.8,gold,8)
 }
}

function fieldToe(g,rank){
 // Laminate a scuffed bull-hide counter over the toe. Small headed nails
 // fasten it to the vamp. Cross straps retain the shoe in deep mud.
 const seam=q=>18.-37*abs(q)**1.7+1.74*cos(q*7)
 const facing=rank===1?black:rank===2?flap:edge
 const rim=rank===2?brass:braid
 g.grid(47,40,(i,j,u,t)=>{
  const q=(2*u-1)*.967
  const d=lerp(seam(q),107.97,t)
  const rib=.83*(1+cos(q*PI*8))*sin(t*PI)
  return [vamp(d,q,1.87+rib),j<2?brown:facing,.83+.12*cos(q*PI)]
 })
 for(const w of [0,5,13])g.tube(curve(55,t=>{
   const q=(2*t-1)*.97
   return [...vamp(seam(q)+w,q,2.58),w?1.1:1.91]
 }),w===5?rim:oak,1.1,6)
 for(let i=-7;i<=7;i++){
   const q=i/8
   g.bead(vamp(seam(q)+9,q,2.47),2.6,2.6,2.6,rank===2?gold:brass,7)
 }
 for(const s of [-1,1]){
  const point=(q,t)=>vamp(-47+28*s*q-22*q*q+16*t,q,(s>0?7:4)+.9*sin(t*PI))
  g.grid(49,8,(i,j,u,t)=>[point(.987*(u*2-1),t),j===0||j===7?black:oak])
  g.tube(curve(40,t=>[...point(.978*(t*2-1),.25),.98]),lace,.98,5)
  for(const u of [.13,.44,.78])g.bead(point(s*u,.51),3.29,3.29,3.29,brass,8)
 }
}

export function shoes(model,guard=-1){
 const troop=guard>=0
 const boots=model.getObjectByName(troop?'Einherjar Vanguard_Legs_and_boots':'heroa00_0_part267')
 if(!boots?.isSkinnedMesh)return
 let rig=boots.skeleton
 if(troop){
   // SkeletonUtils shares geometry across soldiers. Cut the wrapped
   // boots once and bind each new last to its own six leg joints.
   const ids=rig.bones.flatMap((o,i)=>/^JO(Right|Left)(Ankle|Toe|LowerLeg)1$/.test(o.name)?[i]:[])
   rig=new T.Skeleton(ids.map(i=>rig.bones[i]),ids.map(i=>rig.boneInverses[i].clone()))
 }
 const skin=new Forge({skeleton:rig})
 // Capture just the joint map. The material callbacks live for the
 // whole fight and otherwise keep all the shoe construction arrays.
 const joints=skin.joints
 const g=boots.geometry,{position:p}=g.attributes
 // Keep every surface of the wrapped calf down to the inside of the shoe.
 const trim=troop?.143:.126
 const uncut=!g.userData.fittedSoles
 const idx=g.index,tri=[]
 for(let j=0;j<idx.count;j+=3){
  const a=idx.getX(j),b=idx.getX(j+1),c=idx.getX(j+2)
  if(max(p.getY(a),p.getY(b),p.getY(c))>trim)tri.push(a,b,c)
 }
 if(uncut){g.setIndex(tri);g.userData.fittedSoles=true}
 for(const [side,sign] of [['Left',-1],['Right',1]]){
   const joint=suffix=>joints.get('JO'+side+suffix+'1')
  const toe=joint('Toe'),foot=joint('Ankle'),leg=joint('LowerLeg')
  const inv=rig.boneInverses[toe],bind=inv.clone().invert()
  const h0=bind.elements[13]*1000
  const q=V()
  if(uncut)for(let i=0;i<p.count;i++){
   q.fromBufferAttribute(p,i)
   if(q.x*sign<0||q.y>.185)continue
   const fit=.57*(1-smoothstep(q.y,.123,.185))
   q.applyMatrix4(inv)
   q.x=lerp(q.x,sign*(troop?.004:-.013),fit)
   q.y=lerp(q.y,-.155,fit)
   q.applyMatrix4(bind)
   p.setXYZ(i,q.x,q.y,q.z)
  }
  const begin=skin.points.length/3,index=skin.indices.length
  cut(skin)
  if(troop)fieldToe(skin,guard)
  else tongue(skin)
  ankle(skin)
  for(let j=begin;j<skin.points.length/3;j++){
   const b=j*3,k=j*4
   const x=skin.points[b],y=skin.points[b+1],h=skin.points[b+2]*1000
   const sole=1-smoothstep(h,25,86)
   const d=y*1000
   const toes=clamp((d+107)/207,0,1)
   const flex=lerp(smoothstep(d,-85,88),toes,.54)*lerp(1,.66,smoothstep(h,42,90))
   const shin=smoothstep(h,49,190)*(1.-smoothstep(d,-91,-33))
   const tip=(1-shin)*clamp(flex+.074*sole*(1-smoothstep(d,-110,-48)),0,1)
   // The outsole carries the wet grit of the track, including when a
   // fallen defender's heel faces directly into the evening sun.
   const tread=1-smoothstep(h-last(d).floor,1.5,11.)
   skin.masks[k+2]=Math.round(tread*255)
   skin.ids[k]=foot;skin.ids[k+1]=toe;skin.ids[k+2]=leg
   skin.weights[k]=1-tip-shin;skin.weights[k+1]=tip;skin.weights[k+2]=shin
   if(troop){
    q.set(sign*(x*1.133+.016),y*1.058+.009,(h*1.061-h0-5)/1000).applyMatrix4(bind)
   }else q.set(x*sign,y,(h-h0)/1000).applyMatrix4(bind)
   skin.points[b]=q.x;skin.points[b+1]=q.y;skin.points[b+2]=q.z
  }
  if(sign<0)for(let j=index;j<skin.indices.length;j+=3){
   const a=skin.indices
   ;[a[j],a[j+1]]=[a[j+1],a[j]]
  }
 }
 const material=new T.MeshStandardMaterial({name:'MAT_Leather_stitched uppers',side:T.DoubleSide,
   roughness:.48,metalness:.16,vertexColors:true})
 material.customProgramCacheKey=()=> 'stitched leather v2'
 material.onBeforeCompile=s=>{
   const v='varying float clasp,sole;\n'
   s.vertexShader=v+'attribute vec4 finishPaint;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n clasp=finishPaint.x;sole=finishPaint.z;')
   s.fragmentShader=v+s.fragmentShader.replace('#include <lights_physical_fragment>',
    `metalnessFactor=clasp;
     #include <lights_physical_fragment>
     material.roughness=mix(material.roughness,.93,sole);
     material.specularColor*=1.-.75*sole;
     material.specularColorBlended*=1.-.75*sole;`)
 }
 skin.attach(boots.parent,{skeleton:rig,bindMatrix:boots.bindMatrix,material},troop?'Kuru • field shoes':'Kosala • leather uppers').set(false,false)
}
