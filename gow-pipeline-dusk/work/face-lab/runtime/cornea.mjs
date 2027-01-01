// The iris texture is the game's brown iris. Resolve a recessed iris plane
// under the actual bulged cornea. Use the stage environment and lights for
// the film, and the two moving apertures of the fitted portrait for shadows.
import {weave} from './stroma.mjs'
import {margins} from './aperture.mjs'

const optics=/* glsl */`
uniform vec4 flGlobe,flEye,flTissue,flLens;
uniform float flIrisId;
uniform sampler2D flStroma;
uniform float flSide;
vec3 flGlass;
float flShade,flLimbal,flLine,flPupil,flFine;
float flDrop(float a){return exp(-a*a);}
float flPattern(float p){
 return .48*sin(p*1.19+.33*sin(p*2.19))+.29*sin(p*3.51+.7)+.23*cos(p*5.67);
}
`
const pigment=/* glsl */`
 // Rotate the eye back into head space for lid contact. The optical axis
 // is independent of the dark falloff under the upper lid.
 vec3 globe=.9398773*(portEye+2.*cross(flGlobe.xyz,cross(flGlobe.xyz,portEye)+flGlobe.w*portEye));
 vec2 section=flLids(globe.x,flSide);
 float roof=section.x-globe.y;
 float sill=globe.y-section.y;
 float lateral=abs(globe.x);
 float span=max(0.,section.x-section.y);
 float opening=smoothstep(.28,2.95,span);
 float edge=1.-smoothstep(9.2,13.31,lateral);
 float occlUpper=smoothstep(-.69,4.61,roof);
 float occlLower=smoothstep(-.56,1.62,sill);
 float slit=smoothstep(-.32,1.12,roof)*smoothstep(-.18,1.05,sill);
 float shade=(.219+.781*occlUpper)*(.48+.52*occlLower)*(.41+.59*edge);
 float footprint=max(.015,length(fwidth(globe.xy)));
 float detail=1.-smoothstep(.17,.72,footprint);
 float hair=1.-smoothstep(.069,.25,footprint);
 vec3 ray=normalize(portDir);
 vec3 bulge=normalize(portNormal);
 // Reduce the influence of the triangulation on the smooth tear surface.
 vec2 radial=portEye.xy;
 float r=length(radial);
 float shell=1.-smoothstep(3.9,6.95,r);
 vec3 corneal=normalize(vec3(radial,max(3.76,portEye.z-5.86)));
 vec3 curved=normalize(mix(normalize(portEye),corneal,.78*shell));
 vec3 optic=normalize(mix(curved,bulge,.21));
 vec3 inward=refract(ray,optic,1./1.341);
 float depth=clamp(portEye.z-14.17,.0,3.73);
 vec2 q=radial+inward.xy*(depth/max(.28,-inward.z));
 float h=length(q);
 float a=atan(q.y,q.x+1.e-6)+.217*flSide;
 float seam=sin(14.*a+.74*sin(a*19.));
 float fold=sin(27.*a+.88*h)+.433*seam;
 // Corneal refraction also sees the ridges of the collarette. A single
 // correction along the refracted ray avoids a second texture walk.
 float irisRelief=.141*flDrop((h-3.27-.164*fold)/.55)+.043*fold+.11*flDrop((h-5.58)/.42);
 q-=inward.xy*(irisRelief*detail/max(.34,-inward.z));
 // The radial coordinate is attached to the moving pupil margin. Sample
 // the relief in polar space with analytic derivatives across the wrap.
 float radius=length(q);
 float ring=1.-smoothstep(5.39,6.21,radius+.046*fold);
 // The pupil opening lies behind the collarette and is very slightly
 // decentered. The iris pigment itself stays fixed to the source globe.
 float pupilDistance=length(q+vec2(.113*flSide,.071))+.034*seam+.021*fold;
 float pupilRadius=2.645+.29*flTissue.x+.134*flEye.x;
 float pupil=1.-smoothstep(pupilRadius-.126-.24*footprint,pupilRadius+.147+.24*footprint,pupilDistance);
 float t=clamp((radius-pupilRadius)/max(1.,5.79-pupilRadius),0.,1.);
 float remapped=mix(2.85*radius/pupilRadius,mix(2.85,5.92,t),smoothstep(pupilRadius-.118,pupilRadius+.118,radius));
 remapped+=max(0.,radius-5.79);
 vec2 hit=q*remapped/max(.0001,radius);
 vec2 irisUv=.5+vec2(hit.x,-hit.y)/32.6;
 vec3 base=texture2D(map,irisUv).rgb;
 float seed=.2641*flSide+.04617*flIrisId+.373;
 vec2 patternUv=vec2(atan(q.y,q.x+1.e-7)*.159154943+seed,t);
 vec2 tang=vec2(-q.y,q.x)*.159154943/max(.2,radius*radius);
 vec4 polar=textureGrad(flStroma,patternUv,
     vec2(dot(tang,dFdx(q)),dFdx(t)),vec2(dot(tang,dFdy(q)),dFdy(t)));
 vec2 warp=inward.xy*(polar.x-.48)*.54/max(.375,-inward.z);
 vec2 layer=patternUv-vec2(dot(tang,warp),dot(q,warp)/max(1.,3.1*radius));
 vec4 strand=textureGrad(flStroma,layer,
     vec2(dot(tang,dFdx(q)),dFdx(t)),vec2(dot(tang,dFdy(q)),dFdy(t)));
 // Filter the angular detail of the undersampled source close to the eye.
 // The cast's original pigment is still the low-frequency colour.
 vec2 dv=normalize(vec2(hit.y,hit.x)+.0001)*.0093;
 vec3 broad=(texture2D(map,irisUv+dv).rgb+texture2D(map,irisUv-dv).rgb+base)*.333333;
 vec3 sourceBase=base;
 base=mix(base,broad,ring*detail*flLens.x*.763);
 float whorl=a+.015*sin(31.*a+.36*h)+.013*sin(9.*a+2.7*h);
 float fibre=sin(76.*whorl+2.8*sin(41.*a-.32*h)+.49*h);
 float spokes=sin(181.*whorl+.49*fold-.36*h);
 float bronze=flDrop((radius-3.12-.19*fold-.042*spokes)/.241);
 float inner=flDrop((radius-4.78-.09*seam)/.917);
 float rim=flDrop((radius-5.59)/.419);
 // A partial transmission crescent opposite the brighter edge of the
 // cornea. Preserve the dark roots in the portrait pigment.
 float angle=clamp(.59-.6*q.y/5.9+.084*q.x,0.,1.);
 float scatter=.65+.36*angle+.19*inner;
 vec3 stroma=base*vec3(.362,.444,.483)*scatter;
 // Melanin at the collarette absorbs most of the bright radial spokes.
 vec3 umber=vec3(.028,.0132,.0078);
 stroma=mix(stroma,umber,.24+.119*inner);
 float crypt=flDrop((t-.41+.116*fold+.046*seam)/.133)*smoothstep(-.34,.68,flPattern(14.52*a));
 float stipple=flPattern(8.56*t+.48*seam+flPattern(71.18*a));
 float innerRoll=flDrop((pupilDistance-pupilRadius-.063)/.29);
 stroma*=1.+detail*(.087*stipple-.376*crypt-.25*innerRoll+.09*seam);
 
 stroma*=.93+.198*flPattern(9.31*whorl+q.y*.183);
 stroma*=1.+(.137*fibre+.156*bronze+.074*fold)*detail+.118*spokes*hair;
 stroma+=vec3(.008,.0047,.0031)*inner*angle*(1.+.714*fibre*detail);
 float lacuna=clamp((strand.w-.262)*1.7,-.21,.455);
 float shadeFold=.52*(strand.g-.451)+.33*(polar.g-.439)+.19*(strand.r-.49);
 float innerZone=smoothstep(.0,.19,t)*(1.-smoothstep(.81,1.,t));
 float pigmentLoad=(strand.b-.5)*.518+lacuna*.38;
 vec3 woven=mix(base*vec3(.245,.345,.409),vec3(.028,.015,.009),.296)*scatter;
 woven*=1.+detail*(1.61*max(-.254,shadeFold)-.463*pigmentLoad-.221*lacuna+.059*stipple+.059*seam-.122*innerRoll);
 woven+=vec3(.0097,.0064,.0034)*angle*(.23+.71*innerZone)*max(.0,1.+2.2*shadeFold);
 woven*=vec3(.918,.917,.947);
 stroma=mix(stroma,max(vec3(.001),woven),flLens.x);
 stroma=mix(stroma,vec3(.0024,.00129,.00116),.967*pupil);
 stroma*=1.-.636*rim;
 // The source globe contains a very dark baked upper half. Suppress that
 // stationary value under the orbital visibility evaluated at this pose.
 vec3 enamel=mix(sourceBase*vec3(.91,.965,1.036),vec3(.264,.24,.226),.403);
 float vessel=smoothstep(5.92,8.48,radius);
 float corner=smoothstep(7.1,12.85,lateral);
 float path=q.y-.36*sin(.89*q.x)-.132*sin(3.71*q.x+.33*q.y)-.22*sin(1.67*q.x);
 float line=path-1.34+.368*(abs(q.x)-9.)+.68*flSide;
 float fork=path-1.38-.51*(abs(q.x)-9.)+.68*flSide;
 float lineWidth=max(.046,.413*footprint);
 float red=flDrop(line/lineWidth)+.61*flDrop(fork/lineWidth)*smoothstep(8.72,9.4,abs(q.x));
 red+=.64*flDrop((path+1.286+.19*sin(q.x*1.35)+.07*q.x)/lineWidth);
 float lowerArc=q.y+2.6-.122*abs(q.x)+.41*flPattern(1.36*q.x+flSide)+.11*flPattern(4.61*q.x);
 red+=.75*flDrop(lowerArc/(1.18*lineWidth));
 red=detail*vessel*red*min(.56,.052/lineWidth);
 red+=.083*vessel*flDrop(path/.42)*flDrop((abs(q.x)-9.7)/2.84);
 
 enamel*=mix(vec3(1.),vec3(.935,.344,.36),red);
 float vasculature=.043+flLens.w*(.053+.054*corner)+.249*flTissue.x+.459*corner+.211*(1.-occlLower);
 enamel*=mix(vec3(.668,.74,.824),vec3(.972,.554,.443),vasculature);
 vec3 color=mix(enamel,stroma,ring);
 color*=mix(vec3(.861,.604,.544),vec3(1.),shade)*(.30+.70*shade);
 // A shallow limbal penumbra from the pigmented periphery and moving
 // tarsal edge. Avoid a hard binary cut around the iris.
 color*=1.-.118*flDrop((radius-6.02)/.67);
 color*=mix(.74,1.,opening)*mix(.665,1.,slit);
 float skirt=flDrop((sill-.08)/.86)*.23+flDrop(roof/1.09)*.214;
 float limbus=flDrop((radius-6.01+.041*fold)/.426);
 float irisArc=flDrop((q.y+1.41)/3.53);
 color*=1.-flLens.w*(.26*limbus+skirt+.125*ring*(1.-pupil)*irisArc);
 color*=1.-flLens.w*(1.-ring)*(.064+.086*(1.-edge)+.094*(1.-occlUpper));
 diffuseColor.rgb*=color*mix(vec3(1.22,1.33,1.46),vec3(1.48,1.58,1.67),ring);
 portIris=ring;portSharp=detail;portFibre=ring*(1.-pupil);
 flPupil=pupil;flLimbal=rim;flFine=hair;
 flShade=opening*edge*(.13+.87*slit);
 float meniscus=flDrop((sill-.196)/(.152+.29*footprint))*min(1.,.18/footprint);
 float ripple=.31+.48*flDrop((globe.x-3.718*flSide)/2.64)+.072*flPattern(globe.x*3.48);
 flLine=opening*edge*meniscus*ripple;
 flGlass=normalize(flBasis*optic);
`
const direct=/* glsl */`
     vec3 old=r.directSpecular;
     RE_Direct_Physical(src,p,n,v,c,m,r);
     vec3 l=src.direction;
     vec3 F=normalize(portFront);
     float sideGlow=saturate(dot(F*1.7-flGlass,l));
     r.directDiffuse+=src.color*m.diffuseContribution*(.158*portFibre*sideGlow);
     vec3 R=reflect(-v,flGlass);
     float forward=saturate(dot(R,l));
     float sun=smoothstep(.995,.999,dot(l,mat3(viewMatrix)*studyKey));
     float w=max(.034,length(fwidth(R))*.57);
     float ox=length(R-l);
     float spec=exp(-ox*ox/(w*w))*min(1.,.033/w);
     float pin=.121*exp(-174.*(1.-forward))+.795*spec;
     float strip=.017*exp(-538.*(1.-forward))+.351*spec;
     pin=mix(pin,strip,flLens.y);
     // Preserve the radiance and occlusion of real lights. No white spot
     // baked into the pupil. A broader secondary lobe is the fluid film.
     vec3 coat=min(vec3(.069),max(vec3(0.),r.directSpecular-old)*.29);
     coat*=1.-.72*flLens.y;
     r.directSpecular=old+flShade*(coat+src.color*pin*(.075+.28*sun));
`
const reflection=/* glsl */`
   vec3 viewDir=normalize(vViewPosition);
   vec3 R=normalize(reflect(-viewDir,flGlass));
   vec3 W=R*mat3(viewMatrix);
   float angular=max(.004,length(fwidth(R)));
   float sky=smoothstep(.064,.42,W.y);
   float fres=.021+.979*pow(1.-clamp(dot(flGlass,viewDir),0.,1.),5.);
   float blur=.071+.10*(1.-flFine)+.049*(1.-portIris);
   vec3 field=getIBLRadiance(viewDir,flGlass,blur);
   vec3 reflected=min(vec3(.38),field*min(.116,fres*1.174));
   float lashShade=flPattern(globe.x*4.1+R.y*6.2);
   float band=flDrop((W.y-.218+.027*flPattern(W.x*14.))/.194);
   float shadeW=.582+.165*lashShade*portSharp;
   vec3 openSky=vec3(.404,.546,.794)*sky*(.027+.067*band)*shadeW;
   // The bounced light on stage has finite extent. Intersect its angular
   // footprint with the reflected ray, clipped by the moving eyelid.
   vec3 lamp=normalize(studyCatch+vec3(.0,.115,.0));
   vec3 horizontal=normalize(cross(vec3(.001,1.,.001),lamp));
   vec3 vertical=normalize(cross(lamp,horizontal));
   vec2 delta=vec2(dot(W,horizontal),dot(W,vertical));
   delta.y+=.17*delta.x;
   float w=angular*.26+.008;
   float box=length(max(vec2(.0),abs(delta)-vec2(.046,.023)));
   float mask=(1.-smoothstep(.012,.025+w,box))*smoothstep(.95,.995,dot(W,lamp));
   float optics=min(1.,.067/max(.034,angular));
   vec3 bounce=vec3(.331,.294,.232)*mask*optics*(.83+.165*lashShade);
   // A broad broken strip of sky and a sharp sunward edge. This is an
   // analytic fill reflection. Its pose follows the battle lights, surface
   // and view, with lash occlusion and subpixel coverage at a distance.
   vec3 key=normalize(mat3(viewMatrix)*studyKey);
   vec3 wide=normalize(mat3(viewMatrix)*lamp);
   vec3 axis=normalize(vec3(-.078,.168,.982)+.161*key+.074*wide);
   vec2 d=R.xy-axis.xy;
   d.y+=d.x*(.115+.17*key.x);
   float scatterMask=flPattern((d.x+.058*d.y)*39.+.91*W.z)*portSharp;
   float horizon=d.y-.014*scatterMask;
   float pane=flDrop(horizon/(.056+.29*angular))*flDrop((d.x+.032)/.216);
   float gap=smoothstep(.0,.087,horizon+.064+.060*scatterMask);
   float energy=(.923+.19*scatterMask)*smoothstep(.48,.85,R.z);
   float halfPixel=.5*angular;
   float edgeSoft=max(.014,halfPixel);
   vec2 pin=(d-vec2(-.045,.012))*vec2(.954,1.167);
   float glintShape=length(pin)-.056+.018*scatterMask;
   float mark=1.-smoothstep(-edgeSoft,edgeSoft+.007,glintShape);
   float resolution=min(1.,.085/angular);
   float eyelash=1.-.42*flDrop(13.4*flPattern(142.*d.x+4.*d.y))*.91*hair;
   float breakup=.37+.28*flPattern(34.1*d.x+4.7*d.y)+.14*scatterMask;
   float soft=flDrop((pin.x+.013)/.108)*flDrop((pin.y-.018)/.096);
   bounce+=energy*eyelash*(vec3(.093,.127,.187)*pane*gap*breakup+
     vec3(.036,.043,.054)*soft+vec3(2.19,2.04,1.86)*mark*resolution);
   // Cut the reflected light through an irregular canopy of foreground
   // lashes. The same globe seen through a different aperture has a
   // different shape and falloff in the reflection.
   float strandShadow=.5+.5*flPattern(3.18*globe.x+flSide+.27*roof+.043*flIrisId);
   float coverage=smoothstep(-.04,.813+.682*strandShadow,roof);
   float skinReturn=flDrop((horizon+.037)/(.102+angular*.38))*flDrop(d.x/.339);
   float scatterEdge=flDrop((horizon-.019-.027*scatterMask)/(.031+angular*.31))*flDrop((d.x-.036)/.162);
   vec3 skyReflection=vec3(.115,.124,.159)*(.51+.55*strandShadow)*
     (skinReturn*(.147+.136*breakup)+.32*scatterEdge);
   bounce=mix(bounce,bounce*.658+skyReflection*energy,flLens.z);
   bounce*=mix(1.,.21+.79*coverage,flLens.z);
   openSky*=1.-.63*flLens.z;
   float exitPupil=smoothstep(.4,1.3,roof);
   bounce*=mix(.31,1.,portIris)*(.46+.54*exitPupil);
   float returnLight=sqrt(flShade)*mix(.92,1.125,flEye.x);
   reflectedLight.indirectSpecular*=.197*flShade;
   reflectedLight.indirectSpecular+=(reflected+openSky+bounce)*returnLight;
   reflectedLight.indirectSpecular+=flLine*(1.-.73*flLens.w)*(.067+.094*sky+.093*flEye.x)*vec3(.927,.772,.648);
`

function splice(source,start,end,insert){
 const a=source.indexOf(start),b=source.indexOf(end,a)
 if(a===-1||b===-1)throw Error('Update corneal shader adapter at '+start)
 return source.slice(0,a)+insert+source.slice(b+end.length)
}
export function cornea(s,u,eye){
 if(!weave)throw Error('Await loadCuticle before rendering detailed eyes')
 Object.assign(s.uniforms,u,{flStroma:{value:weave},flGlobe:{value:eye.quaternion},flSide:{value:Math.sign(eye.position.x)}})
 const vary='varying mat3 flBasis;\n'
 s.vertexShader=vary+s.vertexShader.replace('portNormal=normal;','portNormal=normal; flBasis=mat3(modelViewMatrix);')
 let f=s.fragmentShader
 // The base renderer can optionally have its own 17-knot lid shadow.
 // Replace it with the same live contours used to shade the skin.
 f=splice(f,'// Refraction is local','*irisMask;',pigment)
 f=splice(f,'vec3 old=r.directSpecular;','(.217*portFibre*sideGlow);',direct)
 f=splice(f,'reflectedLight.indirectSpecular+=vec3(1.43','*mix(.47,1.,portSharp);',reflection)
 f=f.replace('outgoingLight-=(1.-portOcclusion)*totalSpecular;','')
 s.fragmentShader=vary+optics+margins+f
}
