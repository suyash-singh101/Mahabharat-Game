// Sweat in the reference head's cylindrical millimetre chart. The footprint
// determines both coverage and highlight width. Never dither isolated glints.
export const beads=/* glsl */`
 uniform vec4 uClimate;
 uniform float uActivity;
 vec4 sweatHash(vec2 cell){
   vec4 p=fract(cell.xyxy*vec4(.11569,.0973,.1031,.1099));
   p+=dot(p,p.wzxy+33.33);
   return fract((p.xxyz+p.yzzw)*p.zywx);
 }
 // xy is the offset of the capillary surface normal from the skin.
 // z stores coverage. w estimates the angular width seen by one sample.
 vec4 sweatCap(vec2 p,float size,float amount,float aa){
   vec2 q=p/size;
   vec4 h=sweatHash(floor(q));
   float power=clamp((amount-h.w)*6.4,0.,1.);
   float radius=size*(.051+.172*h.z*h.z)*mix(.72,1.,power);
   vec2 offset=size*(fract(q)-.5-.51*(h.xy-.5));
   offset.x*=1.-.063*sin(11.*offset.y+h.x*7.);
   offset.y*=1.-.27*h.z;
   vec2 b=offset/radius;
   float w=clamp(.54*aa/radius,.032,1.);
   float coverage=(1.-smoothstep(1.-w,1.+w,length(b)))*
     (1.-smoothstep(1.18,2.65,aa/radius))*power;
   float sag=.73+.18*h.x;
   return vec4(b*vec2(sag,sag*.91),coverage,w);
 }
 vec4 rivulet(vec2 p,float time,float start,float travel,float aa){
   float y=start+travel*smoothstep(.0,.94,time);
   vec2 d=vec2(p.x-.013*p.y+.42*sin(p.y*.264)+.21*sin(p.y*.487),p.y-y);
   float tail=1.-smoothstep(0.,12.,-d.y);
   d.y*=d.y<0.?.41:.78;
   d.x+=.114*d.y;
   float r=.714+.374*tail;
   float w=clamp(aa*.54/r,.04,1.);
   float fall=smoothstep(.027,.085,time)*(1.-smoothstep(.83,1.,time));
   float edge=1.-smoothstep(1.-w,1.+w,length(d)/r);
   return vec4(vec2(.73,.55)*d/r,edge*fall*(1.-smoothstep(1.,2.35,aa)),w);
 }
`

export const moisture=/* glsl */`
 {
  // Differential absorption across the temple, philtrum and cheek.
  float upperLip=exp(-pow(abs(y-46.)*.219,2.)-a.x*a.x/244.);
  float tilt=y+9.-.084*side;
  float headBand=1.-smoothstep(-24.,-1.,tilt);
  float temple=smoothstep(41.,59.,side)*(1.-smoothstep(10.,57.,y));
  float region=clamp(.22+.71*headBand+.83*temple+.16*blush+.33*upperLip+.231*nasal,0.,1.);
  float sweat=clamp(region*skinFront*(1.-.96*lips)*(1.-.991*lid)*(.37+1.08*oil+.36*colour),0.,1.);
  vec2 location=vec2(field.x*.913,field.y);
  #ifdef VETERAN
   location.x+=vVeteran.y*.17;
  #endif
  float amount=uClimate.x*sweat;
  vec4 smallCap=sweatCap(location+vec2(1.72,8.633),1.54,amount*.81,aa);
  vec4 drop=sweatCap(location+vec2(.51,2.81),4.23,amount*.48,aa);
  if(smallCap.z>drop.z)drop=smallCap;
  float t=fract(uActivity*.093+.186);
  vec4 slide=rivulet(vec2(field.x-56.,y),t,-36.,74.,aa);
  slide.z*=min(1.,uClimate.x)*skinFront;
  if(slide.z>drop.z)drop=slide;
  float d=drop.z;
  float wet=clamp(d+.14*amount+.143*oil,0.,1.);
  vec3 beadNormal=plane*vec3(drop.xy,sqrt(max(.06,1.-dot(drop.xy,drop.xy))));
  normal=normalize(mix(normal,beadNormal,d));
  float crown=saturate(1.-length(drop.xy));
  float rim=exp(-14.*(length(drop.xy)-.53)*(length(drop.xy)-.53));
  float lens=d*(crown*.17+.24*drop.y-.31*rim);
  diffuseColor.rgb*=1.-.079*wet+lens;
  glossZone=saturate(glossZone+.52*d);
  roughnessFactor=mix(roughnessFactor,.109+.23*drop.w,d);
  // Wind-blown loam follows the wet patches and collects by the hairline.
  float ochre=clamp(.25+.75*temple+.52*smoothstep(20.,58.,y)-.61*lips-.32*lid,0.,1.);
  float clods=smoothstep(.66,.84,.82*fleck.a+.43*(1.-cuticle.a)+.37*medium+.32*large);
  float powder=smoothstep(.58,.84,.27*fleck.b+.62*cuticle.a+.29*(1.-tide.a))*clods;
  float earth=clamp(uClimate.w*skinFront*ochre*(.34*clods+.81*powder),0.,1.);
  vec3 baked=vec3(.104,.051,.028)*(.97+1.78*fine);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.712,.789,.723),uClimate.z*(1.-.45*lips));
  diffuseColor.rgb=mix(diffuseColor.rgb,max(baked,vec3(.003)),earth);
  roughnessFactor=mix(roughnessFactor,.631,earth);
  glossZone*=1.-earth;
  float lipGate=1.-.94*(1.-smoothstep(.18,.87,mouth))*face;
  // Short grooves fan out from the mouth toward the vermilion border.
  float ridge=(a.x-.031*(y-60.)*a.x)*5.06+.88*sin(1.74*a.x+.71*y)+1.7*medium;
  float contour=lips*(1.-smoothstep(.17,.48,aa))*face;
  float groove=smoothstep(.09,.91,cos(ridge))-.36;
  diffuseColor.rgb*=1.+.147*contour*groove;
  #ifndef VETERAN
    float flesh=smoothstep(84.,94.,portRest.z)*lips;
    float bottom=smoothstep(60.,63.2,y)*(1.-smoothstep(65.7,69.,y));
    diffuseColor.rgb*=vec3(1.)+vec3(.073,.06,.115)*flesh+vec3(.123,.118,.217)*flesh*bottom;
  #endif
  normal=gowRNM(plane,normal,vec2(.076*sin(ridge)*contour,0.));

  glossZone*=lipGate;
  roughnessFactor=mix(max(.388,roughnessFactor),roughnessFactor,lipGate);
  // Use the actual reflected view direction on the curved liquid.
  vec3 worldR=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  float sky=smoothstep(.0,.22,worldR.y);
  float sparkle=exp(-4.42*(worldR.y-.25)*(worldR.y-.25))*sky;
  float fresnel=.021+.98*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.);
  wetReflection=vec3(.86,.94,1.17)*(sky*.11+sparkle*.81)*(fresnel+.034)*
    d*mix(1.,.18,drop.w)*(1.-earth)*uClimate.y;
 }
`
