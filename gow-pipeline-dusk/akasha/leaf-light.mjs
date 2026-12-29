import * as T from 'three'
import {cloudLight} from './shelf.mjs'

// Sway at the attachment point, with an independent torsional response
// about the midrib. The blade rotates rigidly round its own petiole.
const air=/* glsl */`
 attribute vec4 aPivot,aRib;
 uniform float uTime;
 uniform float bendGain;
 vec3 rotateBlade(vec3 p,vec3 axis,float c,float s){
  return c*p+s*cross(axis,p)+(1.-c)*axis*dot(axis,p);
 }
 vec3 moveLeaf(vec3 p,inout vec3 normalAt){
  vec3 origin=instanceMatrix[3].xyz;
  float u=.716*origin.x-.43*origin.z+.322*origin.y;
  float band=.54+.31*sin(u+.63*uTime)+.15*cos(dot(origin.xz,vec2(.45,.73))+uTime*1.41);
  float beat=2.1*u+uTime*3.81;
  float tip=13.2*aPivot.w;
  float sweep=sin(beat)+.54*cos(.763*beat+u+uTime*2.37);
  float flutter=sin(tip+10.416*uTime+u)+.52*sin(tip*2.16+uTime*16.94+u);
  if(aRib.w>=0.){
   float angle=flutter*bendGain*(.114+.243*band);
   float c=cos(angle),s=sin(angle);
   p=aPivot.xyz+rotateBlade(p-aPivot.xyz,aRib.xyz,c,s);
   normalAt=rotateBlade(normalAt,aRib.xyz,c,s);
  }
  mat3 m=mat3(instanceMatrix);
  float h=clamp(p.z,0.,1.091);
  vec3 force=vec3(-.124-.105*sweep,.062*sin(beat-1.71*h),.057*band+.053*cos(1.352*beat));
  vec3 shift=transpose(m)*force*inversesqrt(max(.01,dot(m[2],m[2])));
  float sway=h*h*band*bendGain;
  normalAt.z-=dot(shift,normalAt)*2.*h*band*bendGain;
  return p+sway*shift;
 }
`
const vertex=/* glsl */`
 ${air}
 varying vec3 vPigment,vLeaf,vAxis,vPoint;
 varying vec4 vPaper;
 void main(){
  vec3 n=normal;
  vec3 p=moveLeaf(position,n);
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
  vec3 axis=mat3(modelMatrix*instanceMatrix)*aRib.xyz;
  vLeaf=normalize(mat3(modelMatrix*instanceMatrix)*n);
  vAxis=normalize(axis);
  vPoint=w.xyz;
  vPigment=color*instanceColor;
  vPaper=vec4(uv,aRib.w,aPivot.w);
  gl_Position=projectionMatrix*viewMatrix*w;
 }
`
const fragment=/* glsl */`
 uniform sampler2D patra,tLeafDepth;
 uniform highp sampler3D uProbeVolume;
 uniform mat4 leafShadow;
 uniform float uTime,hasSun;
 uniform vec3 uSunDir;
 uniform vec4 tone;
 ${cloudLight}
 varying vec3 vPigment,vLeaf,vAxis,vPoint;
 varying vec4 vPaper;
 float sunlit(vec3 w){
  vec3 p=(leafShadow*vec4(w,1.)).xyz;
  if(hasSun<.5||any(lessThan(p,vec3(.002)))||any(greaterThan(p,vec3(.998))))return .6;
  float delta=.87/float(textureSize(tLeafDepth,0).x);
  vec4 z;
  z.x=textureLod(tLeafDepth,p.xy+vec2(-.88,.13)*delta,.0).r;
  z.y=textureLod(tLeafDepth,p.xy+vec2(-.21,-.87)*delta,.0).r;
  z.z=textureLod(tLeafDepth,p.xy+vec2(.87,-.16)*delta,.0).r;
  z.w=textureLod(tLeafDepth,p.xy+vec2(.18,.89)*delta,.0).r;
  z-=p.z;
  #ifdef USE_REVERSED_DEPTH_BUFFER
   z=-z;
  #endif
  return dot(smoothstep(vec4(-.00049),vec4(-.00012),z),vec4(.25));
 }
 void main(){
  vec3 n=normalize(vLeaf),e=normalize(cameraPosition-vPoint);
  bool twig=vPaper.z<-.4;
  vec2 tile=vec2(mod(vPaper.z,4.),floor(vPaper.z*.25));
  vec2 uv=(tile+(.5+(vPaper.xy-.5)*.96484375))*vec2(.25,.5);
  vec4 material=texture2D(patra,uv);
  vec3 pigment=vPigment;
  float pale=material.a;
  float thick=material.b;
  if(!twig){
   vec3 t=normalize(cross(n,vAxis)+vec3(.00001));
   vec3 b=normalize(cross(t,n));
   n=normalize(n+tone.w*(material.r-.5)*t+tone.w*(material.g-.5)*b);
   pigment*=mix(vec3(1.),vec3(2.41,.701,.38),pale)*(.29+1.45*thick);
   // Silt stays on the waxy upper surface between showers.
   float grit=(.139+.254*pale)*(.63+.37*n.y);
   pigment=mix(pigment,pigment.g*vec3(.887,.747,.457),grit);
   pigment=mix(pigment,vec3(.109,.072,.038),.067*grit);
   pigment+=smoothstep(.68,1.,thick)*vec3(.055,.051,.022);
  }
  float underside=step(dot(n,e),0.);
  n*=1.-2.*underside;
  float f=dot(n,uSunDir);
  float glancing=pow(max(.0,dot(-e,uSunDir)),6.);
  float visibility=sunlit(vPoint);
  vec3 light=fieldLight(vPoint)*vec3(1.81,1.151,.541)*tone.x;
  vec3 indirect=mix(vec3(.163,.121,.094),vec3(.294,.398,.566),.5+.5*n.y);
  vec3 reflected=pigment*(indirect*tone.y+light*(.091+.909*visibility)*max(f,.0));
  if(!twig){
   // The waxed upper surface reflects a tight lobe. Light crossing the
   // blade is filtered by the mesophyll; thicker veins transmit less.
   float vein=smoothstep(.577,.964,thick);
   vec3 transmission=vec3(.92,.982,.425)*(1.-.81*vein);
   float opposite=clamp(.18-.82*f,0.,1.);
   float forward=.39+.73*glancing;
   reflected+=tone.z*pigment*transmission*(light*(.156+visibility)*opposite*forward+vec3(.083,.124,.131));
   reflected*=1.-.11*underside;
   vec3 h=normalize(e+uSunDir);
   float ph=clamp(dot(e,h),0.,1.);
   float rough=.354+.10*underside+.091*pale+.062*vPaper.w;
   float m=rough*rough;
   float a=m*m,nh=max(0.,dot(n,h));
   float l=nh*nh*(a-1.)+1.;
   float D=a/(3.14159*l*l);
   float F=.037+.961*pow(1.-ph,5.);
   float gg=.27/(.16+.84*max(.0,dot(n,e)));
   reflected+=light*F*D*gg*visibility*smoothstep(.0,.24,f);
   reflected+=vec3(.051,.069,.117)*(.43+.57*n.y)*(.037+.75*pow(1.-max(.0,dot(n,e)),4.));
  }
  gl_FragColor=vec4(reflected,1.);
 }
`
export function leafLight(clock,solar,light,texture){
 const common={uTime:clock,bendGain:{value:1}}
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.customProgramCacheKey=()=> 'banyan.shoot'
 depth.onBeforeCompile=s=>{
  Object.assign(s.uniforms,common)
  s.vertexShader=air+s.vertexShader.replace('#include <begin_vertex>','vec3 shade=normal;vec3 transformed=moveLeaf(position,shade);')
 }
 const u={...light.userData.shelf,...common,tLeafDepth:{value:null},hasSun:{value:0},
   uSunDir:{value:solar},patra:{value:texture},leafShadow:{value:light.shadow.matrix},
   tone:{value:new T.Vector4(1.01,1.2,1.4,1.84)}}
 const shader=new T.ShaderMaterial({name:'Fig leaves',vertexColors:true,side:T.DoubleSide,
  uniforms:u,vertexShader:vertex,fragmentShader:fragment})
 shader.userData.leafResponse=u.tone.value
 shader.onBeforeRender=()=>{
  const map=light.shadow.map?.depthTexture
  u.tLeafDepth.value=map??null
  u.hasSun.value=map&&map.compareFunction==null?1:0
 }
 return {shader,depth}
}
