// Integrate sky visibility through the grove and the standing ranks. Surface
// density lives on a fine grid. We only retain the cone integrals in the
// coarser probe grid, so one trilinear look-up picks up all three lobes.
import * as T from 'three'
const {round,ceil,floor,exp,hypot,sqrt,min,max,abs,sin,cos}=Math
const v=(...p)=>new T.Vector3(...p)
const sx=.34375,sy=.1875,X=128,Y=64,plane=X*Y
const index=(x,y,z)=>x+X*y+plane*z
const pupil=v(-.952,.472,-.233).normalize(),north=v(.82,.55,.62).normalize()

export function canopyInputs(root){
 const list=[]
 root.traverse(o=>{
   if(o.isInstancedMesh&&!o.userData.lodPeer){
     const tree=/^(Windbreak|Thorn scrub)/.test(o.name)
     if(!tree&&!o.userData.regiment)return
     const g=o.geometry
     const canopy=tree&&!!g.userData.canopy
     list.push({name:o.name,world:o.matrixWorld.elements,tree,canopy,area:canopy?g.userData.area:0,
       instances:o.instanceMatrix.array.slice(0,16*o.count),
       positions:tree&&!canopy?g.attributes.position.array:null,indices:tree&&!canopy?g.index.array:null})
   }else if(/^Elephant-[AB]$/.test(o.name))list.push({world:o.matrixWorld.elements})
 })
 return list
}

function density(list){
 const a=new Float32Array(plane*X)
 const transform=new T.Matrix4(),world=new T.Matrix4()
 const centre=v(),ex=v(),ey=v(),ez=v(),q=v()
 function spray(o,k) {
  const p=o.positions
  transform.fromArray(o.instances,k).premultiply(world)
  centre.setFromMatrixPosition(transform)
  if(Math.max(abs(centre.x),abs(centre.z))>32)return
  // Integrate a fraction of projected area. Clustered cards carry large
  // holes. Samples at the corners also cover the low-poly crowns.
  const foliage=o.name.endsWith('foliage'),gain=foliage?.31:1.31
  const indices=o.indices
  function add(q,amount){
   const x=floor(q.x/sx+64),y=floor(q.y/sy+4),z=floor(q.z/sx+64)
   if(x>=0&&y>=0&&z>=0&&x<X&&y<Y&&z<X)a[index(x,y,z)]+=amount
  }
  if(o.canopy){
   // Three leaf-area samples per real shoot, in the same extinction
   // units as the coarse coverage estimate beyond the road.
   const scale=transform.getMaxScaleOnAxis()
   const amount=.685*scale*scale*o.area/(sx*sy)
   for(let k=0;k<3;k++)add(q.set(.14*(k-1),0,.237+k*.276).applyMatrix4(transform),amount/3)
   return
  }
  for(let j=0;j<indices.length;j+=3){
   ex.fromArray(p,3*indices[j]).applyMatrix4(transform)
   ey.fromArray(p,3*indices[j+1]).applyMatrix4(transform)
   ez.fromArray(p,3*indices[j+2]).applyMatrix4(transform)
   q.subVectors(ey,ex).cross(centre.subVectors(ez,ex))
   const amount=gain*.5*q.length()/(sx*sy)
   const pieces=min(6,1+floor(sqrt(amount)*1.9))
   const weight=2*amount/(pieces*(pieces+1))
   for(let b=0;b<pieces;b++)for(let c=0;c<pieces-b;c++){
    const u=(b+.333333)/pieces,w=(c+.333333)/pieces
    q.copy(ex).multiplyScalar(1-u-w).addScaledVector(ey,u).addScaledVector(ez,w)
    add(q,weight)
   }
  }
 }
 function hull(rx,ry,rz,opacity) {
  const x=centre.x/sx+63.5,y=centre.y/sy+3.5,z=centre.z/sx+63.5
  const dx=rx/sx,dy=ry/sy,dz=rz/sx
  for(let iz=max(0,ceil(z-dz));iz<min(X,z+dz);iz++)
  for(let iy=max(0,ceil(y-dy));iy<min(Y,y+dy);iy++)
  for(let ix=max(0,ceil(x-dx));ix<min(X,x+dx);ix++){
   const rr=((ix-x)/dx)**2+((iy-y)/dy)**2+((iz-z)/dz)**2
   if(rr<1)a[index(ix,iy,iz)]+=opacity*min(1,2*(1-rr))
  }
 }
 function rank(o,k){
  transform.fromArray(o.instances,k).premultiply(world)
  const h=transform.getMaxScaleOnAxis()
  centre.set(0,1.04,.03).applyMatrix4(transform)
  hull(.353*h,.94*h,.342*h,1.35)
  centre.set(0,.34,0).applyMatrix4(transform)
  hull(.259*h,.48*h,.259*h,1.12)
 }
 for(const o of list){
  world.fromArray(o.world)
  if(o.instances){
   const fn=o.tree?spray:rank
   for(let k=0;k<o.instances.length;k+=16)fn(o,k)
  }else{
   centre.setFromMatrixPosition(world);centre.y+=1.96
   if(centre.length()>7){hull(1.64,1.25,1.64,1.84);centre.y+=1.71;hull(.71,1.08,.69,1.67)}
  }
 }
 for(let i=0;i<a.length;i++)a[i]=exp(-a[i])
 return a
}

// Each path is translation invariant. Precompute its integer lattice jumps
// and the axial extents required to walk it without spilling into a new row.
function lobe(n,radius,count){
 const east=v().crossVectors(n,v(0,0,1)).normalize()
 const up=v().crossVectors(east,n)
 const result=[]
 for(let k=0;k<count;k++){
  const theta=2.39996323*k,r=sqrt((k+.5)/count)*radius
  const d=n.clone().multiplyScalar(sqrt(1-r*r)).addScaledVector(east,r*cos(theta)).addScaledVector(up,r*sin(theta))
  const dx=d.x/sx,dy=d.y/sy,dz=d.z/sx
  const step=1/max(abs(dx),abs(dy),abs(dz))
  const path=new Int32Array(X+1)
  for(let i=1;i<=X;i++)path[i]=index(round(dx*i*step),round(dy*i*step),round(dz*i*step))
  result.push({dx:1/(dx*step),dy:1/(dy*step),dz:1/(dz*step),path})
 }
 return result
}
function transmission(field,lobes){
 const n=X/2,m=Y/2,values=new Float32Array(n*n*m)
 for(const {dx,dy,dz,path} of lobes){
  let loc=0
  for(let z=1;z<X;z+=2){
   const tz=dz>0?(X-.5-z)*dz:(-.5-z)*dz
   for(let y=1;y<Y;y+=2){
    const ty=min(tz,(Y-.5-y)*dy)
    for(let x=1;x<X;x+=2){
     const start=index(x,y,z),end=min(ty,dx>0?(X-.5-x)*dx:(-.5-x)*dx)
     let tr=1
     for(let j=2;j<end&&tr>.007;j++)tr*=field[start+path[j]]
     values[loc++]+=tr/lobes.length
    }
   }
  }
 }
 return values
}

export function integrateCanopy(list){
 const field=density(list)
 const rim=transmission(field,lobe(pupil,.284,31))
 const dome=transmission(field,lobe(v(0,1,0),.976,19))
 const fill=transmission(field,lobe(north,.421,11))
 const f=T.DataUtils.toHalfFloat
 const data=new Uint16Array(plane*X/2)
 for(let z=0,k=0;z<X/2;z++)for(let y=0;y<Y/2;y++)for(let x=0;x<X/2;x++,k++){
  const i=4*k
  data[i]=f(rim[k]);data[i+1]=f(dome[k]);data[i+2]=f(fill[k])
  data[i+3]=f(field[index(x*2+1,y*2+1,z*2+1)])
 }
 return data
}
