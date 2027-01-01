import {actorLayer} from './actor-layer.mjs'
// A tightly fitted, orthographic depth pass for the combatants only. The
// directional shadow of the rest of the field is still sampled in the main
// pass. No repeat of the infantry, foliage, smoke, sky or terrain draw.
import * as T from 'three'
const W=3072,H=1920,pass=6,near=.5,far=16.5
const opaqueDepth=()=>new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
export function sunDetail(scene,renderer,stage,sun){
 const depthScene=actorLayer(scene,pass)
 const rt=new T.WebGLRenderTarget(W,H,{format:T.RedFormat,type:T.UnsignedByteType,depthBuffer:true})
 const depth=rt.depthTexture=new T.DepthTexture(W,H,T.UnsignedIntType)
 depth.name='Kavacha.depth'
 depth.minFilter=depth.magFilter=T.LinearFilter
 depth.compareFunction=T.LessEqualCompare
 const camera=new T.OrthographicCamera(-1,1,1,-1,near,far)
 const direction=sun.position.clone().sub(sun.target.position).normalize()
 camera.layers.set(pass)
 camera.position.copy(direction);camera.lookAt(0,0,0)
 camera.updateMatrixWorld()
 const x=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0)
 const y=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1)
 const at=new T.Vector3(),lightVP=new T.Matrix4()
 const shared={innerDepth:{value:depth},innerProjection:{value:lightVP},innerUnit:{value:0}}
 const seen=new Set(),casts=[],plain=opaqueDepth(),depths=new Map()
 const cars=stage.root.children.filter(o=>o.name==='Ratha • the chariot road')
 const ray=new T.Vector3(),point=new T.Vector3(),from=new T.Vector3()
 const actors=[...cars,stage.hero?.root,stage.nativeHero.root,stage.silk.mesh,...(stage.hem?.meshes??[]),...stage.fight.foes.map(o=>o.group),
  ...stage.root.children.filter(o=>o.name==='Shattered sun dhal'||o.name.startsWith('Vanguard •'))]
 for(const actor of actors)actor?.traverse(o=>{
  const m=o.material
  const horsehair=o.userData.portraitPiece==='horsehair'
  if(!o.isMesh||!m?.isMeshStandardMaterial||m.transparent||!m.visible||(!o.castShadow&&!horsehair))return
  // Individual strands are far below one texel in the 40 m field
  // shadow. Rasterise them only into the mobile foreground layer.
  if(horsehair)o.castShadow=false
  // Share the existing hem displacement and alpha mask with the far shadow.
  let caster=o.customDepthMaterial||plain
  if(!o.customDepthMaterial&&m.alphaTest>0&&m.map){
   if(!depths.has(m.map)){
    const hair=opaqueDepth()
    hair.map=m.map;hair.alphaTest=m.alphaTest
    depths.set(m.map,hair)
   }
   caster=depths.get(m.map)
  }
  casts.push({o,m,caster,team:cars.includes(actor)?actor:null})
  o.layers.enable(pass)
  if(!o.receiveShadow||seen.has(m)||cars.includes(actor)&&!horsehair&&!o.name.startsWith('Ashva')&&o.name!=='WarhorseMesh')return
  seen.add(m)
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|inner-sun'
  m.onBeforeCompile=function(s,r){
   previous.call(this,s,r)
   Object.assign(s.uniforms,shared)
   s.fragmentShader='#define KURA_INNER_SUN\n'+s.fragmentShader
  }
 })
 let allocated=false
 const onRestored=()=>{allocated=false}
 renderer.domElement.addEventListener('webglcontextrestored',onRestored)
 function draw(master,toggles){
  stage.detail?.start(toggles)
  const photo=master.userData.aperture
  if(toggles.sunDetail===false){
   shared.innerUnit.value=0
   if(!allocated){
    const saved=renderer.getRenderTarget(),auto=renderer.autoClear
    renderer.autoClear=false
    renderer.setRenderTarget(rt);renderer.clear(false,true,false)
    renderer.setRenderTarget(saved);renderer.autoClear=auto
    allocated=true
   }
   return
  }
  allocated=true
  if(photo>0&&shared.innerUnit.value)return
  const root=!stage.hero||stage.nativeHero.root.visible?stage.nativeHero.root:stage.hero.root
  root.getWorldPosition(at);at.y+=1.13
  let span=5.91
  if(photo!=null&&master.position.distanceTo(at)<3.5){
   span=3.8;at.y+=.19
  }
  master.getWorldDirection(ray)
  let best=Infinity
  const close=new Set()
  // The film, photo camera and playable chariot all use the same
  // local field. Project its centre onto the actual camera ray.
  for(const car of cars){
   if(!car.visible)continue
   car.updateWorldMatrix(true,false)
   if(point.set(0,1.47,-2.6).applyMatrix4(car.matrixWorld).distanceTo(master.position)>11.)continue
   for(const z of [-.33,-1.66,-2.71,-3.47,-4.28]){
     point.set(0,z>-.5?1.86:1.38,z).applyMatrix4(car.matrixWorld)
     from.subVectors(point,master.position)
     const depth=from.dot(ray)
     if(depth<-.14||depth>9.7)continue
     const distance=from.length()
     const lateral=Math.sqrt(Math.max(0,distance*distance-depth*depth))
     if(lateral>2.8+distance*.36)continue
     close.add(car)
     const rank=distance+.78*lateral
     if(rank<best){
       best=rank
       at.copy(master.position).addScaledVector(ray,Math.max(.41,depth-.08))
       span=distance<2.036?3.73:distance<4.963?5.656:7.13
     }
   }
  }
  for(const {o,team} of casts)if(team){
    if(close.has(team))o.layers.enable(pass)
    else o.layers.disable(pass)
  }
  const pitch=span/W
  shared.innerUnit.value=pitch
  camera.left=-span*.5;camera.right=span*.5
  camera.top=span*.5*H/W;camera.bottom=-camera.top;camera.updateProjectionMatrix()
  // Quantise translation in the light's image plane for stable highlights.
  for(const axis of [x,y]){
   const d=at.dot(axis)
   at.addScaledVector(axis,Math.round(d/pitch)*pitch-d)
  }
  camera.position.copy(at).addScaledVector(direction,8)
  camera.updateMatrixWorld()
  lightVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const saved=renderer.getRenderTarget(),enabled=renderer.shadowMap.enabled
  const auto=renderer.autoClear
  stage.poses?.start(true)
  try{
   for(const {o,caster} of casts)o.material=caster
   renderer.shadowMap.enabled=false
   renderer.autoClear=false
   renderer.setRenderTarget(rt)
   renderer.clear(false,true,false)
   renderer.render(depthScene.select(casts,renderer),camera)
  }finally{
   stage.poses?.end()
   for(const {o,m} of casts)o.material=m
   renderer.shadowMap.enabled=enabled
   renderer.autoClear=auto
   renderer.setRenderTarget(saved)
  }
 }
 return {draw,dispose(){
  renderer.domElement.removeEventListener('webglcontextrestored',onRestored)
  for(const {o} of casts)o.layers.disable(pass)
  depth.dispose();rt.dispose();plain.dispose()
  for(const m of depths.values())m.dispose()
 }}
}

export const innerPCF=/* glsl */`
 #ifdef KURA_INNER_SUN
  uniform highp sampler2DShadow innerDepth;
  uniform mat4 innerProjection;
  uniform float innerUnit;
  float closeSun(float outer,vec2 axis){
   vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
   vec3 q=(innerProjection*vec4(world,1.)).xyz*.5+.5;
   vec3 plane=cross(dFdx(q),dFdy(q));
   vec2 slope=clamp(-plane.xy/(sign(plane.z)*max(1.e-14,abs(plane.z))+1.e-18),vec2(-6.),vec2(6.));
   vec2 margin=min(q.xy,1.-q.xy);
   float safe=smoothstep(.016,.087,min(margin.x,margin.y));
   if(innerUnit<=0.||safe<=.001||q.z<.01||q.z>.99||outer<.001)return outer;
   vec2 texel=1./vec2(textureSize(innerDepth,0));
   q.z-=.000034+.55*innerUnit/16.+.68*dot(abs(slope),texel);
   vec2 dir=axis;
   const mat2 spin=mat2(-.73736888,.67549029,-.67549029,-.73736888);
   float light=texture(innerDepth,q);
   for(int j=0;j<7;j++){
    vec2 offset=texel*dir*sqrt(float(j)+.58)*.643;
    light+=texture(innerDepth,vec3(q.xy+offset,q.z+dot(slope,offset)));
    dir=spin*dir;
   }
   light*=.125;
   return mix(outer,min(outer,.019+.981*light),safe);
  }
 #endif
`
