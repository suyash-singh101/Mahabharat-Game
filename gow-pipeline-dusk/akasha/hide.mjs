import * as T from 'three'
import {loadGpuTexture} from './ktx2.mjs'
export const hideMap={value:null}
export async function sampleHide(){
 const tex=await loadGpuTexture('/gow-pipeline-dusk/assets/Akasha/Callus.png',t=>{
  t.wrapT=t.wrapS=T.RepeatWrapping
  t.flipY=false;t.anisotropy=4
 })
 hideMap.value=tex
}
// Elephant wrinkles use rest space. Relief is differentiated after skinning,
// so a fold foreshortens with its own patch of skin through the trunk curl.
export const hideNoise=/* glsl */`
 uniform sampler2D uCallus;
 float ivoryHash(vec3 p){
  p=fract(p*vec3(.11319,.12549,.10697));
  p+=dot(p,p.zyx+19.1);
  return fract(p.x*(p.y+p.z));
 }
 float grain3(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  const vec2 t=vec2(0.,1.);
  return mix(mix(mix(ivoryHash(i),ivoryHash(i+t.yxx),f.x),mix(ivoryHash(i+t.xyx),ivoryHash(i+t.yyx),f.x),f.y),
   mix(mix(ivoryHash(i+t.xxy),ivoryHash(i+t.yxy),f.x),mix(ivoryHash(i+t.xyy),ivoryHash(i+t.yyy),f.x),f.y),f.z)-.5;
 }
`

// A common field for sculpt, orbital patches and the trunk. Gradients
// cross UV seams in bind space. The thin ears depigment in constellations.
export const hairless=/* glsl */`
 vec3 du=dFdx(p),dv=dFdy(p);
 vec3 plane=abs(cross(du,dv));
 plane/=max(1.e-16,max(plane.x,max(plane.y,plane.z)));
 plane=plane*plane;
 plane/=max(.0001,plane.x+plane.y+plane.z);
 float broad=grain3(p*3.9);
 float toothG=grain3(p*27.2);
 vec3 uvw=(p+vec3(.035,-.006,.009)*broad)*2.314815;
 vec4 tx=texture2D(uCallus,uvw.zy+vec2(.45,.16));
 vec4 ty=texture2D(uCallus,uvw.xz);
 vec4 tz=texture2D(uCallus,uvw.xy+vec2(.26,.43));
 vec2 pad=plane.x*tx.ba+plane.y*ty.ba+plane.z*tz.ba;
 vec3 strength=plane.x*vec3(0.,tx.g-.5,tx.r-.5)+plane.y*vec3(ty.r-.5,0.,ty.g-.5)+plane.z*vec3(tz.rg-.5,0.);
 float ear=smoothstep(.47,.852,abs(p.x))*smoothstep(1.12,1.42,p.z)*smoothstep(1.541,2.208,p.y);
 float nose=smoothstep(2.068,2.341,p.z);
 float pink=smoothstep(.552,.79,pad.x+.338*toothG+.23*broad);
 float sunspot=pink*min(1.,.176+ear+(.61+.19*broad)*nose);
 vec3 hide=mix(vec3(.103,.09,.081),vec3(.376,.201,.133),sunspot);
 float sand=1.-smoothstep(.035,.634,p.y+broad*.23+.09*toothG);
 float oil=smoothstep(.341,.721,toothG+.75*broad+.28*pad.x);
 float mud=(1.-smoothstep(.11,.43,p.y))*smoothstep(.31,.68,pad.x+.23*broad);
 hide=mix(hide,vec3(.166,.118,.076),sand*.68);
 hide=mix(hide,vec3(.041,.024,.017),mud*.68);
 diffuseColor.rgb=hide*(1.+.47*broad+.28*toothG+1.417*(pad.y-.459)+.133*(pad.x-.43));
 roughnessFactor=.761+.056*toothG+.167*(pad.y-.48)-.133*oil-.271*mud;
 metalnessFactor=0.;
 vec3 aU=dFdx(-vViewPosition),aV=dFdy(-vViewPosition);
 vec3 bu=cross(aV,normal),bv=cross(normal,aU);
 float area=dot(aU,bu);
 vec3 grad=sign(area)*(bu*dot(du,strength)+bv*dot(dv,strength))/max(1.e-13,abs(area));
 normal=normalize(normal-clamp(grad*1.167,vec3(-.773),vec3(.773)));
`
export const hideFinish=/* glsl */`
 {
  vec3 p=vGaja;
  float value=dot(diffuseColor.rgb,vec3(.234,.679,.087));
  ${hairless}
  float relief=mix(1.,clamp(pow(max(.012,value)*12.2,.18),.674,1.3),.41);
  diffuseColor.rgb*=relief;
 }
`
