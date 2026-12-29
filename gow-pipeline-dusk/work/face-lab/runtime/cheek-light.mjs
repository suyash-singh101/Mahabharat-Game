// Private skin material only. Keep the host shadow maps, light and
// receiver-plane correction. Integrate transmission over the jaw pad in
// millimetres, with no dependence on the viewing angle or frame index.
import {ShaderChunk,Vector4} from 'three'
const padVertex=/* glsl */`
  vFacePad=vec4(transformedNormal,0.);
  if(facePad.w>.0001){
    vec3 dir=facePad.xyz;
    #ifdef USE_SKINNING
      dir=mat3(skinMatrix)*dir;
    #endif
    vFacePad=vec4(normalize(normalMatrix*dir),facePad.w);
  }
`
const tone=/* glsl */`
  // Reduce the low-frequency band under the chin. Preserve the local
  // contrast of the source albedo as well as the fine material normals.
  #ifdef USE_MAP
  {
   float y=1655.71-portRest.y,x=abs(portRest.x),z=portRest.z;
   vec3 skin=textureLod(map,vMapUv,3.8).rgb;
   // The baked mandibular shade has a hard cut within one atlas island.
   // Follow the exterior surface in fitted millimetres, including the
   // curved ramus and both slopes of the chin as the jaw articulates.
   float path=101.6-.0105*x*x;
   float h=y-path;
   float strip=smoothstep(6.,18.,x)*(1.-smoothstep(44.,57.,x))*
     smoothstep(27.,48.,z)*(1.-smoothstep(81.,91.,z))*
     smoothstep(-15.,-3.,h)*(1.-smoothstep(6.,20.,h))*flEnabled;
   if(strip>.0001){
     // Suppress the lighting edge in the pigment, retaining skin grain
     // along the direction of the jaw. Live relief, normal and lighting
     // are evaluated separately on top of this estimate.
     vec3 wide=textureLod(map,vMapUv,5.72).rgb;
     vec3 fine=textureLod(map,vMapUv,1.27).rgb;
     vec3 rgb=diffuseColor.rgb/max(vec3(.001),diffuse);
     vec2 d=vec2(1.,-sign(portRest.x)*.704)/2048.;
     vec3 a=textureLod(map,vMapUv-d*5.,1.43).rgb;
     vec3 b=textureLod(map,vMapUv+d*5.,1.43).rgb;
     vec3 tang=clamp((fine-.5*(a+b))/max(fine,vec3(.058)),vec3(-.155),vec3(.155));
     vec3 grain=clamp((rgb-fine)/max(fine,vec3(.058)),vec3(-.098),vec3(.098));
     // Use colour from the same jaw above the band to supply the
     // missing hue, without borrowing colour across the lip or chin.
     vec2 transfer=vMapUv-vec2(0.,clamp(.017+.0021*h,.006,.035));
     vec3 clear=textureLod(map,transfer,4.78).rgb;
     vec3 blend=mix(wide,clear,.61);
     vec3 base=blend*(1.+tang*.46+grain*.58);
     diffuseColor.rgb=mix(diffuseColor.rgb,base*diffuse,strip*min(1.,flFinish.y));
   }
   float lower=smoothstep(72.,86.,y)*(1.-smoothstep(105.,118.,y))*
     smoothstep(35.,56.,z)*(1.-smoothstep(85.,94.,z));
   float dark=1.-smoothstep(.243,.507,skin.r);
   float under=lower*flFinish.y*dark*flEnabled*(1.-strip);
   float mid=flPad()*flTint.z;
   float shade=1.-smoothstep(.218,.547,skin.r);
   diffuseColor.rgb*=exp2(vec3(.31,.368,.389)*mid*shade);
   diffuseColor.rgb*=exp2(vec3(.554,.527,.493)*under);
  }
  #endif
`
const scatter=/* glsl */`
    // The wide lobe follows the cheek pad. The moving normal detail
    // stays in the specular lobes and the smaller green and blue lobes.
    float localStrength=flEnabled*flFinish.x*vFacePad.w;
    vec3 avgN=normalize(mix(baseN,vFacePad.xyz,localStrength));
    float broad=dot(avgN,l);
`
const rolloff=/* glsl */`
     // Smooth only the grazing transition of the diffuse response.
     vec3 width=vec3(.316,.233,.17);
     vec3 transition=.5*(vec3(broad)+sqrt(vec3(broad*broad)+width*width));
     vec3 minimumLobe=transition*vec3(.946,.903,.857);
     tissue.rgb=mix(tissue.rgb,max(tissue.rgb,minimumLobe),flEnabled*vFacePad.w*flFinish.z);
`

const transport=/* glsl */`
float flScatterZone(){
  vec2 d=vec2(abs(portRest.x),1655.71-portRest.y);
  float pad=smoothstep(14.,41.,d.y)*(1.-smoothstep(91.,122.,d.y));
  float border=smoothstep(9.,33.,d.x+smoothstep(63.,88.,d.y)*32.);
  float flank=smoothstep(26.,60.,d.x)*smoothstep(-16.,11.,d.y)*(1.-smoothstep(24.,48.,d.y));
  return flSpread.x*max(pad*border,flFinish.w*flank)*smoothstep(-8.,34.,portRest.z)*(1.-smoothstep(61.,78.,d.x));
}
`
const near=/* glsl */`
   float zone=flScatterZone();
   if(zone>.002){
    vec2 footprint=texel*min(flSpread.y*.001/innerUnit,19.);
    vec2 arm=vec2(.89611,.44383);
    float sum=0.;
    for(int i=0;i<16;i++){
      vec2 t=arm*footprint*sqrt(-2.*log((float(i)+.5)/16.));
      vec3 g=vec3(t,dot(slope,t));
      sum+=texture(innerDepth,q+g)+texture(innerDepth,q-g);
      arm=spin*arm;
    }
    light=mix(light,sum/32.,zone);
   }
`
const wide=/* glsl */`
      float zone=flScatterZone();
      if(zone>.002){
        vec2 footprint=min(vec2(4.),size*flSpread.z*(.001/28.98));
        vec2 arm=vec2(.89611,.44383);
        const mat2 flGolden=mat2(-.73736888,.67549029,-.67549029,-.73736888);
        float sum=0.;
        for(int i=0;i<8;i++){
          vec2 r=arm*footprint*sqrt(-2.*log((float(i)+.5)/8.));
          sum+=kuraLit1(depths,p,q.z,slope,r)+kuraLit1(depths,p,q.z,slope,-r);
          arm=flGolden*arm;
        }
        lit=mix(lit,sum/16.,zone);
        kuraCloseBlocker*=1.-zone*flSpread.w;
      }
`
// Both the host and the lab have vascular response. Dampen the
// overlap over the mobile pad, outside the lid and nose attachments.
const balance=/* glsl */`
 float flPad(){
   vec2 xy=vec2(abs(portRest.x),1655.71-portRest.y);
   vec2 q=(xy-vec2(31.,26.))/vec2(23.,21.);
   return flEnabled*exp(-dot(q,q)*.64)*smoothstep(10.,21.,xy.x)*
     smoothstep(4.,14.,xy.y)*(1.-smoothstep(39.,56.,xy.y))*smoothstep(36.,66.,portRest.z);
 }
`
export function patch(s,u,f={value:new Vector4(.76,1,.72,.61)},t={value:new Vector4(.51,.62,.45,.48)}){
 s.uniforms.flSpread=u
 s.uniforms.flTint=t
 s.uniforms.flFinish=f
 s.vertexShader='attribute vec4 facePad;varying vec4 vFacePad;\n'+s.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>'+padVertex)
 s.fragmentShader='uniform vec4 flSpread,flFinish,flTint;varying vec4 vFacePad;\n#define flEnabled step(.001,flSpread.x)\n'+s.fragmentShader
   .replace('varying vec3 portRest;','varying vec3 portRest;'+balance)
   .replace('vec3(1.052,.783,.781),flush);','vec3(1.052,.783,.781),flush*(1.-flTint.x*flPad()));')
   .replace('vec3(.704,.566,.49),stain);','vec3(.704,.566,.49),stain*(1.-flTint.w*flPad()));')
   .replace('exp2(flush*vec3(.125,-.21,-.152)', 'exp2((1.-flTint.y*flPad())*flush*vec3(.125,-.21,-.152)')
   .replace('#include <map_fragment>','#include <map_fragment>'+tone)
   .replace('float broad=dot(baseN,l);',scatter)
   .replace('tissue.rgb=max(tissue.rgb,vec3(0.));','tissue.rgb=max(tissue.rgb,vec3(0.));'+rolloff)
 const chunk=ShaderChunk.shadowmap_pars_fragment
 const legacyCall='kuraSunVisibility = min(distant, mix(1.0, lit, coverage * intensity));'
 const currentCall='float fieldVis = mix(1.0, lit, coverage * intensity);'
 if(!chunk.includes('light*=.125;'))return
 let local=null
 if(chunk.includes(legacyCall)){
   local=transport+chunk.replace('light*=.125;','light*=.125;'+near).replace(legacyCall,wide+legacyCall)
 }else if(chunk.includes(currentCall)&&chunk.includes('kuraLit1(')){
   const idx=chunk.lastIndexOf(currentCall)
   local=transport+(chunk.slice(0,idx)+wide+chunk.slice(idx)).replace('light*=.125;','light*=.125;'+near)
 }
 if(!local)return
 local=local.replace('max(kuraCloseBlocker,previousVisibility-kuraSunVisibility)','max(kuraCloseBlocker,(1.-zone*flSpread.w)*(previousVisibility-kuraSunVisibility))')
 s.fragmentShader=s.fragmentShader.replace('#include <shadowmap_pars_fragment>',local)
}
