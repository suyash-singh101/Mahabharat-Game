import {SurfaceLoader} from '../../../delivery/surfaces.mjs'
// Preserve the native diffusion, lights, fog, shadow pass and skin tag.
// The muscle fields move the mesh. Deformation gradients here determine how
// much of a fine wrinkle to show, in mm at the surface, between samples.
import {loadStroma} from './stroma.mjs'
import {patch as cheekLight} from './cheek-light.mjs'
import {margins} from './aperture.mjs'
import {RepeatWrapping,NoColorSpace} from 'three'
let texture,pending
const defaultCuticle='./'+'cuticle.png'
export function loadCuticle(url){
 if(pending)return pending
 const src=url??new URL(defaultCuticle,import.meta.url).href
 return pending=Promise.all([new SurfaceLoader().loadAsync(src),loadStroma()]).then(([t])=>{
   t.flipY=false;t.wrapS=t.wrapT=RepeatWrapping;t.anisotropy=4;t.colorSpace=NoColorSpace
   t.name='Lab • 72 mm follicle and oil field';texture=t;return t
 })
}

const interfaceGL=/* glsl */`
uniform vec4 flDrive,flTissue,flMouth,flEye,flL,flR;
varying vec3 flPose;
uniform float flSim,flBattleWear;
varying vec3 flStress;
uniform float flUnfold;
varying vec4 flLid;
`
const helpers=/* glsl */`
float flG(float x){return exp(-x*x);}
float flArea(vec2 x,vec2 size){vec2 p=x/size;return exp(-dot(p,p));}
float flSaturate(float a){return clamp(a,0.,1.);}
// Height profile of a narrow valley between two raised banks. Integrate
// the microfold over the current pixel instead of drawing a dark line.
float flValley(float offset,float width,float aa){
 float w=sqrt(width*width+.35*aa*aa);
 float depth=width/w;
 return (.425*flG(offset/(w*2.28))-1.36*flG(offset/w))*depth;
}
vec3 flBroad;
float flOverhang;
`

// The ratio of first fundamental forms is independent of camera distance.
// Compute shortening in the two material directions as well as area loss.
// Smooth with the authored activation so the mesh triangles never become
// the visible boundaries of a crease.
const skin=/* glsl */`
{
 vec3 fdx=dFdx(flPose),fdy=dFdy(flPose);
 vec3 rdx=dFdx(portRest),rdy=dFdy(portRest);
 vec3 xu=fdx*rdy.y-fdy*rdx.y,yu=fdy*rdx.x-fdx*rdy.x;
 vec3 u0=rdx*rdy.y-rdy*rdx.y,v0=rdy*rdx.x-rdx*rdy.x;
 float squeezeX=clamp(1.-length(xu)/max(length(u0),1.e-7),-.4,.42);
 float squeezeY=clamp(1.-length(yu)/max(length(v0),1.e-7),-.4,.42);
 float area=length(cross(fdx,fdy))/max(length(cross(rdx,rdy)),.00001);
 float crush=clamp(1.-area,-.38,.4);
 // Dynamic rest strain and compressive stress come from the same body
 // as the follicles. The shader remains usable with the rig in isolation.
 vec3 materialLoad=clamp(flStress.xyz,vec3(-.21),vec3(.26));
 float hydro=materialLoad.x;
 squeezeX=clamp(squeezeX+.59*materialLoad.y,-.37,.46);
 squeezeY=clamp(squeezeY+.59*materialLoad.z,-.37,.46);
 vec2 a=vec2(portRest.x,1655.71-portRest.y);
 float front=smoothstep(26.,70.,portRest.z);
 float y=a.y,u=abs(a.x),side=sign(a.x);
 vec2 uv=vec2(atan(a.x,portRest.z+25.)*109.,a.y);
 float aa=max(.047,length(fwidth(uv)));
 float near=1.-smoothstep(.52,1.95,aa);
 float fine=1.-smoothstep(.12,.545,aa);
 vec4 D=a.x>0.?flL:flR;
 float age=flEye.w;
 vec4 salt=texture2D(uHammer,uv*.01476+vec2(.284,.112));
 vec4 islands=texture2D(uHammer,uv*.00381+vec2(.212,.32));
 vec4 finegrain=texture2D(uHammer,uv*.03031+vec2(.612,.515));
 float noise=(islands.b-.50)*2.57+(salt.b-.48)*1.46;
 float ripple=.09*sin(a.x*.97+islands.b*7.)+.086*sin(.74*y+.31*u)+.26*noise;
 float pad=flArea(vec2(u-34.,y-20.),vec2(21.,16.));
 float socket=flArea(vec2(u-32.,y-1.),vec2(17.3,9.3));
 float throat=flArea(vec2(u-14.,y-128.),vec2(15.,27.));
 float wing=flArea(vec2(u-12.,y-32.),vec2(9.,6.7));
 float nose=flArea(vec2(u,y-19.),vec2(13.,21.));
 float temple=flArea(vec2(u-47.,y+17.),vec2(18.,19.));
 float muzzle=1.-smoothstep(.735,1.14,length((a-vec2(0.,61.))/vec2(24.35,9.4)));
 float sealY=60.84-1.14*flG((u-10.)/5.9)+1.45*flG((u-21.)/4.6);
 float margin=flG((y-sealY)/2.63)*muzzle;
 float bridge=flArea(vec2(u-7.3,y+13.2),vec2(10.4,12.5));
 float frons=flArea(vec2(u-11.,y+32.),vec2(37.,15.3));

 // The directions follow real insertion zones, not the mesh UV axes.
 float brow=flSaturate(flDrive.x*.72+.41*D.x+.34*flTissue.w);
 float tighten=flSaturate(.62*flDrive.y+.49*D.y+.27*flDrive.w);
 float fore=flSaturate(.22*flDrive.x+.85*D.z);
 float cheek=flSaturate(.52*flDrive.w+.41*D.w+.26*flTissue.w);
 float knit=brow*brow*(.81+.33*age+1.19*squeezeX+.35*hydro);
 float broken=clamp(.81+.72*noise+.25*sin(a.x*.39+y*.34+islands.r*4.),.36,1.18);
 float fold=0.;
 float track=u-5.28+.255*(y+12.)+.015*pow(abs(y+12.),2.)+.42*sin(.52*y+.53*side)+ripple;
 fold+=.144*knit*bridge*broken*flValley(track,.49,aa);
 fold+=.061*knit*bridge*broken*flValley(track-2.37+.083*y,.332,aa);
 float arch=y+29.2-.0038*(u-13.)*(u-13.)+.68*sin(a.x*.161+.32)+.46*side+ripple;
 fold+=frons*broken*max(0.,.008+.092*age+.127*fore+.085*squeezeY)*
   (flValley(arch,.331,aa)+.78*flValley(arch+5.8+.44*sin(.226*u),.44,aa));
 // Orbicularis bundles gather from the lateral canthus and lower lid.
 float crow=flArea(vec2(u-48.7,y-2.3),vec2(8.5,7.3));
 float ray=y-.6-.153*(u-44.)+.5*ripple+.34*side;
 float wince=.036+.116*age+.188*tighten+.074*squeezeY+.071*hydro;
 fold+=wince*crow*broken*.78*(flValley(ray,.29,aa)+.75*flValley(ray+.29*(u-42.)+1.7,.345,aa)
      +.88*flValley(ray-.235*(u-41.)-2.,.373,aa));
 float lidY=y-8.61+.017*(u-31.3)*(u-31.3)+.052*(u-30.)+.3*side+ripple;
 float sling=flArea(vec2(u-32.,y-8.),vec2(13.7,5.3));
 fold+=sling*broken*(.032+.106*age+.124*tighten+.047*cheek+.16*squeezeY+.058*hydro)*
     (flValley(lidY,.435,aa)+.57*flValley(lidY-2.03+.63*sin(.22*u),.283,aa));
 float bag=flG((lidY-2.9)*.35)*sling;
 float line=u-18.7-.474*(y-34.)+.0075*(y-41.)*(y-41.)+ripple;
 float smile=flG((y-41.)*.086);
 float levator=max(.0,.016+.073*age+.139*cheek+.027*flMouth.x+.115*squeezeX+.12*hydro)*smile*broken;
 fold+=levator*(flValley(line,.76,aa)+.32*flValley(line-2.3,.355,aa));
 fold+=.067*flDrive.x*wing*flValley(y-32.5+.27*(u-13.)+ripple,.38,aa);
 fold+=.081*flDrive.x*bridge*flValley(y+7.78+.083*u+ripple,.48,aa);
 float labial=u-22.7+.061*(y-61.)+.013*(y-61.)*(y-61.)+ripple;
 float jawRoll=flG((y-62.)/6.5)*(.082+.37*flMouth.y+.41*cheek);
 fold+=.137*jawRoll*flValley(labial,.55,aa);
 fold+=.069*flMouth.y*flArea(a-vec2(0.,78.),vec2(17.,5.))*flValley(y-75.42-.009*u*u+ripple,.75,aa);
 fold+=.055*flTissue.w*throat*flValley(u-18.+.181*(y-130.)+ripple,.66,aa);
 // Both lips lose fine creases under tensile strain. Vary the spacing
 // across the cupid's bow, keep the grooves away from the wet inner edge.
 float stria=a.x-.025*(y-sealY)*a.x+.122*sin(.9*y+.26*a.x)+noise*.47;
 float split=sin(3.52*stria+.75*sin(2.*stria+.38*y));
 float vertical=muzzle*(.22+.78*fine)*flSaturate(.84+crush*.62-.32*flMouth.x);
 fold+=.017*vertical*(split+.41*sin(8.6*stria+.17*y+salt.g));
 // A relaxed blink unfolds the hood. The mobile lid remains finer and
 // smoother than the brow even when the local area almost doubles.
 float hood=flArea(vec2(u-31.7,y+6.05),vec2(15.,6.31));
 float tarsal=max(hood,socket*.9);
 float tearTrough=flArea(vec2(u-16.41,y-6.52),vec2(9.73,9.82));
 float softLid=front*tarsal*(.24+.58*flDrive.z);
 float closed=front*flDrive.z*flArea(vec2(u-31.72,y+4.21),vec2(13.82,5.06));
 
 // Fine, relaxed striae under the main fold use the surface of
 // the extended lid. They have no effect on brow or lower orbital skin.
 vec2 tarsusUV=vec2(abs(flPose.x)-31.62,1655.71-flPose.y);
 vec4 tarsusGrain=texture2D(uHammer,tarsusUV*vec2(.015,.024)+vec2(.13,.36));
 float frag=flLid.a*(.53+.84*tarsusGrain.b);
 vec2 stratum=tarsusUV*vec2(.031,.037)+vec2(.512,.746);
 vec4 cell=texture2D(uHammer,stratum,-.39);
 float archT=tarsusUV.y+3.62+.06*tarsusUV.x-.010*tarsusUV.x*tarsusUV.x;
 float relaxed=archT+.19*sin(.65*tarsusUV.x+side)+.09*noise+.19*(tarsusGrain.b-.5);
 fold+=frag*(.039*flValley(relaxed,.38,.09)+.014*flValley(relaxed-1.55+.066*tarsusUV.x,.24,.085));
 fold+=frag*(.067*(tarsusGrain.b-.5)+.031*(cell.b-.48));
 float turned=y+8.75-.012*(u-32.)*(u-32.)+.061*(u-33.)+.39*ripple;
 fold+=hood*(.138+.135*age+.073*tighten)*(.97-.71*flDrive.z)*
     (flValley(turned,.478,aa)+.36*flValley(turned+1.34,.29,aa));
 fold*=front*near;
 // d(height)/d(surface) to a stable surface gradient in view space.
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
 vec3 tx=cross(sy,nonPerturbedNormal),ty=cross(nonPerturbedNormal,sx);
 float jac=dot(sx,tx);
 vec3 grad=(tx*dFdx(fold)+ty*dFdy(fold))*sign(jac)*.001/max(1.e-13,abs(jac));
 grad*=min(1.,.296/max(1.e-4,length(grad)));
 float soften=flSaturate(softLid+.122*front*tearTrough);
 normal=normalize(mix(normal,nonPerturbedNormal,max(soften,.937*flLid.a))-grad);
 flBroad=normalize(mix(nonPerturbedNormal,normal,.52)-grad*.276);

 // A little pigment remains in shadowed creases. Alter reflectance and
 // vascular colour separately. Compression lightens a pad before it
 // refills. Keep the tilak, moustache and painted scars intact.
 float local=flSaturate(.69*pad+.86*wing+.54*nose+.54*temple+.39*frons+.4*socket+.26*throat);
 float exertion=(flTissue.x*.77+.23*flTissue.w)*front;
 float flush=local*exertion*(.91+.33*noise);
 float pressure=flSaturate(1.467*hydro+.367*max(0.,materialLoad.y+materialLoad.z)+flTissue.z*(muzzle*.82+margin*.46)+.33*knit*bridge+
     max(0.,crush)*(.64*sling+.435*pad+.5*wing)+.3*flEye.z*socket);
 float dermal=front*(1.-muzzle*.67-.61*tarsal);
 float variegation=dermal*(.092*noise+.264*(finegrain.b-.49)*fine+.111*(salt.a-.46));
 // Pale irregular scattering at the rims of larger sweat pores. Their
 // positions, gradients and roughness vary together in material space.
 vec4 sebaceous=texture2D(uHammer,uv/72.,-.34);
 float pitting=(sebaceous.b-.477)*(.72+.32*pad+.24*nose-.13*flTissue.y);
 variegation+=dermal*pitting*(.125+.291*near);
 float oilBreakup=dermal*near*(.47*(sebaceous.a-.479)+.35*pitting);
 
 diffuseColor.rgb*=1.+variegation;
 diffuseColor.rgb*=1.+frag*(1.04*(tarsusGrain.b-.495)+.42*(cell.b-.5)+.35*noise);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.17,1.14,1.12),frag*.69);
 diffuseColor.rgb*=exp2(flush*vec3(.125,-.21,-.152)+front*pressure*vec3(.108,.305,.243));
 diffuseColor.rgb*=1.+clamp(fold*.77,-.174,.065);
 diffuseColor.rgb*=1.-front*(.091*bag+.09*flG(lidY*1.3)*sling+.045*bridge*brow);
 // The lash root is on the moving anterior lip of the upper lid.
 vec2 rimPos=vec2(flPose.x,flPose.y-1655.71);
 float ex=abs(rimPos.x)-31.62;
 vec2 rims=flLids(ex*side,side);
 float atLid=smoothstep(63.,74.,flPose.z)*(1.-smoothstep(9.7,13.1,abs(ex)));
 float roof=(rimPos.y-rims.x);
 float floorY=rims.y-rimPos.y;
 float root=flG((roof-.53)/(.398+aa*.358))*atLid;
 // Shadow of the upper tarsus on the wet anterior edge below it.
 float cover=1.-smoothstep(.13,3.8,rims.x-rims.y);
 float wrapped=flG((floorY-.35)/1.16);
 flOverhang=cover*atLid*wrapped*smoothstep(1.1,4.2,y);
 float duct=flG((floorY-.17)/(.52+aa*.16))*atLid*flSaturate((rims.x-rims.y)*.343);
 float nasalCorner=front*flArea(vec2(u-19.83,y-2.34),vec2(3.66,1.79));
 float tear=nasalCorner*flSaturate((rims.x-rims.y)*.38+.34)*(1.-flDrive.z);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.097,.616,.597),tear*.83);
 float liner=flG((roof-1.51)/1.19)*atLid;
 diffuseColor.rgb*=mix(vec3(1.),vec3(.35,.292,.246),root*near);
 diffuseColor.rgb*=1.-.172*liner;
 diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.426,.384),flOverhang);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.025,.787,.749),duct*.75);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.047,.879,.94),muzzle*front*mix(1.,.55,pressure));
 float wetLip=front*margin*smoothstep(85.,94.,portRest.z)*(.21+.48*flMouth.x);
 float film=front*flTissue.y*(.25+.23*pad+.63*temple+.57*frons+.57*nose+.31*wing+.27*sling);
 float oil=flSaturate(film*(.68+.42*noise)+wetLip+.51*duct);
 float change=clamp(.043-.079*oil-.052*film+.044*pressure+.034*age+.018*noise-.166*tear-oilBreakup+.069*tearTrough,-.152,.162);
 float dry=mix(.46,.405,flSaturate(.41*pad+.38*frons+nose+.64*wing));
 float old=max(.202,roughnessFactor);
 roughnessFactor=mix(old,clamp(mix(old,dry,.235)+change,.218,.712),front);
 glossZone=flSaturate(glossZone*.832+.167*oil+.215*wetLip+.154*duct+.24*tear);
 glossZone*=1.-tarsal*front*(.33+.43*flDrive.z);
 glossZone*=1.-.38*front*tearTrough;
 roughnessFactor=mix(roughnessFactor,.478,front*tarsal*(.43+.31*flDrive.z));
 // The closed lid is thin vascular skin. Do not stretch the upper
 // orbital shadow and ochre into the whole field of the closed eye.
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.294,.946,1.061),closed);
 roughnessFactor=mix(roughnessFactor,.61,flOverhang);
 roughnessFactor=mix(roughnessFactor,.527+.224*(tarsusGrain.a-.52),max(closed*.84,.94*flLid.a));
 
 // Injuries are in the undeformed skin field, in mm. The cheek and
 // brow can move independently without leaving the abrasions behind.
 if(flBattleWear>0.){
   vec2 p=a+vec2(noise*1.8,pitting*4.5);
   float hurt=front*flBattleWear;
   float bruise=flG(length((p-vec2(-39.,14.))*vec2(.045,.074)));
   float dark=flG(length((p-vec2(38.,10.))*vec2(.056,.097)));
   float graze=flG(length((p-vec2(23.,49.))*vec2(.057,.053)));
   float trail=p.y+.68*(abs(p.x)-39.)-mix(20.,31.,step(0.,p.x));
   float slash=flG(trail*.397)*flG((abs(p.x)-39.)*.049);
   float chips=flG((trail-5.)*.91)*flG((abs(p.x)-44.)*.069);
   float browMark=flG((p.x-37.-.48*(p.y+23.))*.42)*flG((p.y+23.)*.065);
   float chinMark=flG((p.x+16.+.25*(p.y-59.))*.45)*flG((p.y-59.)*.067);
   float grind=flSaturate((.89*bruise+.62*dark+.48*graze)*(.96+.54*noise));
   float marks=flSaturate(slash+.61*chips+browMark+.87*chinMark);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.22,.32),hurt*grind);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.428,.038,.032),hurt*marks);
   roughnessFactor+=hurt*(.12*grind-.174*marks);
 }
 // A lip under compression loses tiny highlights before sweating.
 diffuseColor.rgb*=exp2(vec3(.041,-.123,-.088)*front*max(0.,-hydro*3.));

}
`

function need(str,anchor){
 if(!str.includes(anchor))throw Error('Update face material adapter near '+anchor)
}
export function dermis(s,u){
 Object.assign(s.uniforms,u)
 if(texture)s.uniforms.uHammer={value:texture}
 // Visibility.bin is regenerated independently of portrait geometry. If
 // the scene has no matching entry, patina was never installed. Supply a
 // standalone strain and detail interface for those original fittings.
 let v=s.vertexShader,f=s.fragmentShader
 need(v,'portRest=');need(v,'#include <skinning_vertex>')
 need(f,'#include <lights_physical_fragment>');need(f,'PhysicalMaterial oil = m;')
 if(!v.includes('varying vec4 vStrain;')){
   v='varying vec4 vStrain;\n'+v.replace('#include <morphtarget_vertex>','#include <morphtarget_vertex>\nvStrain=vec4(0.);')
 }
 if(!f.includes('uniform sampler2D uHammer;'))f='uniform sampler2D uHammer;\n'+f
 const bind=v.match(/portRest\s*=\s*([^;]+);/)?.[1]
 if(!bind)throw Error('Missing portrait bind coordinates')
 // portRest stays locked to pigment. flPose contains the actual fitted
 // surface in the same frame, immediately before the head skeleton.
 v=interfaceGL+'attribute vec4 faceLid; attribute vec3 faceStress; attribute vec3 faceRest;\n'+v
   .replace(/portRest\s*=[^;]+;/,'portRest='+bind.replaceAll('position','faceRest')+';')
   .replace('#include <skinning_vertex>',`
     flStress=faceStress*flSim;
     // Premultiply the unfolded pigment. A vertex beyond the valid
     // patch cannot contribute black colour to a neighbouring fragment.
     flLid=vec4(pow((faceLid.rgb+.055)/1.055,vec3(2.4))*faceLid.a*flUnfold,faceLid.a*flUnfold);
     flPose=`+bind.replaceAll('position','transformed')+`;
     vStrain=max(vStrain*vec4(.89,.86-.67*flDrive.z,.78,.81),
       vec4(flDrive.x,flDrive.y,flMouth.x,flTissue.w*.75));
     vStrain=clamp(vStrain+max(0.,flStress.x)*vec4(.36,.45,.13,.42),0.,1.16);
     #include <skinning_vertex>`)
 if(v.includes('vRelief=aRelief;'))v=v.replace('flStress=faceStress*flSim;',
   'flStress=faceStress*flSim; vRelief=mix(vRelief,vec3(.992,.967,.04),faceLid.a*flUnfold);')
 // Keep the existing material response, but soften the baked lobe on the
 // brow and the white sweat caps. Film and creases have separate normals.
 f=interfaceGL+helpers+margins+f
   .replace('#include <map_fragment>',`#include <map_fragment>
    diffuseColor.rgb=diffuseColor.rgb*(1.-flLid.a*.938)+flLid.rgb*diffuse*.938;`)
   .replace('float periorbital=.118+.51*vStrain.y+.36*vStrain.w+.273*vStrain.x;',`
     // The original strain source conflates Blink and Squint. Use a
     // separate lower-lid load and let the crease relax in a soft blink.
     float crushEye=max(.0,flDrive.y-.19*flDrive.z);
     float periorbital=.043+.318*crushEye+.27*vStrain.w+.165*vStrain.x;`)
   .replace('vec2 fold=(crease.xy*pull+crease.zw*part)*creaseFront;',`
     vec2 fold=(crease.xy*pull+crease.zw*part)*creaseFront;
     float medialZone=exp(-dot(vec2((side-15.)*.087,(y-6.)*.103),vec2((side-15.)*.087,(y-6.)*.103)));
     fold*=1.-medialZone*(.532+.153*flDrive.z-.16*crushEye);`)
   .replace('float amount=uClimate.x*sweat;','float amount=uClimate.x*sweat*(.141+.741*flTissue.y);')
   .replace('slide.z*=min(1.,uClimate.x)*skinFront;','slide.z*=min(1.,uClimate.x)*skinFront*flTissue.y;')
   .replace('float earth=clamp(uClimate.w*skinFront','float earth=clamp(.472*uClimate.w*skinFront')
   .replace('d*mix(1.,.18,drop.w)*(1.-earth)*uClimate.y;', 'd*mix(1.,.18,drop.w)*(1.-earth)*uClimate.y*.43;')
   .replace('(.104+.47*clarity)','(.16+.555*clarity)')
   .replace('vec2 N=(cuticle.rg-.50196)*1.77;', 'vec2 N=(texture2D(uHammer,uv,-.37).rg-.50196)*1.817;')
   .replace('N+=.29*(fleck.rg-.50196);','N+=.39*(fleck.rg-.50196);')
   .replace('4.23,amount*.48','3.94,amount*.37')
   .replace('1.54,amount*.81','1.66,amount*.66')
   .replace('1.36*strain','1.04*strain')
   .replace('(.066+.294*glossZone)','(.054+.235*glossZone)')
   .replace('mix(broad,nl,.36)','mix(broad,nl,.32)')
   .replace('#include <lights_physical_fragment>',skin+'\n#include <lights_physical_fragment>')
   .replace('PhysicalMaterial oil = m;',`
     // Average the surface over a wider footprint for the diffuse oil
     // reflection. The tight lobe still sees each pore and droplet.
     vec3 first=saturate(dot(flBroad,l))*light.color*BRDF_GGX(l,v,flBroad,m);
     result.directSpecular=mix(result.directSpecular,priorSpecular+first,.58*gowSkinMask);
     PhysicalMaterial oil = m;`)
   .replace('vec3 totalSpecular =',`reflectedLight.directSpecular*=(1.-.397*flLid.a)*(1.-.87*flOverhang); reflectedLight.indirectSpecular*=(1.-.336*flLid.a)*(1.-.825*flOverhang); vec3 totalSpecular =`)
   .replace('mix(.337,.243,glossZone)','mix(.377,.24,glossZone)')
 s.vertexShader=v;s.fragmentShader=f
 if(u.flSpread)cheekLight(s,u.flSpread)
}
