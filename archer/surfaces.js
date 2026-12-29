import * as T from 'three'
import { studs, quiver, sash, pauldrons } from './gear.js'
import { groom } from '../vijaya/details.js'

const common = `
varying vec3 modelPoint;
varying vec3 modelN; varying vec3 collarNormal; uniform sampler2D collarAtlas;
uniform sampler2D sheet;
uniform sampler2D closeUp;
float s(float a,float b,float v){return smoothstep(a,b,v);}
float band(float a, float b, float k, float v){return s(a-k,a+k,v)*(1.-s(b-k,b+k,v));}
float ellipse(vec2 p,vec2 radii){return 1.-s(.58,1.,length(p/radii));}
vec3 srgb(vec3 c){return pow(max((c+.055)/1.055,vec3(0.)), vec3(2.4));}
float luma(vec3 c){return dot(c,vec3(.27,.58,.15));}
vec3 microNormal(vec3 n,vec3 pos,float h){
  vec3 a=dFdx(pos),b=dFdy(pos);
  vec3 ca=cross(b,n),cb=cross(n,a);
  float det=dot(a,ca);
  vec3 slope=(ca*dFdx(h)+cb*dFdy(h))*sign(det);
  float den=max(abs(det),.00000001);
  return normalize(n-slope/max(den,length(slope)*1.65));
}
`
// The four views and two detail maps are projected in the bind pose.
// The seams follow anatomical boundaries and stay fixed during an orbit.
const prince = `
  vec3 p=modelPoint;
  float x=p.x-10., z=p.z, ax=abs(x);
  float d=690.-p.y;
  float h=d-25.*band(286.,400.,89.,d)-12.*s(325.,500.,d)*(1.-s(557.,641.,d));
  vec3 front=texture2D(sheet,vec2(285.+x,h)/vec2(2172.,724.)).rgb;
  vec3 back=texture2D(sheet,vec2(1355.-x*.986,d)/vec2(2172.,724.)).rgb;
  vec3 sideL=texture2D(sheet,vec2(819.-z*.975,h)/vec2(2172.,724.)).rgb;
  vec3 sideR=texture2D(sheet,vec2(1894.+z*.977,h)/vec2(2172.,724.)).rgb;
  // Piecewise registration for the eyes, nostrils, lip line, and chin.
  float y=462.+(d-361.)*3.34 + 26.*s(367.,433.,d)-8.*s(439.,490.,d)+20.*s(500.,563.,d);
  vec2 detail=vec2(581.+x*3.16,y);
  float a=band(241.,570.,46.,d)*(1.-s(102.,141.,ax))*s(122.,182.,z);
  front=mix(front,texture2D(closeUp,detail/vec2(1122.,1402.)).rgb,a);
  float sides=mix(1.-s(68.,141.,z),1.-s(128.,219.,z),max(s(133.,174.,ax),1.-s(171.,284.,d)));
  vec3 hair=texture2D(sheet,vec2(1356.+x*.74,240.+z*.57)/vec2(2172.,724.)).rgb;
  vec3 side=mix(sideL,sideR,step(0.,x));
  vec3 paint=mix(mix(front,side,sides),back,1.-s(-204.,-104.,z));
  hair=mix(hair,side,s(156.,218.,ax)*s(60.,132.,d)*(1.-s(237.,342.,d))*(1.-s(.14,.27,luma(side))));
  float cap=max(1.-s(132.,200.,d),max(s(166.,198.,ax),1.-s(-119.,-70.,z))*(1.-s(400.,454.,d)));
  cap=max(cap,s(196.,221.,ax));
  cap=max(cap,s(144.,180.,ax)*s(464.,509.,d)*(1.-s(-30.,39.,z)));
  float temple=s(105.,139.,ax)*s(76.,133.,z)*(1.-s(316.,365.,d));
  cap=max(cap,temple);
  cap=max(cap,s(155.,180.,ax)*(1.-s(304.,364.,d)));
  
  cap=max(cap,s(113.,148.,ax)*(1.-s(346.,386.,d))*s(70.,119.,z));
  cap=max(cap,s(222.,236.,z)*(1.-s(279.,315.,d)));
  cap=max(cap,s(141.,184.,ax)*(1.-s(328.,360.,d)));
  float edge=max(1.-s(65.,150.,d),s(.102,.246,luma(paint))*cap);
  float scalp=(1.-s(150.,192.,d))+s(146.,191.,ax)*(1.-s(265.,356.,d));
  edge=max(edge,clamp(scalp,0.,1.));
  edge=max(edge,s(92.,150.,ax)*s(165.,224.,z)*(1.-s(293.,340.,d)));
  edge=max(edge,s(130.,155.,ax)*s(470.,502.,d)*(1.-s(65.,124.,z)));
  // Erase the studio reflection on the scan under the separate metal studs.
  float disk=band(418.,477.,16.,d)*s(124.,150.,ax)*(1.-s(57.,98.,z))*s(.062,.16,paint.g-paint.b)*s(.41,.61,paint.g);
  
  float patina=ellipse(vec2(z-mix(4.,34.,step(0.,x)),h-436.),vec2(39.,33.))*s(118.,137.,ax);
  paint=mix(paint,vec3(.49,.278,.182),max(patina,disk));
  edge=max(edge, s(109.,143.,ax)*s(63.,107.,z)*(1.-s(329.,372.,d)));
  edge=max(edge, s(208.,236.,z)*(1.-s(295.,318.,d))*s(65.,103.,ax));
  edge=max(edge,s(155.,182.,ax)*s(427.,462.,d)*(1.-s(54.,92.,z)));
  edge=max(edge,s(108.,148.,ax)*s(461.,508.,d)*(1.-s(-10.,45.,z)));
  
  paint=mix(paint,hair,edge);
  float ear=band(425.,480.,8.,d)*s(121.,140.,ax)*band(-19.,78.,11.,z);
  paint=mix(paint,vec3(.49,.26,.159),ear*.85);
  // Back of the neck lies in shadow under the long waves.
  paint=mix(paint,hair,max(s(167.,196.,ax),s(215.,232.,z)*s(36.,70.,ax))*(1.-s(274.,304.,d))*.82);
  paint=mix(paint,hair,s(220.,238.,z)*s(15.,34.,ax)*(1.-s(275.,310.,d)));
  float nape=s(552.,659.,d)*(1.-s(78.,153.,z));
  float dark=1.-s(.105,.228,luma(paint));
  float locks=dark*max(1.-s(240.,315.,d),max(s(132.,162.,ax),1.-s(14.,99.,z)));
  float eye=ellipse(vec2(ax-64.,d-361.),vec2(31.,11.7))*s(143.,169.,z);
  float v=luma(paint);
  float metal=0.;
  float gloss=mix(.59,.49,s(.47,.79,v));
  gloss=mix(gloss,.81,locks);
  gloss=mix(gloss,.675,eye);
  float relief=mix(.074,.23,locks)*(1.-.94*eye);
  vec3 base=srgb(paint)*vec3(.85,.82,.80);
  base*=1.-.44*nape;
  vec2 gaze=vec2(x-sign(x)*64.,d-360.);
  float iris=eye*(1.-s(11.25,13.55,length(gaze)));
  base*=1.-.3*eye;
  base=mix(base,vec3(.071,.031,.009)*s(4.,9.,length(gaze)),iris*.74);
  float glint=ellipse(gaze-vec2(-3.,-3.25),vec2(1.85,1.3));
  base+=vec3(.73,.83,.93)*iris*glint;
  base*=1.-.18*locks;
  vec3 local=(p-vec3(10.,0.,-10.))*.274+vec3(0.,819.,0.);
`
const tunic = `
  vec3 local=modelPoint;
  vec3 N=normalize(modelN);
  float y=1015.-local.y,x=local.x,z=local.z,ax=abs(x);
  float armC=118.+clamp((y-315.)*.27,0.,57.)-5.*s(534.,555.,y);
  float arm=s(armC-35.,armC-26.,ax)*band(222.,634.,12.,y);
  float armZ=-16.+clamp((y-382.)*.26,0.,51.);
  float sideZ=z-armZ*arm;
  float fx=sign(x)*mix(ax,armC+(ax-armC)*mix(.74,.81,s(540.,565.,y)),arm);
  float fy=y;
  vec3 front=texture2D(sheet,vec2(239.+fx,fy)/vec2(1536.,1024.)).rgb;
  vec3 back=texture2D(sheet,vec2(959.-fx,fy)/vec2(1536.,1024.)).rgb;
  vec3 sideL=texture2D(sheet,vec2(603.-z,y)/vec2(1536.,1024.)).rgb;
  vec3 sideR=texture2D(sheet,vec2(1315.+z,y)/vec2(1536.,1024.)).rgb;
  vec3 side=mix(sideL,sideR,step(0.,x));
  float frontMask=s(-16.,14.,sideZ+8.*N.z);
  float sideMask=s(.42,.84,abs(N.x))*(1.-s(.34,.86,abs(N.z)));
  sideMask*=1.-(1.-arm)*band(186.,624.,33.,y);
  sideMask*=1.-arm;
  sideMask*=1.-.9*band(537.,642.,14.,y);
  sideMask=mix(sideMask,1.-s(20.,44.,abs(z)),band(189.,286.,18.,y)*s(74.,115.,ax));
  // Upper torso and baldric from the fabric detail sheet.
  vec2 uv=vec2(626.+fx*4.6,1070.+(y-402.)*4.97);
  vec3 fine=texture2D(closeUp,uv/1254.).rgb;
  float fineMask=band(186.,410.,8.,y)*(1.-s(125.,138.,ax))*(1.-arm*s(268.,297.,y));
  front=mix(front,fine,fineMask);
  vec3 paint=mix(mix(back,front,frontMask),side,sideMask);
  // Keep the arms separate from the torso even in the side views.
  float skinX=112.+clamp((y-305.)*.266,0.,59.);
  float strip=sign(x)*(skinX+clamp((ax-armC)*.66,-14.,14.));
  vec3 muscle=texture2D(sheet,vec2(238.+strip,fy)/vec2(1536.,1024.)).rgb;
  vec3 triceps=texture2D(sheet,vec2(958.-strip,fy)/vec2(1536.,1024.)).rgb;
  float sideArm=arm*band(301.,541.,5.,y);
  paint=mix(paint,mix(triceps,muscle,s(-9.,10.,sideZ)),sideArm);
  // Extend the sleeve under the real brass lames.
  vec3 shoulder=texture2D(closeUp,vec2(1097.+z*.84,458.+(y-225.)*.86)/1254.).rgb;
  float shoulderMask=s(62.,74.,ax)*band(191.,278.,13.,y);
  float shiny=max(s(74.,84.,ax),s(.028,.062,paint.g-paint.b));
  paint=mix(paint,shoulder*(.8+.17*s(231.,271.,y)),shoulderMask*shiny);
  // Cover the upper seam of the two sheets with folded indigo.
  float cap=s(27.,39.,ax)*(1.-s(68.,91.,ax))*band(176.,207.,7.,y);
  cap*=1.-s(16.,34.,abs(z+15.))*(1.-s(.25,.58,paint.g));
  vec3 indigo=texture2D(closeUp,vec2(401.+x*1.35,332.+(z+42.)*3.4)/1254.).rgb;
  paint=mix(paint,indigo*.85,.98*cap);
  float ribs=(1.-arm)*s(42.,83.,ax)*band(261.,406.,21.,y);
  vec3 folds=texture2D(closeUp,vec2(449.+z*3.,355.+(y-278.)*4.)/1254.).rgb;
  paint=mix(paint,folds*.66,ribs*(1.-s(21.,48.,abs(z))));
  float flank=(1.-arm)*s(52.,82.,ax)*band(265.,425.,22.,y);
  paint=mix(paint,folds*.7,flank*(1.-s(34.,59.,abs(z)))*s(.2,.35,paint.r));
  float inside=arm*s(.24,.90,-N.x*sign(x))*band(292.,579.,26.,y);
  paint*=1.-.39*inside;
  float neckline=(1.-s(187.,201.,y))*(1.-s(23.,37.,ax));
  vec3 throatTone=texture2D(closeUp,vec2(624.+x*2.25,23.+(y-175.)*1.89)/1254.).rgb;
  paint=mix(paint,throatTone,neckline);
  float v=luma(paint);
  float bronze=s(.27,.51,paint.g)*s(.04,.15,paint.g-paint.b);
  float metal=bronze*max(band(229.,262.,6.,y)*band(23.,65.,3.,x)*s(20.,42.,z),max(arm*band(312.,342.,8.,y)*s(.13,.23,paint.g-paint.b),band(426.,455.,7.,y)*band(-20.,26.,4.,x)));
  metal*=.87;
  float cotton=s(.0,.048,paint.b-paint.r);
  float skin=arm*max(band(300.,452.,6.,y),band(533.,654.,8.,y))*(1.-metal);
  skin=max(skin,neckline);
  float gloss=.755-metal*.41-.16*skin;
  float relief=.18+metal*.18;
  vec3 base=srgb(paint);
  base*=mix(vec3(.86,.82,.82),vec3(.79,.99,1.20),cotton);
  base*=1.-.3*neckline;
`
const collar = `
 float blend=s(805.,816.,local.y)*(1.-s(826.,842.,local.y))*(1.-s(33.,37.,length(local.xz)));
 vec2 skinUV=vec2(634.+2.29*local.x+.48*local.z,22.+(842.-local.y)*1.03);
 vec3 throat=texture2D(collarAtlas,skinUV/1254.).rgb;
 base=mix(base,srgb(throat)*(.75-.23*s(812.,843.,local.y)),blend);
 gloss=mix(gloss,.66,blend);
 metal*=1.-blend;
 relief*=1.-blend;
`
function skin(code, atlas, detail, torso, isHead) {
  const m = new T.MeshStandardMaterial({ roughness: 0.64 })
  m.customProgramCacheKey = () => (isHead ? 'archer-face' : 'archer-suit')
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sheet: { value: atlas },
      closeUp: { value: detail },
      collarAtlas: { value: torso },
    })
    const offset = isHead ? 'vec3(-10.,25.,10.)' : 'vec3(0.,7.,0.)'
    shader.vertexShader =
      'varying vec3 modelPoint; varying vec3 modelN; varying vec3 collarNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    modelPoint=position; modelN=normal; collarNormal=normalMatrix*normalize(vec3(position.x,0.,position.z)+${offset});`,
      )
    if (isHead)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight*=1.-.48*iris;outgoingLight+=vec3(.37,.41,.54)*glint*iris;\n#include <opaque_fragment>',
      )
    shader.fragmentShader =
      common +
      shader.fragmentShader
        .replace('#include <map_fragment>', code + collar + '\ndiffuseColor.rgb*=base;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gloss;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace(
          '#include <normal_fragment_maps>',
          'normal=microNormal(normal,-vViewPosition,v*relief);normal=normalize(mix(normal,normalize(collarNormal),blend));',
        )
  }
  return m
}
export function dress(model, head, body, headSheet, face, suit, torso) {
  const pivot = new T.Group()
  head.material = skin(prince, headSheet, face, torso, true)
  head.position.set(-10, 0, 10)
  pivot.position.set(0, 819, 0)
  pivot.scale.setScalar(0.274)
  pivot.add(head)
  model.add(pivot)
  groom(head, { density: 0.049, length: 1.23, curl: 0.46 })
  studs(head)
  body.material = skin(tunic, suit, torso, torso, false)
  model.add(body)
  quiver(model)
  pauldrons(model)
  const wave = sash(model)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  return (t, mode) => {
    wave(mode === 0 ? t : 0)
  }
}
