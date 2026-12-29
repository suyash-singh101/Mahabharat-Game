// Match the captured feet to the four authored pad pivots. Preserve the
// asymmetry of the stance so taking a step never moves a planted centre.
import * as T from 'three'
const {abs,cos,sin,sqrt,hypot,min,max}=Math
const {lerp,smoothstep}=T.MathUtils
const V=(...a)=>new T.Vector3(...a)
const up=V(0,1,0)
const nail={color:new T.Color(0x93816c),mask:[0,0,0,0]}
const sole={color:new T.Color(0x3a3028),mask:[0,0,0,0]}
const horn={color:new T.Color(0x695644),mask:[0,0,0,0]}
const legs=['HindR','HindL','ForeR','ForeL']

function size(front,h){
 const k=h*.001
 const flare=1+.023*sin(k*20)-.117*smoothstep(k,.126,.255)-.065*(1-smoothstep(k,.003,.043))
 return [(front?288:269)*flare,(front?334:314)*flare]
}
export function stance(skeleton,p,i,leg){
 const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
 const s=x<0?-1:1,fore=leg.startsWith('Fore')
 const joint=skeleton.getBoneByName('Pad'+leg)
 const c=skeleton.boneInverses[skeleton.bones.indexOf(joint)].elements
 const tx=fore?.466:s>0?.471:.493,tz=fore?.964:-1.172
 const displace=1-smoothstep(y,.24,1.46)
 let dx=x-s*tx,dz=z-tz
 const t=1-smoothstep(y,.154,.254)
 if(t>0){
   const [w,d]=size(fore,y*1000)
   const r=hypot(dx*1000/w,dz*1000/d)
   const push=smoothstep(r,.64,.931)
   const f=lerp(1,1/max(.6,r),t*push*(.41+.59*smoothstep(y,.004,.034)))
   dx*=f;dz*=f
 }
 p.setXYZ(i,s*tx+dx-displace*(c[12]+s*tx),y,tz+dz-displace*(c[14]+tz))
}
// Five visible nails on a forefoot, four on the hind. Each grows from a
// recessed fold in the cushion, with a worn and chipped free edge.
export function nails(g,bull,full){
 const sk=bull.skeleton
 for(const leg of legs){
   const fore=leg.startsWith('Fore'),sgn=leg.endsWith('L')?1:-1
   const count=fore?5:4
   const o=sk.getBoneByName('Pad'+leg),c=sk.boneInverses[sk.bones.indexOf(o)].elements
   const x=-c[12]*1000,z=-c[14]*1000
   g.bind('Pad'+leg)
   for(let j=0;j<count;j++){
    const fraction=2*j/(count-1)-1
    const centre=fraction*(fore?1.23:1.013)+.135*sgn
    const width=.254+.023*sin(2.1*j+sgn)-.037*abs(fraction)
    const height=132+12*cos(3.75*j+sgn)-44*abs(fraction)
    const plates=[[0,-14,sole,.28],[.07,-3,horn,.56],[.13,11,horn,.81],[.32,15,nail,1.05],
     [.51,14,nail,.813],[.75,9,horn,.742],[.85,5,sole,.58],[.921,9,horn,.826],[1,-11,sole,.642]]
    const cols=full?17:10
    const k=g.points.length/3
    g.zone=18
    g.grid(cols,plates.length,(i,j,u)=>{
     const [t,outer,c,s]=plates[j],a=2*u-1
     const flat=1-a*a
     const slit=(.54-.22*sgn)*.68
     const delta=10*max(0,1-abs(u-slit)*12)*(1-t)
     const h=6+height*(.024*a*a+.035*smoothstep(abs(a),.76,1)+t*(.493+.471*sqrt(max(0,flat))))+delta
     const [w,d]=size(fore,h)
     const edge=outer*.746-41*(1-smoothstep(flat,0,.47))+4*flat
     const angle=centre+a*width
     return [[x+(w+edge)*sin(angle),h,z+(d+edge)*cos(angle)],c,s]
    })
    for(let i=k;i<g.points.length/3;i++){
     g.frames[4*i]=(i-k)%(cols)/(cols-1)
     g.frames[4*i+1]=Math.floor((i-k)/cols)/(plates.length-1)
    }
   }
 }
 g.zone=0;g.bind('Skull')
}

function field(x,z,d,bed,axis){
 const a=bed(x+d,z+d),b=bed(x+d,z-d),c=bed(x-d,z-d),e=bed(x-d,z+d)
 axis.set(c+e-a-b,4*d,c+b-a-e).normalize()
}
// Tilt stationary animals once over the overall grade. The four individual
// soles can then meet irregular ground without leaning the litter further.
// The charge keeps the clip's lift and knee motion while the soles follow
// the compacted soil beneath them.
export function padFit(mesh,bed,moving){
 const group=mesh.parent
 const {skeleton,geometry}=mesh
 const {position:p,skinIndex:j,skinWeight:w}=geometry.attributes
 const axis=V(),q=new T.Quaternion(),r=new T.Quaternion(),d=V(),at=V(),v=V()
 const feet=legs.map(id=>{
    const name='Pad'+id,o=skeleton.getBoneByName(name),b=skeleton.bones.indexOf(o)
    const inverse=skeleton.boneInverses[b]
    const points=[]
    for(let i=0;i<p.count;i++)if(p.getY(i)<.101&&((j.getW(i)===b&&w.getW(i)>.999)||(j.getX(i)===b&&w.getX(i)>.999))){
      points.push(V().fromBufferAttribute(p,i).applyMatrix4(inverse))
    }
    if(points.length<3)throw Error(name+' has no support')
    return {o,points}
 })
 const scale=V()
 let planted=false
 function plant(){
   if(planted&&!moving)return
   group.updateWorldMatrix(true,false)
   group.getWorldScale(scale)
   if(!moving){
     const c=group.getWorldPosition(at)
     field(c.x,c.z,.822*scale.y,bed,axis)
     group.getWorldQuaternion(q)
     axis.applyQuaternion(q.invert())
     group.quaternion.setFromUnitVectors(up,axis)
     group.updateMatrixWorld(true)
   }
   for(const {o,points} of feet){
     // Before slope correction read the lift in the clip's own frame.
     const lift=moving?max(0,group.worldToLocal(o.getWorldPosition(at)).y-.27):0
     o.getWorldPosition(at)
     field(at.x,at.z,.178*scale.x,bed,axis)
     o.getWorldQuaternion(q)
     d.copy(up).applyQuaternion(q)
     q.premultiply(r.setFromUnitVectors(d,axis))
     o.quaternion.copy(o.parent.getWorldQuaternion(r).invert().multiply(q))
     o.updateWorldMatrix(false,false)
     let gap=Infinity
     for(const p of points){
       v.copy(p).applyMatrix4(o.matrixWorld)
       gap=min(gap,v.y-bed(v.x,v.z))
     }
     at.y+=lift*scale.y-.012-gap
     o.position.copy(o.parent.worldToLocal(at))
     o.updateWorldMatrix(false,false)
   }
   planted=true
 }
 return plant
}
