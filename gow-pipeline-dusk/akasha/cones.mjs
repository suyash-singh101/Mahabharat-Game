// All positions are in metres. The inner 64 x 32 x 64 cells are followed
// by three prefiltered levels, each surrounded by a one-texel dark border.
// A cone integrates radiance front to back at a fixed solid angle.
export const transport=/* glsl */`
 uniform vec3 uGridOrigin;
 uniform vec4 uGridControl;
 vec3 canopySky(vec3 world){
   vec3 size=vec3(textureSize(uProbeVolume,0));
   vec3 coord=world/vec3(.6875,.375,.6875)+vec3(32.,2.,32.);
   vec3 sides=abs(coord-vec3(32.,16.,32.));
   float w=1.-smoothstep(25.,31.49,max(max(sides.x,sides.z),sides.y*2.));
   vec3 uv=clamp(coord,vec3(.5),vec3(63.5,31.5,63.5))+vec3(1.,1.,size.z-65.);
   vec3 vis=textureLod(uProbeVolume,uv/size,0.).rgb;
   return mix(vec3(1.),vis,w*uGridControl.x);
 }
 vec4 voxelSample(vec3 p,vec3 start,float scale){
   vec3 s=p*scale;
   vec3 edge=vec3(32.,16.,32.)*scale;
   vec3 cell=start+vec3(67.,1.,1.)+clamp(s,vec3(-.5),2.*edge+.5);
   return textureLod(uProbeVolume,cell/vec3(textureSize(uProbeVolume,0)),0.);
 }
 vec4 traceGlint(vec3 p,vec3 d){
   vec4 light=voxelSample(p+d*1.14,vec3(0.),1.);
   light+=(1.-light.a)*voxelSample(p+d*2.31,vec3(0.),1.);
   light+=(1.-light.a)*voxelSample(p+d*3.86,vec3(0.,0.,66.),.5);
   light+=(1.-light.a)*voxelSample(p+d*6.23,vec3(0.,0.,66.),.5);
   light+=(1.-light.a)*voxelSample(p+d*9.89,vec3(34.,0.,66.),.25);
   light+=(1.-light.a)*voxelSample(p+d*15.92,vec3(52.,0.,66.),.125);
   light+=(1.-light.a)*voxelSample(p+d*24.9,vec3(52.,0.,66.),.125);
   return light;
 }
 vec4 traceDome(vec3 p,vec3 d){
   vec4 light=voxelSample(p+d*1.43,vec3(0.),1.);
   light+=(1.-light.a)*voxelSample(p+d*2.89,vec3(0.,0.,66.),.5);
   light+=(1.-light.a)*voxelSample(p+d*5.68,vec3(34.,0.,66.),.25);
   light+=(1.-light.a)*voxelSample(p+d*11.12,vec3(52.,0.,66.),.125);
   return light;
 }
`

export const gatherLight=/* glsl */`
   vec3 lid=vec3(1.);
   vec3 pupil=normalize(vec3(-.952,.472,-.233));
   vec4 broadSky=vec4(0.),glint=vec4(0.),through=vec4(0.);
   if(uGridControl.x>0.&&max(abs(P.x),abs(P.z))<22.&&P.y<11.)lid=canopySky(P);
   vec3 localCell=(P-uGridOrigin)*(1./.104);
   vec3 fence=abs(localCell-vec3(32.,16.,32.));
   float reach=max(max(fence.x,fence.z),fence.y*2.);
   if(uGridControl.y>0.&&reach<32.){
     bool fastCone=uGridControl.y>1.5;
     float voxGain=fastCone?(uGridControl.y-1.):uGridControl.y;
     vec3 geom=transformNormalByInverseViewMatrix(nonPerturbedNormal,viewMatrix);
     vec3 start=localCell+geom*.78;
     float strength=voxGain*(1.-smoothstep(22.,32.,reach));
     // Receiver bias follows the geometric normal. Following a high-frequency
     // normal map here would scatter the origin inside the caster.
     if(dot(geom,pupil)>-.3)through=(fastCone?traceDome(start,pupil):traceGlint(start,pupil))*strength;
     broadSky=traceDome(start,normalize(mix(geom,N,.23)))*strength;
     vec3 ray=normalize(mix(reflected,geom,.035+.51*rough2));
     glint=(fastCone?traceDome(start,ray):traceGlint(start,ray))*strength;
   }
   float returnGain=uGridControl.z;
   float skyGap=lid.x*(1.-.96*through.a);
   float diffGap=lid.y*(1.-.82*broadSky.a);
   float litGap=lid.z*(1.-.84*glint.a);
   vec3 returned=broadSky.rgb*(.52+.66*clamp(N.y+.3,0.,1.))*returnGain;
   irradiance=irradiance*(.24+.76*diffGap)+PI*returned;
   radiance=radiance*(.077+.923*litGap)+glint.rgb*returnGain;
`

export const lightStudy=/* glsl */`
  if(uGridControl.w>.5){
    vec3 view=uGridControl.w>3.5?glint.rgb*5.:uGridControl.w>2.5?lid:
      uGridControl.w>1.5?vec3(1.-through.a,1.-broadSky.a,1.-glint.a):vec3(skyGap);
    reflectedLight.directDiffuse=view*.5;
    reflectedLight.indirectDiffuse=vec3(0.);
    reflectedLight.indirectSpecular=vec3(0.);
    reflectedLight.directSpecular=vec3(0.);
    radiance=vec3(0.);irradiance=vec3(0.);
  }
`
