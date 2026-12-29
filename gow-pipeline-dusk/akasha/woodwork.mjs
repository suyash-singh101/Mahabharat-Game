// Each wooden piece has a three-dimensional log frame. xy is the cut
// across the trunk, z follows the grain. Growth rings continue over bevels,
// and across end grain even on a hewn segment of the wheel.
import * as T from 'three'
import {Forge,TAU} from '../champions-forge.mjs'
const {sin,cos,round}=Math
const paint=(h,metal,wood=0,trim=0)=>({color:new T.Color(h),mask:[round(metal*255),wood*255,trim*255,0]})
export const finish={
  teak:paint(0x995327,.013,1),padauk:paint(0x813811,.023,1),heart:paint(0x6b3019,.027,1),
  ash:paint(0xaf7542,0,1),rim:paint(0x544f4b,.761),steel:paint(0x827872,.873),
  dark:paint(0x382315,.144),lac:paint(0x85230d,.063),midnight:paint(0x142938,.352),
  gold:paint(0xe9aa54,.838,0,1),brass:paint(0xc48241,.808,0,1),
  bronze:paint(0xa16330,.746),brown:paint(0x58291a,.471),
  light:paint(0xfcd786,.899,0,1),tin:paint(0xd4c593,.764,0,1),thread:paint(0xc2905f,.218)
}
const V=()=>new T.Vector3()
export const part=(n,at)=>Array.from({length:n+1},(_,i)=>at(i/n,i))
export class Carving extends Forge {
 constructor(){super();this.log=null;this.zone=0}
 vertex(p,m,shade=1){
   const i=this.frames.length
   super.vertex(p,m,shade,0)
   if(this.log){
     const [x,y,z]=this.log(...p)
     this.frames[i]=.001*x;this.frames[i+1]=.001*y;this.frames[i+2]=.001*z
   }
 }
 // A turned solid along a local axis. Its silhouette is the supplied
 // section from one end to the other. Angles run around the grain.
 turn(origin,axis,profile,n=24,roll=0,seed=0){
    const y=V().fromArray(axis).normalize()
    const z=(Math.abs(y.z)<.97?V().set(0,0,1):V().set(1,0,0))
    const x=V().crossVectors(y,z).normalize()
    z.crossVectors(x,y)
    const start=this.frames.length
    const q=V(),p=V().fromArray(origin)
    this.grid(n,profile.length,(i,j,u)=>{
       const [t,w,coat,shade=1,r=w,wave=0,order=8]=profile[j]
       const a=TAU*u+roll,b=1+wave*cos(order*a)
       const X=w*b*sin(a),Z=r*b*cos(a)
       q.copy(p).addScaledVector(x,X).addScaledVector(y,t).addScaledVector(z,Z)
       return [q.toArray(),coat,shade]
    },true)
    // End caps and shaft share a frame, including the separate bands.
    for(let k=start/4;k<this.frames.length/4;k++){
      q.fromArray(this.points,3*k).multiplyScalar(1000).sub(p)
      this.frames[4*k]=(q.dot(x)+81+seed*19)*.001
      this.frames[4*k+1]=(q.dot(z)+37+seed*21)*.001
      this.frames[4*k+2]=(q.dot(y)+seed*53)*.001
    }
 }
 // Raised boss with a low rounded shoulder, concentric ring and domed cap.
 stud(p,axis,r,c=finish.gold,n=9){
   this.turn(p,axis,[[-.17*r,.78*r,finish.dark,.56],[0,r,finish.brown,.81],
    [.148*r,1.03*r,c],[.284*r,.827*r,c,1.1],[.425*r,.64*r,c],[.592*r,.319*r,c],
    [.62*r,.004,c]],n)
 }
 build(){
    const group=new T.Group()
    this.attach(group,{material:null},'Carved stock',false)
    return group.children[0].geometry
 }
}
const description=/* glsl */`
 varying vec4 vCut;
 varying vec3 vWrought;
`
export const rathaFinish=/* glsl */`
 uniform sampler2D tTeak;
 uniform vec4 uJoinery;
`
const timber=/* glsl */`
  vec3 logP=vCut.xyz;
  // A small long-wave deviation of the fibre axis, followed by unevenly
  // spaced growth bands and a finer pore structure along the fibres.
  vec2 pith=logP.xy+vec2(.00331*sin(logP.z*12.58+logP.y*19.7),
      .00278*cos(logP.x*29.17+logP.z*7.43));
  float radial=length(pith);
  float ring=radial*142.7+1.264*sin(71.*radial)+.261*cos(156.*radial+logP.z*4.61);
  vec2 uv=vec2((pith.x+.481*pith.y)*4.61,logP.z*2.196);
  vec4 pore=texture2D(tTeak,uv);
  vec4 streak=texture2D(tTeak,uv*vec2(3.61,1.273)+pore.g*.024);
  float growth=pow(.5+.5*cos(6.2831853*ring+pore.r+.264*streak.b),3.)
      *(1.-smoothstep(.14,.74,fwidth(ring)));
  float wood=vWrought.y;
  float gold=vWrought.z;
  float tone=.84*(pore.b-.48)+.49*(streak.b-.51)-.334*(growth-.21);
  float edge=saturate(vRelief.b)*saturate(vRelief.g);
  float damp=smoothstep(.584,.753,length(vRest.yz)+.072*(pore.b-.48))*
      (1.-smoothstep(1.1,1.9,vCut.w));
  vec3 heart=diffuseColor.rgb*max(.214,1.+uJoinery.x*tone);
  heart=mix(heart,vec3(.392,.224,.126),.36*edge);
  vec3 base=mix(diffuseColor.rgb,heart,wood);
  float stain=damp*(1.-smoothstep(.33,.71,pore.a+.41*streak.g-.266*pore.b))*
     (.32+.67*(1.-edge))*uJoinery.z;
  vec3 oxide=vec3(.103,.069,.047)*(.868+.417*pore.b);
  diffuseColor.rgb=mix(base,oxide,stain);
  metalnessFactor=vWrought.x*(1.-stain*.93);
  roughnessFactor=mix(.598+.161*(.53-pore.a),.421-.084*gold-.076*edge,vWrought.x);
  roughnessFactor=clamp(roughnessFactor+stain*.212-.143*damp+.032*growth*wood,.204,.85);
  vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
  vec3 du=cross(dpdy,normal),dv=cross(normal,dpdx);
  float D=dot(dpdx,du);
  vec2 flute=vec2(.371,.102)*(.69*(pore.rg-.5)+.45*(streak.rg-.5));
  float h=.00031*(.86*pore.b+.516*streak.b-.297*growth);
  vec3 taper=sign(D)*(du*(dFdx(h)+dot(dFdx(uv),flute))+
                     dv*(dFdy(h)+dot(dFdy(uv),flute)))/max(1.e-16,abs(D));
  normal=normalize(normal-wood*clamp(taper,vec3(-.462),vec3(.462))*uJoinery.y);
`
export function joinery(){
 const m=new T.MeshStandardMaterial({name:'Teak • chased fittings',side:T.DoubleSide,
     vertexColors:true,metalness:.65,roughness:.49})
 const response=m.userData.joinery=new T.Vector4(1.09,1.071,.846,1.)
 m.customProgramCacheKey=()=> 'ratha.wood'
 m.onBeforeCompile=s=>{
    s.uniforms.uJoinery={value:response}
    s.vertexShader=description+'attribute vec4 finishPaint; attribute vec4 finishFrame;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
         vCut=finishFrame;
         vWrought=finishPaint.rgb;
      `)
    s.fragmentShader=description+rathaFinish+s.fragmentShader.replace('#include <lights_physical_fragment>',
      '\n#ifdef CART_AO\n{'+timber+'}\n#endif\n#include <lights_physical_fragment>')
 }
 return m
}
