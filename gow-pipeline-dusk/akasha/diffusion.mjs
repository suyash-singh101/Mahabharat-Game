// Normalized radial diffusion with depth rejection, evaluated in millimetres.
// Encode the specular fraction in a spare range of opaque HDR alpha. Preserve
// the narrow wet reflection, soften diffuse colour over a shorter path for
// blue than red. No allocation or second full-size colour buffer.
export const skinTag=/* glsl */`
 {
  vec3 dielectric=max(vec3(0.),reflectedLight.directSpecular+reflectedLight.indirectSpecular);
  vec3 rgbY=vec3(.2126,.7152,.0722);
  float specularFraction=saturate(dot(dielectric,rgbY)/max(.0001,dot(outgoingLight,rgbY)));
  gl_FragColor.a=2.+sqrt(specularFraction);
 }
`

export const tissueTransport=/* glsl */`
 uniform float uTransport;
 vec3 transmitted(vec4 c){
  // White light across the specular peak, clamped at each channel.
  float part=clamp(c.a-2.,0.,1.);
  return max(vec3(0.),c.rgb-vec3(part*part*dot(c.rgb,vec3(.2126,.7152,.0722))));
 }
 vec3 throughTissue(vec4 skin,vec2 uv,float z){
  vec2 resolution=vec2(textureSize(tScene,0));
  float mm=2000.*z/(uProjection.y*resolution.y);
  if(mm>3.34)return skin.rgb;
  float phase=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSequence*.381966);
  vec2 d=vec2(cos(phase),sin(phase));
  const mat2 spiral=mat2(-.73736888,.67549029,-.67549029,-.73736888);
  const vec3 path=vec3(.857,.38,.178);
  vec3 sum=vec3(0.);
  vec3 power=vec3(0.);
  vec3 diffuse=transmitted(skin);
  // The singularity at r=0 cancels with the area of its sampling ring.
  // Remap the radial stratum to concentrate samples at the dermal scale.
  for(int i=0;i<33;i++){
   float s=(float(i)+.5)/33.;
   float r=8.71*s*s;
   vec2 q=uv+d*(r/mm)/resolution;
   vec4 c=textureLod(tScene,q,0.);
   float delta=1000.*abs(linearDepth(textureLod(tDepth,q,0.).r)-z);
   float inside=step(1.98,c.a)*step(c.a,3.01)*(1.-smoothstep(.72+r,1.8+1.64*r,delta));
   float width=length(vec2(r,delta));
   vec3 e=exp(vec3(-width/3.)/path);
   vec3 weight=(e+e*e*e)*s*inside;
   sum+=weight*transmitted(c);
   power+=weight;
   d=spiral*d;
  }
  vec3 blurred=(sum+.001*diffuse)/(power+.001);
  vec3 detail=mix(diffuse,blurred,.481);
  vec3 carry=(detail-diffuse)*uTransport*(1.-smoothstep(1.45,3.34,mm));
  return max(vec3(0.),skin.rgb+carry);
 }
`

