// Repeating dies on the armour follow the blank while wear, dust and the
// fibre grain run through the set. Distances below are in metres.
import * as T from 'three'
import {hideNoise,hideMap,hairless} from './hide.mjs'
const declarations=/*glsl*/`
 varying vec4 vSmith;
 varying vec4 vBlank;
 varying vec3 vFlank;
`
const motif=/* glsl */`
 float welt(float x,float r,float w){
  return 1.-smoothstep(max(0.,r-w),r+w,abs(x));
 }
 float blossom(vec2 p,float aa){
   float r=length(p),a=atan(p.y,p.x+.00001);
   float leaf=welt(r-.021-.015*cos(a*6.),.0016,aa);
   float bell=welt(r-.010,.0017,aa);
   return max(leaf,max(bell,.82*welt(r-.042,.0011,aa)));
 }
 float mailRing(vec2 p,float aa){
   vec2 q=fract(p*vec2(52.,91.))-.5;
   float t=length(q*vec2(.016,.012));
   return welt(t-.0057,.0014,aa);
 }
 float damask(vec2 p,float aa){
   vec2 a=mod(p+.068,.136)-.068;
   vec2 b=mod(p,.136)-.068;
   float crossing=welt(abs(a.x)+abs(a.y)-.071,.002,aa);
   float sting=welt(length(b)-.007,.002,aa);
   return max(sting,max(blossom(a,aa),crossing*.83));
 }
`
const paint=/* glsl */`
 {
  vec3 p=vFlank;
  float pixel=length(fwidth(p));
  float focus=1.-smoothstep(.002,.013,pixel);
  float aa=clamp(.38*pixel,.00037,.008);
  int zone=int(vBlank.w+.5);
  float stain=grain3(p*4.73);
  float dye=grain3(p*28.+stain*1.1);
  float tooth=grain3(p*131.)*focus;
  float thread=grain3(p*453.)*(1.-smoothstep(.00048,.0023,pixel));
  float gilt=vSmith.y,iron=vSmith.x;
  float weave=vSmith.z;
  float polished=clamp(iron+gilt,0.,1.);
  float line=0.,trace=0.,relief=0.;
  vec2 st=p.zy;
  if(zone>0&&zone<4){
    st=vBlank.xy*(zone==1?vec2(2.72,1.935):zone==2?vec2(7.616,.493):vec2(8.16,.216));
    line=damask(st,aa);
    float side=abs(vBlank.y-.5);
    if(zone==1){
      float wave=.027*sin(st.x*46.21);
      float edge=abs(st.y-.128-wave)-.012;
      line=max(.64*line,welt(edge,.0035,aa));
      trace=.63*welt(abs(st.y-.128)-.077,.013,aa);
    }else{
      line*=.86;
      trace=welt(side-.336,.022,aa*2.9);
    }
    relief=.432*line+.31*trace;
  }else if(zone==19){
    st=vBlank.xy*vec2(1.36,.816);
    float edge=min(min(st.x,1.36-st.x),min(st.y,.816-st.y));
    float braid=welt(edge-.096,.004,aa);
    line=max(damask(st,aa)*.791,braid);
    trace=welt(edge-.041,.012,aa);
    relief=line*.71+trace*.4;
  }else if(zone==4||zone==5){
    vec2 panel=vBlank.xy;
    float border=max(abs(panel.x),abs(panel.y));
    vec2 a=panel*vec2(.061,.104);
    float r=length(a);
    float angle=atan(a.y,a.x+.000001);
    float gate=1.-smoothstep(.758,.91,border);
    float v=abs(a.y)-.056;
    float curl=abs(a.x)-.019-.014*cos(v*85.);
    float loop=welt(curl,.0018,aa);
    float arch=welt(v+.011-.024*cos(a.x*85.),.002,aa);
    float bloom=blossom(a,aa);
    line=max(welt(border-.72,.019,aa*12.),max(bloom,max(arch,loop)*smoothstep(.027,.058,abs(a.y)))*gate);
    trace=max(welt(border-.85,.046,aa*12.),.76*welt(r-.028-.015*cos(angle*6.),.0016,aa));
    relief=.91*line-.86*trace;
    diffuseColor.rgb*=.733+.15*cos(vBlank.z*15.27)+.268*gate;
  }else if(zone==6){
    float link=mailRing(p.zy,aa),lower=mailRing(p.zy+vec2(.0096,.0055),aa);
    float fill=max(link,lower*.774);
    float thin=1.-smoothstep(.003,.012,pixel);
    relief=fill*2.1*thin;
    diffuseColor.rgb*=mix(.33,.22+fill,thin);
  }else if(zone==8){
    float grain=grain3(p*vec3(2.7,194.,7.9)+dye*1.05);
    diffuseColor.rgb*=vec3(.84,.71,.571)*(.82+grain*.92+.25*stain);
    relief=.44*grain;
  }
  float strands=sin(st.x*4175.+dye*2.)*sin(st.y*5582.+dye*3.);
  strands*=1.-smoothstep(.00046,.0015,pixel);
  float crosshatch=clamp(.24+.56*dye+.42*tooth+.3*thread,0.,1.);
  line*=.244+.756*focus;
  float gold=clamp(line*(.902+.24*tooth)+trace*.294,0.,1.);
  polished=mix(polished,.82,gold);
  vec3 cord=vec3(.625,.354,.104)*(.912+.51*crosshatch);
  diffuseColor.rgb*=1.-trace*.314;
  diffuseColor.rgb=mix(diffuseColor.rgb,cord,gold);
  diffuseColor.rgb*=1.+.3*stain+.24*dye+.08*tooth+weave*(.27*dye+.24*thread+.286*strands);
  metalnessFactor=.89*polished;
  roughnessFactor=mix(.578+.201*weave,.366,polished)+.081*dye+.07*thread;
  if(zone==18){
   float arc=vBlank.x;
   float y=vBlank.y;
   float brown=smoothstep(.21,.54,tooth+.8*dye);
   float mud=(1.-smoothstep(.09,.47,y+.376*dye))*(.28+.69*brown);
   float striation=sin(327.*arc+cos(3.13*y)*1.97+stain*3.7+tooth*2.3)*.05*focus;
   float split=welt(arc-.39-.007*cos(y*23.),.0056,aa*9.)*(1.-smoothstep(.16,.53,y));
   diffuseColor.rgb*=1.+.52*dye+.374*tooth+striation-.574*split;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.069,.034)*(1.+.56*tooth),mud);
   roughnessFactor=.614+.17*dye-.18*mud;
   relief+=striation-.711*split;
  }
  if(zone==15){
    float t=vBlank.z;
    float arc=atan(vBlank.y,vBlank.x);
    float split=sin(arc*166.+t*19.+sin(7.*arc+t*8.)*3.);
    float chalk=grain3(vec3(vBlank.xy*vec2(41.,36.),t*9.));
    float root=1.-smoothstep(.068,.37,t+.052*dye);
    float tip=smoothstep(.57,1.,t);
    float stripe=chalk+.13*split*focus;
    float bone=.67+.08*dye+.082*stripe+.24*tip;
    diffuseColor.rgb=vec3(.939,.817,.601)*bone*mix(vec3(1.),vec3(.63,.46,.254),root);
    roughnessFactor=.332+.146*root-.086*tip+.052*dye+.074*stripe;
    metalnessFactor=0.;
    relief+=.18*stripe;
  }
  if(zone==16){
    float arc=atan(vBlank.y,vBlank.x)/6.2831853;
    float g=abs(vBlank.z);
    vec2 p=vec2(fract(14.*arc)-.5,vBlank.z);
    float px=clamp(aa*14.,.002,.031);
    float die=welt(abs(p.y)-.083*cos(6.2831853*p.x),.027,px);
    float trim=welt(g-.199,.013,px);
    float mark=welt(length(p*vec2(.49,1.))-.076,.021,px);
    float filigree=max(mark,max(die,trim))*focus;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.872,.539,.201),.72*filigree);
    diffuseColor.rgb*=1.-.54*welt(g-.251,.021,px);
    relief+=filigree;
    metalnessFactor=.856;
    roughnessFactor=.353+.128*dye-.069*filigree;
  }
  if(zone==10){
   vec2 uv=vBlank.xy-vec2(-.0013,.0004);
   float r=length(uv),angle=atan(uv.y,uv.x+.00001);
   float fibre=sin(angle*53.+r*415.)*.52+cos(angle*101.-r*1891.)*.42;
   float pupil=smoothstep(.0046,.0057,r)*(1.-smoothstep(.0081,.0106,r));
   float limbal=smoothstep(.0138,.0183,r);
   diffuseColor.rgb=mix(vec3(.0019,.0011,.0009),vec3(.116,.036,.0092),pupil*(.882+.26*fibre));
   diffuseColor.rgb+=vec3(.084,.055,.042)*limbal;
   roughnessFactor=.096;
   metalnessFactor=0.;
  }
  if(zone==11){
   diffuseColor.rgb=vec3(.074,.013,.009);
   roughnessFactor=.154;metalnessFactor=0.;
  }
  relief+=weave*(.4*strands+.52*thread+.7*tooth)+.32*tooth;
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float det=dot(a,dx);
  vec3 slope=sign(det)*(a*dFdx(relief)+b*dFdy(relief))/max(1.e-11,abs(det));
  normal=normalize(normal-clamp(slope*.00126*focus,vec3(-.42),vec3(.42)));
  if(zone==9||zone==13){
   float mul=clamp(dot(diffuseColor.rgb,vec3(.18,.72,.10))/.079,.176,1.22);
   ${hairless}
   diffuseColor.rgb*=mul;
  }
 }
`
export function gilt(tower=false){
 const material=new T.MeshStandardMaterial({name:tower?'Yutha • Kuru royal litter':'Gaja • chased bronze',vertexColors:!tower,side:T.DoubleSide,roughness:.51,metalness:.34})
 material.customProgramCacheKey=()=>tower?'gaja.palace':'gaja.engrave'
 material.onBeforeCompile=s=>{
  s.uniforms.uCallus=hideMap
  if(!tower)s.vertexShader=declarations+'attribute vec4 finishPaint; attribute vec4 finishFrame;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vSmith=finishPaint;
   vBlank=finishFrame;
   vFlank=position;
  `)
  else s.vertexShader=declarations+s.vertexShader
  s.fragmentShader=declarations+hideNoise+motif+s.fragmentShader.replace('#include <lights_physical_fragment>',paint+'\n#include <lights_physical_fragment>')
 }
 return material
}
