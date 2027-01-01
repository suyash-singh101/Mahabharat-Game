import {nativeFace,portraitBind} from '../akasha/neck.mjs'
import {clothClock,freeHem,hemBend} from '../akasha/loom.mjs'
import {oralLight} from '../akasha/oral.mjs'
import {attention} from '../akasha/focus.mjs'
import {perform} from './performance.js'
// Close-up face lighting from the local Portrait II study, in the battlefield's linear HDR space.
import * as T from 'three'
import { prepareSkin, updatePortraitHair } from '../materials.js'
const catchAxis={value:new T.Vector3()}, keyAxis={value:new T.Vector3()}
function replace(s,marker,sub){
 if(!s.includes(marker))throw Error('Check installed Three.js/project shader version near '+marker)
 return s.replace(marker,()=>sub)
}
function add(m,tag,patch){
 const previous=m.onBeforeCompile, cache=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>cache+'|focus-study-'+tag
 m.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer)
  shader.uniforms.studyKey=keyAxis
  shader.uniforms.studyCatch=catchAxis
  patch(shader)
 }
 return m
}
import {irisDetail} from '../akasha/iris.mjs'
const varyEye=`varying vec3 portEye,portNormal,portDir,portFront;
`
export function eye(original,bridge){
 const m=original.clone()
 delete m.userData._giInjected
 m.roughness=.185
 m.ior=1.376
 m.specularIntensity=.82
 bridge.injectGI(m,{sss:0,rimSpec:0,bounceBoost:1.04})
 return add(m,'cornea',s=>{
  s.vertexShader=varyEye+replace(s.vertexShader,'#include <project_vertex>',`
   #include <project_vertex>
   portEye=position*1000.;
   portNormal=normal;
   portDir=mvPosition.xyz*mat3(modelViewMatrix);
   portFront=mat3(modelViewMatrix)*vec3(0.,0.,1.);`)
  let frag=replace(s.fragmentShader,'#include <map_fragment>',`
   // Refraction is local to the eye. The iris lies behind the convex cornea.
   vec3 inward=refract(normalize(portDir),normalize(portNormal),1./1.376);
   float depth=clamp(portEye.z-14.92,0.,2.);
   vec2 hit=portEye.xy+inward.xy*depth/max(.39,-inward.z);
   hit*=.925;
   vec2 irisUv=.5+vec2(hit.x,-hit.y)/32.6;
   float irisMask=1.-smoothstep(5.68,6.42,length(hit));
   float closeEye=1.-smoothstep(.14,.65,length(fwidth(portEye.xy)));
   vec3 pigment=texture2D(map,irisUv).rgb;
   // Keep the iris and sclera from the portrait. Reduce directional shading
   // baked into the rotating texture. Shadow at the opening belongs to the lids.
   pigment*=1.+.21*clamp(hit.y/4.,-1.,1.);
   float collar=irisMask*smoothstep(2.68,3.32,length(hit));
   pigment*=1.+vec3(.37,.34,.24)*collar;
   pigment*=mix(vec3(.98,1.02,1.075),vec3(1.),irisMask);
   ${irisDetail}
   diffuseColor.rgb*=pigment*vec3(1.19,1.27,1.34);
   float lidAO=.48+.52*smoothstep(-4.2,1.6,-hit.y);
   float edgeAO=1.-.42*smoothstep(6.,13.,abs(hit.x));
   diffuseColor.rgb*=lidAO*edgeAO*mix(vec3(.85,.83,.82),vec3(.94),irisMask);
   portIris=irisMask;
   portSharp=closeEye;
   portFibre=collar;
   // A broad sky aperture reflected in the wet top of the iris. Integrate
   // its area over the footprint so it still resolves in a medium shot.
   vec2 gleam=(hit-vec2(-1.787,-.77)-1.29*inward.xy)*vec2(1.18,1.06);
   vec2 pixel=fwidth(hit);
   float spread=.242+.135*dot(pixel,pixel);
   vec2 spark=gleam-vec2(1.19,.167);
   vec2 skyline=(hit-vec2(-.4,-.51)-.73*inward.xy)*vec2(.199,1.32);
   float belt=.017*exp(-dot(skyline,skyline));
   float pin=exp(-dot(gleam,gleam)/spread);
   float small=exp(-dot(spark,spark)*2.63/spread);
   portGlint=(pin*.934+small*.31+belt)*(.242/spread)*irisMask;`)
  // World-space sky patch. Its position on the cornea shifts with the view.
  frag=replace(frag,'#include <aomap_fragment>',`
   #include <aomap_fragment>
   reflectedLight.indirectSpecular+=vec3(1.43,1.52,1.73)*portGlint;
   vec3 skyV=normalize(reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix));
   vec3 span=skyV-normalize(vec3(.19,.115,.98));
   float dist=dot(span,span);
   float patchLight=exp(-dist*84.)+.062*exp(-dist*13.);
   vec3 highSky=normalize(reflect(-normalize(vViewPosition),normal));
   vec2 reflectPoint=highSky.xy-vec2(.235,.34);
   float sunspot=exp(-121.*dot(reflectPoint*vec2(.76,1.08),reflectPoint));
   float catchLight=exp(-309.*dot(reflectPoint,reflectPoint));
   reflectedLight.indirectSpecular+=vec3(1.19,1.05,.88)*(.27*sunspot+.87*catchLight)*
    smoothstep(.26,.86,highSky.z)*(.074+.92*portIris);
   reflectedLight.indirectSpecular+=vec3(.98,1.08,1.22)*patchLight*(.019+.75*portIris)*mix(.47,1.,portSharp);`)
  s.fragmentShader=varyEye+`uniform vec3 studyKey,studyCatch; float portIris,portSharp,portFibre,portGlint;\n`+replace(frag,'#include <lights_physical_pars_fragment>',`
   #include <lights_physical_pars_fragment>
   void portraitGlass(const in IncidentLight src, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial m, inout ReflectedLight r){
     vec3 old=r.directSpecular;
     RE_Direct_Physical(src,p,n,v,c,m,r);
     vec3 l=src.direction, f=normalize(portFront);
     vec3 reflected=reflect(-v,n);
     // Above the ranks the visible band of sky reflects in a patch of the lens.
     vec3 horizon=normalize(mat3(viewMatrix)*vec3(studyCatch.x,.143,studyCatch.z));
     vec3 toSky=reflected-horizon;
     float irisSky=exp(-48.*dot(toSky,toSky))+.93*exp(-178.*dot(toSky,toSky));
     float k=smoothstep(.996,.9995,dot(l,mat3(viewMatrix)*studyKey));
     vec3 basis=normalize(cross(vec3(.003,1.,.002),l));
     vec2 rxy=vec2(dot(reflected,basis),dot(reflected,cross(l,basis)));
     float glint=1.-smoothstep(.69,1.18,length(rxy*vec2(6.8,8.8)));
     float forward=smoothstep(.78,.97,dot(reflected,l));
     // Reflect a light with angular extent on the actual convex surface.
     float accent=smoothstep(.992,.999,dot(l,mat3(viewMatrix)*studyCatch));
     vec2 panel=abs(rxy*vec2(10.1,13.35));
     float rect=1.-smoothstep(.48,1.24,length(max(vec2(0.),panel-vec2(.29,.13))));
     float strength=forward*(glint*k*(.17+.49*portIris)
         +accent*(rect+.11*exp(-.21*dot(panel,panel)))*(.48+2.32*portIris))*mix(.72,1.,portSharp);
     r.directSpecular=old+(r.directSpecular-old)*mix(.25,.1,k)+strength*src.color
       +accent*irisSky*(.18+.83*portIris)*vec3(.98,1.06,1.25)*src.color;
     float sideGlow=saturate(dot(f*1.9-n,l));
     r.directDiffuse+=src.color*m.diffuseContribution*(.217*portFibre*sideGlow);
   }
   #undef RE_Direct
   #define RE_Direct portraitGlass`)
 })
}
// The geometry of the contact strip follows the three Blink morphs.
// Resolve a subpixel wet edge on this strip rather than on the rotating globe.
function waterline(original){
 return add(original.clone(),'lid',s=>{
  const vars=`varying vec2 margin; varying vec3 portV,portN;
`
  s.vertexShader=vars+replace(s.vertexShader,'#include <project_vertex>',`
    #include <project_vertex>
    margin=uv; portV=cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz;
    portN=mat3(modelMatrix)*normal;`)
  s.fragmentShader=vars+`uniform vec3 studyKey,studyCatch;\n`+replace(s.fragmentShader,'#include <color_fragment>',`
    #include <color_fragment>
    float pix=max(fwidth(margin.y),.0001);
    float depth=abs(margin.y-.948);
    float aa=.023+pix*.54;
    float stripe=(1.-smoothstep(.001,aa,depth))*min(1.,.031/pix);
    float tips=smoothstep(.065,.24,margin.x)*(1.-smoothstep(.78,.99,margin.x));
    float halfX=normalize(studyKey+normalize(portV)).x;
    float travel=portN.x-halfX;
    float reflected=exp(-16.*travel*travel);
    float back=smoothstep(-.4,.25,studyCatch.z);
    float second=portN.x-normalize(studyCatch+normalize(portV)).x;
    float ripple=.63+.23*sin(margin.x*86.)+.13*cos(margin.x*112.);
    float rim=stripe*tips*back*ripple*(.055+.58*reflected+.95*exp(-28.*second*second));
    diffuseColor.rgb+=vec3(1.,.90,.82)*rim;
    diffuseColor.a=clamp(diffuseColor.a+rim*.40,0.,1.);`)
 })
}
export function skin(obj,bridge,refined){
 const base=obj.material.clone()
 delete base.userData._giInjected
 const m=prepareSkin(base,bridge)
 // Skin is dielectric. Free the otherwise redundant ORM sampler for joint matrices.
 m.metalness=0;m.metalnessMap=null
 // Both rigs can be present in one scene. Their identical attribute layouts
 // hide two different bind frames from the renderer's automatic program key.
 const space=nativeFace(obj)?'combat':obj.userData.soldier?'guard':obj.isSkinnedMesh?'bound':'local'
 return add(m,(refined?'tissue-prince-':'tissue-')+space,s=>{
  let code=`float glossZone,flushZone; varying vec3 portRest;\n`+s.fragmentShader
  const bind=(obj.isSkinnedMesh||obj.userData.soldier)?'('+(nativeFace(obj)?portraitBind:'position')+'-vec3(.002,-.085,.009))':'position'
  s.vertexShader='varying vec3 portRest;\n'+replace(s.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n portRest='+bind+'*1000.;')
  // Spatially varying lobe weights in the unmorphed head's coordinates (mm).
  code=replace(code,'roughnessFactor = mix(roughnessFactor, 0.50 + 0.12 * (roughnessFactor - 0.5), gowSkinMask);',`
    vec2 mm=vec2(abs(portRest.x),portRest.y-1656.);
    vec2 cheek=(mm-vec2(37.,-26.))/vec2(19.,17.);
    vec2 nose=(mm-vec2(0.,-25.))/vec2(14.,26.);
    vec2 brow=(mm-vec2(0.,42.))/vec2(40.,22.);
    vec2 lip=(mm-vec2(0.,-62.))/vec2(17.,6.);
    float front=smoothstep(22.,58.,portRest.z);
    float gums=exp(-dot(lip,lip));
    float oily=exp(-dot(nose,nose))+.37*exp(-dot(brow,brow))+.64*gums;
    glossZone=clamp(front*(.20+.72*oily+.18*exp(-dot(cheek,cheek))),0.,1.);
    flushZone=front*(exp(-dot(cheek,cheek))+.37*exp(-dot(nose,nose)));
    diffuseColor.rgb*=vec3(1.+.043*flushZone,1.-.051*flushZone,1.-.027*flushZone);
    roughnessFactor=clamp(.525+.68*(roughnessFactor-.54)-.048*glossZone,.34,.71);
  `)
  code=replace(code,'oil.roughness = 0.22;', 'oil.roughness = mix(.337,.243,glossZone);')
  code=replace(code,'0.20 * gowSkinMask','(.066+.294*glossZone) * gowSkinMask')
  code=replace(code,'* 0.14, 0.05, 0.96);','* 0.0045, 0.045, 0.88);')
  code=replace(code,'float gowAmount = uGowMicroDetail *','float gowAmount = .44 * uGowMicroDetail *')
  code=replace(code,'vec4 tissue = textureLod(uGowSkinLUT, vec2(nl * 0.5 + 0.5, gowCurvature), 0.0);',`
    // Diffuse light spreads farther in red. Keep fine normals in highlights.
    vec3 baseN=normalize(mat3(viewMatrix)*vGowWorldNorm);
    float broad=dot(baseN,l);
    vec4 tissue = textureLod(uGowSkinLUT, vec2(mix(broad,nl,.36)*.5+.5,gowCurvature),0.);
    tissue.rgb+=vec3(-.18,.06,.25)*(nl-broad)*smoothstep(.02,.35,broad);
    tissue.rgb=max(tissue.rgb,vec3(0.));`)
  code=replace(code,'wrap += vec3(1.0,0.22,0.065)', 'wrap += vec3(.51,.135,.052)')
  code=replace(code,'#include <lights_physical_fragment>',`
    // Occlusion around hairline, lower jaw and nose. Keep the eyes and lips distinct in warm light.
    float lower=smoothstep(1497.,1559.,portRest.y);
    float lowerShade=mix(.53,1.,lower)*mix(.92,1.,smoothstep(15.,57.,portRest.z));
    float faceFront=smoothstep(36.,81.,portRest.z);
    // Keep cheek and temple falloff in head space as the actor turns.
    float templeOcclusion=smoothstep(38.,71.,abs(portRest.x));
    float hairline=smoothstep(1694.,1720.,portRest.y);
    float focusLight=1.-.135*templeOcclusion-.155*hairline;
    diffuseColor.rgb*=lowerShade*mix(1.,focusLight,faceFront);
    diffuseColor.rgb*=mix(vec3(.93,.97,1.),vec3(1.,1.02,1.02),faceFront);
    #include <lights_physical_fragment>`)
  if(obj.isSkinnedMesh||obj.userData.soldier) code=replace(code,'#include <opaque_fragment>',`
    float mouthDepth=1.-smoothstep(${refined?"83.,90.":"78.,87."},portRest.z);
    mouthDepth*=1.-smoothstep(7.,13.,abs(portRest.y-1594.85));
    mouthDepth*=1.-smoothstep(${refined?"21.,27.":"21.,25."},abs(portRest.x));
    outgoingLight=mix(outgoingLight,vec3(.016,.002,.0018),${refined?".995":".966"}*mouthDepth);
    #include <opaque_fragment>`)
  s.fragmentShader=code
 })
}

// Match the two different atlases where the old collar meets the skinned throat.
// The pigment blends in bind space so that highlights and shadow still respond to movement.
export function blendCollar(model){
 model.traverse(o=>{
  if(!o.isMesh||!(o.name==='Abhimanyu_GoWBody'||['nape','face'].includes(o.userData.portraitPiece)))return
  const local=o.userData.portraitPiece==='face'&&!o.isSkinnedMesh
  add(o.material,'collar-'+(nativeFace(o)?'combat':local?'local':'wardrobe'),s=>{
   const v='varying vec3 neckRest;\n'
   s.vertexShader=v+replace(s.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n neckRest='+(nativeFace(o)?portraitBind:'position')+(local?'+vec3(.002,-.085,.009)':'')+';')
   s.fragmentShader=v+replace(s.fragmentShader,'#include <lights_physical_fragment>',`
     float fade=1.-smoothstep(1.435,1.495,neckRest.y);
     fade*=1.-smoothstep(.088,.115,length(neckRest.xz));
     float chinAO=.79+.22*smoothstep(.015,.058,abs(neckRest.x));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.214,.085,.053)*chinAO,fade*.97);
     normal=normalize(mix(normal,nonPerturbedNormal,.81*fade));
     roughnessFactor=mix(roughnessFactor,.61,fade);
     metalnessFactor*=1.-fade;
     #include <lights_physical_fragment>`)
  })
 })
}

const scratch=new T.Vector3(),turn=new T.Quaternion(),angles=new T.Euler()
const ramp=T.MathUtils.smoothstep
const pulse=t=>ramp(t,0,.084)*(1-ramp(t,.118,.265))
// Evaluate the grain in bind space so it follows the plates and the cloth when skinned.
// All gold borders share the hem displacement in bind space. Apply it to
// the depth pass as well, so low grazing shadows track the cloth.
function sway(s){
 s.uniforms.loomTime=clothClock
 s.vertexShader='uniform float loomTime;\n'+replace(s.vertexShader,'#include <begin_vertex>',hemBend)
}
function armour(src,bridge){
 const fabric=/silk|zari|quilt|madder|trousers/i.test(src.name)
 const m=src.clone()
 bridge.injectGI(m,{sss:0,rimSpec:.012,bounceBoost:1.07})
 const hem=freeHem(src.name),links=/riveted mail/.test(src.name),foot=/trousers/.test(src.name),damask=/tempered steel/.test(src.name)
 return add(m,(fabric?'weave':'forge')+[hem,links,foot,damask].join('-'),s=>{
  s.vertexShader='varying vec3 forged;\n'+replace(s.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n forged=position*1000.;')
  if(hem)sway(s)
  s.vertexShader='varying vec2 silkUV;\n'+replace(s.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n silkUV=uv;')
  s.fragmentShader=`varying vec2 silkUV; varying vec3 forged;
    float gritHash(vec3 p){
     p=fract(p*vec3(.161,.134,.097));
     p+=dot(p,p.yzx+23.91);return fract(p.x*(p.y+p.z));
    }
    float grainNoise(vec3 p){
     vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     vec2 u=vec2(0.,1.);
     return mix(mix(mix(gritHash(q),gritHash(q+u.yxx),f.x),mix(gritHash(q+u.xyx),gritHash(q+u.yyx),f.x),f.y),
     mix(mix(gritHash(q+u.xxy),gritHash(q+u.yxy),f.x),mix(gritHash(q+u.xyy),gritHash(q+u.yyy),f.x),f.y),f.z)-.5;
    }
    `+replace(s.fragmentShader,'#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float resolve=1.-smoothstep(.5,1.78,length(fwidth(forged)));
      float broad=grainNoise(forged*.159),fine=grainNoise(forged*1.39);
      float hammer=grainNoise(forged*.50);
      float threads=sin((forged.x+forged.y*.27)*6.6)*cos((forged.y+forged.z*.34)*5.6);
      float trace=grainNoise(vec3(forged.x*.21+forged.z*.06,forged.y*2.8+forged.x*.45,forged.z*.10));
      ${foot?`diffuseColor.rgb=diffuseColor.rgb*1.31+vec3(.048,.024,.013)*(.63+(1.-smoothstep(30.,220.,forged.y)))*(.79+.43*hammer+.68*broad);`:''}
      ${links?`
      vec2 rings=silkUV*vec2(105.,64.);
      float mf=1.-smoothstep(.42,1.25,max(fwidth(rings.x),fwidth(rings.y)));
      rings.x+=mod(floor(rings.y),2.)*.5;
      vec2 r=fract(rings)-.5;
      float loopRing=(1.-smoothstep(.05,.107,abs(length(r*vec2(.912,1.15))-.34)));
      diffuseColor.rgb=mix(diffuseColor.rgb*1.25,diffuseColor.rgb*(.55+loopRing*(1.18+1.1*r.y)),mf);
      roughnessFactor-=(loopRing-.5)*.28*mf;
      `:''}
      ${damask?`
      vec2 flutes=silkUV*vec2(12.,4.);
      float resolveLine=1.-smoothstep(.12,.8,fwidth(flutes.x)+fwidth(flutes.y));
      vec2 motif=abs(fract(flutes)-.5);
      float detail=(1.-smoothstep(.017,.054,abs(motif.x+.61*motif.y-.32)))*resolveLine;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.258,.087),.27*detail);
      `:''}
      ${fabric?`
      diffuseColor.rgb*=.96+.114*broad+.09*hammer+resolve*(.32*threads+.29*fine+.18*trace);
      roughnessFactor+=.15*fine*resolve;
      `:`
      float pock=smoothstep(.23,.41,hammer+.22*broad);
      float score=smoothstep(.265,.4,trace)*smoothstep(-.12,.19,broad);
      diffuseColor.rgb*=1.+.33*broad+.25*hammer+.22*fine*resolve-.34*pock+.37*score*resolve;
      roughnessFactor=clamp(roughnessFactor+.024+.115*broad+.127*hammer+.14*fine*resolve-.17*score*resolve,.205,.65);
      `}
    `)
  s.fragmentShader=replace(s.fragmentShader,'#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 grainX=dFdx(-vViewPosition),grainY=dFdy(-vViewPosition);
     vec3 tilt=grainX*inversesqrt(dot(grainX,grainX)+1.e-17)*dFdx(hammer+.5*fine)+grainY*inversesqrt(dot(grainY,grainY)+1.e-17)*dFdy(hammer+.5*fine);
     normal=normalize(normal-.107*tilt*resolve);
  `)
 })
}
export function bindPortrait(model,bridge,resources,refined=false,restored=false){
 const eyes=[],parts=[],morphs={Blink:[],BrowFurrow:[],BattleGrit:[],Guard:[],Flinch:[],Cry:[],Breath:[]}
 if(refined)for(let key of ['Breeze','Lift','Squint','Vigil','Release','Settle','Brace'])morphs[key]=[]
 const mats=new Map(),oral=restored?oralLight(model):null
 let bone
 model.traverse(o=>{
  if(o.isBone&&(o.name==='Head'||o.name==='JoHead1'))bone=o
  const tag=o.userData.portraitPiece
  if(!tag)return
  const src=o.material
  resources.remember(src)
  if(!mats.has(src)){
   let m=src
   if(tag==='face'||tag==='lids')m=skin(o,bridge,refined&&!restored)
   else if(tag==='oral')m=oral?oral.surface(o,src):new T.MeshBasicMaterial({map:src.map,color:new T.Color(.145,.119,.096),vertexColors:true})
   else if(tag==='cavity')m=new T.MeshBasicMaterial({color:new T.Color(.011,.0018,.0013),side:T.DoubleSide})
   else if(tag==='eye')m=eye(src,bridge)
   else if(tag==='contact')m=waterline(src)
   else if(tag==='waves'){
    m=updatePortraitHair(src,bridge)
    if(refined){m.roughness=.59;m.alphaTest=.388;m.color.setRGB(1.35,1.22,1.1)}
   }
   else if(tag==='wisps'&&refined){
    m=src.clone()
    m.color.setRGB(.045,.024,.015)
    bridge.injectGI(m,{sss:0,rimSpec:.014,bounceBoost:1.04})
   }
   else if(tag==='regalia')m=armour(src,bridge)
   else if(tag==='kavacha'||(refined&&tag==='tailoring'))m=armour(src,bridge)
   else if(['gold','nape','cap','tailoring'].includes(tag))bridge.injectGI(m,{sss:0,rimSpec:.024,bounceBoost:1})
   mats.set(src,m)
   resources.remember(m)
  }
  o.material=mats.get(src)
  if(freeHem(src.name)){
   const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
   depth.onBeforeCompile=sway;depth.customProgramCacheKey=()=> 'regalia-hem-depth'
   resources.remember(depth);o.customDepthMaterial=depth
  }
  o.castShadow=['cap','waves','nape','face','kavacha','regalia'].includes(tag)
  o.receiveShadow=!['contact','lashes','brows','temples','wisps'].includes(tag)
  if(tag==='eye')eyes.push({o,base:o.quaternion.clone()})
  for(const key in morphs){
   const index=o.morphTargetDictionary?.[key]
   if(index!==undefined)morphs[key].push([o,index])
  }
  parts.push(o)
 })
 if(!bone||eyes.length!==2||!morphs.Blink.length||!morphs.BrowFurrow.length)throw Error('Portrait rig is incomplete')
 const fire=new T.Vector3(-1.13,2.42,1.81)
 const weights={Blink:0,BrowFurrow:0,BattleGrit:0}
 function morph(key,v){
  weights[key]=v
  for(const [o,n] of morphs[key])o.morphTargetInfluences[n]=v
 }
 const track=attention(bone,eyes,morph)
 keyAxis.value.copy(bridge.sunLight.position).sub(bridge.sunLight.target.position).normalize()
 function update(t,camera,toggles){
  clothClock.value=t
  const f=t%9.8
  const mode=window.__castExpression||'Live',live=mode==='Live'
  if(refined)perform(t,mode,morph,bone,eyes,turn,angles,restored)
  else {
  let lid=Math.max(pulse(f-1.515),pulse(f-5.9),pulse(f-8.04))
  const pulseAttack=ramp(f,3.18,3.31)*(1-ramp(f,3.37,3.94))
  if(!live)lid=mode==='Blink'?1:0
  morph('Blink',Math.max(lid,live?.45*pulseAttack:mode==='Flinch'?.58:mode==='Cry'?.31:0))
  morph('BrowFurrow',live?.51+.16*Math.sin(.74*t)+.04*Math.sin(1.9*t):mode==='Neutral'?.10:.54)
  morph('BattleGrit',live?.23+.14*Math.cos(1.46*t):mode==='Neutral'?0:.54)
  morph('Guard',live?.024+.023*Math.cos(1.46*t):mode==='Guard'?.90:0)
  morph('Flinch',live?.68*pulseAttack:mode==='Flinch'?.97:0)
  morph('Cry',mode==='Cry'?.90:0)
  morph('Breath',live?.088*(.5+.5*Math.sin(2.32*t)):mode==='Breath'?.94:0)
  const gaze=.05*(ramp(f,1.5,1.63)-ramp(f,3.56,3.71))-.089*(ramp(f,5.74,5.89)-ramp(f,7.96,8.14))
  const yaw=live?gaze+.006*Math.sin(2.84*t):0,pitch=(live?.013*Math.sin(1.44*t):0)-.012+.025*lid
  turn.setFromEuler(angles.set(pitch,yaw,0,'YXZ'))
  for(const e of eyes)e.o.quaternion.copy(turn).multiply(e.base)
  }
  if(refined)track(t,toggles,camera?.userData.passageBeat)
  oral?.sampleLips()
  eyes[0].o.getWorldPosition(scratch)
  catchAxis.value.copy(fire).sub(scratch).normalize()
 }
 return {update,setLamp(position){fire.copy(position)},report(){
  return {weights,eyes:eyes.map(({o})=>o.getWorldPosition(new T.Vector3()).toArray()),head:bone.getWorldPosition(new T.Vector3()).toArray(),
    visible:parts.filter(o=>o.visible).map(o=>o.userData.portraitPiece),targets:Object.fromEntries(Object.entries(morphs).map(([k,v])=>[k,v.map(([o,i])=>o.morphTargetInfluences[i])]))}
 }}
}








