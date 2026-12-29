// Stromal bundles in the refracted iris plane. Attenuate the narrow
// frequencies independently to preserve the limbal ring in middle shots.
export const irisDetail=/* glsl */`
 {
  float radius=length(hit);
  float a=atan(hit.y,hit.x+1.e-6);
  float d=length(fwidth(hit));
  float whorl=a+.016*sin(29.*a+radius)+.008*cos(7.*a+radius*2.3);
  float bundle=sin(85.*whorl+2.*sin(41.*a+2.*radius));
  float spoke=sin(194.*whorl+1.8*sin(66.*a-2.11*radius));
  float ring=radius-.115*sin(19.*a)-.13*cos(11.*a)-.076*bundle;
  float seam=exp(-73.*(ring-3.61)*(ring-3.61));
  float socket=smoothstep(2.71,3.23,radius)*(1.-smoothstep(5.39,6.08,radius));
  float fibre=bundle*.111*(1.-smoothstep(.088,.216,d))
             +spoke*.207*(1.-smoothstep(.051,.095,d));
  pigment*=vec3(1.)+socket*vec3(1.,1.04,.92)*(fibre+.31*seam*closeEye);
  float limbus=exp(-10.9*(radius-5.86)*(radius-5.86));
  pigment*=1.-.47*limbus*closeEye;
  float arc=abs(hit.x)-5.7;
  float veins=dot(vec3(sin(hit.y*14.2+.69*arc+.4*sin(arc*4.1)),
    sin(hit.y*9.2+.58*sin(arc*1.8)),cos(2.*hit.y-.23*arc)),vec3(.36,.28,.36));
  pigment*=mix(vec3(1.),vec3(.986,.79,.75),smoothstep(.46,.96,veins)*smoothstep(.2,4.3,arc)*closeEye);
 }
`
