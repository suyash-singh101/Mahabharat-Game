// The reference head is measured in millimetres. Projecting cylindrically
// keeps the grain continuous around the cheeks and away from the UV seam.
// Rest and animated normals are reoriented in their own tangent frames.
import {moisture} from './perspiration.mjs'
export const complexion = /* glsl */`
 {
  vec2 a=vec2(portRest.x,1655.71-portRest.y);
  float side=abs(a.x),y=a.y;
  float r=portRest.z;
  float face=smoothstep(12.,67.,r);
  float skinFront=smoothstep(-22.,45.,r);
  float cheek=length((vec2(side,y)-vec2(36.,22.))/vec2(29.,22.));
  float brow=length((vec2(side,y)-vec2(9.,-33.))/vec2(48.,15.));
  float nose=length((vec2(side,y)-vec2(0.,23.))/vec2(18.,26.));
  float mouth=length((vec2(side,y)-vec2(0.,60.))/vec2(24.,8.));
  float eyeSocket=length((vec2(side,y)-vec2(31.5,1.7))/vec2(19.,11.));
  float lips=1.-smoothstep(.72,1.28,mouth);
  float lid=1.-smoothstep(.65,1.34,eyeSocket);
  float nasal=exp(-nose*nose);
  float blush=exp(-cheek*cheek);
  float forehead=exp(-brow*brow);
  float h=atan(a.x,r+23.);
  vec2 field=vec2(h*110.,y);
  float aa=length(fwidth(field));
  float clarity=1.-smoothstep(.062,.82,aa);
  vec2 uv=field/72.;
  vec4 cuticle=texture2D(uHammer,uv);
  vec4 fleck=texture2D(uHammer,uv*.4+vec2(.16,.75));
  vec4 tide=texture2D(uHammer,uv*.159+vec2(.46,.72));

  // Three independent effort regions. The donor UV chart and the game's
  // custom portrait share the eyelid, lip and brow coordinates.
  vec4 crease=(texture2D(uGowMicro,vGowUv)-.50196)*.812;
  float foreheadTension=.93*vStrain.x+.17*vStrain.w;
  float periorbital=.118+.51*vStrain.y+.36*vStrain.w+.273*vStrain.x;
  float jawTension=.076+.37*vStrain.z+.64*vStrain.w;
  float creaseFront=smoothstep(-12.,53.,r)*(1.-smoothstep(76.,104.,y));
  float pull=mix(foreheadTension,periorbital,smoothstep(-14.,-1.,y));
  pull=mix(pull,.078+.42*vStrain.w,smoothstep(8.,41.,y));
  float part=smoothstep(20.,48.,y)*jawTension+.087*forehead;
  vec2 fold=(crease.xy*pull+crease.zw*part)*creaseFront;
  float strain=uSkinResponse.y*(1.-smoothstep(.69,2.38,aa));
  normal=gowRNM(gowFrame(-vViewPosition,nonPerturbedNormal,vGowUv),normal,fold*vec2(1.,1.)*1.36*strain);

  // Melanin clusters, warm capillary colour and tiny irregularities in
  // the flank of the cheek. Keep the lip contours separate from the pores.
  float large=tide.b-.5,medium=fleck.b-.5,fine=cuticle.b-.5;
  float colour=clamp(.56+.81*medium+.33*large+.16*fine,0.,1.);
  float sun=face*(.31+.58*blush+.28*forehead+.27*nasal);
  float stain=smoothstep(.655,.86,colour)*sun;
  float dust=smoothstep(.58,.8,.63*fleck.a+.34*cuticle.a+.28*medium);
  float exposure=skinFront*(1.-.86*lips-.51*lid);
  float oilPatch=clamp(.31+.96*large+.79*(fleck.a-.41)+.5*fine,0.,1.);
  float shine=clamp(.36+.31*blush+.64*nasal+.41*forehead,0.,1.);
  float oil=smoothstep(.09,.72,oilPatch)*shine;
  float flush=sun*colour+.27*nasal+.14*vStrain.w+.11*vStrain.y*lid;
  vec3 original=diffuseColor.rgb;
  vec3 pigment=original*vec3(1.028,.97,.94);
  pigment*=1.+(.30*large+.32*medium+.26*fine)*exposure;
  pigment*=mix(vec3(1.),vec3(1.052,.783,.781),flush);
  pigment*=mix(vec3(1.),vec3(.704,.566,.49),stain);
  pigment=mix(pigment,vec3(.099,.042,.026),dust*blush*exposure*.22);
  pigment*=1.-.154*lid-.14*exp(-.065*pow(abs(y-9.),2.))*lid;
  pigment*=1.-.48*min(length(fold),.29)*strain;
  diffuseColor.rgb=mix(original,pigment,uSkinResponse.z);

  float pores=(.104+.47*clarity)*(.86+.16*nasal-.38*lid-.43*lips);
  vec2 N=(cuticle.rg-.50196)*1.77;
  N+=.29*(fleck.rg-.50196);
  mat3 plane=gowFrame(-vViewPosition,nonPerturbedNormal,field);
  normal=gowRNM(plane,normal,N*skinFront*pores*uSkinResponse.x);
  glossZone=saturate(glossZone+.755*oil*skinFront+.12*lips);
  float freshet=(.08+.71*oil+.106*lid+.36*lips)*skinFront;
  float wax=roughnessFactor+.07*stain-.194*freshet*uSkinResponse.w+.28*(.488-cuticle.a)+.11*medium;
  roughnessFactor=clamp(wax,.196,.73);
  ${moisture}
 }
`
