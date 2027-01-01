import * as T from 'three'
import {bundle,strandLight,strandSky} from './fibre-light.mjs'

// Follow the groom in the same skinned frame in all passes. Reflection
// depends on the axial tangent. The strips give coverage and a soft
// estimate of the bulk normal of the lock, not a flat ribbon highlight.
const filament=/*glsl*/`
 hairAxis=comb*inversesqrt(max(1.e-21,dot(comb,comb)));
 vec3 view=normalize(vViewPosition);
 vec3 tube=view-hairAxis*dot(view,hairAxis);
 tube*=inversesqrt(max(1.e-13,dot(tube,tube)));
 vec3 normalToHair=normalize(normal-.987*hairAxis*dot(normal,hairAxis));
 normal=normalize(mix(tube,normalToHair,.492));
 float lane=vFilament.x;
 float distance=vFilament.y;
 float seed=vFilament.z;
 asymmetry=sin(seed*26.8+distance*23.+sin(seed*38.+distance*15.));
 float part=lane+.00048*asymmetry;
 float line=part*3316.+1.1*sin(42.*distance+seed*3.2+lane*246.);
 float stripe=part*10981.+1.39*sin(71.*distance+seed*4.25+lane*411.);
 streak=.75*sin(line)*(1.-smoothstep(1.44,4.,fwidth(line)));
 streak+=.57*sin(stripe)*(1.-smoothstep(1.41,4.,fwidth(stripe)));
 spread=.003+.0071*smoothstep(.0004,.0061,fwidth(lane));
 float chord=lane*1165.+.47*sin(seed*7.61+distance*43.);
 float inner=sin(chord)*(1.-smoothstep(1.44,3.93,fwidth(chord)));
 streak+=.741*inner;
 float fibre=1.+.271*streak+.171*asymmetry;
 density=1.-pow(escape,4.)*.839;
 absorber=.697+.186*asymmetry+.538*smoothstep(.021,.145,diffuseColor.r);
 diffuseColor.rgb*=fibre*(.266+.594*escape);
 roughnessFactor=.625+.047*asymmetry+.058*streak;
`
export function horsehair(white,gi){
 const m=new T.MeshStandardMaterial({name:'Equine • locks',roughness:.654,vertexColors:true,side:T.DoubleSide})
 m.customProgramCacheKey=()=> 'mane.filament.4.'+Number(white)
 m.onBeforeCompile=s=>{
   s.uniforms.uWaveShine={value:white?.838:.933}
   s.uniforms.uCurl={value:new T.Vector4(.793,.56,.477,1)}
   s.vertexShader=`
    attribute vec4 yarn;
    attribute vec2 pull;
    varying vec3 comb,vFilament;
    varying float escape;
   `+s.vertexShader.replace('#include <skinnormal_vertex>',`
    #include <skinnormal_vertex>
    comb=mat3(modelViewMatrix)*mat3(skinMatrix)*vec3(pull,1.);
    vFilament=yarn.xyz;
    escape=yarn.w;
   `)
   const paths=white?strandLight
     .replace('vec3(.0162,.0093,.0057)','vec3(.042,.039,.037)')
     .replace('vec3(.173,.078,.037)','vec3(.29,.267,.211)'):strandLight
   s.fragmentShader=bundle+'varying vec3 vFilament;\n'+s.fragmentShader
     .replace('#include <lights_physical_pars_fragment>',paths)
     .replace('#include <lights_physical_fragment>',filament+'\n#include <lights_physical_fragment>')
     .replace('#include <aomap_fragment>',strandSky)
 }
 gi?.injectGI(m,{bounceBoost:.9,rimSpec:.021})
 return m
}
