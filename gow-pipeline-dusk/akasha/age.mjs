// All coordinates in the unfurrowed reference pose. Lines acquire
// highlights through the same skin lobes, diffusion and shadows as the face.
export const lines=/* glsl */`
 {
  vec2 a=vec2(portRest.x,1655.71-portRest.y);
  float side=abs(a.x),y=a.y;
  float age=vVeteran.x;
  vec4 grain=texture2D(uHammer,a*.00871+vec2(.41,.91));
  vec4 soot=texture2D(uHammer,a*.0023+vVeteran.y*.164);
  float grit=grain.b-.49;
  float sun=smoothstep(23.,68.,portRest.z);
  float detail=1.-smoothstep(.68,2.7,length(fwidth(a)));
  vec2 lid=vec2((side-32.)*.059,(y-5.5)*.18);
  float surround=exp(-dot(lid,lid)*.62);
  float halfEye=y-9.1+.013*(side-30.)*(side-30.)+grit;
  float bag=exp(-halfEye*halfEye*1.8)*surround;
  bag+=.51*exp(-(halfEye-2.14)*(halfEye-2.14)*3.)*surround;
  float nose=side-19.-.51*(y-39.)+.008*(y-46.)*(y-46.)+1.1*grit;
  float laugh=exp(-nose*nose*.42-.0042*(y-47.)*(y-47.));
  float frown=side-5.+(y+14.)*.25+.47*sin(y*.19)+grit;
  float brow=exp(-frown*frown*.72-(y+16.)*(y+16.)*.008);
  float fan=y-2.-(side-46.)*.19+grit;
  float crow=exp(-.013*(side-50.)*(side-50.))*(.48+.46*sin(fan*2.13))*exp(-.05*fan*fan);
  float seam=a.x-vVeteran.y-.39*(y-25.)+.26*sin(y*.41)+grit*.71;
  float scar=exp(-.008*(y-26.)*(y-26.)-.93*seam*seam);
  float fracture=brow+bag*1.28+crow+.87*laugh;
  float map=smoothstep(.397,.682,soot.b+.26*grit);
  float ageSpots=smoothstep(.58,.71,grain.b+.66*(soot.a-.4))*map;
  diffuseColor.rgb*=vec3(1.,1.027,.971)*vVeteran.z;
  diffuseColor.rgb*=1.-sun*age*(.14*map+.22*ageSpots+.34*surround);
  diffuseColor.rgb*=1.-sun*detail*age*min(1.,fracture)*.54;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.417,.202,.112),scar*sun*.63);
  // A dark root layer remains visible between individually modelled curls.
  float under=78.-max(side-17.,0.)*1.061+5.*sin(side*.088);
  float chin=smoothstep(under-11.,under+10.,y+25.*grit)*smoothstep(-12.,36.,portRest.z);
  float beard=chin*smoothstep(-.05,.8,vVeteran.w);
  float wing=abs(y-48.8-.018*side*side+4.*grit);
  float moustache=(1.-smoothstep(2.,6.,wing))*(1.-smoothstep(20.,27.,side));
  float fur=max(beard,moustache*sun);
  float scuff=smoothstep(.57,.8,.7*soot.b+grain.a*.61);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.119,.14,.17),fur*(.876+grit*.64));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.54,.49,.44),scuff*sun*.455);
  roughnessFactor=clamp(roughnessFactor+.19*fur+.08*map-.095*scar,.24,.82);
  glossZone*=1.-.74*fur;
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  float relief=age*fracture+.45*map+.63*scar;
  vec3 slope=normalize(dx+vec3(1.e-12))*dFdx(relief)+normalize(dy+vec3(1.e-12))*dFdy(relief);
  normal=normalize(normal+.47*detail*sun*slope);
 }
`
export const marks=[
 [.69,39,.68,1],[.93,-119,.55,2],[.95,-40,.797,3],[.72,-98,.78,1],
 [.94,-36,.56,2],[.53,28,.73,0],[.79,206,.61,1],
 [1.,-82,.61,2],[.87,92,.814,1],[.56,-133,.61,1],[.821,72,.774,2]
]
