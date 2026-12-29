import {MeshPhysicalMaterial,Color} from 'three'
// Preserve the supplied atlas, topology and two arches. Derive transmission
// from the opening in front of each fragment and the moving incisal edge.
// All lengths below are in the same millimetres as the socket and lip solve.
const vary=/* glsl */`
varying vec3 flOral,flStart;
varying float flJaw;
uniform vec4 flMouth;
`
const functions=/* glsl */`
uniform vec4 flLip[21];
float flZone(float d){return exp(-d*d);}
vec4 flOpening(float x){
 float u=clamp(x*.5+10.,0.,19.999);
 int i=int(u);
 return mix(flLip[i],flLip[i+1],fract(u));
}
float flIncisal(vec2 p,float bottom){
 float u=abs(p.x+.142);
 float border=mix(62.411-.69*flZone((u-8.82)/1.27)-.533*flZone(u/.892)
                  -.487*smoothstep(8.7,11.64,u),61.383+.757*flZone(u/2.9),bottom);
 return (p.y-border)*mix(-1.,1.,bottom);
}
`
const exposure=/* glsl */`
     float x=abs(flOral.x),y=flOral.y,z=flOral.z;
     vec4 seam=flOpening(flOral.x);
     float height=clamp(seam.y-seam.x,0.,18.);
     float fromTop=y-seam.x;
     float fromBottom=seam.y-y;
     float side=1.-smoothstep(7.,23.,x);
     float frontal=smoothstep(50.,81.,z);
     float lightCone=smoothstep(.0,9.75,height);
     float shade=mix(.173,1.,side)*mix(.36,1.,lightCone)*mix(.32,1.,frontal);
     float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
     // The nearer lip casts the stronger penumbra. The gap has already
     // been projected by the two material sheets this frame.
     float cavity=.66+.34*smoothstep(-.38,3.31,min(fromTop,fromBottom));
     vec3 bounce=diffuseColor.rgb*vec3(.193,.147,.112);
     vec3 lit=min(outgoingLight,vec3(1.52))*.48+bounce;
`
const enamel=/* glsl */`
     float bottom=flJaw;
     float sx=flStart.x+.128,dx=abs(sx),yy=flStart.y;
     float phi=flIncisal(flStart.xy,bottom);
     float aa=max(.04,length(fwidth(flStart.xy)));
     float second=mix(8.66,5.47,bottom)-.11*sign(sx)+.052*phi;
     float third=mix(14.73,10.77,bottom)-.25*sign(sx)+.031*phi;
     float dist=min(dx,min(abs(dx-second),abs(dx-third)));
     float fissure=flZone(dist/(.144+aa*.44));
     float turn=flZone(dist/.746);
     float fade=1.-smoothstep(4.94,10.04,phi);
     float rim=flZone((phi-.13)/(.734+.23*aa));
     float neck=1.-smoothstep(.21,5.53,phi);
     float lobe=.12*flZone((dx-3.85)/2.78)+.14*flZone((dx-10.6)/1.7);
     float band=.013*sin(3.27*sx+1.64*phi)+.009*sin(7.21*sx+.51*phi)+.035*sin(.78*sx+.74*phi);
     float bright=(.82+.085*neck+lobe+band)*(.604+.512*facing);
     bright*=1.-fade*(.314*fissure+.228*turn);
     // A thin blue-grey incisal edge over warm dentin. Restrict bright
     // facets near the gum line and under the overhanging lip.
     vec3 tooth=lit*mix(vec3(.929,.89,.857),vec3(.911,1.016,1.154),neck);
     tooth=tooth*bright*(1.-.27*rim)+vec3(.008,.01,.014)*rim;
     vec2 inter=vec2(dx-3.83+.592*sign(sx),phi-2.83);
     float curve=flZone((inter.x+.112*inter.y)/1.451)*flZone(inter.y/2.142);
     float wet=1.-smoothstep(.09,.512,aa);
     tooth+=vec3(.028,.028,.024)*curve*(.6+.4*wet);
     float upper=mix(smoothstep(-.78,2.18,fromTop),smoothstep(-1.4,2.94,fromBottom),bottom);
     float gleam=flZone((phi-1.56)/.611)*flZone((dx-2.48)/2.44);
     tooth+=vec3(.026,.026,.024)*gleam*upper*(1.-turn);
     outgoingLight=tooth*cavity*shade*(.52+.48*upper)*(1.-.47*bottom);
`
const dorsum=/* glsl */`
     vec2 q=vec2(flStart.x,flStart.y-.8*(flStart.z-63.));
     float aa=max(.047,length(fwidth(q)));
     float fine=1.-smoothstep(.09,.514,aa);
     float midline=flZone((q.x+.16*sin(.718*q.y))/.839);
     float grain=sin(dot(q,vec2(14.21,9.11))+.93*sin(q.x*11.))*.46+
                 cos(dot(q,vec2(-9.78,13.08))+.91*sin(q.y*17.62))*.54;
     float tongueFront=clamp((y-62.13+.0086*x*x)*.243,0.,1.);
     float shadeTeeth=mix(.368,1.,smoothstep(-.18,5.6,y-63.38+.026*x*x));
     shadeTeeth*=.79+.21*smoothstep(56.,72.,z);
     float ridge=flZone((z-72.661)/2.034);
     float sheen=grain*grain*ridge*tongueFront*fine;
     vec3 tongue=(lit*vec3(1.21,.693,.687)+vec3(.013,.0018,.0016)*tongueFront)*
       (.819+.24*facing-.224*midline+.144*grain*fine);
     tongue+=vec3(.035,.024,.023)*sheen;
     outgoingLight=tongue*cavity*shade*shadeTeeth;
`
export function oral(mesh,u){
 const tooth=!/tongue/i.test(mesh.name)
 const src=mesh.material
 const m=new MeshPhysicalMaterial({name:tooth?'Incisors':'Tongue',map:src.map,
   vertexColors:src.vertexColors,side:src.side,color:new Color(1.,.986,.98),
   roughness:tooth?.383:.491,ior:tooth?1.51:1.38,specularIntensity:tooth?.467:.38,
   envMapIntensity:.59})
 m.customProgramCacheKey=()=>tooth?'face-lab-enamel-3':'face-lab-dorsum-3'
 m.onBeforeCompile=s=>{
   s.uniforms.flPlacement={value:mesh.position}
   s.uniforms.flMouth=u.flMouth;s.uniforms.flLip=u.flLip
   s.vertexShader=vary+'uniform vec3 flPlacement; attribute vec3 mouthRest; attribute float mouthArc;\n'+s.vertexShader
   .replace('#include <defaultnormal_vertex>',`
     float theta=flMouth.x*.15923074;
     float tilt=theta*mouthArc;flJaw=mouthArc;
     float cw=cos(tilt),sw=sin(tilt);
     objectNormal.yz=mat2(cw,sw,-sw,cw)*objectNormal.yz;
     #include <defaultnormal_vertex>`)
   .replace('#include <project_vertex>',`
     vec3 placed=transformed+flPlacement;
     flOral=vec3(placed.x,1.65571-placed.y,placed.z)*1000.;
     flStart=vec3(mouthRest.x,1.65571-mouthRest.y,mouthRest.z)*1000.;
     #include <project_vertex>`)
   s.fragmentShader=vary+functions+s.fragmentShader
    .replace('#include <opaque_fragment>','{\n'+exposure+(tooth?enamel:dorsum)+'\n}\n#include <opaque_fragment>')
 }
 return m
}
