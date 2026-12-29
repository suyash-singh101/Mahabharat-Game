// An approximation to the three scattering paths in Sadeghi et al.
// The narrow reflection is the colour of the source. Transmission and
// the secondary peak travel through pigmented cortex. Treat the strip
// normal as a density cue rather than the normal of a solid sheet.
export const bundle=/* glsl */`
 uniform float uWaveShine,coilFrame,coilAA;
 uniform vec4 uCurl;
 varying vec3 comb;
 varying float escape;
 vec3 hairAxis;
 float asymmetry,density,streak,absorber,spread;
`

export const strandLight=/* glsl */`
 #include <lights_physical_pars_fragment>
 void locks(const in IncidentLight lamp, const in vec3 p, const in vec3 n,
    const in vec3 v, const in vec3 coat, const in PhysicalMaterial m, inout ReflectedLight r){
   vec3 l=lamp.direction;
   float sl=dot(l,hairAxis),sv=dot(v,hairAxis);
   float cl=sqrt(max(.0001,1.-sl*sl)),cv=sqrt(max(.0001,1.-sv*sv));
   float azimuth=clamp((dot(v,l)-sl*sv)/(cl*cv),-1.,1.);
   float facing=sqrt(.5+.5*azimuth);
   float delta=sqrt(max(.00001,.5+.5*(cl*cv+sl*sv)));
   float theta=.5*(sl+sv)/max(.5,delta);
   float bend=.029*streak+.052*asymmetry;
   float tilt=.064+bend*.27;
   float spec=theta+tilt+bend;
   float reflectPath=exp(-spec*spec/(.0091+spread))*(.18+.82*facing);
   float tail=theta-1.87*tilt+bend;
   float secondary=exp(-tail*tail/(.033+spread))*(.14+.86*pow(facing,3.55));
   float through=theta-.63*tilt;
   float forwardScatter=exp(-through*through/(.059+spread)-5.39*(azimuth+1.));
   float fresnel=.0464+.9536*pow(1.-clamp(delta*facing,0.,1.),5.);
   float specGate=.15+.85*smoothstep(-.18,.62,dot(n,l));
   float visibility=(.192+.808*escape)*clamp(cl*1.31,.3,1.);
   vec3 R=vec3(.208*fresnel*reflectPath)*specGate*uCurl.x;
   vec3 TRT=vec3(.0162,.0093,.0057)*secondary*specGate*absorber*uCurl.y;
   vec3 TT=vec3(.173,.078,.037)*forwardScatter*(.032+.917*(1.-density))
            *(.17+.83*escape)*absorber*uCurl.z;
   vec3 K=(R+TRT)*(.813+.387*streak)+TT;
   r.directSpecular+=lamp.color*visibility*K*uWaveShine;
   r.directDiffuse+=lamp.color*m.diffuseContribution*RECIPROCAL_PI*
     (.67*max(dot(n,l),0.)+.209*cl)*(.49+.51*escape);
 }
 #undef RE_Direct
 #define RE_Direct locks
`

export const strandCoverage=/* glsl */`
 hairAxis=comb*inversesqrt(max(1.e-21,dot(comb,comb)));
 // Features are transported in the groom. Pre-filter strands smaller than
 // a render sample before the temporal coverage test discards any fragments.
 vec2 lock=vMapUv*vec2(8.,1.);
 float line=lock.x*186.+2.64*sin(lock.y*6.77+lock.x*19.);
 float stripe=lock.x*482.+3.61*sin(lock.y*14.+lock.x*44.);
 asymmetry=sin(lock.x*38.43+lock.y*2.02+1.75*sin(lock.y*5.+lock.x*11.2));
 streak=.71*sin(line)*(1.-smoothstep(1.66,4.1,fwidth(line)));
 streak+=.54*sin(stripe)*(1.-smoothstep(1.6,3.98,fwidth(stripe)));
 float wide=fwidth(lock.x);
 spread=.005*smoothstep(.004,.071,wide);
 density=smoothstep(.27,.95,diffuseColor.a);
 absorber=.61+.51*smoothstep(.005,.037,diffuseColor.r)+.13*asymmetry;
 float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float cutoff=mix(.397,.158+.491*fract(grain+coilFrame*.618034),coilAA);
 if(diffuseColor.a<cutoff)discard;
 diffuseColor.a=1.;
 diffuseColor.rgb*=vec3(.824,.847,.895)*(.809+.37*streak+.15*asymmetry)*uCurl.w;
`
export const strandSky=/* glsl */`
 #include <aomap_fragment>
 vec3 waveV=normalize(vViewPosition);
 vec3 window=mat3(viewMatrix)*normalize(vec3(-.73,.62,.31));
 float mist=dot(hairAxis,normalize(waveV+window))-.092+.045*streak;
 float blue=exp(-27.*mist*mist)*(.49+.51*abs(dot(geometryNormal,window)));
 reflectedLight.indirectDiffuse*=.53+.47*escape;
 reflectedLight.indirectSpecular*=.41*escape;
 reflectedLight.indirectSpecular+=uWaveShine*uCurl.x*vec3(.014,.018,.023)*blue*
   (.32+.68*escape)*(.84+.26*streak);
`

