// Wire loops, granulation, a ruby cabochon and articulated pearl drops.
// Work in the coordinate system of the portrait socket, with gravity and
// the acceleration of the two lobes integrated separately in world space.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const {sin,cos,PI,ceil,max,exp}=Math
const V=(...v)=>new T.Vector3(...v)
const down=V(0,-1,0),front=V(0,0,1)
function material(bridge,resources,label,settings,shader=''){
 const m=new T.MeshPhysicalMaterial({name:label,...settings})
 bridge.injectGI(m,{sss:0,bounceBoost:1.1,rimSpec:.022})
 if(shader){
  const prev=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|kundala|'+label
  m.onBeforeCompile=function(s,r){
   prev.call(this,s,r)
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',shader+'\n#include <opaque_fragment>')
  }
 }
 resources.remember(m)
 return m
}

function mount(parent,name,geometry,material){
 const o=new T.Mesh(geometry,material)
 o.name=name
 o.userData.portraitPiece='jewellery'
 o.receiveShadow=true
 parent.add(o)
 return o
}
const rubyLight=/* glsl */`
 {
   vec3 v=normalize(vViewPosition);
   vec3 t=refract(-v,normal,1./1.764);
   vec3 l=normalize(mat3(viewMatrix)*uSunDir);
   float f=clamp(dot(v,normal),0.,1.);
   float depth=pow(f,1.63);
   vec3 absorption=exp(-vec3(.81,7.73,5.9)*depth);
   float fire=pow(max(.0,dot(reflect(t,normal),l)),3.9);
   float facet=cos(atan(t.y,t.x+1.e-7)*12.);
   float caustic=pow(max(.0,1.-abs(f-.68)),5.);
   outgoingLight=totalDiffuse*absorption+totalSpecular+
     vec3(.219,.0034,.0096)*(.18+.408*(1.-f)+caustic*(.6+1.6*fire))+
     vec3(.861,.163,.047)*fire*(.67+.23*facet);
 }
`
const pearlLight=/* glsl */`
 {
   float f=saturate(dot(normal,normalize(vViewPosition)));
   vec3 t=vec3(.958,.939,.955)+vec3(.083,.088,.115)*cos(vec3(3.26,.53,2.06)+4.62*f);
   outgoingLight*=t;
   outgoingLight+=vec3(.046,.029,.025)*pow(1.-f,1.42);
 }
`
function wire(){
 const shapes=[]
 const loop=(r,t,y,axis=0)=>shapes.push(new T.TorusGeometry(r,t,10,48).rotateY(axis).translate(0,y,0))
 loop(.00296,.00072,0,.30)
 loop(.00185,.00063,-.00392,1.82)
 loop(.00198,.00046,-.00573,0)
 loop(.00229,.00025,-.00604,.27)
 const band=new T.CylinderGeometry(.00123,.00234,.00187,32)
 shapes.push(band.translate(0,-.00543,0))
 for(let j=0;j<16;j++){
  const t=2*PI*j/16
  shapes.push(new T.SphereGeometry(.000371,10,7).translate(.00214*sin(t),-.00618,.00214*cos(t)))
 }
 shapes.push(new T.CylinderGeometry(.00051,.00024,.00324,18).translate(0,-.01213,0))
 shapes.push(new T.SphereGeometry(.000773,18,12).translate(0,-.01291,0))
 return mergeGeometries(shapes)
}
function lace(){
 const shapes=[new T.TorusGeometry(.00371,.000183,10,72),
   new T.TorusGeometry(.00821,.000185,10,84).translate(0,0,-.00185)]
 const bead=new T.SphereGeometry(.000346,9,6)
 for(let i=0;i<56;i++){
   const t=2*PI*i/56
   shapes.push(bead.clone().translate(.00768*sin(t),.00768*cos(t),-.00142))
 }
 for(let i=0;i<10;i++){
   const t=2*PI*i/10
   shapes.push(new T.SphereGeometry(.000406,9,7).scale(1.,1.,1.56)
    .translate(.00348*sin(t),.00348*cos(t),.00019))
 }
 return mergeGeometries(shapes)
}
function dropSocket(group,side){
 const rotation=new T.Quaternion(),pt=V(),prior=V(),v=V(),lastV=V()
 const bias=V(),a=V(),slope=V(),angle=V(),speed=V(),d=V()
 let stamp=-1
 return t=>{
  const dt=t-stamp
  group.getWorldPosition(pt)
  group.parent.getWorldQuaternion(rotation).invert()
  if(stamp<0||dt<0||dt>.155||prior.distanceToSquared(pt)>.25){
   speed.setScalar(0);lastV.setScalar(0);bias.setScalar(0)
   angle.copy(down).applyQuaternion(rotation)
  }else if(dt>1.e-6){
   v.subVectors(pt,prior).multiplyScalar(1/dt)
   a.subVectors(v,lastV).multiplyScalar(-.42/dt).clampLength(0,26.)
   bias.lerp(a,1-exp(-23*dt));lastV.copy(v)
   slope.copy(bias).addScaledVector(down,9.80665).applyQuaternion(rotation).normalize()
   const steps=ceil(dt*144),h=dt/steps
   // Linearized angular response of a short, damped pendulum.
   for(let k=0;k<steps;k++){
    speed.addScaledVector(d.subVectors(slope,angle),854*h).multiplyScalar(exp(-13*h))
    angle.addScaledVector(speed,h)
   }
  }
  angle.y=0
  angle.x=side*max(-.17,angle.x*side)
  angle.clampLength(0,.829)
  d.copy(angle);d.y=-Math.sqrt(max(.01,1-angle.lengthSq()))
  group.quaternion.setFromUnitVectors(down,d)
  stamp=t
  prior.copy(pt)
 }
}
export function kundala(actor,bridge,resources){
 const model=actor.model,loops=model.getObjectByName('Kundala_•_rope_and_grains')
 const old=model.getObjectByName('Kundala_•_setting')
 if(!loops||!old)return ()=>{}
 const p=loops.geometry.attributes.position
 const active=[]
 const indices=loops.geometry.index
 for(let i=0;i<indices.count;i+=3){
   const k=indices.getX(i)
   if(p.count===3122?k%1561<1257:p.getY(k)>1.6096)
    active.push(k,indices.getX(i+1),indices.getX(i+2))
 }
 // Keep the upper trim. The lower wire, cap and drop now move as one piece.
 loops.geometry.setIndex(active)
 old.visible=false
 const socket=loops.parent
 const gold=material(bridge,resources,'Granulated gold',{color:0xf1b557,metalness:.934,roughness:.235})
 const ruby=material(bridge,resources,'Cabochon',{color:0x920d21,ior:1.764,roughness:.145},rubyLight)
 const nacre=material(bridge,resources,'Nacre',{color:0xffecc7,ior:1.536,roughness:.271},pearlLight)
 const setting=lace(),hook=wire()
 const pearl=new T.SphereGeometry(.00297,40,27)
 const a=pearl.attributes.position
 for(let i=0;i<a.count;i++){
  const y=a.getY(i)/.00297
  const r=.973-.193*y+.042*sin(y*3)
  a.setXYZ(i,r*a.getX(i),a.getY(i)*1.209-.009143,r*a.getZ(i))
 }
 pearl.computeVertexNormals()
 const gem=new T.SphereGeometry(.00349,56,34).scale(1,1,.711)
 const ticks=[]
 for(const side of [-1,1]){
  const y=side>0?.0006:0,z=side>0?-.0038:0
  const jewel=new T.Group()
  jewel.position.set(side*.07382,1.61562+y,.001805+z)
  jewel.quaternion.setFromUnitVectors(front,V(side*.392,.042,.919).normalize())
  socket.add(jewel)
  mount(jewel,'Kundala • ruby',gem,ruby)
  mount(jewel,'Kundala • wire',setting,gold)
  const hinge=new T.Group()
  hinge.position.set(side*.07325,1.60612+y,-.00158+z)
  socket.add(hinge)
  mount(hinge,'Kundala • link',hook,gold)
  mount(hinge,'Kundala • drop',pearl,nacre)
  ticks.push(dropSocket(hinge,side))
 }
 return t=>{if(actor.root.visible)for(const tick of ticks)tick(t)}
}
