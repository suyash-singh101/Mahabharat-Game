// Sixteen mortises, at the angles used by the combat and gear contacts.
// Dimensions are millimetres in the GLB wheel frame. The same dressed
// object survives the loss of the axle and the fight on foot.
import * as T from 'three'
import {Carving,finish as m,part,joinery} from './woodwork.mjs'
import {TAU} from '../champions-forge.mjs'
const {PI,sin,cos,abs,exp,max,min,pow}=Math
const centre=[0,0,0],axle=[1,0,0]
const polar=(x,r,a)=>[x,r*cos(a),r*sin(a)]
const spoke=a=>[0,cos(a),sin(a)]
function turned(g,profile,n=96){
 g.turn(centre,axle,profile,n)
}
function molding(g,x,r,thick,colour,n=100,w=1){
 turned(g,part(8,t=>[x+thick*cos(TAU*t)*w,r+thick*sin(TAU*t),colour,.91-.114*sin(TAU*t)]).reverse(),n)
}
// The stock in a felloe runs along the chord. Turn the end at each joint
// only after cutting the curved piece, so the cut exposes end grain.
function section(g,a,k){
 const w=TAU/16
 const c=k%3===0?m.teak:k%3===1?m.heart:m.padauk
 const edge=[[-42,714],[-39,718],[-33,721],[32,721],[42,716],[46,708],[47,691],
    [45,678],[47,656],[44,642],[39,631],[33,627],[-34,627],[-41,630],
    [-45,643],[-46,666],[-45,689],[-46,707],[-42,714]]
 g.log=(x,y,z)=>[x+89+k*13,y*cos(a)+z*sin(a)-630,z*cos(a)-y*sin(a)+193*k]
 g.grid(27,edge.length,(i,j,u,t)=>{
   const [x,r]=edge[j],q=(2*u-1)*(w-.00122)+.00137*sin(10*t+k)
   const end=i===0||i===26
   const notch=x>40?1.29*sin(k*13.1+23*u+4*t)+.78*cos(a+13*t):0
   return [polar(x*(end?.95:1)+notch,r,a+q),c,end?.55:.878+.162*sin(PI*u)]
 },false,false)
 for(const s of [-1,1])g.grid(edge.length,2,(i,j,u,v)=>{
   const [x,r]=edge[i]
   return [polar(x*.95*(1-v),r*(1-v)+674*v,a+s*(w-.00122)+.00137*sin(10*u+k)),c,.47]
 },false,s>0)
 g.log=null
}
function rim(g){
 for(let k=0;k<8;k++)section(g,(k*2+.5)*TAU/16,k)
 // A continuous tyre shrink-fitted to the outer wooden sections. The
 // running surface is polished and slightly crowned, the rolled lip dull.
 turned(g,[[-51,710,m.dark],[-51,721,m.rim],[-50,738,m.rim],[-47,742,m.steel],
    [-42,745,m.rim],[-32,747,m.steel],[0,748,m.steel],[34,747,m.steel],
    [42,745,m.rim],[47,742,m.steel],[50,738,m.rim],[51,732,m.rim],
    [51,721,m.rim],[49,715,m.rim],[46,713,m.dark],[-51,710,m.dark]],211)
 turned(g,[[-47,638,m.dark],[-43,643,m.bronze],[41,643,m.bronze],[48,638,m.bronze],
    [48,629,m.brass],[46,625,m.gold],[46,621,m.brass],[43,618,m.bronze],
    [-42,618,m.bronze],[-46,620,m.brass],[-47,627,m.brass],[-47,638,m.dark]],176)
 for(const s of [-1,1]){
   molding(g,46*s,711,3.6,m.brass,162,1.38)
   molding(g,46*s,640,2.9,m.gold,162,1.46)
   molding(g,46*s,632,2.1,m.dark,162,1.66)
 }
 for(let i=0;i<16;i++){
   const a=i*TAU/16
   for(const s of [-1,1]){
     // Retain the flat hand grip between nails.
     g.stud(polar(43*s,677,a),[s,0,0],23.2,m.brass,13)
     g.stud(polar(54*s,677,a),[s,0,0],8.25,m.steel,9)
   }
   const q=a+PI/16,w=(i%2?.019:.032)
   // Narrow straps straddle each joint between two sections.
   g.grid(11,12,(i,j,u,t)=>{
     const b=q+w*(2*u-1)*(1.-.337*sin(PI*t))
     const x=49+1.4*sin(PI*t)+.52*cos(9*u)
     return [polar(x,639+75*t,b),i===1||i===9?m.gold:j===5?m.brass:m.bronze]
   },false,true)
   for(const r of [658,693])g.stud(polar(49,r,q),axle,5.27,m.steel)
   // Two hand-raised leaves cut from the same folded sheet.
   for(const side of [-1,1]){
     const colour=i%2?m.brass:m.gold
     g.grid(9,15,(i,j,u,t)=>{
       const mid=4*u*(1-u),v=2*u-1
       const span=sin(PI*t)**.826
       const w=.0396*v*(.024+span)
       const q=a+side*(.038+.114*t)
       const r=677+668*w-11*sin(t*TAU)
       return [polar(47.9+5*mid*span+2*exp(-v*v*128),r,q),
         i===4?m.light:colour,.802+.192*mid]
     },false,side<0)
   }
 }
}
function spindle(g,i){
 const a=i*TAU/16,axis=spoke(a)
 const wood=i%2?m.heart:m.teak
 const ferrule=i%2?m.brass:m.bronze
 // Counterbored sockets, and a thinner uninterrupted section where the
 // palm closes. The long fibres follow the axis of each spoke.
 g.turn(centre,axis,[[100,34,wood],[138,36,wood],[201,29,wood],[231,26,wood],
   [256,24.6,wood,.891,24,.052,4],[304,23.1,wood,1,22.7,.048,4],
   [422,21.8,wood,.98,22.7,.043,4],[556,23.3,wood,.92,24,.052,4],
   [597,27,wood],[633,27,wood]],14,.317,i)
 g.turn(centre,axis,[[130,37,m.brown],[149,39,ferrule],[154,41,m.brass],
   [161,41,m.gold],[165,38,m.bronze],[171,36,m.gold],[174,35,m.dark],[176,35,m.brass],
   [182,37,ferrule],[215,33,ferrule],[219,34,m.gold],[228,34,m.brass],
   [231,29,m.dark],[237,29,m.brass],[240,24,m.bronze]],17)
 g.turn(centre,axis,[[551,22,m.brown],[553,27,m.brass],[557,27,m.gold],[561,26,m.dark],
   [565,28,ferrule],[600,32,ferrule],[603,34,m.brass],[609,34,m.gold],[615,32,m.brown],[629,34,m.bronze]],16)
 const p=polar(33,194,a)
 g.stud(p,axle,9.1,m.gold,8)
 if(i%2===0){
   // Bound crack stops, two at each mortise.
   for(const [d,r] of [[249,26.3],[541,24.4]])g.tube(part(61,t=>{
     const c=cos(t*TAU*4),s=sin(t*TAU*4)
     return [r*c,(d+16*t)*axis[1]-r*s*axis[2],(d+16*t)*axis[2]+r*s*axis[1]]
   }),m.thread,2.14,5)
 }
}
function boss(g){
 turned(g,[[-137,29,m.dark],[-141,62,m.steel],[-136,105,m.rim],[-118,118,m.bronze],
    [-109,126,m.gold],[-91,137,m.brass],[-72,141,m.bronze],[-53,142,m.dark],
    [-47,146,m.gold],[-42,146,m.bronze],[42,146,m.bronze],[47,147,m.gold],[53,146,m.bronze],
    [58,138,m.brown],[76,138,m.bronze],[86,143,m.gold],[92,146,m.brass],[103,145,m.gold],
    [109,141,m.brass],[113,130,m.midnight],[124,105,m.midnight],[125,89,m.bronze],
    [138,84,m.brass],[141,72,m.bronze],[153,64,m.steel],[189,62,m.rim],[198,51,m.gold],
    [205,33,m.bronze],[205,0,m.dark]],87)
 for(const [x,r,t,c] of [[96,146,2.8,m.tin],[109,138,4,m.light],[118,122,2.2,m.brown],
    [128,88,5.3,m.gold],[143,78,5,m.brass],[-116,118,4.1,m.brown],[-131,108,2.63,m.gold]])
      molding(g,x,r,t,c,84)
 for(let i=0;i<16;i++){
    const a=TAU*i/16
    const leaf=(t,u)=>{
       const q=a+.136*(2*u-1)*(.049+.937*sin(PI*t)**.738)
       const h=123.3+6.6*(1-abs(u*2-1))*sin(PI*t)-8.4*t
       return polar(h,87+t*46,q)
    }
    g.grid(10,14,(i,j,u,t)=>[leaf(t,u),i===4||i===5?m.light:m.brass],false,true)
    g.stud(polar(119,112,a+PI/16),axle,5.73,m.gold,8)
    g.stud(polar(-128,99,a),[-1,0,0],7.72,m.gold,8)
 }
 // Linch pin through the exposed head of the axle with a safety ring.
 g.turn([171,0,0],[0,1,0],[[-104,1,m.rim],[-101,8,m.steel],[-62,11.4,m.steel],
   [72,11.7,m.rim],[78,16,m.brass],[92,16,m.bronze],[97,1,m.gold]],14)
 g.tube(part(36,t=>[171+25*sin(TAU*t),110+25*cos(TAU*t),0]),m.brass,4.7,7)
 g.stud([196,0,0],axle,49.7,m.brass,25)
 g.stud([222,0,0],axle,18.4,m.gold,21)
}
let wheel
export function cartWheel(){
 if(wheel)return wheel
 const g=new Carving()
 g.zone=1
 rim(g)
 boss(g)
 for(let i=0;i<16;i++)spindle(g,i)
 return wheel=g.build()
}
export function dressWheels(vehicle,gi){
 // Retain each existing carrier. Wreck, carry, gear floor, pickup,
 // motion vectors and the contact solver all use these actual transforms.
 const material=joinery()
 gi?.injectGI(material,{bounceBoost:1.07,rimSpec:.094})
 // The generic loader also collects Wheel_LMesh and its material
 // primitives by prefix. Only the two nodes on the axle are carriers.
 if(vehicle.root)vehicle.wheels=['Wheel_L','Wheel_R'].map(k=>vehicle.root.getObjectByName(k))
 for(const wheel of vehicle.wheels){
    const detail=new T.Mesh(cartWheel(),material)
    detail.name='Chakra • carved teak'
    detail.scale.x=Math.sign(wheel.position.x)
    // Rigid stock follows its hub. Let each view test the wheel separately.
    detail.castShadow=detail.receiveShadow=true
    wheel.clear()
    wheel.add(detail)
 }
}
