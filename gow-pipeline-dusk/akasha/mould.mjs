import {throat} from './neck.mjs'
import * as T from 'three'
const {exp,abs,sin,max}=Math
const {smoothstep}=T.MathUtils

// Portraits derived from the game's common head topology. Parameters
// in mm. Leave the limb joints, moving iris sockets, teeth and lip seam in
// their reference frames. Keep all phoneme and expression shape deltas.
export const veterans=[
 // brow, nose width, bridge, kink, cheekbone, hollow, jaw, chin length, width, age, beard
 [4.2,.23,3.3,-1.6,3.4,3.4,.158,5.7,1.017,.58,1],
 [6.1,.31,4.5,1.8,4.2,1.2,.22,4.3,1.084,.85,2],
 [5.2,.13,5.1,.7,4.4,6.1,.14,9.,1.022,.80,3],
 [4.8,.19,3.8,.2,3.2,2.4,.158,6.7,1.018,.61,1],
 [5.4,.29,4.,-1.1,2.6,2.7,.21,4.1,1.081,.77,2],
 [3.,.066,2.7,.4,3.1,4.8,.102,4.1,1.017,.31,0],
 [4.7,.19,3.2,-1.7,2.8,3.1,.161,6.7,1.015,.58,1],
 [5.2,.24,3.9,-1.4,3.2,5.2,.139,5.8,1.019,.88,2],
 [5.9,.3,4.1,-2.1,3.4,2.2,.187,7.1,1.084,.77,1],
 [3.4,.21,2.2,1.4,1.2,5.2,.108,4.7,1.017,.42,1],
 [5.46,.306,5.91,.72,4.91,3.74,.174,8.24,1.042,.772,2]
]
const bell=(x,r)=>exp(-x*x/(r*r))
export function sculpt(source,id){
 const g=source.geometry.clone(),p=g.attributes.position
 g.deleteAttribute('skinIndex');g.deleteAttribute('skinWeight')
 const [brow,nose,bridge,bend,cheek,sink,jaw,chin,width,age]=veterans[id]
 const prior=g.attributes.normal.array.slice()
 for(let i=0;i<p.count;i++){
  const x=(p.getX(i)-.002)*1e3,y=p.getY(i)*1e3-1570.71,z=p.getZ(i)*1e3-9
  const u=abs(x),front=smoothstep(z,14,79)
  const nasal=bell(x,17)*bell(y+22,21)*smoothstep(z,75,103)
  const ridge=bell(u-25,27)*bell(y-14+.11*(37-u),9)*smoothstep(y,4,11)
  const cheeks=bell(u-38,16)*bell(y+22,13)
  const bags=bell(u-31,14)*bell(y+9+.088*(u-23),3)
  const bone=bell(y+77,34)
  const hollow=bell(y+46,18)*bell(u-41,16)
  const jawline=smoothstep(u,17,52)*bone
  const chinShape=bell(x,26)*smoothstep(-y,65,92)
  const philtrum=bell(x,6)*bell(y+47,5)
  const tilt=sin(id*71+1)
  const x1=x*(1.+jaw*jawline+.063*cheeks)+nasal*(x*nose+bend)+tilt*bone
  const y1=y+front*(-chin*chinShape-.84*bags+1.21*ridge+.52*tilt*x/23*bone)
  const z1=z+front*(bridge*nasal+brow*ridge+cheek*cheeks-sink*hollow+chinShape*(2.2+chin*.51)
      -philtrum*1.14+age*bags*1.16-.8*bell(x,6)*bell(y-14,15))
  p.setXYZ(i,x1*.001+.002,y1*.001+1.57071,z1*.001+.009)
 }
 // Transfer authored split normals on unchanged seams. Keep the new curvature
 // on the long cheek and nose planes and in the folds below the eyes.
 g.computeVertexNormals()
 const n=g.attributes.normal
 const v=new T.Vector3(),w=v.clone()
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(n,i)
  w.fromArray(prior,i*3)
  const weight=smoothstep(p.getZ(i),.025,.08)*.86*smoothstep(v.dot(w),.65,.92)
  v.lerp(w,1-weight).normalize()
  n.setXYZ(i,v.x,v.y,v.z)
 }
 if(id>=7)throat(null,g)
 g.computeBoundingBox();g.computeBoundingSphere()
 return g
}

// Match the axes of the helmet forging frames, relative to the Head pivot.
export function placement(id){
 if(id>=7){
  const head=new T.Group()
  head.name='Driver • head'
  head.position.set(0,.099,.024)
  head.scale.set(veterans[id][8],1.056,1.046)
  head.translateY(-1.65571*head.scale.y)
  return head
 }
 const spearman=id<5,b=id===1||id===4
 const rot=spearman?(b?[.09,.198,.023]:[.062,-.132,-.048]):id===5?[.056,.232,-.017]:[.04,-.127,.012]
 const origin=spearman?[b?.008:-.011,.108,.023]:[0,.108,.01]
 const socket=new T.Group()
 socket.name='Helmet liner'
 socket.position.fromArray(origin)
 socket.rotation.set(...rot,'YXZ')
 socket.translateY(spearman?.024:.021)
 socket.translateZ(spearman?.024:.019)
 socket.scale.set(veterans[id][8],1.047,1.037)
 socket.translateY(-1.65571*socket.scale.y)
 return socket
}
