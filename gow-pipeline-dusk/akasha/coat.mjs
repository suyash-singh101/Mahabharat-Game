// A short coat has a soft coloured halo from the medulla and a narrower
// directional reflection from the surface. Use a brushed dielectric and a
// sheen lobe. Lay follows the muscles, including over the UV islands in
// the original scan. Bay points follow UC Davis Veterinary Genetics Lab.
import * as T from 'three'
import {hideNoise} from './hide.mjs'
import {loadGpuTexture} from './ktx2.mjs'
let preparation
const swatch={value:null}
export function fibres(){
 return preparation??=loadGpuTexture('/gow-pipeline-dusk/assets/Akasha/Pile.png',img=>{
    img.flipY=false;img.wrapS=img.wrapT=T.RepeatWrapping
    img.anisotropy=8
 }).then(img=>{
    swatch.value=img
 })
}

const shader=/*glsl*/`
 varying vec3 vEquine;
 varying vec4 vMark;
 uniform sampler2D uPile;
 uniform vec4 uHorse;
 vec3 acrossHide;
 float roan;
`
const hair=/*glsl*/`
 {
  vec3 p=vEquine;
  float lightHorse=uHorse.x;
  float seed=uHorse.y;
  float bloom=uHorse.z;
  float strength=uHorse.w;
  vec3 du=dFdx(p),dv=dFdy(p);
  vec3 plane=abs(cross(du,dv));
  plane/=max(1.e-17,max(plane.x,max(plane.y,plane.z)));
  plane*=plane*plane;
  plane/=max(.0001,plane.x+plane.y+plane.z);
  vec3 J=dFdx(-vViewPosition),K=dFdy(-vViewPosition);
  vec3 a=cross(K,normal),b=cross(normal,J);
  float det=dot(a,J);
  float inv=sign(det)/max(abs(det),1.e-14);
  vec3 q=p+seed;
  float major=grain3(q*4.27),minor=grain3(q*13.29);
  float dapples=grain3(q*22.73+major*2.);
  float edge=grain3(q*69.3+minor);
  float pin=grain3(q*159.)*(1.-smoothstep(.001,.006,length(fwidth(p))));
  float sock=1.-smoothstep(.428,.955,p.y+major*.138+.06*minor+.027*dapples);
  float cheek=smoothstep(.765,1.044,-p.z)*smoothstep(1.343,1.737,p.y);
  float noseGate=smoothstep(.857,1.05,-p.z)*(1.-smoothstep(1.62,1.79,p.y+major*.105));
  float lower=1.-smoothstep(.64,1.28,p.y);
  float crest=smoothstep(1.535,2.073,p.y)*(1.-smoothstep(-.692,-.172,p.z));
  float part=exp(-pow(abs(p.x)*11.,2.))*crest;
  // Three continuous charts keep the grain from stretching under the
  // jaw. Short hairs converge above the leg and sweep back on the barrel.
  vec3 np=p+vec3(.028,.019,.034)*major+vec3(.016,.002,.007)*minor;
  vec3 uv=np*4.816;
  mat2 lay=mat2(.861,.509,-.509,.861);
  vec4 L=texture2D(uPile,lay*uv.xy);
  vec4 U=texture2D(uPile,uv.xz+.54);
  vec4 S=texture2D(uPile,lay*uv.yz+.367);
  vec4 F=texture2D(uPile,uv.zy-.165);
  float down=max(lower,cheek);
  vec4 X=mix(S,F,down);
  vec2 top=plane.x*X.ba+plane.y*U.ba+plane.z*L.ba;
  float hairTone=top.x-.503,roots=top.y-.636;
  vec2 side=transpose(lay)*(S.rg-.5);
  vec2 face=transpose(lay)*(L.rg-.5);
  vec3 slope=plane.x*vec3(0.,mix(side,F.gr-.5,down))
            +plane.y*vec3(U.r-.5,0.,U.g-.5)+plane.z*vec3(face,0.);
  vec3 grad=(a*dot(du,slope)+b*dot(dv,slope))*inv;
  vec3 axis=normalize(mix(vec3(.06,-.43,1.),vec3(.035,-1.,.137),down)+vec3(.17,.21,.08)*dapples);
  vec3 tangent=(a*dot(du,axis)+b*dot(dv,axis))*inv;
  acrossHide=normalize(cross(normal,tangent)+vec3(.000001));
  float grit=major*.36+minor*.23+pin*.16+.12*edge;
  float dust=1.-smoothstep(.031,.366,p.y+.146*major+.066*dapples+.068*edge+.016*pin);
  float ear=smoothstep(2.073,2.218,p.y+.069*minor);
  vec3 bay=mix(vec3(.013,.005,.003),vec3(.075,.022,.011),bloom);
  float warm=smoothstep(.906,1.39,p.y+.27*major)*(1.-smoothstep(1.38,1.86,p.y+.2*minor));
  bay*=1.+.23*warm+.53*major+.36*dapples-.141*minor+.13*edge;
  bay=mix(bay,vec3(.008,.006,.006),max(max(sock,.84*part),ear));
  float cloud=smoothstep(.22,.64,dapples+.54*major+.34*edge);
  vec3 grey=mix(vec3(.548,.513,.461),vec3(.264,.253,.228),cloud);
  grey*=1.-.37*sock-.34*ear;
  float star=abs(p.x-.012*major-.012*sin(p.y*27.+seed)+.018*edge+.007*pin);
  float blaze=.025+.034*exp(-pow(abs(p.y-1.954)*21.,2.))-.008*minor;
  float mark=(1.-smoothstep(blaze-.005,blaze+.005,star))*(1.-smoothstep(.036,.123,abs(p.y-1.952)))
    *smoothstep(.978,1.037,-p.z);
  float sockLine=(1.-smoothstep(.32,.354,p.y+.13*major+.056*dapples+.017*pin))*(p.x<0.&&p.z>0.?1.:0.);
  float white=max(lightHorse,strength*max(mark,sockLine));
  roan=white;
  vec3 color=mix(bay,grey,white);
  color=mix(color,vec3(.017,.012,.011),noseGate*.951);
  float horn=1.-smoothstep(.092,.106,p.y+dapples*.019);
  color=mix(color,vec3(.075,.049,.03),horn);
  color*=1.+grit+.95*hairTone+.55*roots;
  float oil=smoothstep(.21,.63,minor+.74*major+.21*edge+.12*roots);
  color=mix(color,vec3(.067,.046,.032)*(1.+grit+1.32*roots),dust*.703);
  diffuseColor.rgb=max(vec3(.001),color);
  roughnessFactor=.493+.062*white+.054*major+.17*hairTone-.095*oil-.036*horn-.062*dust;
  normal=normalize(normal-clamp(grad*(.595-.131*horn),vec3(-.45),vec3(.45)));
  metalnessFactor=0.;
  int tissue=int(vMark.w+.5);
  if(p.y<.212){
    // Horn fibres run down from the coronet. Darker at the damp wall,
    // abraded on the leading edge, with silt packed into the concave sole.
    float y=vMark.x;
    float hairline=y+.012*edge+.013*pin+.027*dapples;
    float wall=smoothstep(-.043,.018,hairline);
    float scale=clamp(y,.0,1.);
    vec2 origin=vec2(p.z<.3?.181:.173,p.z<.3?-.363:.837);
    vec2 profile=vec2(abs(p.x-.00182),p.z)-origin;
    profile.y-=.037*(1.-scale);
    float phi=atan(profile.y,profile.x+.000001);
    float stria=sin((phi+.071*major)*117.);
    float hair=sin((phi+.018*edge)*362.);
    float stepSize=length(fwidth(p));
    float bandlimit=1.-smoothstep(.0011,.0041,stepSize);
    float grains=bandlimit*(.091*stria+.141*hair+.4*pin);
    float heel=smoothstep(.01,.088,profile.y);
    float lamp=.57+.23*cos(phi*4.+seed)+.13*minor+.16*dapples+.078*sin(phi*17.);
    float wallRing=sin(64.*hairline+1.6*sin(phi*1.74))*.061;
    vec3 umber=mix(vec3(.009,.006,.005),vec3(.071,.052,.038),lamp);
    umber*=1.+wallRing+grains+.29*edge+.31*pin+.71*minor;
    float line=1.-smoothstep(.011,.025,abs(y-1.04));
    float sole=smoothstep(1.059,1.083,y);
    float soft=smoothstep(1.19,1.35,y);
    float pack=smoothstep(.52,.97,hairline+.21*edge+.15*minor+.276*pin);
    vec3 bed=mix(vec3(.064,.047,.036),vec3(.022,.013,.007),soft);
    vec3 abrasion=vec3(.084,.051,.032)*(1.+.73*dapples+.66*edge+.98*pin);
    vec3 plate=mix(mix(umber,bed,sole),abrasion,.58*pack)+vec3(.052,.041,.022)*line;
    plate*=1.-.31*heel*(1.-sole);
    float seam=1.-smoothstep(.016,.073,abs(hairline+.031));
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.61*seam),plate,wall);
    roughnessFactor=mix(roughnessFactor,.341+.118*heel+.21*pack+.134*sole+.21*grains,wall);
    vec3 nick=vec3(sign(p.x)*profile.y,0.,-profile.x)*(.57*stria+.264*hair);
    vec3 scuff=nick;
    vec3 microH=(cross(K,normal)*dot(du,scuff)+cross(normal,J)*dot(dv,scuff))*inv;
    normal=normalize(normal-microH*wall*bandlimit-.17*wall*grad);
  }else if(tissue==1){
    vec2 uv=vMark.xy-vec2(.583,.14);
    float r=length(uv);
    float angle=atan(uv.y,uv.x+.0001);
    float grain=sin(74.*angle+.732*r)+.5*sin(128.*angle-2.1*r)+.29*sin(23.*angle);
    vec2 rel=uv*vec2(.489,1.);
    float iris=smoothstep(4.09,4.62,length(rel)+.21*grain);
    float fringe=smoothstep(12.45,14.7,r);
    float mass=1.-smoothstep(.06,.46,abs(uv.y-4.54)/2.72+.19*grain);
    iris*=1.-mass*(1.-smoothstep(2.,6.3,abs(uv.x)));
    vec3 hazel=vec3(.031,.012,.004)*(.572+.121*grain+.13*edge);
    vec3 globe=mix(vec3(.0017,.0012,.0011),hazel,iris*(1.-fringe));
    float white=smoothstep(15.8,18.6,r);
    diffuseColor.rgb=mix(globe,vec3(.142,.108,.076)*(1.+.49*minor),white);
    roughnessFactor=.085+.076*white;
    normal=normalize(normal+clamp(grad*(.595-.131*horn),vec3(-.45),vec3(.45)));
  }else if(tissue==2){
    float lid=vMark.x;
    vec3 line=mix(vec3(.011,.007,.006),vec3(.025,.017,.014),smoothstep(.07,.211,lid));
    float root=(1.-smoothstep(.136,.516,lid))*.626;
    float film=1.-smoothstep(.016,.059,lid);
    diffuseColor.rgb=mix(line*(.89+.68*minor+.46*pin),diffuseColor.rgb,smoothstep(.126,.918,lid));
    diffuseColor.rgb*=1.-root+.414*film;
    roughnessFactor=mix(.511+.085*pin-.305*film,roughnessFactor,smoothstep(.21,.79,lid));
  }else if(tissue==3){
    roughnessFactor=.118;
    diffuseColor.rgb=vec3(.073,.023,.021);
  }else if(tissue==4){
    roughnessFactor=.429;
    diffuseColor.rgb=vec3(.009,.006,.005);
  }else if(tissue==5){
    float value=vMark.x;
    float flex=vMark.z;
    vec3 wet=mix(vec3(.058,.007,.005),vec3(.021,.014,.012),smoothstep(.17,.736,value));
    diffuseColor.rgb=mix(wet*value*value*(.92+minor*.47+pin*.227),diffuseColor.rgb,vMark.y);
    roughnessFactor-=.172*flex;
    normal=normalize(normal+.27*flex*grad);
  }else if(tissue==8){
    float r=clamp(vMark.x+.087*pin+.065*edge,0.,1.);
    float helix=vMark.y;
    float tip=smoothstep(.22,.859,vMark.z);
    vec3 soft=mix(vec3(.029,.013,.009),vec3(.285,.175,.153),lightHorse);
    soft*=1.+.51*minor+1.18*hairTone+.742*pin+.31*edge;
    vec3 skin=mix(soft,vec3(.014,.005,.002),.95*smoothstep(.36,1.,r));
    diffuseColor.rgb=mix(diffuseColor.rgb,skin,smoothstep(.021,.651,r));
    diffuseColor.rgb*=1.+.22*helix-.45*tip;
    roughnessFactor+=.161*r;
  }else if(tissue==9){
    diffuseColor.rgb=mix(vec3(.035,.021,.015),vec3(.359,.283,.217),lightHorse);
    roughnessFactor=.623;
  }else if(tissue==6){
    float depth=vMark.x;
    float curvature=vMark.y;
    float corner=vMark.z;
    float lip=smoothstep(4.,6.,curvature)*(1.-smoothstep(10.,14.,curvature))*corner;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.008,.007)*(1.+.45*minor),lip*.835)*depth;
    roughnessFactor=mix(roughnessFactor,.241+pin*.206,lip);
    normal=normalize(normal+lip*.317*grad);
  }
 }
 #include <lights_physical_fragment>
 #ifdef USE_ANISOTROPY
  material.anisotropyB=normalize(cross(normal,acrossHide));
  material.anisotropyT=cross(material.anisotropyB,normal);
 #endif
 #ifdef USE_SHEEN
  material.sheenColor=(1.-.91*(1.-smoothstep(.108,.196,vEquine.y)))*mix(vec3(.053,.027,.021),vec3(.173,.166,.158),roan)*mix(.094,1.,vMark.w<.5?1.:vMark.w<1.5?0.:vMark.w<2.5?smoothstep(.16,.735,vMark.x):vMark.w<4.5?0.:vMark.w<5.5?vMark.y:vMark.x);
 #endif
`

export function coat(seed,white=false){
 const material=new T.MeshPhysicalMaterial({name:'Ashva • coat',roughness:.515,metalness:0,
  sheen:.34,sheenColor:0xc59969,sheenRoughness:.56,anisotropy:.426,ior:1.417,side:T.DoubleSide})
 material.customProgramCacheKey=()=> 'asva.pile'
 material.onBeforeCompile=s=>{
  s.uniforms.uPile=swatch
  s.uniforms.uHorse={value:new T.Vector4(white?1:0,seed*7.12,seed?.226:.653,seed?0:1)}
  s.vertexShader='attribute vec3 coatBind; attribute vec4 equineMark; varying vec4 vMark; varying vec3 vEquine;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvEquine=coatBind;vMark=equineMark;')
  s.fragmentShader=hideNoise+shader+s.fragmentShader.replace('#include <lights_physical_fragment>',hair)
 }
 return material
}
