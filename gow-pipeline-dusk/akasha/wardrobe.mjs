// Forged in the same bind frames as the original wardrobe. All dimensions
// are in millimetres. One skin, one draw, including the loose horsehair.
import {frame,metals as m,TAU} from '../champions-forge.mjs'
import * as T from 'three'
const {sin,cos,pow,sqrt,PI,abs}=Math
const finish=(hex,steel=0,gold=0,cloth=0)=>({
 color:new T.Color(hex),mask:[steel,gold,cloth,0].map(x=>Math.round(x*255))
})
const damson=finish(0x6e1e19,0,0,.95),ruby=finish(0x9b311e,0,0,.98)
const oxblood=finish(0x5c2f22,.11),hide=finish(0x62351e)
const darkIron=finish(0x4b4e50,.93),steel=finish(0x7d7871,.98)
const panch=finish(0xb67942,0,.89),copper=finish(0x96462a,0,.89)
const unlit=finish(0x2b251e,.65)
const mail=finish(0x56524d,.98)
const plume=[finish(0x18100e,0,0,.9),finish(0x381912,0,0,.9),finish(0x60251b,0,0,.9),
 finish(0x942813,0,0,.9),finish(0xc36429,0,0,.9),finish(0xd9aa70,0,0,.9)]
export function pigment(g,rank){
 g.rank=rank
 const high=rank===2,guard=rank===1
 g.palette=new Map([
  [m.blue,guard?steel:high?panch:darkIron],[m.ivory,finish(0xd6b078,.16)],
  [m.black,guard?darkIron:unlit],[m.teal,high?m.garnet:oxblood],[m.enamel,high?copper:oxblood],
  [m.azure,high?ruby:damson],[m.indigo,damson],[m.silk,guard?damson:ruby],
  [m.gold,high?m.gold:guard?panch:finish(0xc28a4b,0,.96)],
  [m.light,finish(high?0xffdb9d:0xeac98f,0,.97)],[m.iron,darkIron],[m.ash,unlit],
  [m.bronze,high?copper:finish(0x895630,0,.94)]
 ])
}
// The plume grows from a fluted kalgi. Flight is carried by the moving
// head, with the upper fibres deflecting more freely and separating at tips.
export function crest(g,heavy){
 const high=g.rank===2
 if(!heavy){
  g.loft([[171,44,50,m.shadow],[186,48,52,m.gold],[191,48,52,m.bronze],
   [201,34,38,m.iron],[217,24,26,m.iron],[222,29,29,m.light],[229,29,29,m.gold],
   [232,22,24,m.shadow],[239,21,22,m.bronze]],28,(p,a,k)=>{
    if(k<5){p[1]+=2*sin(a*12);return .82+.20*cos(14*a)}
    return 1
   })
  for(let i=0;i<12;i++){
   const a=i*TAU/12
   g.tube([[44*sin(a),189,49*cos(a),2.5],[31*sin(a),204,34*cos(a),3.4],
    [21*sin(a),222,23*cos(a),1.3]],m.gold,2,5)
  }
 }else g.loft([[147,43,49,m.shadow],[169,34,36,m.steel],[178,30,32,m.gold],[183,24,25,m.black]],20)
 let state=9207+g.rank*113
 const rnd=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296}
 const count=high?214:heavy?119:163
 g.zone=18
 for(let k=0;k<count;k++){
  const angle=k*2.39996,rad=sqrt((k+.3)/count),dx=rad*sin(angle),dz=rad*cos(angle)
  const fly=rnd()>.89?1.25:1,phase=rnd()*TAU
  const length=(heavy?.74:high?1.29:1)*(.82+.35*rnd())
  const arch=(heavy?88:high?157:137)*(1+.29*dz+.055*sin(phase))
  const drop=(heavy?54:high?183:120)*length
  const width=(1.18+rnd()*2.91)*(1.21-.50*rad)
  const mat=plume[heavy?(k%9===0?2:k%2):high?(k%6===0?5:1+(k%4)):(k%17===0?4:k%3)]
  const lift=.63+.52*rnd()
  g.grid(3,11,(i,j,u,t)=>{
   const w=(u-.5)*2*width*(1-.967*pow(t,2.08))
   const s=sin(PI*.83*t),f=sin(t*11+phase)
   const x=dx*(14+38*s+16*t*t*fly)+t*(7*f+dz*9)+w*cos(angle)
   const z=dz*(13+30*t)+22*sin(PI*t*1.4)-t*t*length*(heavy?142:190)+w*sin(angle)
   const y=(heavy?176:227)+t*arch*2.05-t*t*arch- pow(t,3.5)*drop+(dz*21+6*f)*s
   return [[x,y+(i===1?width*.66:0),z],mat,lift*(.48+.49*s+.31*t),t*t*(14+rad*13)]
  })
 }
 g.zone=0
}

export function etchCrown(g,heavy){
 const high=g.rank===2
 // A pair of fine beads just above the rim, then flower-head pins.
 for(const [y,w,d] of [[72,114,134],[101,115,132]]){
  const ring=Array.from({length:57},(_,j)=>{
   const a=j*TAU/56
   return [w*sin(a),y,d*cos(a),2.1]
  })
  g.tube(ring,m.light,2,5)
 }
 for(let j=0;j<28;j++){
  const a=j*TAU/28
  g.bead([116*sin(a),86+3*sin(14*a),133*cos(a)],4.4,5.7,4.4,j%2?m.light:m.bronze,6)
 }
 // Ridge under the stone protects the nose without covering the eyes.
 g.tube([[0,12,145,4,2],[0,23,145,9,5,m.gold],[0,61,137,8,6,m.iron],
  [0,77,132,16,9,m.gold],[0,110,127,14,7,m.bronze],[0,160,76,5,3]],m.gold,4,8)
 for(const s of [-1,1]){
  g.tube([[s*83,-68,68,3,2],[s*101,-34,59,16,27,m.iron],
   [s*110,28,45,18,31,m.iron],[s*103,62,32,16,32,m.gold]],m.bronze,5,9)
  g.tube([[s*84,-68,70,1.5],[s*99,-26,87,3.4],[s*108,29,76,4.6],[s*95,66,69,2.8]],m.gold)
  for(let j=0;j<4;j++)g.bead([s*(104+5*j),-25+24*j,64-3*j],5,5,6,m.light,6)
  if(high){
   for(let j=0;j<3;j++){
    const a=j*20
    g.tube([[s*(104-a*.17),84,21+a,12,6],[s*(130-a*.14),111,7+a,11,5,m.gold],
     [s*(153-a*.14),162-a*.55,-34+a,8,3,m.bronze],[s*(161-a*.14),201-a,-74+a,1,1,m.light]],m.gold,5,9)
   }
  }
 }
}
// The skirt is suspended from the belt but divided at the hips, so that
// each set of lames can ride the underlying thigh independently in a lunge.
export function lames(g,heavy){
 if(g.tracked)return
 const high=g.rank===2
 for(const s of [-1,1]){
  const side=s<0?'R':'L'
  const ankle=heavy?[s*177,74,s*110]:[s*181,74,-s*125]
  const knee=[s*(heavy?136:143),453,50+s*(heavy?46:-61)]
  const origin=[s*79,782,-10]
  function along(x,y,z){
   const t=(790-y)/347
   return [origin[0]+x+(knee[0]-origin[0])*t,y,origin[2]+z+t*(knee[2]-origin[2])]
  }
  g.bind('Thigh'+side,along,'Hips',(x,y)=>T.MathUtils.smoothstep(y,620,881)*.87)
  // Staggered rows with an oxidised rolled lip and a punched binding.
  for(let j=-1;j<6;j++){
   const phi=.40*j+.19
   const h=567+11*cos(phi*2.8)+18*sin(j*5.2)
   for(let k=0;k<3;k++){
    const base=h+k*77, r=153-k*7+(heavy?6:0)
    const point=(u,y,d=0)=>{
     const a=phi+.392*(u-.5),w=sin(PI*u)
     const radius=r+d+w*6.5-.084*y
     return [s*(radius*.78*sin(a)),base+y+21*(1-w),radius*cos(a)+13]
    }
    g.zone=17
    g.grid(7,7,(i,row,u)=>{
     const [y,thick,mat,shade]=[[0,0,m.shadow,.71],[4,2,m.gold,.93],
      [10,2,m.bronze,.85],[14,0,darkIron,.96],[41,0,k===1?mail:darkIron,1],
      [77,0,k===1?mail:darkIron,.71],[104,-4,unlit,.46]][row]
     return [point(u,y,thick),i===0||i===6?m.bronze:mat,shade*(.69+.35*sin(u*PI))]
    },false,s===-1)
    g.zone=0
    for(const u of [.28,.72])g.bead(point(u,25,2),3.7,3.9,3.5,high?m.light:m.gold,5)
   }
  }
  // Wraps, three smaller cups, side rails and stitching on the greave.
  g.bind('Shin'+side,(x,y,z)=>{
   const t=(453-y)/379
   return [x+knee[0]+(ankle[0]-knee[0])*t,y,z+knee[2]+(ankle[2]-knee[2])*t]
  })
  for(const [y,w] of [[177,67],[302,88],[380,81]]){
   g.loft([[y-10,w,w+9,m.shadow],[y-7,w+2,w+11,m.bronze],[y-4,w+3,w+12,hide],
    [y+5,w+4,w+13,oxblood],[y+9,w+3,w+11,m.gold],[y+10,w,w+8,m.shadow]],20)
   g.bead([s*(w+2),y,17],6,7,12,m.bronze)
  }
  g.zone=17
  g.grid(17,11,(i,j,u,t)=>{
   const a=(u-.5)*2.35
   const r=66+28*sin(t*2.33)+12*pow(cos(a),8)
   return [[sin(a)*r,128+254*t+22*cos(a)*(t-.6),cos(a)*(r+9)],
    i===0||i===16||j===10||j===0?m.gold:abs(i-8)<2?steel:darkIron,.77+.22*cos(7*a)]
  })
  g.zone=0
  const braids=[[-.76,3],[0,5],[.76,3]]
  for(const [a,rib] of braids)g.tube(Array.from({length:8},(_,i)=>{
   const t=i/7,r=66+28*sin(t*2.33)+12*pow(cos(a),8)
   return [sin(a)*r,132+248*t+22*cos(a)*(t-.6),cos(a)*(r+9),rib]
  }),high?m.gold:m.bronze,3,5)
  // Golden double arm rings and inset beads on the exposed biceps.
  const shoulder=[s*202,1329,s*(heavy?22:-22)]
  const elbow=s>0?[296,1065,98]:[-301,heavy?1030:1052,heavy?-24:24]
  const to=new T.Vector3(...shoulder).sub(new T.Vector3(...elbow))
  const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),to.clone().normalize())
  const center=new T.Vector3(...shoulder).addScaledVector(to,-.62)
  g.bind('UpperArm'+side,(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(rot).add(center).toArray())
  g.loft([[-26,73,76,m.shadow],[-21,80,83,m.gold],[-16,81,84,m.light],
   [-12,81,84,m.iron],[0,82,85,darkIron],[14,81,84,m.iron],[17,82,85,m.gold],
   [20,81,84,m.light],[25,73,76,m.shadow]],24)
  for(let j=0;j<19;j++){
   const a=j*TAU/19
   g.bead([81*sin(a),0,84*cos(a)],4.6,7,4.6,m.gold,6)
  }
 }
 // Raised central belt buckle and mount. Several chained punches form a
 // hinged belt. Keep the area below the sternum free during a shield bash.
 g.bind('Hips')
 g.loft([[845,183,150,m.shadow],[857,184,152,m.gold],[865,183,151,hide],[894,179,153,hide],[901,178,153,m.gold],[908,165,145,m.shadow]],40)
 for(let i=0;i<37;i++){
  const a=i*TAU/37
  g.bead([182*sin(a),879,153*cos(a)],5.5,i%3?5.7:10,5.6,m.gold,6)
 }
 g.bead([0,878,157],44,41,12,m.gold,18)
 g.bead([0,878,166],34,33,8,darkIron,18)
 g.bead([0,878,170],23,23,9,high?m.garnet:panch,16)
}
// Fluting converges at the raised cap. The two bands of smaller pins
// are geometry so their highlights and contact shadows survive in profile.
export function shoulder(g,s,w,heavy){
 const high=g.rank===2
 const meridian=(a,t)=>{
  const x=w*(.996-.31*t*t)+1.1*cos(a*14)
  return [s*x*cos(a),31+85*t+10*sin(5*a)*(1-t),141*(1-.31*t*t)*sin(a)]
 }
 g.zone=16
 g.grid(45,12,(i,j,u,t)=>{
  const a=TAU*u
  const p=meridian(a,t)
  p[1]+=3.8*cos(a*14)*sin(PI*t)
  return [p,j===0?m.shadow:j===1||j===10?m.gold:j===2?m.bronze:darkIron,.88+.16*cos(a*14)]
 },false,s===1)
 g.zone=0
 for(let i=-4;i<=4;i++){
  const a=i*TAU/16
  g.tube(Array.from({length:7},(_,j)=>{
   const r=j===0?1:j===6?2:2.8
   return [...meridian(a+.015*sin(j*1.4),j/6),r,r,j%2?m.bronze:m.gold]
  }),m.gold,2,5)
  g.bead(meridian(a+.19,.27),5.5,6.5,5.5,high?m.light:m.gold,6)
 }
}
