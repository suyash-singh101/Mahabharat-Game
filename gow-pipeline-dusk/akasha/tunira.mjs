// A full-length shoulder quiver and a pair of bronze saddles on the rear
// plate. The spine carries the case. The lower leather brace can hinge
// over the sliding course below the shoulder blades.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {girth} from './physique.mjs'
const {sin,cos,PI}=Math
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const dye=hex=>({color:new T.Color(hex),mask:[0,0,0,0]})
const dyeHide=dye(0x54221a),deep=dye(0x2b1a17),sinew=dye(0xc89e5e)
function mount(g,parent,label,surface,metalness,roughness){
 const material=new T.MeshStandardMaterial({name:'MAT_'+surface+'_Tunira',vertexColors:true,
   metalness,roughness,side:T.DoubleSide})
 g.attach(parent,{material},'Quiver • '+label,false).set(false,false)
}

export function tunira(model){
 const pouch=model.getObjectByName('Abhimanyu_Quiver')
 if(!pouch||pouch.parent.name!=='JOBack3')return
 const slope=new T.Vector3(.422,.904,-.087).normalize()
 const across=slope.clone().cross(new T.Vector3(0,0,1)).normalize()
 const outer=across.clone().cross(slope)
 const transform=new T.Matrix4().makeBasis(across,slope,outer)
 // Move the saddles with the back plate. Keep a full-size case and arrows.
 transform.setPosition(-.065*girth,1.243,.281-.176*(1-girth))
 transform.scale(new T.Vector3(1.048,1.181,1.048))
 const skin=model.getObjectByName('Indigo_quilt').skeleton
 const joint=skin.bones.indexOf(pouch.parent)
 transform.premultiply(skin.boneInverses[joint])
 transform.decompose(pouch.position,pouch.quaternion,pouch.scale)
 pouch.updateMatrix()
 const saddle=new Forge(),hide=new Forge()
 const cyl=(a,h,r)=>[sin(a)*r,h,cos(a)*r]
 for(const [y,r,l] of [[60,48,78],[249,53.6,83]]){
  // The wings are carried over the back plate by a boss either side.
  saddle.grid(36,6,(i,j,u,t)=>{
   const x=(u-.5)*l*2.18
   const h=y+(t-.5)*(42+9*cos(PI*(u*2-1)))
   const z=-r+12.-.0024*x*x
   return [[x,h,z],j===0||j===5?m.gold:m.bronze,.69+.325*sin(t*PI)]
  },false,true)
  for(const s of [-1,1]){
   const x=s*l
   saddle.tube([[x,y,-111,14],[x,y,-69,23],[x,y,-56,19,19,m.bronze],
    [x,y,-51,15,15,m.gold],[x,y,-48,12.8,12.8,m.ash],[x,y,-44,9.3,9.3,m.bronze],
    [x,y,-41,6.33,6.33,m.gold],[x,y,-39,2]],m.iron,13,16)
   // Shoulder straps turn over the side of the holder at each mount.
   hide.tube([[s*(l+4),y,-61,5,16],[s*(l-11),y,-52,7,16.1],
    [s*r,y,-35,8,16.1],[s*(r+3.6),y,-12,4.8,14]],dyeHide,5,10)
  }
  hide.loft([[y-19,r+1,r+1,deep],[y-17,r+5,r+5,dyeHide],[y-14,r+6,r+6,dyeHide],
   [y-6,r+5,r+5,dyeHide],[y+10,r+5.6,r+5.6,dyeHide],[y+16,r+6.7,r+6.7,deep],
   [y+17,r+5.7,r+5.7,dyeHide],[y+18,r+1.7,r+1.7,deep]],56)
  for(const s of [-1,1]){
   saddle.tube(path(80,u=>[...cyl(u*TAU,y+s*16,r+5.86),1.97]),m.bronze,2,7)
   for(let k=0;k<36;k++){
    const a=k*TAU/36
    hide.tube(path(4,t=>[...cyl(a+t*.105,y+s*(10.3+t*1.5),r+5.55+.71*sin(t*PI)),1]),sinew,1,4)
   }
  }
  for(let k=-3;k<=3;k++){
   const a=k*.49
   saddle.bead(cyl(a,y,r+5.8),3.56,3.56,3.56,m.gold,9)
  }
  // A stamped infinity-knot on the clasp.
  saddle.bead([0,y,r+4],16,15,3.6,m.bronze,16)
  saddle.bead([0,y,r+6],13.5,12.5,3.4,m.ash,16)
  saddle.tube(path(48,u=>[10.6*sin(u*TAU),y+6*sin(2*u*TAU),r+10+cos(u*TAU)*.9,1.42]),m.gold,1.42,6)
 }
 for(let k=-3;k<=3;k++){
  const a=k*.495
  for(const s of [-1,1]){
   saddle.tube(path(41,t=>{
    const x=s*.157*sin(PI*t)**.82*(.81+sin(t*PI*3)*.38)
    return [...cyl(a+x,92+136*t,49.85+t*3.93),.54+.74*sin(t*PI)]
   }),m.bronze,1,5)
  }
  saddle.bead(cyl(a,165,52.14),2.86,5.83,2.86,m.gold,7)
  saddle.bead(cyl(a,219,53.09),2,2.72,2,m.light,6)
 }
 mount(hide,pouch,'stitched leather','Leather',.064,.67)
 mount(saddle,pouch,'suspension and chasing','Metal',.774,.387)
}
