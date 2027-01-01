import {yieldTask} from './loading.mjs'
import {actorLayer} from './actor-layer.mjs'
// Reproject the actual surface of articulated and deforming objects.
// The full-screen velocity draw owns camera motion. This pass replaces it
// only for fragments that produced the visible depth at the jittered sample.
// Every previous transform belongs to the last PRESENTED frame, regardless of
// simulation substeps, shadow cameras, stutters or the paused photo lens.
import * as T from 'three'
import {companySkin} from './retinue.mjs'
import {flutter,standardWind,windTextures} from './flying-silk.mjs'
import {freeHem,hemBend,clothClock} from './loom.mjs'
import {fasciaShader,fasciaUniforms} from './fascia.mjs'

const layer=8
const vert=/* glsl */`
 #include <common>
 #include <skinning_pars_vertex>
 #include <morphtarget_pars_vertex>
 uniform mat4 lastClip;
 uniform vec2 now,then;
 out highp vec4 oldClip;
 #ifdef MOTION_RETINUE
  ${companySkin}
  #ifdef ADVANCE
   attribute vec4 aAdvance;
   attribute vec2 aWas;
  #endif
 #endif
 #ifdef MOTION_SHAFT
  attribute vec4 aFlight;
 #endif
 #ifdef MOTION_STANDARD
  ${flutter}
  attribute vec3 gowSurface;
  vec3 fold(float uGowTime){
   float vSilkFold;
   ${standardWind}
   return transformed;
  }
 #endif
 #ifdef MOTION_HEM
  vec3 drape(float loomTime){
    ${hemBend}
    return transformed;
  }
 #endif
 #ifdef MOTION_SIM
  attribute vec3 priorPosition;
 #endif
 #ifdef MOTION_FASCIA
  ${fasciaShader}
  uniform vec4 priorBend;
 #endif
 #ifdef USE_SKINNING
  uniform highp sampler2D oldBones;
  mat4 joint(float bone){
   int size=textureSize(oldBones,0).x;
   int k=int(bone)*4;
   ivec2 p=ivec2(k%size,k/size);
   return mat4(texelFetch(oldBones,p,0),texelFetchOffset(oldBones,p,0,ivec2(1,0)),
      texelFetchOffset(oldBones,p,0,ivec2(2,0)),texelFetchOffset(oldBones,p,0,ivec2(3,0)));
  }
 #endif
 #ifdef USE_MORPHTARGETS
  uniform float oldWeights[MORPHTARGETS_COUNT];
  uniform float oldScale;
 #endif
 void main(){
  vec3 transformed=position;
  vec3 old=position;
  #ifdef MOTION_FASCIA
   transformed+=flexDelta(uBend,0,uPositionUnit);
   old+=flexDelta(priorBend,0,uPositionUnit);
  #endif
  #ifdef MOTION_RETINUE
   transformed=rankPosition(rankMatrix(now.x),now.x);
   #ifdef ADVANCE
    old=rankPosition(advancePose(aAdvance.w,aWas),then.x);
   #else
    old=rankPosition(rankMatrix(then.x),then.x);
   #endif
  #endif
  #ifdef MOTION_STANDARD
   transformed=fold(now.x);old=fold(then.x);
  #endif
  #ifdef MOTION_HEM
   transformed=drape(now.y);old=drape(then.y);
  #endif
  #ifdef MOTION_SIM
   old=priorPosition;
  #endif
  #ifdef USE_MORPHTARGETS
   old*=oldScale;
   transformed*=morphTargetBaseInfluence;
   for(int i=0;i<MORPHTARGETS_COUNT;++i){
    float a=oldWeights[i],b=morphTargetInfluences[i];
    if(a==0.&&b==0.)continue;
    vec3 delta=getMorph(gl_VertexID,i,0).xyz;
    old+=delta*a;
    transformed+=delta*b;
   }
  #endif
  #include <skinbase_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec4 was=vec4(old,1.);
  #ifdef USE_SKINNING
   vec4 orig=bindMatrix*was;
   was=joint(skinIndex.x)*orig*skinWeight.x;
   was+=joint(skinIndex.y)*orig*skinWeight.y;
   was+=joint(skinIndex.z)*orig*skinWeight.z;
   was+=joint(skinIndex.w)*orig*skinWeight.w;
   was.w=1.;
  #endif
  #ifdef USE_INSTANCING
   was=instanceMatrix*was;
   #ifdef ADVANCE
    was.xyz+=aAdvance.xyz-instanceMatrix[3].xyz;
   #endif
   #ifdef MOTION_SHAFT
    // Never inherit motion from the arrow previously in this draw slot.
    float age=min(aFlight.w,clamp(now.x-then.x,0.,.15));
    vec3 accel=.112*(vec3(-2.87,0.,.36)-aFlight.xyz)-vec3(0.,9.80665,0.);
    was.xyz-=age*(aFlight.xyz-.5*age*accel);
   #endif
  #endif
  oldClip=lastClip*was;
 }
`
const frag=/* glsl */`
 uniform sampler2D tDepth;
 uniform vec2 jitter;
 uniform bool fineEdges;
 in highp vec4 oldClip;
 out vec4 velocity;
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float z=texelFetch(tDepth,p,0).r;
  // A cut-out hair or a gap between fingers must retain the background.
  // The resolved depth belongs to a coverage location inside the
  // pixel. At a grazing angle it can differ from the raster centre
  // even on precisely the same triangle. Limit tolerance across layers.
  float span=fineEdges?min(.006*(1.-z+.00003),.436*fwidth(gl_FragCoord.z)):0.;
  if(abs(z-gl_FragCoord.z)>4.2e-7+span||oldClip.w<.015)discard;
  vec2 uv=(gl_FragCoord.xy+jitter)/vec2(textureSize(tDepth,0));
  vec2 last=oldClip.xy*(.5/oldClip.w)+.5;
  vec2 speed=uv-last;
  // The motion tag lives outside the [0,1] discontinuity range. Recompute
  // edge confidence in the resolve from the 3x3 depth neighborhood.
  velocity=vec4(clamp(speed,vec2(-2.),vec2(2.)),2.,oldClip.w);
 }
`

function previousPose(skeleton){
 const side=Math.max(4,Math.ceil(Math.sqrt(skeleton.bones.length*4)/4)*4)
 const tex=new T.DataTexture(new Float32Array(side*side*4),side,side,T.RGBAFormat,T.FloatType)
 tex.name='Previous joints'
 return tex
}
function tracks(stage){
 const meshes=new Set()
 const include=o=>{
  if(o.isMesh&&o.layers.isEnabled(0)&&o.material?.isMaterial&&o.material.depthWrite&&!o.material.transparent)
    meshes.add(o)
 }
 for(const actor of [stage.nativeHero.root,stage.hero?.root,stage.silk.mesh,...(stage.hem?.meshes??[]),
   ...stage.root.children.filter(o=>o.name==='Ratha • the chariot road'),
   ...stage.fight.unit.map(f=>f.group),
   ...stage.fight.foes.map(f=>f.group),...stage.root.children.filter(o=>o.name.startsWith('Vanguard •'))]){
  actor?.traverse(include)
 }
 stage.root.traverse(o=>{
  if(/^MAT_Banner_/i.test(o.material?.name)||o.name==='Reed arrow'||o.name==='Throwing spear'||o.name==='Shattered sun dhal'||o.userData.regiment||o.userData.closeRanks||o.geometry?.attributes.aFlight)include(o)
 })
 return meshes
}
export function motion(scene,stage,drawField){
 const velocityScene=actorLayer(scene,layer)
 const textures=new Map(),dynamic=new Map(),pingPong=new Set(),rows=[]
 const activeSkeletons=new Set(),activeDynamic=new Set(),activePingPong=new Set()
 const shared={fineEdges:{value:false},tDepth:{value:null},now:{value:new T.Vector2()},then:{value:new T.Vector2()},jitter:{value:new T.Vector2()}}
 const before=new T.Matrix4(),last=new T.Matrix4()
 const tracked=new WeakSet()
 function register(o){
  if(tracked.has(o))return
  tracked.add(o)
  const g=o.geometry,weights=o.morphTargetInfluences
  const m=o.material
  const defines={}
  const u={...shared,lastClip:{value:new T.Matrix4()}}
  if(o.skeleton){
   if(!textures.has(o.skeleton))textures.set(o.skeleton,previousPose(o.skeleton))
   u.oldBones={value:textures.get(o.skeleton)}
  }
  if(weights?.length){
   u.oldWeights={value:new Float32Array(weights.length)}
   u.oldScale={value:1}
  }
  if(o.userData.regiment||o.userData.closeRanks){
    defines.MOTION_RETINUE=1
    if(g.attributes.aTread)defines.GAJA=1
    if(g.attributes.aAdvance)defines.ADVANCE=1
    u.uPoseAtlas={value:o.userData.regiment||o.userData.closeRanks}
  }
  if(g.attributes.aFlight)defines.MOTION_SHAFT=1
  if(freeHem(m.name))defines.MOTION_HEM=1
  if(/^MAT_Banner_/i.test(m.name)){defines.MOTION_STANDARD=1;Object.assign(u,windTextures)}
  const flex=fasciaUniforms.get(g)
  if(flex){
   defines.MOTION_FASCIA=1
   Object.assign(u,flex)
   u.priorBend={value:new T.Vector4(0,0,0,0)}
  }else if(g.attributes.position.usage===T.DynamicDrawUsage){
   if(g.userData.pingPongPos){
    if(!pingPong.has(g)){
     g.setAttribute('priorPosition',g.attributes.position)
     pingPong.add(g)
    }
   }else if(!dynamic.has(g)){
    const prev=g.attributes.position.clone().setUsage(T.DynamicDrawUsage)
    g.setAttribute('priorPosition',prev)
    dynamic.set(g,prev)
   }
   defines.MOTION_SIM=1
  }
  const piece=o.userData.portraitPiece
  const heavyHair=piece==='waves'||piece==='wisps'||piece==='whorls'||piece==='silhouette'||piece==='roots'||
    piece==='eyebrows'||piece==='brows'||piece==='lashes'||piece==='cilia'||piece==='contact'||
    piece==='oral'||piece==='cavity'||piece==='eye'||piece==='beard'||piece==='filaments'||piece==='temples'||piece==='cap'
  const heavyFace=piece==='face'&&g.attributes.position.count>25000
  const mat=new T.ShaderMaterial({name:'Previous pose',glslVersion:T.GLSL3,
    vertexShader:vert,fragmentShader:frag,uniforms:u,defines,side:m.side,depthTest:false,
    depthWrite:false,toneMapped:false,blending:T.NoBlending})
  rows.push({o,u,mat,crowd:Boolean(o.userData.regiment||o.userData.closeRanks),liteSkip:heavyHair||heavyFace,active:false,shown:false})
 }
 for(const o of tracks(stage))register(o)
 let count=0,triangles=0
 function draw(renderer,camera,raster,currentVP,depth,time,reset,coverage=false,toggles={}){
  shared.fineEdges.value=coverage
  const allowCrowd=toggles?.motionCrowd!==false
  const lite=Boolean(toggles?.motionLite)
  const original=camera.layers.mask,shadow=renderer.shadowMap.enabled
  const auto=renderer.autoClear
  const now=shared.now.value.set(time,clothClock.value)
  shared.tDepth.value=depth
  before.copy(camera.projectionMatrix)
  const jx=(raster.elements[8]-before.elements[8])*.5*depth.image.width
  const jy=(raster.elements[9]-before.elements[9])*.5*depth.image.height
  shared.jitter.value.set(jx,jy)
  count=0;triangles=0
  try{
   for(const row of rows){
    const {o}=row
    if((row.crowd&&!allowCrowd)||(lite&&row.liteSkip)){row.shown=false;continue}
    const owner=o.userData.lodPeer||o
    let shown=o.material.visible&&o.layers.isEnabled(0)
    for(let p=owner.userData.closeRanks?owner.parent:owner;shown&&p;p=p.parent){
     if(!p.visible||p.userData?.sleeping){shown=false;break}
    }
    row.shown=shown
    if(!row.active||!shown||reset)continue
    row.source=o.material;o.material=row.mat
    o.layers.enable(layer)
   }
   if(!reset){
    renderer.autoClear=false;renderer.shadowMap.enabled=false
    camera.layers.set(layer)
    camera.projectionMatrix.copy(raster)
    // Skip expensive instanced army/grass/terrain frustum culling when crowd motion is disabled.
    if(allowCrowd)drawField(renderer,camera,{},true,velocityScene.full)
    else renderer.render(velocityScene.select(rows,renderer),camera)
    count=renderer.info.render.calls;triangles=renderer.info.render.triangles
   }
  }finally{
   for(const row of rows)if(row.source){
    row.o.material=row.source;row.source=null
    row.o.layers.disable(layer)
   }
   renderer.shadowMap.enabled=shadow
   renderer.autoClear=auto
   camera.layers.mask=original
   camera.projectionMatrix.copy(before)
  }
  shared.then.value.copy(now)
  // No more readers this frame. Share one palette across every material
  // on the skeleton. Attached bind mode updates the inverse as the root moves.
  activeSkeletons.clear();activeDynamic.clear();activePingPong.clear()
  for(const {o,u,shown} of rows){
   if(!shown)continue
   o.userData.storeAdvance?.()
   last.multiplyMatrices(currentVP,o.matrixWorld)
   if(o.skeleton){
    last.multiply(o.bindMatrixInverse)
    activeSkeletons.add(o.skeleton)
   }
   const g=o.geometry
   if(pingPong.has(g))activePingPong.add(g)
   else if(dynamic.has(g))activeDynamic.add(g)
   u.lastClip.value.copy(last)
   if(u.priorBend)u.priorBend.value.copy(u.uBend.value)
   if(u.oldWeights){
    u.oldWeights.value.set(o.morphTargetInfluences)
    if(!o.geometry.morphTargetsRelative)u.oldScale.value=1-o.morphTargetInfluences.reduce((a,b)=>a+b,0)
   }
  }
  for(const s of activeSkeletons){
   const t=textures.get(s)
   t.image.data.set(s.boneMatrices.subarray(0,16*s.bones.length))
   t.needsUpdate=true
  }
  for(const g of activeDynamic){
   const prev=dynamic.get(g),pos=g.attributes.position
   if(prev._posVersion===pos.version){
    if(prev._synced)continue
    prev._synced=true
   }else{
    prev._posVersion=pos.version
    prev._synced=false
   }
   const range=g.userData.dynamicRange
   if(range&&prev._primed){
    const [off,len]=range
    prev.array.set(pos.array.subarray(off,off+len),off)
    prev.clearUpdateRanges()
    prev.addUpdateRange(off,len)
   }else{
    prev.array.set(pos.array)
    prev._primed=true
   }
   prev.needsUpdate=true
  }
  for(const g of activePingPong){
   g.attributes.priorPosition=g.attributes.position
  }
  for(const row of rows)row.active=row.shown
 }
 async function prewarm(renderer,camera){
  for(const o of tracks(stage))register(o)
  // compile() traverses invisible meshes and ignores the camera's layer
  // when collecting materials. Walking the field here would compile every
  // tree and costume for a lightless pass they can never participate in.
  const batch=new T.Scene(),programs=[]
  const original=camera.layers.mask,shadow=renderer.shadowMap.enabled
  function submit(){
   try{
    camera.layers.set(layer)
    renderer.shadowMap.enabled=false
    programs.push(renderer.compileAsync(batch,camera,velocityScene.full))
   }finally{
    renderer.shadowMap.enabled=shadow
    camera.layers.mask=original
    batch.children.length=0
   }
  }
  for(const {o,mat} of rows){
   if(!o.material.visible||!o.layers.isEnabled(0))continue
   // Retain the real morph, skin and instancing flags without reparenting
   // an actor or leaving its material swapped across a paint.
   // Some portrait meshes expose material through a closure-backed
   // setter. Define an own value so the live face is never written.
   batch.children.push(Object.create(o,{children:{value:[]},material:{value:mat}}))
   if(batch.children.length===48){
    submit()
    await yieldTask()
   }
  }
  if(batch.children.length)submit()
  await Promise.all(programs)
 }
 return {draw,prewarm,stats(){return {draws:count,triangles,bodies:textures.size,deform:dynamic.size+pingPong.size}},dispose(){
  for(const {mat} of rows)mat.dispose()
  for(const t of textures.values())t.dispose()
  for(const g of dynamic.keys())g.deleteAttribute('priorPosition')
  for(const g of pingPong)g.deleteAttribute('priorPosition')
 }}
}

