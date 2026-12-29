// Four overlapping leaves on each shoulder. Each follows the projected
// upper-arm direction, with progressively more travel towards the elbow.
// Discard axial arm twist so the crown stays centred above the joint.
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,PI,pow,abs,max,min}=Math
const {smoothstep,lerp}=T.MathUtils
const v=(...p)=>new T.Vector3(...p)
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
export function shoulderRig(bone){
 const spine=bone('JOBack3'),inverse=spine.matrixWorld.clone().invert()
 const swing=new T.Quaternion(),arm=v(),from=v()
 const bones=[],frames=[],updates=[]
 for(const s of [-1,1]){
   const n=k=>bone('JO'+(s>0?'Left':'Right')+k+'1')
   const joint=n('UpperArm'),elbow=n('LowerArm')
   const origin=joint.getWorldPosition(v())
   const axis=elbow.getWorldPosition(v()).sub(origin).normalize()
   const pin=origin.clone().applyMatrix4(inverse),rest=axis.clone().transformDirection(inverse)
   const top=v(0,1,0).addScaledVector(axis,-axis.y).normalize()
   const front=axis.clone().cross(top).multiplyScalar(s)
   const tie=[]
   for(const [i,w] of [.18,.46,.76,.97].entries()){
    const o=new T.Bone()
    o.name='Kuru • shoulder '+s+' / '+i
    o.position.copy(pin)
    spine.add(o);o.updateMatrixWorld(true)
    bones.push(o);tie.push([o,w])
   }
   origin.multiplyScalar(1000)
   frames.push({tie,s,origin,axis,pos:(x,a,r,d=0)=>origin.clone().addScaledVector(axis,x)
     .addScaledVector(top,r*cos(a)).addScaledVector(front,(r+d)*sin(a)).toArray()})
   updates.push(()=>{
     elbow.updateWorldMatrix(true,false)
     inverse.copy(spine.matrixWorld).invert()
     from.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse)
     arm.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(inverse).sub(from).normalize()
     swing.setFromUnitVectors(rest,arm)
     const lift=smoothstep(arm.y,.08,.93)
     for(const [o,w] of tie){
       o.position.copy(pin).lerp(from,.31+.69*w)
       o.position.x-=s*(1-w)*lift*.041
       o.position.y+=lift*.019
       o.quaternion.identity().slerp(swing,w)
       o.updateMatrixWorld(true)
     }
   })
 }
 return {bones,frames,tick(){for(const f of updates)f()}}
}
function draw(g,h,{s,tie,pos,origin,axis}){
 const begin=g.points.length/3
 const count=h.heavy?5:4
 // Roll a lining over the armpit. It overlaps the fitted quilted sleeve.
 g.bind(tie[2][0].name)
 const wrap=[[-94,40],[-72,73],[-21,93],[18,104],[55,102],[93,98],[132,84],[145,76]]
 g.grid(56,wrap.length,(i,j,u)=>{
   const [x,r]=wrap[j]
   return [pos(x,u*TAU,r+1.8*cos(18*u*TAU),3),j===6?h.rim:h.velvet,.71+.15*sin(27*u*TAU)]
 },true,s<0)
 // The largest section is arched above the clavicle. Narrower bands
 // step out from under it, ending in a scalloped brass and leather roll.
 for(let k=count-1;k>=0;k--){
   const t=k/(count-1)
   const start=lerp(-122,84,t)
   const length=lerp(125,84,t)
   const radius=lerp(h.heavy?148:139,102,t)
   const span=1.632+.29*t
   const name=tie[Math.round(t*3)][0].name
   g.bind(name)
   const point=(u,b,d=0)=>{
     const a=(u-.5)*span*2,wave=(.51+.49*cos(10.0*a))**1.7
     const e=abs(2*u-1)
     const slope=(1-t)*(1-e)
     const tongue=(8.3+9.4*(1-t))*wave
     const tip=(.21+t*.38)*b*pow(e,6)
     const x=start+length*b+17*pow(e,3)*(1-b)-tip*39+(.3-b)*tongue
     const crest=k===0?23.*pow(1.-b,4)*(.86+.21*cos(a*5)):0
     const ridge=pow(.5+.5*cos(14*a),5)*sin(PI*b)*4.4
     const r=radius+d+ridge+1.5*cos(a*7)-5.4*b+2.1*sin(PI*b)+slope*5-crest
     return pos(x,a,r,8)
   }
   const cols=67,rows=15,first=g.points.length/3
   g.grid(cols,rows,(i,j,u,b)=>{
     const edge=min(u,1-u,b,1-b)
     const r=2.79*smoothstep(edge,0,.072)
     const mat=i===0||i===cols-1||j===0||j===rows-1?h.rim:
       j===rows-2||j===1?h.iron:k===0||k===2?h.metal:h.iron
     return [point(u,b,r),mat,.79+.189*sin(b*PI)+.085*cos(7*u*TAU)]
   },false,s<0)
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const d=(first+j*cols+i)*4
    g.frames[d]=i/(cols-1);g.frames[d+1]=j/(rows-1);g.frames[d+2]=t;g.frames[d+3]=27
   }
   for(const e of [0,1]){
    for(const [gap,w,c,z] of [[0,3.36,h.rim,0],[.027,2.13,h.edge,2.68],[.081,1.26,h.rim,3.6]]){
     const b=abs(e-gap)
     g.tube(path(57,u=>[...point(u,b,z),w]),c,w,6)
    }
    g.grid(44,4,(i,j,u,t)=>[point(u,e,t*17-16),j===2?h.rim:h.hide,.57+.36*t],false,(e===0)===(s>0))
    g.grid(14,5,(i,j,b,t)=>[point(e,b,t*32-31),j===4?h.rim:h.velvet,.48+.52*t],false,(e===0)===(s<0))
    g.tube(path(20,b=>point(e,b,1.9)),h.edge,2.1,7)
   }
   for(let i=0;i<14;i++){
     const u=.043+i*.914/13
     const x=point(u,.833,4)
     g.bead(x,3.86,3.86,3.86,h.edge,7)
     if(k<2){
       const d=point(u,.833,6.8)
       g.bead(d,2.24,2.24,2.24,h.high?m.light:h.rim,6)
     }
   }
   // Loops of gold wire converge toward a small cabochon over the joint.
   if(k===0){
     for(const side of [-1,1])for(let j=0;j<5;j++){
       const c=.5+side*(.063+j*.086)
       const leaf=(u,b,z)=>point(c+side*(.031*sin(PI*u)*b+.012*u),.157+.57*u,z)
       for(const a of [-1,1])g.tube(path(16,u=>[...leaf(u,a,5.78),1.35-.45*sin(PI*u)]),h.edge,1,6)
       g.bead(leaf(.59,0,6.55),4.5,4.5,4.5,h.rim,8)
     }
     const jewel=(a,x,r)=>point(.5+x*.0021*cos(a),.414+x*.00851*sin(a),r)
     const levels=[[26,4,h.rim],[25,6,h.edge],[19,7,h.metal],[16,8,h.rim],
       [14,12,h.edge],[11,12,h.rim],[10,13,m.garnet],[8,17,m.garnet],[1,19,m.garnet]]
     g.grid(32,levels.length,(i,j,t)=>{
       const [x,y,c]=levels[j]
       return [jewel(t*TAU,x,y),c]
     },true,s<0)
   }
 }
 // Shared coordinates across sheets, wire and rivets keep the turned
 // edges nested as the shoulder rotates. A hard joint switch makes the
 // rings intersect in a parry where the arm approaches the viewer.
 const keys=tie.map(([joint])=>g.joints.get(joint.name))
 const stations=[-74,4,73,139],point=v()
 for(let i=begin;i<g.points.length/3;i++){
   const d=point.fromArray(g.points,i*3).multiplyScalar(1000).sub(origin).dot(axis)
   const j=d<stations[1]?0:d<stations[2]?1:2
   const w=Math.min(1,Math.max(0,(d-stations[j])/(stations[j+1]-stations[j])))
   g.ids[4*i]=keys[j];g.ids[4*i+1]=keys[j+1]
   g.weights[4*i]=1-w;g.weights[4*i+1]=w
 }
}
export function leaves(g,h,frames){
 for(const frame of frames)draw(g,h,frame)
}
