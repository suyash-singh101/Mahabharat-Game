// Two original dhals. All dimensions are relative to the existing hand-held
// hardware. The bar and mounting posts stay on the soldier in every phase.
import * as T from 'three'
import {gaddi,mountAngles} from './akasha/straps.mjs'
import {frame,metals as m,TAU} from './champions-forge.mjs'

const {sin,cos,abs}=Math
const polar=(a,r,z)=>[r*sin(a),r*cos(a),z]

function originalShield(body,origin,rotation){
 const geo=body.geometry,{skinIndex,position}=geo.attributes
 const wrist=body.skeleton.bones.findIndex(b=>b.name==='HandL')
 const center=new T.Vector3(...origin).multiplyScalar(.001)
 const q=new T.Quaternion().setFromEuler(new T.Euler(...rotation,'YXZ')).invert()
 const face=new Uint8Array(position.count),p=new T.Vector3()
 for(let i=0;i<position.count;i++){
  if(skinIndex.getX(i)!==wrist)continue
  // The deepest row of the bowl is -18 mm. Bar triangles span down to
  // -87 mm. Keep triangles spanning the cutoff so the posts remain.
  face[i]=p.fromBufferAttribute(position,i).sub(center).applyQuaternion(q).z>=-.019
 }
 const index=geo.index.array,keep=[],hide=[]
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  const part=face[a]&&face[b]&&face[c]?hide:keep
  part.push(a,b,c)
 }
 geo.setIndex(keep.concat(hide))
 // A callback here can retain the whole inlined Forge build, including
 // the unpacked armour and shield. Only the two index counts survive.
 return {geo,hardwareCount:keep.length,fullCount:index.length}
}

function hub(g,heavy){
 const disc=[
  [9,1,m.leather],[10,73,m.leather],[25,92,m.shadow],[51,94,m.bronze],
  [63,87,m.gold],[66,73,m.light],[61,70,m.shadow],[70,59,m.bronze],
  [90,43,heavy?m.steel:m.gold],[102,18,heavy?m.silver:m.light],[104,.2,m.gold]
 ]
 g.grid(32,disc.length,(i,j,t)=>{
  const [z,r,mat]=disc[j]
  return [polar(t*TAU,r,z),mat,.86+.12*cos(t*TAU*8)]
 },true,true)
 for(let i=0;i<8;i++)g.bead(polar((i+.5)*TAU/8,77,65),7,7,6,heavy?m.silver:m.blue,6)
}

function petal(g,a,heavy){
 // Folded leaf in relief for the captain, wide steel vajra prongs for the guard.
 const path=heavy?[[91,8,57],[116,32,52],[143,12,48],[181,29,40],[234,1,31]]:
                    [[90,4,56],[113,22,54],[149,32,47],[185,25,39],[233,1,28]]
 g.grid(7,path.length,(i,j,u)=>{
  const [r,w,z]=path[j],x=2*u-1
  const phi=a+Math.atan2(x*w,r)+(heavy?0:(r-120)*.00076)
  const center=heavy?m.steel:m.teal,edge=heavy?m.silver:m.gold
  const mat=[m.shadow,edge,center,edge,center,edge,m.shadow][i]
  return [polar(phi,Math.hypot(x*w,r),z+[0,9,7,19,7,9,0][i]),mat]
 })
}

const radiiForBreak=[121,158,266,302,302,157,111,193,302,302,209,142]
function panels(g,heavy,damaged){
 const pieces=[]
 const n=12,edge=heavy?322:302
 // Break through the upper-left rim and two lower staves. Most of the gilt
 // petals are torn away. Split boards expose the octagonal boss beneath.
 const radii=radiiForBreak
 const base=damaged?m.leather:heavy?m.black:m.enamel
 const trim=damaged?m.bronze:heavy?m.steel:m.gold
 for(let i=0;i<n;i++){
  const first=g.indices.length
  const r=damaged?radii[i]:edge
  const cracked=r<edge,angle=i*TAU/n,delta=TAU/n*.5
  const cut=(j,u)=>cracked&&j>2?sin(29*u+17*i)*13+cos(46*u+31*i)*8:0
  const profile=[
   [74,48,m.shadow],[96,55,base],[Math.min(108,r-24),51,base],
   [r-51,63-.18*(r-51),base],[r-45,67-.18*(r-45),trim],
   [r-39,64-.18*(r-39),base],[r-23,65-.18*(r-23),base],
   [r-18,14,trim],[r-9,19,trim],[r,11,trim],[r,-8,m.bronze],
   [r-5,-16,m.shadow],[r-22,-18,m.leather],[79,10,m.leather]
  ]
  if(cracked)profile.splice(2,11,[r-12,61-.18*(r-12),m.ash],[r,51-.18*r,m.wood],[r,14-.14*r,m.shadow],[r-5,11-.14*r,m.ash])
  const point=(j,t)=>{
   const [d,z]=profile[j]
   const a=angle+(t*2-1)*delta*(damaged?.934:1)
   return polar(a,d+cut(j,t),z-(damaged?i%3*3:0))
  }
  g.grid(10,profile.length,(k,j,t)=>{
   const panelLight=damaged?.54+.38*cos(k*5+i):.86+(i%2)*.12
   return [point(j,t),profile[j][2],panelLight]
  })
  if(damaged){
   for(const side of [0,1]){
    g.grid(2,profile.length,(k,j)=>[k?point(j,side):[...point(j,side).slice(0,2),7],k?m.wood:m.ash])
   }
   if(cracked){
    for(const q of [-.31,.38]){
     const a=angle+delta*q
     g.tube([[...polar(a,87,49),4],[...polar(a-.038,r-17,64-r*.18),5],[...polar(a+.032,r+22,55-r*.19),.5]],m.wood,4,4)
    }
   }
  }
  if(!cracked){
   petal(g,angle,heavy)
   g.bead(polar(angle,r-28,19),heavy?15:10,heavy?15:10,12,heavy?m.gold:m.light,8)
   if(!damaged){
    const a=angle+delta
    g.bead(polar(a,157,40),13,13,10,m.bronze,7)
    g.bead(polar(a,157,49),10,10,8,heavy?m.garnet:m.light,7)
    g.tube([polar(a-.07,212,30),polar(a,240,23),polar(a+.07,212,30)],trim,3,4)
   }
  }
  // Retain the triangles of the eight torn sections, including the brass
  // studs and enamel. The live break launches the same shapes we remove.
  if(!heavy&&!damaged&&radii[i]<edge){
   pieces.push({indices:g.indices.slice(first),radius:radii[i]*.001,board:i})
  }
 }
 return pieces
}

export function dhal(g,body,heavy){
 const origin=heavy?[143,1112,341]:[184,1038,310]
 const rotation=mountAngles(heavy)
 const original=originalShield(body,origin,rotation)
 g.bind('HandL',frame(...origin,...rotation))
 g.indices=g.groups.boss
 if(g.tracked)gaddi(g,heavy)
 g.zone=15
 hub(g,heavy)
 g.indices=g.groups.intact
 const pieces=panels(g,heavy,false)
 if(!heavy){
  const rotationMatrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation,'YXZ'))
  const bind=rotationMatrix.setPosition(new T.Vector3(...origin).multiplyScalar(.001))
  const hand=body.skeleton.boneInverses[g.joints.get('HandL')].clone().multiply(body.bindMatrix)
  const inverse=bind.clone().invert()
  const point=new T.Vector3()
  original.fragments=pieces.map(({indices,radius,board})=>{
   const remap=new Map(),vertices=[],colors=[],faces=[]
   for(const index of indices){
    if(!remap.has(index)){
     point.fromArray(g.points,index*3).applyMatrix4(inverse)
     const id=Math.hypot(point.x,point.y)<radius?-1:vertices.length/3
     remap.set(index,id)
     if(id>=0){
      point.applyMatrix4(bind).applyMatrix4(hand)
      vertices.push(...point.toArray())
      colors.push(...g.colors.slice(index*3,index*3+3))
     }
    }
   }
   for(let i=0;i<indices.length;i+=3){
    const a=remap.get(indices[i]),b=remap.get(indices[i+1]),c=remap.get(indices[i+2])
    if(a>=0&&b>=0&&c>=0)faces.push(a,b,c)
   }
   // Large silhouettes matter in the few frames of the break. Give
   // each loose rim its full stave and a dark back, down to the tear.
   const part=vertices.length/3
   const angle=board*TAU/12,width=TAU/24
   const addFace=(i,j)=>faces.push(i,i+1,j+1,i,j+1,j)
   for(let k=0;k<=9;k++){
    const u=k/9,a=angle+(2*u-1)*width
    const inner=radius*1000+13*sin(29*u+17*board)+8*cos(46*u+31*board)
    const front=d=>76-.222*d
    const cross=[[inner,front(inner),m.wood],[282,13.83,m.enamel],[282,-17.5,m.leather],[inner,14-.14*inner,m.wood]]
    for(const [d,h,mat] of cross){
      point.fromArray(polar(a,d,h)).multiplyScalar(.001).applyMatrix4(bind).applyMatrix4(hand)
      vertices.push(...point.toArray())
      const {color}=g.palette?.get(mat)??mat
      colors.push(...color.toArray())
    }
    const z=part+k*4
    if(!k||k===9)faces.push(z,z+1,z+2,z,z+2,z+3)
    if(k){
     for(const x of [0,1,2])addFace(z-4+x,z+x)
     faces.push(z-4,z-1,z+3,z-4,z+3,z)
    }
   }
   return {vertices,colors,faces}
  })
 }
 if(!heavy){
  g.indices=g.groups.broken
  panels(g,false,true)
 }
 g.indices=g.groups.boss
 g.zone=0
 return original
}
