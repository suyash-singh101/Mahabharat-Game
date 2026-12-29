import * as T from 'three'
import { groom, earrings } from './details.js'

// View weights are bound to anatomical regions in rest coordinates, not the
// camera. Rotating the camera or key light never slides a feature across skin.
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
const bodyColor = `
  vec3 p=modelPoint;
  float y=1015.-p.y, x=p.x,z=p.z;
  vec3 n=normalize(modelN);
  float ax=abs(x);
  float ac=113.+clamp((y-313.)*.247,0.,49.)-11.*s(536.,610.,y);
  float az=-16.+52.*s(391.,542.,y);
  float arm=s(ac-36.,ac-30.,ax)*band(221.,612.,9.,y)*(1.-s(41.,65.,abs(z-az)));
  float median=1.-arm;
  float chest=median*(1.-s(71.,98.,ax));
  float wall=median*band(305.,470.,22.,y)*s(47.,77.,ax);
  float sleeve=arm*band(274.,585.,15.,y);
  float xr=sign(x)*mix(ax,ac+(ax-ac)*.77,sleeve);
  float along=mix(z,z-az+(-24.+59.*s(385.,534.,y)),sleeve);
  float y0=y-7.*s(362.,528.,y)*(1.-s(580.,631.,y));
  y0-=arm*(6.*band(227.,285.,10.,y)+3.*band(299.,355.,7.,y));
  vec3 front=texture2D(sheet,vec2(240.+xr*.975,y0)/vec2(1536.,1024.)).rgb;
  vec3 back=texture2D(sheet,vec2(942.-xr*.974,y0)/vec2(1536.,1024.)).rgb;
  float sideY=y-6.*band(180.,280.,17.,y)-5.*s(350.,500.,y);
  vec3 left=texture2D(sheet,vec2(575.-along*.94,sideY)/vec2(1536.,1024.)).rgb;
  vec3 right=texture2D(sheet,vec2(1292.+along*.94,sideY)/vec2(1536.,1024.)).rgb;
  vec2 plateUV=vec2(626.+x*4.09,405.+(y-271.)*4.01);
  vec3 fine=texture2D(closeUp,plateUV/1254.).rgb;
  float fineMix=band(161.,448.,7.,y)*(1.-s(123.,141.,ax))*max(chest,1.-s(258.,283.,y));
  front=mix(front,fine,fineMix);
  vec3 side=mix(left,right,step(0.,x));
  float frontMask=s(-18.,18.,mix(z,z-az,sleeve)+7.*n.z);
  float sideMask=s(.40,.88,abs(n.x))*(1.-s(.32,.89,abs(n.z)));
  sideMask=mix(sideMask,1.-s(8.,32.,abs(z-az)),sleeve);
  sideMask*=1.-.98*median*band(206.,571.,33.,y);
  sideMask*=1.-.96*chest*band(173.,455.,27.,y);
  sideMask=mix(sideMask,1.-s(24.,49.,abs(z+18.)),s(78.,109.,ax)*band(182.,276.,13.,y));
  sideMask=max(sideMask,band(153.,195.,12.,y)*s(44.,65.,ax)*(1.-s(38.,57.,abs(z+20.))));
  sideMask*=1.-s(11.,29.,z)*(1.-s(49.,74.,ax));
  vec3 paint=mix(mix(back,front,frontMask),side,sideMask);
  // Wrap a band of punched scales around the ribcage where arms
  // otherwise occlude the side capture.
  float u=abs(fract((z+30.)*.009)-.5)*2.;
  vec3 mail=texture2D(closeUp,vec2(367.+u*148.,(y-271.)*4.01+405.)/1254.).rgb;
  paint=mix(paint,mail*.69,wall*(1.-s(51.,79.,abs(z-11.))));
  vec3 sash=texture2D(closeUp,vec2(340.+u*238.,1086.+(y-444.)*1.8)/1254.).rgb;
  paint=mix(paint,sash*.8,median*s(69.,102.,ax)*band(451.,498.,10.,y)*(1.-s(52.,87.,abs(z))));
  float flank=median*band(279.,472.,31.,y)*s(42.,76.,ax);
  paint*=1.-.27*flank*(1.-s(35.,73.,abs(z-12.)));
  float inside=band(294.,549.,15.,y)*s(.12,.86,-n.x*sign(x))*arm;
  paint*=1.-.36*inside;
  float throat=(1.-s(169.,196.,y))*s(-63.,-34.,z)*(1.-s(28.,37.,ax));
  vec3 throatMap=texture2D(closeUp,vec2(626.+x*3.1,37.+(y-172.)*2.4)/1254.).rgb;
  paint=mix(paint,throatMap,throat);
  float v=luma(paint);
  float saffron=s(.21,.35,paint.r-paint.g)*s(.16,.42,paint.r-paint.b);
  float gold=s(.20,.46,paint.g)*s(.024,.12,paint.g-paint.b)*(1.-saffron);
  float bandGold=arm*band(301.,325.,5.,y0);
  float forearm=arm*(band(259.,423.,17.,y)+s(522.,546.,y));
  float neck=(1.-s(25.,46.,ax))*(1.-s(185.,205.,y));
  float skin=clamp(max(max(neck,forearm),1.-s(168.,201.,y))-bandGold,.0,1.);
  float plate=band(202.,434.,24.,y)*(1.-arm)*(1.-saffron);
  float outer=band(194.,265.,12.,sideY)*s(91.,114.,ax);
  float leg=band(793.,911.,14.,y);
  float metal=clamp(max(max(leg,outer),max(bandGold,max(gold,plate*.66)))*(1.-skin),0.,.86);
  float edgeGlint=s(.45,.85,v);
  float gloss=clamp(.71-metal*(.235+edgeGlint*.125)-skin*.12,.34,.86);
  float relief=mix(.13,.57,metal);
  vec3 base=srgb(paint)*mix(1.,1.09,metal);
  base*=mix(.51,1.,s(166.,199.,y));
  base*=1.-.18*skin;
  vec3 localPoint=p;
`
const blendNeck = `
  float R=length(localPoint.xz+vec2(0.,2.));
  float neckMix=s(824.,836.,localPoint.y)*(1.-s(844.,855.,localPoint.y))*(1.-s(34.,43.,R));
  vec2 neckUV=vec2(626.+localPoint.x*2.8+(localPoint.z-24.)*.64,31.+(849.-localPoint.y)*2.25);
  vec3 skinTone=texture2D(collarAtlas,neckUV/1254.).rgb;
  float shade=mix(.85,.52,s(820.,848.,localPoint.y));
  base=mix(base,srgb(skinTone)*shade,neckMix);
  gloss=mix(gloss,.65,neckMix);
  metal*=1.-neckMix;
  relief*=1.-neckMix;
`
function physical(code, atlas, detail, key, armor) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.52 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sheet: { value: atlas },
      closeUp: { value: detail },
      collarAtlas: { value: armor },
    })
    shader.vertexShader =
      'varying vec3 modelPoint; varying vec3 modelN; varying vec3 collarNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmodelPoint=position;modelN=normal; collarNormal=normalMatrix*normalize(vec3(position.x,0.,position.z)+' +
          (key === 'tilak' ? 'vec3(-4.46,22.,35.7)' : 'vec3(0.,5.,2.)') +
          ');',
      )
    shader.fragmentShader =
      common +
      shader.fragmentShader
        .replace('#include <map_fragment>', code + blendNeck + '\ndiffuseColor.rgb*=base;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gloss;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace(
          '#include <normal_fragment_maps>',
          'normal=microNormal(normal,-vViewPosition,v*relief);normal=normalize(mix(normal,normalize(collarNormal),neckMix));',
        )
  }
  m.customProgramCacheKey = () => key
  return m
}

const headColor = `
  vec3 p=modelPoint;
  vec3 n=normalize(modelN);
  float d=686.-p.y;
  float x=p.x-5.,z=p.z;
  float ax=abs(x);
  vec2 uv=vec2(289.+x,d);
  vec3 hairFront=texture2D(sheet,uv/vec2(2172.,724.)).rgb;
  vec3 hairBack=texture2D(sheet,vec2(1354.-x,d)/vec2(2172.,724.)).rgb;
  vec3 hairL=texture2D(sheet,vec2(816.-z,d)/vec2(2172.,724.)).rgb;
  vec3 hairR=texture2D(sheet,vec2(1898.+z,d)/vec2(2172.,724.)).rgb;
  float level=d-19.*band(305.,432.,51.,d);
  vec2 uvFace=vec2(578.+x*2.14,704.+(level-365.)*2.14);
  vec3 frontal=texture2D(closeUp,uvFace/vec2(1122.,1402.)).rgb;
  float mask=band(194.,652.,45.,d)*(1.-s(135.,173.,ax));
  vec3 front=mix(hairFront,frontal,mask);
  vec3 side=mix(hairL,hairR,step(0.,x));
  float cheek=1.-s(90.,164.,z);
  float hair=max(1.-s(170.,237.,d),s(132.,175.,ax));
  float turn=mix(cheek,1.-s(102.,183.,z),hair);
  float rear=1.-s(-190.,-85.,z);
  vec3 paint=mix(mix(front,side,turn),hairBack,rear);
  // The crown cannot be seen from any horizontal projection. Continue the
  // curls over this region using the top of the rear texture as a fifth patch.
  vec3 crown=texture2D(sheet,vec2(1354.+x*.72,234.+p.z*.58)/vec2(2172.,724.)).rgb;
  float cap=max(1.-s(145.,218.,d),max(1.-s(-200.,-90.,z),s(147.,186.,ax))*(1.-s(372.,403.,d)));
  cap=max(cap,s(187.,207.,ax)*s(12.,74.,z));
  cap=max(cap,s(142.,181.,ax)*s(477.,514.,d)*(1.-s(-12.,42.,z)));
  cap=max(cap,s(221.,247.,z)*(1.-s(213.,305.,d)));
  float fade=max(1.-s(38.,130.,d),s(.17,.34,luma(paint))*cap);
  paint=mix(paint,crown,fade);
  float collar=s(551.,668.,d)*(1.-s(91.,173.,z));
  paint=mix(paint,vec3(.64,.447,.348),collar*.87);
  float v=luma(paint);
  float dark=1.-s(.115,.24,v);
  float locks=dark*max(1.-s(206.,282.,d),max(s(138.,168.,ax),1.-s(-50.,90.,z)));
  float eye=ellipse(vec2(ax-76.,level-365.),vec2(35.,13.))*s(130.,155.,z);
  float gloss=mix(.56,.42,s(.5,.85,v));
  gloss=mix(gloss,.67,locks);
  gloss=mix(gloss,.21,eye);
  float metal=0.;
  float relief=mix(.117,.32,locks)*(1.-.89*eye);
  vec3 base=srgb(paint)*vec3(.90,.86,.83);
  base*=1.-.49*collar;
  base*=1.+eye*.26;
  vec3 localPoint=p*.224+vec3(-1.,837.,6.);
`

export function dress(model, head, body, headSheet, face, suit, armor) {
  body.material = physical(bodyColor, suit, armor, 'lamellar', armor)
  model.add(body)
  const pivot = new T.Group()
  model.add(pivot)
  head.material = physical(headColor, headSheet, face, 'tilak', armor)
  pivot.add(head)
  pivot.scale.setScalar(0.224)
  pivot.position.set(-1, 837, 6)
  groom(head)
  earrings(head, 181, 199, -22)
}
