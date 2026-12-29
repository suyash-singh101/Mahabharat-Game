// Back of Abhimanyu's dhal. The convex boss is 56 mm proud of the hand
// mounts at the centre. Join the two brackets to a padded, quilted liner.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,abs,exp,pow,PI,sqrt}=Math
const points=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const dye=(hex)=>({color:new T.Color(hex),mask:[0,0,0,0]})
const hide=dye(0x663420),dark=dye(0x321c14),leather=dye(0x3d2723)
const indigo=dye(0x332e3d),gilt=dye(0xac7638)
const ring=(r,a,z)=>[r*cos(a),r*sin(a),z]
const depth=r=>56-.000987*r*r
const bolsters=[[50.2,-23.2],[-73.1,83.2]]
function ripple(x,y){
 const bias=sin((x-y)*.106)*sin((x+y)*.106)
 return 4.24*pow(abs(bias),.63)
}
function addLayer(shield,g,kind,key,metalness,roughness){
 const material=new T.MeshStandardMaterial({name:'MAT_'+kind+'_'+key,
  metalness,roughness,vertexColors:true,side:T.DoubleSide})
 g.attach(shield,{material},'GoWShield • '+key,false).set(false,false)
}
function welting(g,r,z,w,mat,frequency=68){
 g.tube(points(128,t=>[...ring(r,t*TAU,z),w]),mat,w,8)
 for(let j=0;j<frequency;j++){
  const a=j*TAU/frequency
  g.tube(points(4,t=>[...ring(r+(t-.5)*w*1.8,a+t*.49*TAU/frequency,z-w*(.53+.58*sin(t*PI))),.92]),
    m.cord,.92,5)
 }
}

export function lineDhal(model){
 const shield=model.getObjectByName('Abhimanyu_LotusShield')
 if(!shield||shield.userData.lined)return
 shield.userData.lined=true
 const native=shield.children.length>4
 const liner=new Forge(),pins=new Forge()
 // The cushion is deeper around two recessed posts. Quilted sections
 // retain their volume beneath the hand instead of intersecting the grip.
 function pad(x,y){
  const r=sqrt(x*x+y*y)
  let z=depth(r)-15.-ripple(x,y)
  if(native)for(const [a,b] of bolsters){
   const d=(x-a)**2+(y-b)**2
   z+=(5.-z)*exp(-d/1083.)
  }
  return z
 }
 liner.grid(152,47,(i,j,u,v)=>{
  const r=.09+v*147,x=r*cos(u*TAU),y=r*sin(u*TAU)
  const z=pad(x,y)
  const tone=.62+.115*ripple(x,y)+.075*sin(11*u*TAU)
  return [[x,y,z],j===46?dark:hide,tone]
 },true)
 liner.grid(144,5,(i,j,u,v)=>{
  const a=u*TAU,r=147+4*v
  return [ring(r,a,T.MathUtils.lerp(pad(147*cos(a),147*sin(a)),39,v)),j===0?hide:dark,.64+.31*v]
 },true)
 // Four alternating sections of indigo hide behind a braided edge.
 liner.grid(144,20,(i,j,u,v)=>{
  const a=u*TAU,r=151+v*62
  const cut=cos(a*16)
  return [ring(r,a,depth(r)-2.6-.98*sin(PI*v)*cut),j<2||j>=17?leather:indigo,.79+.16*cut]
 },true)
 welting(liner,145,14,4.3,leather)
 welting(liner,209,7,4.24,dark,96)
 welting(liner,262,-12,3.6,dark,126)
 for(let j=0;j<16;j++){
  const a=j*TAU/16
  for(const sign of [-1,1])liner.tube(points(8,t=>{
   const r=151+t*54
   return [...ring(r,a+sign*.15*sin(t*PI),depth(r)-3.42),1.49-.38*t]
  }),gilt,1.35,5)
  const q=ring(181,a,depth(181)-5.5)
  pins.bead(q,6,6,3.4,m.bronze,9)
  pins.bead([q[0],q[1],q[2]-2.8],3.57,3.57,2.6,m.gold,8)
 }
 for(const [r,w,z] of [[152,2.27,26],[218,1.9,5],[228,1.55,2],[253,2.1,-10]])
  pins.tube(points(100,t=>[...ring(r,t*TAU,z),w]),m.bronze,w,6)
 for(let i=0;i<48;i++){
  const a=i*TAU/48
  pins.bead(ring(241,a,-2.43),3.86,3.86,3.16,m.gold,7)
 }
 if(native)for(const [x,y] of bolsters){
  pins.tube([[x,y,-8,25],[x,y,-4,31,31,m.gold],[x,y,3,31,31,m.bronze],
    [x,y,14,19],[x,y,depth(sqrt(x*x+y*y))+1.5,16]],m.bronze,12,26)
  for(let j=0;j<8;j++){
   const a=j*TAU/8
   pins.bead([x+26*cos(a),y+26*sin(a),-6.5],2.8,2.8,2.5,m.light,7)
  }
 }
 addLayer(shield,liner,'Leather','quilted hide',.012,.653)
 addLayer(shield,pins,'Metal','riveted brass',.946,.34)
}
