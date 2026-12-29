// A flexible leather return under the forged vambrace. Sections and their
// stitch loops share an axial weight field up to the moving heel of the hand.
import * as T from 'three'
import {Forge,TAU} from '../champions-forge.mjs'

const {sin,cos,PI}=Math
const V=(...a)=>new T.Vector3(...a)
const knots=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const dye=(x,m=0,g=0)=>({color:new T.Color(x),mask:[m,g,0,0]})
const red=dye(0x672b1d),oak=dye(0x703d25),black=dye(0x241411),cord=dye(0xc69b6b)
const brass=dye(0xbb813d,230,155),warm=dye(0xedba65,236,221),patina=dye(0x49351f,190,50)
const ridges=[
 // Axial distance from wrist, radius, leather face.
 [-3,23,black],[-11,39,black],[-12,49,black],[-11.6,55.6,red],[-9.7,58,oak],
 [-8,58.6,oak],[-6.6,58.9,red],[.6,59.5,red],[2,59.4,black],[4.1,59.9,black],
 [5,61,oak],[10,62.2,oak],[15,63.4,red],[21.5,64.3,red],[23,64.2,oak],[29,63.7,oak],
 [35,61,black],[39,54,black]
]
export function cuffs(source,material){
 const g=new Forge(source),rig=source.skeleton
 const joint=n=>V().setFromMatrixPosition(rig.boneInverses[g.joints.get(n)].clone().invert()).multiplyScalar(1000)
 for(const name of ['Left','Right']){
  const fore='JO'+name+'LowerArm1',hand='JO'+name+'Wrist1'
  const pivot=joint(hand),axis=joint(fore).sub(pivot).normalize()
  const x=axis.clone().cross(V(0,1,0)).normalize(),z=x.clone().cross(axis)
  // Retreat the rigid lining up the forearm before adding the jointed
  // section. A full rigid disc would cut through when the hand extends.
  const hide=source.parent.getObjectByName('Regalia_hide').geometry
  const p=hide.attributes.position
  const q=V()
  for(const k of new Set(hide.index.array)){
   q.fromBufferAttribute(p,k).multiplyScalar(1000).sub(pivot)
   if(q.lengthSq()>98*98)continue
   const t=q.dot(axis)
   if(t>44)continue
   const radius=.49+.51*T.MathUtils.smoothstep(t,2,46)
   q.addScaledVector(axis,-t).multiplyScalar(radius)
   q.addScaledVector(axis,32+.28*t).add(pivot).multiplyScalar(.001)
   p.setXYZ(k,...q.toArray())
  }
  hide.computeVertexNormals()
  const from=g.points.length/3
  function at(a,y,r){
   const irregular=1-T.MathUtils.smoothstep(y,-7,25)
   const offset=sin(a*7.+y*.054)*.22+cos(a*3.)*1.4
   const here=r+offset*irregular
   return pivot.clone().addScaledVector(axis,y+irregular*1.9*cos(a*2+.8))
    .addScaledVector(x,here*sin(a)).addScaledVector(z,here*cos(a)).toArray()
  }
  g.grid(84,ridges.length,(i,j,t)=>{
    const [y,r,m]=ridges[j]
    return [at(TAU*t,y,r),m,.84+.12*sin(j*3.68)]
  },true)
  for(const [y,r,w,m] of [[-9.3,57,1.64,oak],[3,60.5,1.1,black],[6.5,61.2,.92,patina],
    [8,61.5,.69,warm],[20,63.85,1.35,patina],[22.2,64.25,1.09,brass]]){
   g.tube(knots(84,u=>[...at(TAU*u,y,r),w]),m,w,7)
  }
  for(let i=0;i<49;i++){
   g.tube(knots(6,u=>[...at((i+.15+u*.71)*TAU/49,-3.4+u*1.55,58.77+1.21*sin(PI*u)),.72]),cord,.72,5)
  }
  for(let i=0;i<18;i++){
   const a=i*TAU/18
   g.bead(at(a,14,62.96),4.4,4.4,4.4,patina,9)
   g.bead(at(a,14,65.06),3.26,3.26,3.26,brass,9)
   g.bead(at(a,14,67.65),1.26,1.26,1.26,warm,7)
   g.tube(knots(14,t=>[...at(a+.08+t*.18,14+2.8*sin(TAU*t),62.94+sin(TAU*t)*.72),.76]),brass,.76,5)
  }
  for(let i=from;i<g.points.length/3;i++){
   const d=V().fromArray(g.points,i*3).multiplyScalar(1000).sub(pivot).dot(axis)
   const t=.54*(1-T.MathUtils.smoothstep(d,-19,23))
   g.ids[i*4]=g.joints.get(fore);g.ids[i*4+1]=g.joints.get(hand)
   g.weights[i*4]=1-t;g.weights[i*4+1]=t
  }
 }
 g.attach(source.parent,{skeleton:rig,bindMatrix:source.bindMatrix,material},'Cuff • saddle stitch').set(false,false)
}
