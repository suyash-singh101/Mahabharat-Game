// Texture gradients in rest space are covectors. Pull them across the
// deformed triangle then express the slope in the camera's tangent plane.
// This keeps a cut on the rim of a brass bowl continuous around the bowl,
// including in the absence of glTF tangents or even UVs.
const grain = /* glsl */`
 vec3 qdx=dFdx(vRest),qdy=dFdy(vRest);
 vec3 axis=abs(cross(qdx,qdy));
 axis/=max(1.e-18,max(axis.x,max(axis.y,axis.z)));
 axis=axis*axis*axis;
 axis/=max(.001,axis.x+axis.y+axis.z);
 vec4 zx=texture2D(uHammer,q.zy+vec2(.61,.34));
 vec4 zy=texture2D(uHammer,q.xz+vec2(.07,.53));
 vec4 zz=texture2D(uHammer,q.xy+vec2(.2,.04));
 vec2 weather=axis.x*zx.ba+axis.y*zy.ba+axis.z*zz.ba;
 vec3 slope=axis.x*vec3(0.,zx.g-.5,zx.r-.5)
           +axis.y*vec3(zy.r-.5,0.,zy.g-.5)
           +axis.z*vec3(zz.rg-.5,0.);
 vec3 ex=dFdx(-vViewPosition),ey=dFdy(-vViewPosition);
 vec3 bx=cross(ey,nonPerturbedNormal),by=cross(nonPerturbedNormal,ex);
 float detM=dot(ex,bx);
 vec3 tangentGrad=(bx*dot(slope,qdx)+by*dot(slope,qdy))*sign(detM)/max(1.e-12,abs(detM));
`

export const leather = /* glsl */`
 vec3 q=vRest*4.7619;
 ${grain}
 float hide=(1.-smoothstep(.34,.78,metalnessFactor));
 #ifdef DRIVER_CLOTH
   hide*=1.-warp*.62;
 #endif
 float dirt=(1.-smoothstep(.021,.144,vRest.y+.046*(weather.r-.5)))*hide;
 float depth=(1.-smoothstep(.12,.48,weather.g))*.57;
 float burnish=smoothstep(.35,.8,weather.r+.14*ridge-.22*depth);
 vec3 dye=diffuseColor.rgb*(1.+.87*(weather.r-.48))*(1.-depth+.16*ridge);
 vec3 scuff=mix(vec3(.156,.077,.043),vec3(.299,.188,.088),weather.r);
 dye=mix(dye,scuff,(.079+.154*ridge)*burnish);
 diffuseColor.rgb=mix(diffuseColor.rgb,dye,hide);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.166,.106,.067)*(.31+.78*weather.g),dirt*.46);
 roughnessFactor=mix(roughnessFactor,.604-.217*burnish+.206*depth+.086*(1.-cavity)-.13*dirt,hide);
 normal=normalize(normal-clamp(tangentGrad,vec3(-.73),vec3(.73))*(.638*hide+.08));
`

export const metal = /* glsl */`
 vec3 q=vRest*2.7777778;
 ${grain}
 float blade=smoothstep(.86,.99,metalnessFactor);
 float tarnish=smoothstep(.43,.87,weather.r+.16*(1.-cavity));
 float polishing=smoothstep(.53,.84,weather.g);
 float pits=1.-smoothstep(.22,.40,weather.g);
 float amount=metalnessFactor*(1.-.53*blade);
 float pigment=weather.r-.48;
 float inlay=amount*(.75-.38*ridge);
 float roughOxide=inlay*(.14*tarnish+.18*pits);
 // Exposed edges catch the sky. A soft green-grey oxide darkens recesses.
 vec3 bare=vec3(.65,.604,.51);
 bare=mix(bare,vec3(.76,.43,.14),smoothstep(.04,.31,diffuseColor.r-diffuseColor.g));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.73,.78),tarnish*inlay);
 diffuseColor.rgb*=1.+(.135+.51*amount)*pigment-.38*pits*amount;
 diffuseColor.rgb=mix(diffuseColor.rgb,bare,amount*(.52*polishing+.31*ridge));
 metalnessFactor=saturate(metalnessFactor-roughOxide*.84);
 roughnessFactor=clamp(roughnessFactor+roughOxide-.116*amount*(polishing+ridge)
   +(.082+.13*amount)*pigment-.044*amount,.13,.91);
 normal=normalize(normal-clamp(tangentGrad,vec3(-.68),vec3(.68))*(.088+.53*amount));
`

// Skin on the arms uses the same pigment and diffusion as the head. Its
// coordinates follow three bind-space planes across the fingers and elbow.
export const limbs = /* glsl */`
 vec3 q=vRest*11.63;
 ${grain}
 vec4 flush=texture2D(uHammer,q.xy*.248+q.z*.101+vec2(.142,.217));
 vec4 soot=texture2D(uHammer,q.yz*.739+q.x*.331);
 float detail=1.-smoothstep(.00022,.00137,length(fwidth(vRest)));
 float damp=clamp(.48+.78*(flush.a-.5)+1.7*(weather.g-.52),0.,1.);
 float layer=smoothstep(.32,.78,(soot.a*.74+flush.b*.45-.22*(weather.r-.55)));
 float sun=clamp(.47+1.3*(flush.b-.5)+.4*(soot.b-.5),0.,1.);
 vec3 body=diffuseColor.rgb;
 body*=1.+(weather.r-.5)*.35+(soot.b-.5)*.38;
 body*=mix(vec3(.92,.806,.692),vec3(1.07,.693,.62),sun);
 body*=mix(vec3(1.),vec3(.57,.43,.36),layer*.46);
 float ash=smoothstep(.57,.81,soot.a+.34*(weather.g-.5)-.16*ridge);
 diffuseColor.rgb=mix(body,vec3(.148,.077,.035),ash*.46);
 metalnessFactor=0.;
 roughnessFactor=clamp(.525+.095*ash+.05*(1.-cavity)-.19*damp+.16*(weather.g-.48),.299,.697);
 normal=normalize(normal+clamp(tangentGrad,vec3(-.62),vec3(.62))*(.49+1.57*detail));
`
