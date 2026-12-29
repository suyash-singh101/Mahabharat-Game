import * as T from 'three'
import {clothNormals} from '../akasha/cloth-grid.mjs'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {clamp,smooth,mix} from './math.mjs'
const {sin,cos,PI,abs,atan2,hypot,max,min,exp}=Math
const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const tone=c=>new T.Color(c)

// A two-sided split banner with a woven eight-petal device. The border
// follows the cut edge. Flutter increases with distance from the pole.
export function ensign(parent,material,royal=false,ally=false){
 const base=new T.Group(),crown=new T.Group()
 base.name=ally?'The answering pennant':royal?'The royal standard':'Kuru colours'
 parent.add(base);base.add(crown)
 const breakAt=royal?1.925:1.784
 crown.position.set(0,breakAt,0)
 const stem=new Forge(),top=new Forge()
 const staff=(g,rows)=>g.loft(rows.map(([y,r,c])=>[y,r,r,c]),22)
 staff(stem,[[0,77,m.steel],[94,63,m.iron],[269,38,m.steel],[295,47,m.gold],[316,42,m.bronze],
   [341,36,m.leather],[1251,34,m.ash],[1273,35,m.bronze],[1493,33,m.ash],[1604,33,m.leather],
   [1617,34,m.bronze],[1833,32,m.ash],[breakAt*1000,29,m.wood]])
 staff(top,[[0,31,m.ash],[271,32,m.leather],[294,38,m.gold],[309,31,m.bronze],
   [2288,26,m.ash],[2296,34,m.bronze],[2306,27,m.gold],[2318,33,m.bronze],[2332,42,m.leather],
   [2344,31,m.gold],[2487,29,m.ash],[2501,35,m.gold],[2547,61,m.bronze],[2569,33,m.light],
   [2621,22,m.gold],[2704,3,m.gold]])
 const sweep=(g,a,b,r,width,c,n=8)=>g.tube(line(14*n,t=>{
   const p=t*TAU*n
   return [r*sin(p),mix(a,b,t),r*cos(p)]
 }),c,width,8)
 sweep(top,114,301,32,8,m.cord,12)
 sweep(top,434,557,32,6,m.gold,10)
 sweep(top,2164,2296,30,7,m.gold,10)
 sweep(stem,1334,1458,34,5,m.bronze)
 top.bead([0,2575,0],112,116,116,m.gold,16)
 top.bead([0,2575,0],58,61,120,ally?m.teal:m.garnet,16)
 for(let i=0;i<16;i++){
   const a=TAU*i/16
   const x=t=>sin(a+.226*t)*t,z=t=>cos(a+.226*t)*t
   top.tube(line(14,t=>{
     const r=106+(i%2?131:87)*t
     return [x(r*.001)*1000,2575+z(r*.001)*1000,0,21*(1-t)+.7]
   }),i%2?m.bronze:m.gold)
 }
 stem.attach(base,{material},'Banded mast',false)
 top.attach(crown,{material},'Golden finial',false)
 const w=royal?2.73:2.27,h=royal?1.679:1.416
 const cloth=new T.PlaneGeometry(1,1,royal?158:88,royal?105:58)
 const {position:p,uv}=cloth.attributes
 const coordinates=[],rgb=[]
 const ground=tone(ally?0x16466e:royal?0x970f16:0x500d17),dye=tone(ally?0xf9e2b0:0xfab53d)
 for(let i=0;i<p.count;i++){
   const u=uv.getX(i),v=uv.getY(i)
   const split=exp(-((v-.52)**2)*62)*.247+.121*abs(v-.5)
   const fray=u**8*(.036+.019*sin(67*v)+.017*sin(41*v))
   const x=u*w*(1-split*u**3-fray),y=h*(v-1)
   const a=atan2(v-.5,(u-.384)*1.465),r=hypot(v-.5,(u-.384)*1.465)
   const seam=min(u*1.36,1.36*(1-u),v,1-v)
   let gilt=seam<.031||abs(seam-.059)<.008
   const rays=.248+.125*(.5+.5*cos(12*a+.709*cos(r*10)))**1.26
   gilt||=abs(r-.193)<.023||r<.153&&r>.079+.035*cos(8*a)||r<.041||
     r>.237&&r<rays||seam<.123&&sin(28*u+42*v)>.934
   const color=(gilt?dye:ground).clone()
   color.multiplyScalar((.888+.144*sin(v*48+.1*sin(106*u))+.035*sin(411*u))*(gilt?1.08:.93))
   rgb.push(color.r,color.g,color.b)
   coordinates.push(x,y,u,v)
 }
 p.setUsage(T.DynamicDrawUsage)
 cloth.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 cloth.computeVertexNormals()
 cloth.attributes.normal.setUsage(T.DynamicDrawUsage)
 const posArr=p.array
 const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.632,side:T.DoubleSide,
   emissive:ally?0x021629:0x290402,emissiveIntensity:.31})
 const silk=new T.Mesh(cloth,surface)
 silk.name='Split silk pennant'
 silk.position.y=2.264
 silk.castShadow=silk.receiveShadow=true;silk.frustumCulled=false;crown.add(silk)
 let lastT=-1e9
 function wave(t,twist=0,tear=0){
   if(t>lastT&&t-lastT<.031&&!tear)return
   lastT=t
   const pulse=1-.69*tear
   for(let i=0,i3=0,i4=0;i<p.count;i++,i3+=3,i4+=4){
     const x=coordinates[i4],y=coordinates[i4+1],u=coordinates[i4+2],v=coordinates[i4+3]
     const billow=u*(.258*sin(x*4.1-t*8.65+.76*v)+.118*cos(8.08*x-2.26*y-t*13.7))
     const fold=.044*sin(11*x+3.19*y-1.383*t)+.017*sin(22*x+12*v-21*t)
     posArr[i3]=-x*(.963-.094*tear)+billow*.153
     posArr[i3+1]=y+u*(.071*sin(12*t-x*5.8+3.13*v)-.165-.13*tear)
     posArr[i3+2]=(billow+fold*min(1,u*8))*pulse+.21*twist*u
   }
   p.needsUpdate=true;clothNormals(cloth)
 }
 wave(0)
 return {base,crown,wave,silk,breakAt}
}
