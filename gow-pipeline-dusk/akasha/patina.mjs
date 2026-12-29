// The occlusion channels are part of the body, so they move with the skin
// and never ghost across fast-moving wrists or a broken dhal.
import * as T from 'three'
import {skinTag} from './diffusion.mjs'
import {lines,marks} from './age.mjs'
import {beads} from './perspiration.mjs'
import {clothClock} from './loom.mjs'
import {complexion} from './complexion.mjs'
import {metal,leather,limbs} from './metal.mjs'
import {pieceKey} from './identity.mjs'
import {loadGpuTexture} from './ktx2.mjs'

const prefix='/gow-pipeline-dusk/assets/Akasha/'
export async function loadRelief(){
 const path=prefix+'Visibility.bin'
 const [res,hammer,hide,dermis,folds,teak]=await Promise.all([
  fetch(T.DefaultLoadingManager.resolveURL(path)),...['Forge','Hide','Dermis','Folds','Teak'].map(key=>loadGpuTexture(prefix+key+'.png'))
 ])
 for(const map of [hammer,hide,dermis,folds,teak]){
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.flipY=false
  map.anisotropy=4
 }
 if(!res.ok)throw Error('Visibility data '+res.status)
 const bytes=await res.arrayBuffer()
 const size=new DataView(bytes).getUint32(0,true)
 const lookup=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)))
 folds.wrapS=folds.wrapT=T.ClampToEdgeWrapping
 return {lookup,hammer,hide,dermis,folds,teak,data:new Uint8Array(bytes,4+size)}
}

const skin=/* glsl */`
 // The original albedo was already pre-darkened. Recover colour in
 // linear space, with a shoulder that preserves lighter patches of hide.
 vec3 raw=max(diffuseColor.rgb,vec3(.00008));
 float warm=dot(raw,vec3(.24,.67,.09));
`
function restore(name){
 if(name==='Vanguard Legs and boots')return skin+`
  float crease=clamp(pow(warm/.00102,.49),.28,2.27);
  float boot=1.-smoothstep(.275,.43,vRest.y);
  vec3 dye=mix(vec3(.031,.022,.027),vec3(.048,.025,.014),boot);
  float dust=1.-smoothstep(.024,.275,vRest.y);
  diffuseColor.rgb=dye*crease+vec3(.039,.024,.013)*dust;
  roughnessFactor=.76-.24*boot-.069*dust;
 `
 if(name==='Vanguard Arms and hands')return skin+`
  float muscle=clamp(pow(warm/.019,.52),.28,1.54);
  muscle=mix(muscle,.867,.71*smoothstep(1.21,1.39,vRest.y));
  diffuseColor.rgb=vec3(.207,.107,.063)*muscle;
  roughnessFactor=.50+.09*muscle;
 `
 if(/^Vanguard /.test(name))return skin+`
  diffuseColor.rgb=vec3(.068,.036,.023)*clamp(pow(warm/.00073,.51),.20,2.4);
 `
 if(name==='MAT_981102C2672066E4')return skin+`
  float boot=1.-smoothstep(.34,.49,vRest.y);
  float dust=1.-smoothstep(.0,.29,vRest.y);
  diffuseColor.rgb=vec3(.023,.019,.016)+pow(raw,vec3(.78))*vec3(1.46,1.08,.97);
  diffuseColor.rgb+=vec3(.082,.059,.035)*dust*(.56+2.9*sqrt(warm));
  roughnessFactor=.73-.26*boot;
 `
 return ''
}

const climate=new T.Vector4(1.52,1.912,.58,1.638)
const skinResponse=new T.Vector4(2.218,1.452,.955,.561)
function strain(index){
 const w=name=>index?.[name]!=null?'morphTargetInfluences['+index[name]+']':'0.'
 const channel=names=>'max('+names.split(' ').map(w).join(',')+')'
 return `
  vStrain=vec4(0.);
  #if defined(USE_MORPHTARGETS)
   vStrain=vec4(${channel('BrowFurrow Brace')},${channel('Squint Blink')},${channel('Breath Cry')},${channel('Flinch Guard')});
  #endif
 `
}
function install(m,face,hammer,hide,dermis,folds,teak,index){
 const pose=face?strain(index):''
 if(face){
  m.userData.skinResponse=skinResponse
  m.userData.climate=climate
  if(m.isMeshPhysicalMaterial){m.ior=1.42;m.specularIntensity=.954}
 }
 const animal=m.name==='Gaja • hide and silk'||m.name==='Ashva • coat'
 const metalPart=m.name==='Gaja • chased bronze'?'if(vBlank.w<8.5||vBlank.w>15.5)':''
 const arm=m.name==='Vanguard Arms and hands'
 if(arm&&m.normalScale)m.normalScale.multiplyScalar(.67)
 const natural=/^MAT_Leather_|^Regalia hide|^MAT_981102C2672066E4|^Vanguard Legs and boots/.test(m.name)
 const prev=m.onBeforeCompile, key=m.customProgramCacheKey()
 const veteran=m.userData.veteran!==undefined
 const fix=restore(m.name)
 m.defaultAttributeValues={...m.defaultAttributeValues,aRelief:[1,1,0]}
 m.customProgramCacheKey=()=>key+'|cavity|'+face+'|'+veteran+'|'+natural+'|'+fix+'|'+pose
 m.onBeforeCompile=function(s,r){
  prev?.call(this,s,r)
  if(m.userData.joinery){
    s.uniforms.tTeak={value:teak}
    s.fragmentShader='#define CART_AO\n'+s.fragmentShader
  }
  s.uniforms.uHammer={value:face||arm?dermis:natural?hide:hammer}
  if(face){
   s.uniforms.uGowMicro={value:folds}
   s.uniforms.uSkinResponse={value:skinResponse}
   s.uniforms.uClimate={value:climate}
   s.uniforms.uActivity=clothClock
   s.vertexShader='varying vec4 vStrain;\n'+s.vertexShader.replace('#include <morphtarget_vertex>',
    '#include <morphtarget_vertex>\n'+pose)
   // Reuse the detail unit for the signed expression differences.
   s.fragmentShader=(veteran?'#define VETERAN\n':'')+beads+'varying vec4 vStrain; uniform vec4 uSkinResponse; vec3 wetReflection;\n'+s.fragmentShader
    .replace('vec3 totalSpecular =',`
      // The wet crease between the lips is occluded by the upper lip.
      float opening=1.-smoothstep(1.39,4.53,abs(1594.9-portRest.y));
      opening*=smoothstep(65.,81.,portRest.z)*(1.-smoothstep(18.,27.,abs(portRest.x)));
      reflectedLight.indirectSpecular*=1.-.81*opening;
      reflectedLight.directSpecular*=1.-.95*opening;
      vec3 totalSpecular =`)
    .replace('#include <opaque_fragment>','outgoingLight+=wetReflection; reflectedLight.indirectSpecular+=wetReflection;\n #include <opaque_fragment>')
    .replace('gowD = texture2D(uGowMicro, vGowUv * vec2(6.0, 3.0));',
     'gowD = vec4(.5,.5,.5,.57);')
  }
  if(veteran)s.uniforms.vVeteran={value:new T.Vector4(...marks[m.userData.veteran])}
  const vary='varying vec3 vRelief; varying vec3 vRest;\n'
  s.vertexShader=vary+'attribute vec3 aRelief;\n'+s.vertexShader
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vRelief=aRelief;
    vRest=position;
   `)
  s.fragmentShader=vary+(veteran?'uniform vec4 vVeteran;':'')+'uniform sampler2D uHammer;\n'+s.fragmentShader
   .replace('#include <lights_physical_fragment>',`
    ${fix}
    float contact=saturate(vRelief.r);
    float cavity=saturate(vRelief.g);
    float ridge=saturate(vRelief.b)*cavity;
    ${metalPart} { ${animal?'':face?complexion:arm?limbs:natural?leather:metal} }
    ${veteran?lines:""}
    #include <lights_physical_fragment>
   `)
   .replace('#include <opaque_fragment>',`
    // Some light reaches an occluded surface through interreflection.
    // Preserve the face's warm diffuse scattering around the eyelids.
    float visibility=.29+.37*contact+.34*cavity*cavity;
    outgoingLight*=${face||arm?'mix(vec3(.46,.32,.30),vec3(1.),visibility)':'visibility'};
    #include <opaque_fragment>
    ${face||arm?skinTag:''}
   `)
 }
}
const cacheForStage=new WeakMap()
// The playable journey adds two teams after the duel stage is built.
// Reuse the original visibility atlas for their saddles, drivers and coats.
export function matchTeam(parent,cart){
 const cache=cacheForStage.get(parent)
 if(cache)applyRelief(cart,cache)
}
export function applyRelief(root,cache){
 cacheForStage.set(root,cache)
 const {lookup,data,hammer,hide,dermis,folds,teak}=cache
 const installed=new Set()
 let count=0,points=0
 root.traverse(o=>{
  if(!o.isMesh||!o.material?.isMeshStandardMaterial||o.isInstancedMesh)return
  const g=o.geometry,offset=lookup[pieceKey(g)]
  if(offset===undefined)return
  const n=g.attributes.position.count
  g.setAttribute('aRelief',new T.BufferAttribute(data.subarray(offset,offset+3*n),3,true))
  if(!installed.has(o.material)){
   install(o.material,o.userData.portraitPiece==='face',hammer,hide,dermis,folds,teak,o.morphTargetDictionary)
   installed.add(o.material)
  }
  count++;points+=n
 })
 root.userData.relief={count,points}
}
